"""Direction-of-effect checks for the first closed loop.

These confirm the wiring, not the biology: most of these behaviours are built into
the rules. They will become meaningful once parameters are calibrated.
"""

import pytest

from knee_as_software.interfaces import LeakyIntegrator
from knee_as_software.registry import load_registry, resolve
from knee_as_software.simulation import (
    Event, FluidPool, Person, Simulation, acl_reconstruction, acl_rupture, change_person, load_variant, meniscectomy, synovitis,
)

MEDIAL = "cartilage_medial"


def final(sim: Simulation, key: str, age: float = 80) -> float:
    sim.run(age)
    return sim.history[-1][f"{MEDIAL}.{key}"]


def test_leaky_integrator_separates_brief_from_sustained():
    brief, sustained = LeakyIntegrator(tau=180), LeakyIntegrator(tau=180)
    brief.step(1.0, 5 / 86400)
    for _ in range(365):
        sustained.step(1.0, 1.0)
    assert brief.value / brief.tau < 1e-6
    assert sustained.value / sustained.tau > 0.8


def test_fluid_pool_mean_preserves_area():
    pool = FluidPool({"cytokine": 3.0})
    pool.inject("cytokine", 10.0)
    area = sum(pool.step(7.0, {})["cytokine"] * 7.0 for _ in range(50))
    assert area == pytest.approx(10.0 * pool.tau["cytokine"], rel=1e-6)


def test_modifier_acts_on_several_targets():
    registry = load_registry()
    base, strong = resolve(registry), resolve(registry, {"collagen_quality": 1.2})
    assert strong["cartilage.collagen_strain_threshold"] > base["cartilage.collagen_strain_threshold"]
    assert strong["cartilage.collagen_fatigue_rate"] < base["cartilage.collagen_fatigue_rate"]
    with pytest.raises(KeyError):
        resolve(registry, {"no_such_parameter": 1.0})


def test_uninjured_knee_lasts_to_eighty():
    assert final(Simulation(), "thickness_fraction") > 0.95


def test_more_meniscus_removed_is_never_better():
    thickness = [
        final(Simulation(events=[meniscectomy(30, "medial", fraction)]), "thickness_fraction", age=60)
        for fraction in (0.0, 0.3, 0.6, 1.0)
    ]
    rounded = [round(value, 3) for value in thickness]
    assert rounded == sorted(rounded, reverse=True)
    assert thickness[-1] < 0.8


def test_meniscectomy_spares_the_other_compartment():
    sim = Simulation(events=[meniscectomy(30, "medial", 1.0)])
    sim.run(45)
    assert sim.history[-1]["cartilage_lateral.thickness_fraction"] > sim.history[-1]["cartilage_medial.thickness_fraction"]


def test_cartilage_loss_tilts_the_joint_toward_the_damaged_side():
    sim = Simulation(events=[meniscectomy(30, "medial", 1.0)])
    sim.run(45)
    properties = {name: tissue.properties() for name, tissue in sim.tissues.items()}
    assert sim.mechanics.effective_varus_deg(sim.person.as_loads_input(), properties) > 0


def test_disuse_lowers_proteoglycan_without_wearing_cartilage():
    sim = Simulation(events=[change_person(30, steps_per_day=200.0)])
    assert final(sim, "proteoglycan", age=40) < 0.9
    assert sim.history[-1][f"{MEDIAL}.thickness_fraction"] > 0.95


def cytokine_pulse(at_age_years: float, amount: float) -> Event:
    return Event(at_age_years, "cytokine pulse", lambda sim: sim.fluid.inject("cytokine", amount))


def test_brief_cytokine_pulse_is_transient_but_chronic_source_is_not():
    pulse = Simulation(events=[cytokine_pulse(30, 10.0)])
    chronic = Simulation(events=[synovitis(30, 1.0)])
    assert final(pulse, "proteoglycan", age=40) > 0.95
    assert final(chronic, "proteoglycan", age=40) < 0.5


def test_healthy_joint_stays_quiet():
    sim = Simulation()
    sim.run(40)
    row = sim.history[-1]
    # Everyday patellofemoral overload (mechanics.pf_load_index_factor) wears that cartilage a little and
    # releases fragments, so the synovium is mildly active even in a healthy joint.
    assert row["synovium.activation"] < 0.06
    # Some marginal bone growth with age alone, but not yet a doubtful osteophyte (0.1).
    assert row["bone_medial.osteophyte"] < 0.05
    assert row["bone_medial.density"] == pytest.approx(1.0, abs=0.02)


def test_acl_rupture_damages_the_medial_meniscus_most_and_reconstruction_helps():
    untreated = Simulation(events=[acl_rupture(25)])
    treated = Simulation(events=[acl_rupture(25), acl_reconstruction(25.5)])
    untreated.run(60)
    treated.run(60)
    row = untreated.history[-1]
    assert row["meniscus_medial.function"] < row["meniscus_lateral.function"] < 1.0
    assert treated.history[-1]["meniscus_medial.function"] > row["meniscus_medial.function"]
    assert treated.history[-1][f"{MEDIAL}.thickness_fraction"] > row[f"{MEDIAL}.thickness_fraction"]


