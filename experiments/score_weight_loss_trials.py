"""Virtual versions of two weight-loss trials: PROOF and IDEA.

Usage: python experiments/score_weight_loss_trials.py proof|idea [n enrolled] [seed] [parameter=value ...]

Each enrolled person is run from age 20 to trial entry, then copied into every arm, so arms differ
only in body mass. The loss is linear over the first LOSS_YEARS and then held.

PROOF: women aged 50 to 60, body mass index 27 or over, grade 0 or 1 (half each; the model's
grades are weighted to match). IDEA: age 66 (SD 6), body mass index 27 to 41, grade 2 or 3.
Published results are in docs/literature/2026-12-22_weight_loss_osteophytes.md.

"built for" sets what the joint tissue is adapted to after the loss:
  new mass   the model as written: the adapted mass is recomputed from current mass every step, so
             part of the benefit (mechanics.body_mass_adaptation) is cancelled at once.
  old mass   the adapted mass stays at its value before the loss.

Needs the model on PR #3 (extrusion and osteophyte resorption).
"""

from __future__ import annotations

import copy
import math
import os
import random
import sys
from multiprocessing import Pool

from knee_as_software.cohort import sample_parameters, sample_person
from knee_as_software.mechanics.force_balance import ForceBalanceMechanics
from knee_as_software.observe import radiograph
from knee_as_software.registry import load_registry
from knee_as_software.simulation import Simulation

TRIALS = {
    "proof": dict(female=1.0, age=(50.0, 60.0), bmi=(32.3, 4.2, 27.0, 60.0), grades=(0, 1), years=(2.5, 6.6)),
    "idea": dict(female=0.72, age=None, bmi=(33.6, 3.7, 27.0, 41.0), grades=(2, 3), years=(1.5,)),
}
LOSSES = (0.0, 0.02, 0.10, 0.20)
LOSS_YEARS = 0.5
OSTEOPHYTE_CUTS = (0.1, 0.25, 0.625)  # doubtful, definite, halfway from definite to 1
EXTRUSION_CUTS_MM = (2.0, 3.0, 5.0)


class BuiltForOldMass(ForceBalanceMechanics):
    """Tissue stays adapted to the body mass the person had at trial entry."""

    def __init__(self, params: dict[str, float], old_mass_kg: float):
        super().__init__(params)
        self.old_mass_kg = old_mass_kg

    def habitual_person(self, person: dict[str, float]) -> dict[str, float]:
        return super().habitual_person(dict(person, body_mass_kg=self.old_mass_kg))


def steps_up(before: float, after: float, cuts: tuple[float, ...]) -> int:
    return sum(after >= c for c in cuts) - sum(before >= c for c in cuts)


def compare(start: dict[str, float], end: dict[str, float], params: dict[str, float]) -> dict[str, float]:
    a, b = radiograph(start, params), radiograph(end, params)
    change = {c: steps_up(start[f"bone_{c}.osteophyte"], end[f"bone_{c}.osteophyte"], OSTEOPHYTE_CUTS)
              for c in ("medial", "lateral", "patellofemoral")}
    return {
        "osteophyte up, tibiofemoral %": 100.0 * (max(change["medial"], change["lateral"]) > 0),
        "osteophyte up, patellofemoral %": 100.0 * (change["patellofemoral"] > 0),
        "osteophyte down, any %": 100.0 * (min(change.values()) < 0),
        "extrusion up, either side %": 100.0 * any(
            steps_up(start[f"meniscus_{s}.extrusion_mm"], end[f"meniscus_{s}.extrusion_mm"], EXTRUSION_CUTS_MM) > 0
            for s in ("medial", "lateral")),
        "new grade 2+ %": 100.0 * (a["kl_tibiofemoral"] < 2 <= b["kl_tibiofemoral"]),
        "medial cartilage, um": 1000.0 * (end["cartilage_medial.thickness_mm"] - start["cartilage_medial.thickness_mm"]),
        "joint space, % of healthy": 100.0 * (a["narrowing_tibiofemoral"] - b["narrowing_tibiofemoral"]),
    }


