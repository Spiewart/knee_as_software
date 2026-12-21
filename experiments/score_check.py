"""Predict radiographic knee OA in the CHECK cohort, and compare once CHECK aggregates exist.

Usage: python experiments/score_check.py [n, default 3000] [--save path.csv]

The predictions and the comparison were fixed before any CHECK data were opened; see
docs/check_plan.md. Virtual people have the published age, sex, and body mass index of CHECK
(wesseling2009_check) and are simulated uninjured from age 20. CHECK excluded people with
ligament or meniscus damage at entry, so virtual knees with a torn meniscus at entry are
also reported separately.
"""

from __future__ import annotations

import argparse
import csv
from collections import defaultdict
from pathlib import Path

from knee_as_software.cohort import run_cohort
from knee_as_software.registry import load_registry

OBSERVED = Path(__file__).resolve().parents[1] / "check" / "aggregates" / "incident_roa.csv"
YEARS = (2.0, 5.0, 8.0, 10.0)
FACTORS = ("all", "baseline_grade", "sex", "bmi", "intact_meniscus")

# Published baseline: median age 56 (quartiles 52 to 60, range 45 to 65), 79% women, BMI 26 (23 to 28).
AGE_RANGE = (45.0, 65.0)
FRACTION_FEMALE = 0.79
BMI_MEAN, BMI_SD = 26.0, 3.7  # SD from the quartiles: (28 - 23) / 1.35


def check_population() -> dict[str, float]:
    """Body mass that gives the published BMI at the registry's height for each sex."""
    registry = load_registry()
    overrides = {}
    for sex in ("female", "male"):
        height = registry[f"population.height_{sex}_m"]["default"]
        overrides[f"population.body_mass_{sex}_kg"] = BMI_MEAN * height**2
        overrides[f"population.body_mass_{sex}_sd_kg"] = BMI_SD * height**2
    return overrides


def strata(member) -> dict[str, str]:
    start, bmi = member.outcomes[0.0], member.covariates["bmi"]
    intact = min(start["meniscus_medial.function"], start["meniscus_lateral.function"]) > 0.95
    return {
        "all": "all",
        "baseline_grade": str(int(start["kl_tibiofemoral"])),
        "sex": "female" if member.covariates["female"] else "male",
        "bmi": "under 25" if bmi < 25 else "25 to 30" if bmi < 30 else "30 and over",
        "intact_meniscus": "yes" if intact else "no",
    }


def predict(n: int) -> tuple[list[dict], dict[int, float]]:
    members = run_cohort(n, None, age_at_event=AGE_RANGE, follow_up_years=(0.0, *YEARS),
                         fraction_female=FRACTION_FEMALE, variant=check_population(), seed=17)
    grades = [int(m.outcomes[0.0]["kl_tibiofemoral"]) for m in members]
    baseline = {g: 100.0 * grades.count(g) / n for g in range(5)}
    cells = defaultdict(list)
    for m in members:
        if m.outcomes[0.0]["kl_tibiofemoral"] > 1:
            continue
        for factor, level in strata(m).items():
            for year in YEARS:
                cells[(year, factor, level)].append(m.outcomes[year]["kl_tibiofemoral"] >= 2)
    rows = [{"year": int(y), "factor": f, "level": level, "n": len(flags), "events": sum(flags),
             "percent": round(100.0 * sum(flags) / len(flags), 1)}
            for (y, f, level), flags in sorted(cells.items(), key=lambda c: (c[0][0], FACTORS.index(c[0][1]), c[0][2]))]
    return rows, baseline


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("n", nargs="?", type=int, default=3000)
    parser.add_argument("--save", type=Path)
    args = parser.parse_args()
    rows, baseline = predict(args.n)
    print("Baseline grade, percent (published CHECK values are 68, 25, 6, 1, 0):")
    print("  model " + ", ".join(f"{baseline[g]:.0f}" for g in range(5)))
    observed = {}
    if OBSERVED.exists():
        with OBSERVED.open() as handle:
            observed = {(r["year"], r["factor"], r["level"]): r["percent"] for r in csv.DictReader(handle)}
    print(f"\nKnees at grade 0 or 1 reaching grade 2 or higher\n{'Stratum':32}{'Year':>6}{'Model':>16}{'CHECK':>10}")
    for r in rows:
        seen = observed.get((str(r["year"]), r["factor"], r["level"]), "")
        print(f"{r['factor'] + ': ' + r['level']:32}{r['year']:>6}{str(r['percent']) + '% (' + str(r['n']) + ')':>16}{seen:>10}")
    if args.save:
        args.save.parent.mkdir(parents=True, exist_ok=True)
        with args.save.open("w", newline="") as handle:
            writer = csv.DictWriter(handle, fieldnames=list(rows[0]))
            writer.writeheader()
            writer.writerows(rows)


if __name__ == "__main__":
    main()
