"""Depth 1 versions of the non-cartilage tissues.

Each is a few state variables and one or two rules. Constants are placeholders
(parameters/registry.yaml). The point at this stage is that every tissue can be
damaged, can respond, and talks to the others only through the channels.
"""

from __future__ import annotations

import math

from ..interfaces import Inputs, LeakyIntegrator, Secretions

DAYS_PER_YEAR = 365.25


def relax(value: float, target: float, dt: float, tau: float) -> float:
    """Move value toward target with time constant tau (same units as dt)."""
    return target + (value - target) * math.exp(-dt / tau)


class Meniscus:
    """Load-sharing function from 0 to 1: the tissue left (integrity) that stays in the joint.

    Integrity does not heal. It is lost gradually with joint instability, and suddenly by
    spontaneous (degenerative) tears whose hazard rises with age and with load. Tears are
    random, so they only occur when the simulation is given a random number generator.

    Extrusion is the share of the meniscal body pushed out past the tibial margin, where it
    no longer carries load. It develops over time after tissue is lost (a torn meniscus
    loses its hoop tension) and under overload of its compartment. Function is
    integrity times the share not extruded.
    """

    depth = 1

    def __init__(self, name: str, params: dict[str, float], side: str, rng=None):
        self.name = name
        self.p = params
        self.rate = params[f"instability_damage_rate_{side}"]
        self.instability_tear_factor = params[f"instability_tear_factor_{side}"]
        self.rng = rng
        self.state = {"integrity": 1.0, "extrusion": 0.0, "tears": 0.0}

    @property
    def function(self) -> float:
        return self.state["integrity"] * (1.0 - self.state["extrusion"])

    def properties(self) -> dict[str, float]:
        return {"function": self.function}

    def step(self, dt: float, inputs: Inputs) -> Secretions:
        p = self.p
        before = self.state["integrity"]
        million_cycles = inputs.load.get("cycles_per_day", 0.0) * dt / 1e6
        damage = self.rate * inputs.load.get("instability", 0.0) * million_cycles
        integrity = before * (1.0 - damage)
        load_index = inputs.load.get("load_index", 1.0)

        if self.rng is None and integrity > 0.0 and self.instability_tear_factor > 0.0:
            # Without random events, instability's extra tears are applied as their expected loss.
            age = inputs.systemic.get("age_years", 0.0)
            extra = (
                p["tear_hazard_per_year_at_50"]
                * 2.0 ** ((age - 50.0) / p["tear_hazard_doubling_years"])
                * load_index ** p["tear_load_exponent"]
                * self.instability_tear_factor * inputs.load.get("instability", 0.0)
            )
            mean_loss = 0.5 * (p["tear_loss_min"] + p["tear_loss_max"])
            integrity *= 1.0 - extra * dt / DAYS_PER_YEAR * mean_loss

        if self.rng is not None and integrity > 0.0:
            age = inputs.systemic.get("age_years", 0.0)
            hazard = (
                p["tear_hazard_per_year_at_50"]
                * 2.0 ** ((age - 50.0) / p["tear_hazard_doubling_years"])
                * load_index ** p["tear_load_exponent"]
                * (1.0 + self.instability_tear_factor * inputs.load.get("instability", 0.0))
            )
            if self.rng.random() < 1.0 - math.exp(-hazard * dt / DAYS_PER_YEAR):
                integrity *= 1.0 - self.rng.uniform(p["tear_loss_min"], p["tear_loss_max"])
                self.state["tears"] += 1.0

        self.state["integrity"] = max(0.0, integrity)
        target = (
            p["extrusion_per_tissue_loss"] * (1.0 - self.state["integrity"])
            + p["extrusion_per_overload"] * max(0.0, load_index - p["extrusion_overload_threshold"])
        )
        self.state["extrusion"] = relax(self.state["extrusion"], min(p["extrusion_max"], target), dt, p["extrusion_tau_years"] * DAYS_PER_YEAR)
        return Secretions(fluid={"matrix_fragments": (before - self.state["integrity"]) / dt})

    def observe(self) -> dict[str, float]:
        return {
            "function": self.function,
            "integrity": self.state["integrity"],
            "extrusion": self.state["extrusion"],
            # No tissue left (total meniscectomy): nothing to see extruded.
            "extrusion_mm": self.state["extrusion"] * self.p["body_width_mm"] if self.state["integrity"] > 0.05 else 0.0,
            "tears": self.state["tears"],
        }


