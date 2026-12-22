"""Aggregate CHECK's software-measured joint space and osteophyte area.

Usage: python check/derive_check_jsw.py FOLDER     (needs pandas)

FOLDER is outside this repository and holds grades.tab and t0.tab (see derive_check.py), plus two
files from https://doi.org/10.17026/dans-xex-hzww (version 4):
  t2.dta  CHECK_T2_DANS_ENG_20151209.DTA
  t5.dta  CHECK_T5_DANS_ENG_20151209.DTA

Rules follow docs/check_plan.md, "Second comparison". -99 and -88 are missing codes. Values just below 0 (at least -0.12) are kept.
"""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pandas as pd

OUTPUT = Path(__file__).resolve().parent / "aggregates"
RESAMPLES = 2000
SPACES = {"medial": "MeanMedJSWmm", "lateral": "MeanLatJSWmm", "minimum": "MinJSWmm"}
OSTEOPHYTES = [f"Osteophyte{bone}{side}mm" for bone in ("Femur", "Tibia") for side in ("Lat", "Med")]


def read(folder: Path) -> pd.DataFrame:
    """One row per knee: grade and measurements at entry and years 2 and 5."""
    grades = pd.read_csv(folder / "grades.tab", sep="\t").set_index("nsin")
    visits = {0: pd.read_csv(folder / "t0.tab", sep="\t").set_index("nsin")}
    for year in (2, 5):
        visits[year] = pd.read_stata(folder / f"t{year}.dta", convert_categoricals=False)
        visits[year].index = pd.to_numeric(visits[year].pop("nsin")).astype(int)
    if any(set(table.index) != set(grades.index) for table in visits.values()):
        raise ValueError("the files do not describe the same people")
    knees = []
    for letter, side in (("L", "li"), ("R", "re")):
        knee = pd.DataFrame(index=grades.index)
        for year, table in visits.items():
            def column(name: str) -> pd.Series:
                values = table[f"T{year}_t{year}K{letter}{name}"].reindex(grades.index)
                return values.where(values > -1)
            knee[f"grade{year}"] = grades[f"RontgT10_T{year}_K_KL_{side}_def"]
            for label, name in SPACES.items():
                knee[f"{label}{year}"] = column(name)
            knee[f"osteophyte{year}"] = sum(column(name) for name in OSTEOPHYTES)  # missing if any site is
        knees.append(knee.reset_index(names="person"))
    return pd.concat(knees, ignore_index=True)


def resample(frame: pd.DataFrame, statistic, rng: np.random.Generator) -> tuple[float, float]:
    """95% interval from resampling people."""
    rows = list(frame.groupby("person").indices.values())
    draws = []
    for _ in range(RESAMPLES):
        chosen = np.concatenate([rows[i] for i in rng.integers(len(rows), size=len(rows))])
        draws.append(statistic(frame.iloc[chosen]))
    return tuple(np.nanpercentile(draws, [2.5, 97.5]))


def main() -> None:
    knees = read(Path(sys.argv[1]))
    knees = knees[knees.grade0.isin([0, 1])]
    rng = np.random.default_rng(3)

    rows = []
    for year in (2, 5):
        for space in SPACES:
            for grade in (0, 1):
                d = knees[knees.grade0 == grade]
                d = pd.DataFrame({"person": d.person, "start": d[f"{space}0"], "change": d[f"{space}{year}"] - d[f"{space}0"]}).dropna().reset_index(drop=True)
                low, high = resample(d, lambda f: f.change.mean(), rng)
                rows.append({"year": year, "compartment": space, "baseline_grade": grade, "n": len(d),
                             "mean_at_entry_mm": f"{d.start.mean():.2f}", "mean_change_mm": f"{d.change.mean():.3f}",
                             "low": f"{low:.3f}", "high": f"{high:.3f}", "sd_mm": f"{d.change.std():.3f}"})
    pd.DataFrame(rows).to_csv(OUTPUT / "joint_space_change.csv", index=False)

    rows = []
    for measure in ("osteophyte", "medial", "minimum"):
        for grade in (0, 1):
            d = knees[(knees.grade0 == grade) & knees.grade5.between(0, 4)]
            d = pd.DataFrame({"person": d.person, "new": d.grade5 >= 2, "start": d[f"{measure}0"],
                              "change": d[f"{measure}5"] - d[f"{measure}0"]}).dropna().reset_index(drop=True)

            def gap(f):
                return f.change[f.new].mean() - f.change[~f.new].mean()
            low, high = resample(d, gap, rng)
            rows.append({"measure": measure, "unit": "mm2" if measure == "osteophyte" else "mm", "baseline_grade": grade,
                         "n_reaching_grade_2": int(d.new.sum()), "n_not": int((~d.new).sum()),
                         "entry_reaching": f"{d.start[d.new].mean():.2f}", "entry_not": f"{d.start[~d.new].mean():.2f}",
                         "change_reaching": f"{d.change[d.new].mean():.2f}", "change_not": f"{d.change[~d.new].mean():.2f}",
                         "difference": f"{gap(d):.2f}", "low": f"{low:.2f}", "high": f"{high:.2f}"})
    pd.DataFrame(rows).to_csv(OUTPUT / "measured_change_by_new_grade2.csv", index=False)


if __name__ == "__main__":
    main()
