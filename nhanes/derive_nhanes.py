"""Turn the NHANES III knee readings into the aggregates this repository may hold.

Usage: python nhanes/derive_nhanes.py FOLDER

FOLDER is outside this repository and holds two public files from
https://wwwn.cdc.gov/nchs/nhanes/nhanes3/DataFiles.aspx, under their original names:
  xr.dat    Series 11, No. 11A, knee X-ray readings (phase 2, 1991 to 1994, age 60 and over)
  exam.dat  Series 11, No. 1A, examination file (age, sex, body mass index, survey design)

Rules follow docs/nhanes_plan.md, which was fixed before the readings were opened. Column positions
are from the SAS programs supplied with the files. Standard library only.
"""

from __future__ import annotations

import csv
import math
import sys
from collections import defaultdict
from pathlib import Path

OUTPUT = Path(__file__).resolve().parent / "aggregates"
BANDS = ("60 to 69", "70 to 79", "80 and over")
# Fixed in advance and used for both survey and model, so a summary never depends on who was sampled.
BAND_WEIGHTS = {"60 to 69": 0.50, "70 to 79": 0.35, "80 and over": 0.15}
BMI_LEVELS = ("under 25", "25 to 30", "30 and over")
MINIMUM_KNEES = 10
# Two-sided 95% t values by degrees of freedom (sampling units minus strata); between entries, the larger is used.
T95 = {1: 12.71, 2: 4.30, 3: 3.18, 4: 2.78, 5: 2.57, 7: 2.36, 10: 2.23, 15: 2.13, 20: 2.09, 25: 2.06, 30: 2.04, 60: 2.00}


def band(age: float) -> str:
    return BANDS[0] if age < 70 else BANDS[1] if age < 80 else BANDS[2]


def bmi_level(bmi: float) -> str:
    return BMI_LEVELS[0] if bmi < 25 else BMI_LEVELS[1] if bmi < 30 else BMI_LEVELS[2]


def field(line: str, first: int, last: int) -> str:
    """Columns first to last, counted from 1 as in the SAS programs."""
    return line[first - 1:last].strip()


def read(folder: Path) -> list[dict]:
    """One record per knee with a usable reading, plus replaced knees."""
    films = {}
    with (folder / "xr.dat").open() as handle:
        for line in handle:
            films[int(field(line, 1, 5))] = [(field(line, 6, 6), field(line, 26, 26)), (field(line, 7, 7), field(line, 27, 27))]
    knees = []
    with (folder / "exam.dat").open(encoding="latin-1") as handle:
        for line in handle:
            person = int(field(line, 1, 5))
            if person not in films:
                continue
            age, weight, bmi = int(field(line, 16, 17)), float(field(line, 221, 229) or 0), field(line, 1524, 1527)
            if age < 60 or weight <= 0:
                continue
            for grade, replaced in films[person]:
                if replaced != "1" and grade not in ("0", "1", "2", "3", "4"):
                    continue
                knees.append({
                    "person": person, "band": band(age), "sex": {"1": "male", "2": "female"}[field(line, 15, 15)],
                    "bmi": bmi_level(float(bmi)) if bmi and float(bmi) < 200 else None,  # 8888 is missing
                    "stratum": field(line, 48, 49), "psu": field(line, 47, 47), "weight": weight,
                    "replaced": replaced == "1", "oa": replaced == "1" or grade in ("2", "3", "4"),
                })
    return knees


def estimate(knees: list[dict], design: set[tuple[str, str]], cells: list[tuple[float, dict]]) -> dict:
    """A weighted sum of cell percentages with its design-based 95% interval (Taylor linearisation).

    cells: (coefficient, {field: level}). One cell with coefficient 1 is a plain percentage.
    """
    total, used, scores = 0.0, set(), defaultdict(float)
    for coefficient, levels in cells:
        inside = [(i, k) for i, k in enumerate(knees) if all(k[f] == v for f, v in levels.items())]
        weight = sum(k["weight"] for _, k in inside)
        share = sum(k["weight"] * k["oa"] for _, k in inside) / weight
        total += coefficient * share
        for i, k in inside:
            used.add(i)
            scores[(k["stratum"], k["psu"])] += coefficient * k["weight"] * (k["oa"] - share) / weight
    variance, degrees = 0.0, 0
    for stratum in {s for s, _ in design}:
        values = [scores[(stratum, psu)] for s, psu in design if s == stratum]
        if len(values) < 2:
            raise ValueError(f"stratum {stratum} has one sampling unit")
        mean = sum(values) / len(values)
        variance += len(values) / (len(values) - 1) * sum((v - mean) ** 2 for v in values)
        degrees += len(values) - 1
    margin = T95[max(d for d in T95 if d <= degrees)] * math.sqrt(variance)
    return {"n": len(used), "percent": 100 * total, "low": 100 * (total - margin), "high": 100 * (total + margin)}


def comparisons() -> list[tuple[str, str, list[tuple[float, dict]]]]:
    """Every reported quantity as a weighted sum of cells. score_nhanes.py uses the same list."""
    def standard(levels: dict, sign: float = 1.0) -> list[tuple[float, dict]]:
        return [(sign * w, {"band": b, **levels}) for b, w in BAND_WEIGHTS.items()]

    rows = [("prevalence", "age standardised", standard({}))]
    rows += [("prevalence", f"age {b}", [(1.0, {"band": b})]) for b in BANDS]
    rows += [("prevalence", f"{s}, age standardised", standard({"sex": s})) for s in ("female", "male")]
    rows += [("prevalence", f"BMI {level}, age standardised", standard({"bmi": level})) for level in BMI_LEVELS]
    rows += [("prevalence", f"{s}, age {b}", [(1.0, {"sex": s, "band": b})]) for s in ("female", "male") for b in BANDS]
    rows += [
        ("difference", "age 80 and over minus 60 to 69", [(1.0, {"band": BANDS[2]}), (-1.0, {"band": BANDS[0]})]),
        ("difference", "women minus men", standard({"sex": "female"}) + standard({"sex": "male"}, -1.0)),
        ("difference", "BMI 30 and over minus under 25", standard({"bmi": BMI_LEVELS[2]}) + standard({"bmi": BMI_LEVELS[0]}, -1.0)),
    ]
    return rows


def smallest_cell(knees: list[dict], cells: list[tuple[float, dict]]) -> int:
    return min(sum(all(k[f] == v for f, v in levels.items()) for k in knees) for _, levels in cells)


def summarise(knees: list[dict]) -> list[dict]:
    """Both rules. Age within sex is given for the first only: the difference would show under 10 replaced knees."""
    design = {(k["stratum"], k["psu"]) for k in knees}
    rows = []
    for rule, kept in (("replaced counts as OA", knees), ("replaced left out", [k for k in knees if not k["replaced"]])):
        for kind, label, cells in comparisons():
            if smallest_cell(kept, cells) < MINIMUM_KNEES:
                continue
            if rule == "replaced left out" and len(cells) == 1 and len(cells[0][1]) == 2:
                continue
            e = estimate(kept, design, cells)
            rows.append({"rule": rule, "kind": kind, "label": label, "knees": e["n"],
                         **{name: f"{e[name]:.1f}" for name in ("percent", "low", "high")}})
    return rows


def main() -> None:
    rows = summarise(read(Path(sys.argv[1])))
    OUTPUT.mkdir(exist_ok=True)
    with (OUTPUT / "prevalence.csv").open("w", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)


if __name__ == "__main__":
    main()