class Ligament:
    """Integrity from 0 to 1. Changes by events; a graft matures toward its target."""

    depth = 1

    def __init__(self, name: str, params: dict[str, float]):
        self.name = name
        self.tau = params["graft_maturation_tau_days"]
        self.state = {"integrity": 1.0, "target": 1.0}

    def properties(self) -> dict[str, float]:
        return {"integrity": self.state["integrity"]}

    def step(self, dt: float, inputs: Inputs) -> Secretions:
        self.state["integrity"] = relax(self.state["integrity"], self.state["target"], dt, self.tau)
        return Secretions()

    def observe(self) -> dict[str, float]:
        return {"integrity": self.state["integrity"]}


class Synovium:
    """Turns matrix fragments in the fluid into cytokine and effusion.

    This closes the inflammatory loop: damage -> fragments -> synovial activation
    -> cytokine -> more damage.

    Synovitis can also start without prior damage: episodes occur at random, more often
    with age and with higher body mass index, and add cytokine and effusion while they last. Episodes
    only occur when the simulation is given a random number generator.
    """

    depth = 1

    def __init__(self, name: str, params: dict[str, float], rng=None):
        self.name = name
        self.p = params
        self.rng = rng
        self.fragments = LeakyIntegrator(tau=params["activation_tau_days"])
        self.activation = 0.0
        self.injury_level = 0.0  # persistent post-injury activity, as a fraction of severe synovitis
        self.episode_days_left = 0.0
        self.episodes = 0.0

    def injure(self, scale: float = 1.0) -> None:
        """Called by injury and surgery events. Does nothing unless injury_cytokine_level > 0."""
        self.injury_level += scale * self.p["injury_cytokine_level"]

    def properties(self) -> dict[str, float]:
        return {"activation": self.activation}

    def step(self, dt: float, inputs: Inputs) -> Secretions:
        exposure = self.fragments.step(inputs.fluid.get("matrix_fragments", 0.0), dt) / self.fragments.tau
        drive = self.p["fragment_sensitivity"] * exposure
        self.activation = drive / (1.0 + drive)
        half_life_days = self.p["injury_half_life_years"] * DAYS_PER_YEAR
        self.injury_level *= math.exp(-math.log(2.0) * dt / half_life_days)
        p = self.p
        if self.rng is not None and p["episode_hazard_per_year"] > 0.0:
            if self.episode_days_left <= 0.0:
                bmi = inputs.systemic.get("bmi", 25.0)
                age = inputs.systemic.get("age_years", 50.0)
                hazard = (
                    p["episode_hazard_per_year"]
                    * 2.0 ** ((age - 50.0) / p["episode_hazard_doubling_years"])
                    * (bmi / 25.0) ** p["episode_bmi_exponent"]
                )
                if self.rng.random() < 1.0 - math.exp(-hazard * dt / DAYS_PER_YEAR):
                    self.episode_days_left = p["episode_duration_years"] * DAYS_PER_YEAR
                    self.episodes += 1.0
            else:
                self.episode_days_left -= dt
        episode = p["episode_level"] if self.episode_days_left > 0.0 else 0.0
        persistent = (self.injury_level + episode) * p["severe_synovitis_rate_per_day"]
        return Secretions(fluid={
            "cytokine": p["cytokine_output_per_day"] * self.activation + persistent,
            "effusion": p["effusion_output_per_day"] * max(self.activation, episode),
        })

    def observe(self) -> dict[str, float]:
        return {
            "activation": self.activation,
            "injury_level": self.injury_level,
            "episode": 1.0 if self.episode_days_left > 0.0 else 0.0,
            "episodes": self.episodes,
        }


class MuscleUnit:
    """Strength relative to a healthy adult. Atrophies with disuse and age; inhibited by effusion."""

    depth = 1

    def __init__(self, name: str, params: dict[str, float]):
        self.name = name
        self.p = params
        self.strength = 1.0
        self.activation = 1.0
        self.deficit = 0.0  # lasting loss of strength after injury, set by events

    def _use(self, steps: float) -> float:
        floor = self.p["disuse_floor"]
        return floor + (1.0 - floor) * steps / (steps + self.p["activity_half_steps"])

    def properties(self) -> dict[str, float]:
        return {"strength": self.strength * self.activation}

    def step(self, dt: float, inputs: Inputs) -> Secretions:
        p = self.p
        steps = inputs.load.get("cycles_per_day", 0.0)
        age = inputs.systemic.get("age_years", 0.0)
        ageing = max(0.0, 1.0 - p["age_loss_per_year_after_50"] * max(0.0, age - 50.0))
        target = (1.0 - self.deficit) * ageing * self._use(steps) / self._use(p["reference_steps"])
        self.strength = relax(self.strength, target, dt, p["adaptation_tau_days"])
        self.activation = 1.0 / (1.0 + p["effusion_inhibition_gain"] * inputs.fluid.get("effusion", 0.0))
        return Secretions()

    def observe(self) -> dict[str, float]:
        return {"strength": self.strength, "activation": self.activation}