def one_person(job: tuple[str, int, dict[str, float]]):
    """None if not eligible, else (grade at entry, {(built_for, loss, years): measures})."""
    trial_name, seed, variant = job
    trial = TRIALS[trial_name]
    rng = random.Random(seed)
    registry = load_registry()
    defaults = {name: entry["default"] for name, entry in registry.items()} | variant
    person = sample_person(rng, defaults, 20.0, trial["female"])
    mean, sd, low, high = trial["bmi"]
    bmi = rng.gauss(mean, sd)
    while not low <= bmi <= high:
        bmi = rng.gauss(mean, sd)
    person.body_mass_kg = bmi * person.height_m**2
    entry_age = rng.uniform(*trial["age"]) if trial["age"] else max(55.0, rng.gauss(66.0, 6.0))
    overrides = sample_parameters(rng, registry, 0.15, variant)
    sigma = math.sqrt(math.log(1.0 + defaults["population.osteophyte_propensity_cv"] ** 2))
    overrides["bone.osteophyte_propensity"] = rng.lognormvariate(-sigma**2 / 2.0, sigma)
    sim = Simulation(person=person, overrides=overrides, dt_days=14.0, seed=rng.randrange(2**31))
    sim.run(entry_age)
    start = sim.history[-1]
    grade = radiograph(start, sim.params)["kl_tibiofemoral"]
    if grade not in trial["grades"]:
        return None
    sim.history = [start]
    old_mass = person.body_mass_kg
    results = {}
    for built_for in ("new mass", "old mass"):
        for loss in LOSSES:
            arm = copy.deepcopy(sim)
            if built_for == "old mass":
                arm.mechanics = BuiltForOldMass(arm.mechanics.p, old_mass)
            for years in trial["years"]:
                while arm.person.age_years < entry_age + years:
                    elapsed = arm.person.age_years - entry_age
                    arm.person.body_mass_kg = old_mass * (1.0 - loss * min(1.0, elapsed / LOSS_YEARS))
                    arm.step()
                results[built_for, loss, years] = compare(start, arm.history[-1], arm.params)
    return grade, results


def weighted(values: list[float], weights: list[float]) -> tuple[float, float]:
    total = sum(weights)
    mean = sum(v * w for v, w in zip(values, weights)) / total
    return mean, math.sqrt(sum((w * (v - mean)) ** 2 for v, w in zip(values, weights))) / total


def main() -> None:
    trial_name = sys.argv[1]
    target = int(sys.argv[2]) if len(sys.argv) > 2 else 400
    seed = int(sys.argv[3]) if len(sys.argv) > 3 else 1
    variant = {name: float(value) for name, value in (a.split("=") for a in sys.argv[4:])}
    unknown = variant.keys() - load_registry().keys()
    if unknown:
        sys.exit(f"Not in the registry: {sorted(unknown)}")
    trial, enrolled, screened = TRIALS[trial_name], [], 0
    with Pool(int(os.environ.get("WORKERS", os.cpu_count() or 1))) as pool:
        jobs = ((trial_name, seed * 1_000_000 + i, variant) for i in range(100 * target))
        for result in pool.imap(one_person, jobs, chunksize=4):
            screened += 1
            if result:
                enrolled.append(result)
            if len(enrolled) == target:
                break
        pool.terminate()
    if not enrolled:
        sys.exit("Nobody was eligible")
    counts = {g: sum(e[0] == g for e in enrolled) for g in trial["grades"]}
    print(f"{trial_name}, {variant or 'defaults'}, seed {seed}: screened {screened}, enrolled {len(enrolled)}, grades {counts}")
    # PROOF enrolled about half grade 0 and half grade 1. IDEA is left as it falls.
    weights = [0.5 / counts[g] if trial_name == "proof" else 1.0 for g, _ in enrolled]
    for years in trial["years"]:
        for measure in enrolled[0][1]["new mass", 0.0, years]:
            if trial_name == "idea" and measure == "new grade 2+ %":
                continue
            for built_for in ("new mass", "old mass"):
                cells = []
                for loss in LOSSES:
                    values = [r[built_for, loss, years][measure] for _, r in enrolled]
                    mean, _ = weighted(values, weights)
                    if loss == 0.0:
                        base = values
                        cells.append(f"{mean:8.2f}")
                    else:
                        _, se = weighted([v - b for v, b in zip(values, base)], weights)
                        cells.append(f"{mean:8.2f} (se diff {se:.2f})")
                print(f"{years:4} y  {measure:34} {built_for}: " + "  ".join(cells))
    print("columns: weight loss " + ", ".join(f"{loss:.0%}" for loss in LOSSES))


if __name__ == "__main__":
    main()
