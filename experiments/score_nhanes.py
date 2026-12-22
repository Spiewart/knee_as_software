"""Predict how common knee OA is at age 60 and over, and compare with NHANES III if aggregates exist.

Usage: python experiments/score_nhanes.py [people, default 4000] [--save path.csv]

Rules are in docs/nhanes_plan.md, fixed before the readings were opened. Virtual people are uninjured
at 20, have the registry's default body size, and are examined once at an age drawn evenly from 60 to 90.
"""

from __future__ import annotations

import argparse
import csv
import math
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from knee_as_software.cohort import run_cohort

FOLDER = Path(__file__).resolve().parents[1] / "nhanes"
sys.path.insert(0, str(FOLDER))
from derive_nhanes import band, bmi_level, comparisons  # noqa: E402

OBSERVED = FOLDER / "aggregates" / "prevalence.csv"
AGE_RANGE = (60.0, 90.0)
FRACTION_FEMALE = 0.57
SEEDS = tuple(range(31, 39))


def simulate(task: tuple[int, int]) -> list[dict]:
    seed, people = task
    members = run_cohort(people, None, age_at_event=AGE_RANGE, follow_up_years=(0.0,), fraction_female=FRACTION_FEMALE, seed=seed)
    return [{"band": band(m.covariates["age_at_event"]), "sex": "female" if m.covariates["female"] else "male",
             "bmi": bmi_level(m.covariates["bmi"]), "oa": bool(m.outcomes[0.0]["oa_kl2_tibiofemoral"])} for m in members]


def predict(people: int) -> list[dict]:
    with ProcessPoolExecutor() as pool:
        knees = [k for batch in pool.map(simulate, [(s, people // len(SEEDS)) for s in SEEDS]) for k in batch]
    rows = []
    for kind, label, cells in comparisons():
        total, variance, n = 0.0, 0.0, 0
        for coefficient, levels in cells:
            flags = [k["oa"] for k in knees if all(k[f] == v for f, v in levels.items())]
            share = sum(flags) / len(flags)
            total += coefficient * share
            variance += coefficient**2 * share * (1 - share) / len(flags)
            n += len(flags)
        rows.append({"kind": kind, "label": label, "people": n, "percent": f"{100 * total:.1f}",
                     "simulation_error": f"{100 * math.sqrt(variance):.1f}"})
    return rows


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("people", nargs="?", type=int, default=4000)
    parser.add_argument("--save", type=Path)
    args = parser.parse_args()
    rows = predict(args.people)
    observed = {}
    if OBSERVED.exists():
        with OBSERVED.open() as handle:
            observed = {r["label"]: r for r in csv.DictReader(handle) if r["rule"] == "replaced counts as OA"}
    print(f"{'Percent of knees at grade 2 or higher':46}{'Model (sim. error)':22}NHANES III (95% interval)")
    for r in rows:
        o = observed.get(r["label"])
        seen = f"{o['percent']} ({o['low']} to {o['high']})" if o else ""
        print(f"{r['kind'] + ': ' + r['label']:46}{r['percent'] + ' (' + r['simulation_error'] + ')':22}{seen}")
    if args.save:
        with args.save.open("w", newline="") as handle:
            writer = csv.DictWriter(handle, fieldnames=list(rows[0]))
            writer.writeheader()
            writer.writerows(rows)


if __name__ == "__main__":
    main()