def test_effusion_after_injury_inhibits_quadriceps_temporarily():
    sim = Simulation(events=[acl_rupture(25), acl_reconstruction(25.5)])
    sim.run(25.1)
    assert sim.history[-1]["quadriceps.activation"] < 0.9
    sim.run(30)
    # Mostly recovered; patellofemoral wear after the injury (mechanics.pf_tibiofemoral_coupling) keeps a little effusion.
    assert sim.history[-1]["quadriceps.activation"] > 0.93


def test_bone_responds_to_overload_and_signals_cartilage():
    sim = Simulation(events=[meniscectomy(30, "medial", 1.0)])
    sim.run(33)
    row = sim.history[-1]
    assert row["bone_medial.density"] > 1.05
    assert row["bone_medial.bone_marrow_lesion"] > 0
    assert sim.local["cartilage_medial"]["bone_turnover"] > 0
    assert row["bone_lateral.density"] == pytest.approx(1.0, abs=0.05)


def test_sex_selects_q_angle_template():
    assert Simulation(person=Person(sex="female")).person.q_angle_deg > Simulation(person=Person(sex="male")).person.q_angle_deg


def test_variants_only_override_known_parameters():
    import yaml
    from knee_as_software.simulation import VARIANTS_PATH
    registry = load_registry()
    for name, variant in yaml.safe_load(VARIANTS_PATH.read_text()).items():
        assert set(variant["overrides"]) <= set(registry), name


def test_disuse_thinning_is_reversible_when_switched_on():
    events = [change_person(30, steps_per_day=200.0), change_person(32, steps_per_day=6000.0)]
    sim = Simulation(events=events, overrides=load_variant("disuse_thins"))
    sim.run(40)
    key = f"{MEDIAL}.thickness_fraction"
    assert sim.at_age(32)[key] < 0.97
    assert sim.at_age(40)[key] > 0.98
    assert sim.at_age(32)[f"{MEDIAL}.structural_thickness_fraction"] > 0.99


def test_threshold_removes_the_effect_of_low_level_inflammation():
    def proteoglycan(level, *variants):
        events = [synovitis(30, level)] if level else []
        # Without everyday patellofemoral wear, so that low-level inflammation is the only source.
        overrides = {**load_variant(*variants), "mechanics.pf_load_index_factor": 1.0}
        return final(Simulation(events=events, overrides=overrides), "proteoglycan", age=50)
    no_inflammation = proteoglycan(0.0, "inflammation_threshold")
    # A small residue remains through effusion and muscle inhibition, which the threshold does not filter.
    assert proteoglycan(0.04, "inflammation_threshold") == pytest.approx(no_inflammation, abs=0.015)
    assert proteoglycan(0.04) < no_inflammation - 0.01


def test_persistent_injury_inflammation_is_off_by_default_and_decays_when_on():
    off = Simulation(events=[acl_rupture(25)])
    off.run(27)
    assert off.history[-1]["synovium.injury_level"] == 0.0
    on = Simulation(events=[acl_rupture(25)], overrides=load_variant("injury_inflammation_moderate"))
    on.run(27)
    assert 0.04 < on.history[-1]["synovium.injury_level"] < 0.06


def test_spontaneous_tears_need_a_seed_and_repeat_with_the_same_seed():
    def menisci(seed):
        sim = Simulation(seed=seed)
        sim.run(85)
        return [sim.history[-1][f"meniscus_{side}.function"] for side in ("medial", "lateral")]

    assert menisci(None) == [1.0, 1.0]
    assert menisci(3) == menisci(3)
    assert any(min(menisci(seed)) < 1.0 for seed in range(20))


def test_valgus_loads_the_lateral_compartment_and_varus_the_medial():
    def proteoglycan(alignment, compartment):
        sim = Simulation(person=Person(alignment_varus_deg=alignment))
        sim.run(80)
        return sim.history[-1][f"cartilage_{compartment}.proteoglycan"]

    assert proteoglycan(-6, "lateral") < proteoglycan(0, "lateral")
    assert proteoglycan(6, "medial") < proteoglycan(0, "medial")


def test_instability_and_propensity_drive_osteophytes():
    def osteophyte(events, **overrides):
        sim = Simulation(events=events, overrides=overrides)
        sim.run(35)
        return sim.history[-1]["bone_medial.osteophyte"]

    quiet = osteophyte([])
    unstable = osteophyte([acl_rupture(25)])
    assert unstable > quiet
    assert osteophyte([acl_rupture(25)], **{"bone.osteophyte_propensity": 0.3}) < unstable
    # The direct instability term is off by default (bone.osteophyte_instability_rate_per_year); switched on, it adds growth.
    assert osteophyte([acl_rupture(25)], **{"bone.osteophyte_instability_rate_per_year": 0.03}) > unstable


