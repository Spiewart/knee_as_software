"""Predict joint space change in the CHECK cohort, and compare with CHECK aggregates if present.

Usage: python experiments/score_check_jsw.py [--save path.csv]

Rules are in docs/check_plan.md, "Second comparison". Virtual people are built as in score_check.py.
Model joint space in a compartment, in mm, is cartilage thickness times the same meniscus factor
the grading uses (observe.meniscus_joint_space_share). No measurement noise is added.
"""

from __future__ import annotations

import argparse
import csv
import statistics
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from knee_as_software.cohort import run_cohort
from knee_as_software.observe import narrowing
from knee_as_software.registry import load_registry
from score_check import AGE_RANGE, FRACTION_FEMALE, check_population

OBSERVED = Path(__file__).resolve().parents[1] / "check" / "aggregates" / "joint_space_change.csv"
YEARS = (2, 5)
COMPARTMENTS = ("medial", "lateral")
SEEDS, PEOPLE_PER_SEED = (21, 22, 23, 24), 750


def joint_space(row: dict, params: dict, compartment: str) -> float:
    full = row[f"cartilage_{compartment}.thickness_mm"] / row[f"cartilage_{compartment}.thickness_fraction"]
    return full * (1.0 - narrowing(row, params, compartment))


def changes(seed: int) -> list[tuple[int, int, str, float]]:
    params = {name: entry["default"] for name, entry in load_registry().items()}
    members = run_cohort(PEOPLE_PER_SEED, None, age_at_event=AGE_RANGE, follow_up_years=(0.0, *map(float, YEARS)),
                         fraction_female=FRACTION_FEMALE, variant=check_population(), seed=seed)
    return [(int(m.outcomes[0.0]["kl_tibiofemoral"]), year, c,
             joint_space(m.outcomes[float(year)], params, c) - joint_space(m.outcomes[0.0], params, c))
            for m in members for year in YEARS for c in COMPARTMENTS]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--save", type=Path)
    args = parser.parse_args()
    cells = defaultdict(list)
    with ProcessPoolExecutor(len(SEEDS)) as pool:
        for batch in pool.map(changes, SEEDS):
            for grade, year, compartment, change in batch:
                if grade <= 1:
                    cells[(year, compartment, grade)].append(change)
    rows = [{"year": y, "compartment": c, "baseline_grade": g, "n": len(v),
             "mean_change_mm": f"{statistics.mean(v):.3f}", "sd_mm": f"{statistics.stdev(v):.3f}"}
            for (y, c, g), v in sorted(cells.items())]
    observed = {}
    if OBSERVED.exists():
        with OBSERVED.open() as handle:
            observed = {(r["year"], r["compartment"], r["baseline_grade"]): r for r in csv.DictReader(handle)}
    print(f"{'Year':<6}{'Compartment':<13}{'Grade':<7}{'Model mean (SD)':<22}CHECK mean (95% interval)")
    for r in rows:
        o = observed.get((str(r["year"]), r["compartment"], str(r["baseline_grade"])))
        seen = f"{o['mean_change_mm']} ({o['low']} to {o['high']})" if o else ""
        print(f"{r['year']:<6}{r['compartment']:<13}{r['baseline_grade']:<7}{r['mean_change_mm'] + ' (' + r['sd_mm'] + ')':<22}{seen}")
    if args.save:
        with args.save.open("w", newline="") as handle:
            writer = csv.DictWriter(handle, fieldnames=list(rows[0]))
            writer.writeheader()
            writer.writerows(rows)


if __name__ == "__main__":
    main()
