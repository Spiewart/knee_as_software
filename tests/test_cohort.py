"""Checks for the observation layer and cohort runner."""

import random

from knee_as_software.cohort import percent, rank_correlation, run_cohort, sample_parameters, sensitivity
from knee_as_software.observe import grade, radiograph
from knee_as_software.registry import load_registry
from knee_as_software.simulation import Simulation, meniscectomy


def total_medial(rng, age):
    return [meniscectomy(age, "medial", 1.0)]


def test_grade_needs_osteophytes_and_rises_with_narrowing():
    sim = Simulation()
    sim.run(21)
    row = dict(sim.history[-1])
    assert grade(row, sim.params, "medial") == 0
    row["bone_medial.osteophyte"] = 0.5
    assert grade(row, sim.params, "medial") == 2
    row["cartilage_medial.thickness_fraction"] = 0.5
    assert grade(row, sim.params, "medial") == 3
    row["cartilage_medial.thickness_fraction"] = 0.1
    assert grade(row, sim.params, "medial") == 4
    assert radiograph(row, sim.params)["oa_kl2_tibiofemoral"]


def test_person_mode_is_centred_and_leaves_switches_off():
    registry = load_registry()
    rng = random.Random(1)
    draws = [sample_parameters(rng, registry, 0.15, {}) for _ in range(300)]
    assert all(d["synovium.injury_cytokine_level"] == 0.0 for d in draws)
    mean = sum(d["meniscus.instability_damage_rate_medial"] for d in draws) / len(draws)
    assert abs(mean / registry["meniscus.instability_damage_rate_medial"]["default"] - 1.0) < 0.1
    assert all(registry[k]["low"] <= v <= registry[k]["high"] for d in draws for k, v in d.items())


def test_cohort_is_reproducible_and_injury_raises_risk():
    kwargs = dict(age_at_event=30, follow_up_years=(20.0,), seed=3)
    injured = run_cohort(30, total_medial, **kwargs)
    again = run_cohort(30, total_medial, **kwargs)
    healthy = run_cohort(30, None, **kwargs)
    measure = "oa_kl2_tibiofemoral"
    assert percent(injured, 20.0, measure) == percent(again, 20.0, measure)
    assert percent(injured, 20.0, measure) > percent(healthy, 20.0, measure)


def test_rank_correlation_and_sensitivity_ordering():
    assert rank_correlation([1, 2, 3, 4], [10, 20, 30, 40]) == 1.0
    assert rank_correlation([1, 2, 3, 4], [4, 3, 2, 1]) == -1.0
    assert rank_correlation([1, 1, 1], [1, 2, 3]) == 0.0
    members = run_cohort(40, total_medial, age_at_event=30, follow_up_years=(10.0,), spread=1.0, mode="uncertainty", seed=2)
    scores = sensitivity(members, 10.0, "narrowing_tibiofemoral")
    assert abs(scores[0][1]) >= abs(scores[-1][1])