def test_medial_compartment_runs_above_its_reference_at_neutral_alignment():
    from knee_as_software.mechanics.force_balance import HEALTHY
    sim = Simulation(person=Person(alignment_varus_deg=0.0))
    loads = sim.mechanics.loads(sim.person.as_loads_input(), HEALTHY)
    assert loads[MEDIAL]["load_index"] > 1.0 > loads["cartilage_lateral"]["load_index"]


def test_losing_the_lateral_meniscus_raises_stress_more_than_losing_the_medial():
    from knee_as_software.mechanics.force_balance import HEALTHY
    sim = Simulation()
    person = sim.person.as_loads_input()
    intact = sim.mechanics.stresses(person, HEALTHY)
    ratio = {}
    for side in ("medial", "lateral"):
        props = {**HEALTHY, f"meniscus_{side}": {"function": 0.0}}
        ratio[side] = sim.mechanics.stresses(person, props)[side] / intact[side]
    assert ratio["lateral"] > ratio["medial"]


def test_rapid_thinning_episodes_need_damage_and_respect_the_floor():
    from knee_as_software.tissues.cartilage import LumpedCartilage
    import random
    from knee_as_software.interfaces import Inputs
    params = {**Simulation().params}
    cartilage = {k.split(".", 1)[1]: v for k, v in params.items() if k.startswith("cartilage.")}
    cartilage.update(flare_hazard_per_year=50.0, flare_floor_fraction=0.25, wear_rate_per_year=0.0)
    tissue = LumpedCartilage("cartilage_medial", cartilage, 3.0, random.Random(1))
    inputs = Inputs(load={"load_index": 1.0, "cycles_per_day": 0.0}, fluid={}, local={}, systemic={})
    for _ in range(200):
        tissue.step(7.0, inputs)
    assert tissue.thickness_mm == 3.0  # intact collagen: no episodes
    tissue.collagen = 0.0
    for _ in range(52 * 40):
        tissue.collagen = 0.0
        tissue.step(7.0, inputs)
    assert 0.75 <= tissue.thickness_mm < 0.8


def test_synovitis_episodes_add_cytokine_and_rise_with_bmi():
    from knee_as_software.simulation import Person, Simulation

    def episodes(mass_kg: float, seed: int) -> float:
        person = Person(body_mass_kg=mass_kg, height_m=1.70)
        person.age_years = 50.0
        sim = Simulation(person=person, events=[], overrides={"synovium.episode_hazard_per_year": 0.2}, seed=seed)
        sim.run(60.0)
        return sim.history[-1]["synovium.episodes"], max(row["fluid.cytokine"] for row in sim.history)

    light = sum(episodes(60.0, s)[0] for s in range(15))
    heavy = sum(episodes(110.0, s)[0] for s in range(15))
    assert heavy > light > 0
    assert episodes(110.0, 1)[1] > 0.1
    # Without a random number generator there are no episodes.
    person = Person()
    person.age_years = 50.0
    sim = Simulation(person=person, events=[], overrides={"synovium.episode_hazard_per_year": 0.2})
    sim.run(55.0)
    assert sim.history[-1]["synovium.episodes"] == 0.0


def test_meniscectomy_extrudes_and_raises_stress_over_time():
    from knee_as_software.simulation import Person, Simulation, meniscectomy

    person = Person()
    person.age_years = 40.0
    sim = Simulation(person=person, events=[meniscectomy(40.1, "medial", 0.4)])
    sim.run(40.2)
    early = sim.history[-1]
    sim.run(46.0)
    late = sim.history[-1]
    assert early["meniscus_medial.integrity"] < 0.61
    assert late["meniscus_medial.extrusion_mm"] > early["meniscus_medial.extrusion_mm"] + 1.0
    assert late["meniscus_medial.function"] < early["meniscus_medial.function"]
    assert sim.history[0]["meniscus_medial.extrusion_mm"] == 0.0


def test_everyday_patellofemoral_overload_wears_that_cartilage():
    def pf(factor):
        sim = Simulation(overrides={"mechanics.pf_load_index_factor": factor})
        sim.run(60)
        return sim.history[-1]["cartilage_patellofemoral.thickness_fraction"]

    assert pf(1.0) > 0.98
    assert pf(1.5) < pf(1.0) - 0.03


def test_meniscectomy_raises_patellofemoral_stress_through_the_coupling_assumption():
    def pf_index(coupling):
        sim = Simulation(events=[meniscectomy(40, "medial", 0.8)], overrides={"mechanics.pf_tibiofemoral_coupling": coupling})
        sim.run(41)
        props = {n: t.properties() for n, t in sim.tissues.items()}
        return sim.mechanics.loads(sim.person.as_loads_input(), props)["cartilage_patellofemoral"]["load_index"]

    assert pf_index(1.0) > pf_index(0.0) * 1.2


def test_average_uninjured_patellofemoral_cartilage_keeps_its_matrix():
    # Everyday patellofemoral overload must not push the average person past the tipping point
    # (strain above the collagen threshold, cell death, falling synthesis).
    sim = Simulation()
    sim.run(60)
    row = sim.history[-1]
    assert row["cartilage_patellofemoral.proteoglycan"] > 0.6
    assert row["cartilage_patellofemoral.cells"] > 0.5