class SubchondralBone:
    """One compartment of subchondral bone.

    Density remodels toward the load it carries. Stiffer bone raises stress in the
    cartilage above it (through the mechanics provider). Bone marrow lesions appear
    under overload. Osteophytes grow under sustained cytokine exposure, mechanical
    overload, joint instability or loss of meniscus, and with age alone. Bone
    turnover is signalled to the adjacent cartilage over the local interface.
    """

    depth = 1

    def __init__(self, name: str, params: dict[str, float]):
        self.name = name
        self.p = params
        self.density = 1.0
        self.osteophyte = 0.0
        self.bone_marrow_lesion = 0.0
        self.reference_stress: float | None = None
        self.meniscus_reference = 0.0  # meniscal deficit the bone has adapted to
        self.cytokine = LeakyIntegrator(tau=params["cytokine_slow_tau_days"])

    def properties(self) -> dict[str, float]:
        return {"density": self.density}

    def step(self, dt: float, inputs: Inputs) -> Secretions:
        p = self.p
        thinning = 1.0 - inputs.local.get("cartilage_thickness_fraction", 1.0)
        stress = inputs.load.get("contact_stress_mpa", 0.0) * (1.0 + p["thin_cartilage_stress_gain"] * thinning)
        if self.reference_stress is None:
            self.reference_stress = stress
        relative = stress / self.reference_stress

        target = min(p["density_max"], max(p["density_min"], relative ** p["remodeling_exponent"]))
        before = self.density
        self.density = relax(before, target, dt, p["remodeling_tau_days"])
        turnover = abs(self.density - before) / dt * DAYS_PER_YEAR

        self.bone_marrow_lesion = min(1.0, max(0.0, relative - p["lesion_stress_ratio"]))

        chronic = self.cytokine.step(inputs.fluid.get("cytokine", 0.0), dt) / self.cytokine.tau
        mechanical = turnover + self.bone_marrow_lesion
        instability = inputs.load.get("instability", 0.0)
        # Bone responds to a new loss of meniscus, then adapts to it: the signal is the deficit
        # above a reference that follows it with time constant osteophyte_meniscus_adapt_years.
        meniscus_deficit = inputs.load.get("meniscus_deficit", 0.0)
        self.meniscus_reference = relax(self.meniscus_reference, meniscus_deficit, dt, p["osteophyte_meniscus_adapt_years"] * DAYS_PER_YEAR)
        # Capped: losing more than osteophyte_meniscus_deficit_cap of the meniscus adds no further drive.
        new_loss = min(p["osteophyte_meniscus_deficit_cap"], max(0.0, meniscus_deficit - self.meniscus_reference))
        meniscus_signal = new_loss ** p["osteophyte_meniscus_exponent"]
        age = inputs.systemic.get("age_years", 0.0)
        ageing = p["osteophyte_age_rate_at_50"] * 2.0 ** ((age - 50.0) / p["osteophyte_age_doubling_years"])
        growth = (
            ageing
            + p["osteophyte_rate_per_year"] * chronic
            + p["osteophyte_mechanical_rate_per_year"] * mechanical
            + p["osteophyte_instability_rate_per_year"] * instability
            + p["osteophyte_meniscus_rate_per_year"] * meniscus_signal
        ) * p["osteophyte_propensity"] * dt / DAYS_PER_YEAR
        self.osteophyte += (1.0 - self.osteophyte) * (1.0 - math.exp(-growth))
        # Slow remodelling of osteophyte back into bone (0: osteophytes never shrink).
        self.osteophyte *= math.exp(-p["osteophyte_resorption_per_year"] * dt / DAYS_PER_YEAR)

        return Secretions(local={"bone_turnover": turnover + self.bone_marrow_lesion})

    def observe(self) -> dict[str, float]:
        return {
            "density": self.density,
            "osteophyte": self.osteophyte,
            "bone_marrow_lesion": self.bone_marrow_lesion,
        }
