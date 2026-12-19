"""Person, synovial fluid pool, events, and the main loop.

Clocks: this version advances everything on one remodeling step (default 7 days).
Gait is summarised as a peak stress and a daily cycle count. Faster chemistry is
handled exactly within each step by the fluid pool and the leaky integrators, so
areas under curves are preserved. Separate signaling steps are not yet needed.
"""

from __future__ import annotations

import math
from dataclasses import asdict, dataclass, field
from typing import Callable

from .interfaces import Inputs, Secretions
from .mechanics.force_balance import ForceBalanceMechanics
from .registry import load_registry, resolve, subset
from .tissues.cartilage import LumpedCartilage
from .tissues.fixed import FixedTissue

DAYS_PER_YEAR = 365.25


@dataclass
class Person:
    sex: str = "female"
    age_years: float = 20.0
    body_mass_kg: float = 70.0
    height_m: float = 1.70
    steps_per_day: float = 6000.0
    alignment_varus_deg: float = 0.0
    q_angle_deg: float | None = None  # filled from the sex template when None

    def as_loads_input(self) -> dict[str, float]:
        values = asdict(self)
        values.pop("sex")
        return values


class FluidPool:
    """Well-mixed synovial fluid. Each species decays with its own half-life."""

    def __init__(self, half_lives_days: dict[str, float]):
        self.tau = {name: half_life / math.log(2.0) for name, half_life in half_lives_days.items()}
        self.amount = {name: 0.0 for name in half_lives_days}

    def inject(self, species: str, amount: float) -> None:
        self.amount[species] += amount

    def step(self, dt: float, rates: dict[str, float]) -> dict[str, float]:
        """Advance by dt days. Returns the mean concentration over the step."""
        mean = {}
        for name, tau in self.tau.items():
            start = self.amount[name]
            rate = rates.get(name, 0.0)
            decay = math.exp(-dt / tau)
            steady = rate * tau
            self.amount[name] = steady + (start - steady) * decay
            mean[name] = steady + (start - steady) * tau * (1.0 - decay) / dt
        return mean


@dataclass
class Event:
    at_age_years: float
    label: str
    apply: Callable[["Simulation"], None]


def meniscectomy(at_age_years: float, side: str, fraction_removed: float) -> Event:
    def apply(sim: "Simulation") -> None:
        sim.tissues[f"meniscus_{side}"].state["function"] *= 1.0 - fraction_removed
    return Event(at_age_years, f"{side} meniscectomy ({fraction_removed:.0%})", apply)


def acl_rupture(at_age_years: float, cytokine_pulse: float = 10.0) -> Event:
    def apply(sim: "Simulation") -> None:
        sim.tissues["acl"].state["integrity"] = 0.0
        sim.fluid.inject("cytokine", cytokine_pulse)
    return Event(at_age_years, "ACL rupture", apply)


def acl_reconstruction(at_age_years: float, restored_integrity: float = 0.8, cytokine_pulse: float = 5.0) -> Event:
    def apply(sim: "Simulation") -> None:
        sim.tissues["acl"].state["integrity"] = restored_integrity
        sim.fluid.inject("cytokine", cytokine_pulse)
    return Event(at_age_years, "ACL reconstruction", apply)


def change_person(at_age_years: float, **changes: float) -> Event:
    def apply(sim: "Simulation") -> None:
        for key, value in changes.items():
            setattr(sim.person, key, value)
    return Event(at_age_years, f"change {changes}", apply)


def cytokine_source(at_age_years: float, rate_per_day: float) -> Event:
    """Start (or stop, with rate 0) a constant cytokine source, standing in for chronic synovitis."""
    def apply(sim: "Simulation") -> None:
        sim.external_rates["cytokine"] = rate_per_day
    return Event(at_age_years, f"cytokine source {rate_per_day}/day", apply)


@dataclass
class Simulation:
    person: Person = field(default_factory=Person)
    events: list[Event] = field(default_factory=list)
    overrides: dict[str, float] = field(default_factory=dict)
    dt_days: float = 7.0

    def __post_init__(self) -> None:
        self.params = resolve(load_registry(), self.overrides)
        anatomy = subset(self.params, "anatomy")
        if self.person.q_angle_deg is None:
            self.person.q_angle_deg = anatomy[f"q_angle_{self.person.sex}_deg"]

        cartilage = subset(self.params, "cartilage")
        fluid = subset(self.params, "fluid")
        self.mechanics = ForceBalanceMechanics(subset(self.params, "mechanics"))
        self.fluid = FluidPool({
            "cytokine": fluid["cytokine_half_life_days"],
            "matrix_fragments": fluid["fragment_half_life_days"],
        })
        self.external_rates: dict[str, float] = {}
        self.tissues = {
            tissue.name: tissue
            for tissue in (
                LumpedCartilage("cartilage_medial", cartilage, cartilage["thickness_tf_mm"]),
                LumpedCartilage("cartilage_lateral", cartilage, cartilage["thickness_tf_mm"]),
                LumpedCartilage("cartilage_patellofemoral", cartilage, cartilage["thickness_pf_mm"]),
                FixedTissue("meniscus_medial", function=1.0),
                FixedTissue("meniscus_lateral", function=1.0),
                FixedTissue("acl", integrity=1.0),
            )
        }
        self.pending = sorted(self.events, key=lambda event: event.at_age_years)
        self.secretions: dict[str, float] = {}
        self.history: list[dict[str, float]] = []
        self.event_log: list[tuple[float, str]] = []

    def step(self) -> None:
        while self.pending and self.pending[0].at_age_years <= self.person.age_years:
            event = self.pending.pop(0)
            event.apply(self)
            self.event_log.append((self.person.age_years, event.label))

        properties = {name: tissue.properties() for name, tissue in self.tissues.items()}
        loads = self.mechanics.loads(self.person.as_loads_input(), properties)

        rates = dict(self.secretions)
        for species, rate in self.external_rates.items():
            rates[species] = rates.get(species, 0.0) + rate
        fluid = self.fluid.step(self.dt_days, rates)

        self.secretions = {}
        for name, tissue in self.tissues.items():
            released: Secretions = tissue.step(self.dt_days, Inputs(load=loads.get(name, {}), fluid=fluid))
            for species, rate in released.fluid.items():
                self.secretions[species] = self.secretions.get(species, 0.0) + rate

        self.person.age_years += self.dt_days / DAYS_PER_YEAR
        row = {"age_years": self.person.age_years}
        row.update({f"fluid.{species}": value for species, value in fluid.items()})
        for name, tissue in self.tissues.items():
            row.update({f"{name}.{key}": value for key, value in tissue.observe().items()})
        self.history.append(row)

    def run(self, until_age_years: float) -> list[dict[str, float]]:
        while self.person.age_years < until_age_years:
            self.step()
        return self.history

    def at_age(self, age_years: float) -> dict[str, float]:
        """The logged row closest to the given age."""
        return min(self.history, key=lambda row: abs(row["age_years"] - age_years))

    def area_under(self, column: str) -> float:
        """Area under a logged variable, in units times years."""
        return sum(row[column] for row in self.history) * self.dt_days / DAYS_PER_YEAR
