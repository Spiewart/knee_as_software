"""Turn the CHECK participant files into the aggregates this repository may hold.

Usage: python check/derive_check.py FOLDER

FOLDER is outside this repository and holds two files downloaded from
https://doi.org/10.17026/dans-xu3-gcat (version 4.1), saved under these names:
  grades.tab  CHECK_Radiographic_Scoring_OA_T0T2T5T8T10_DANS_ENG_20170726.tab
  t0.tab      CHECK_T0_DANS_ENG_20161128.tab

Rules follow docs/check_plan.md, which was fixed before the files were opened. Standard library only.
Codes: T0_SEXE 1 male, 2 female. Grade 5 is not explained in the variable guide. It is taken to mean a
replaced knee: every feature of the knee is also coded 5, and no knee leaves that code later.
"""

from __future__ import annotations

import csv
import random
import sys
from collections import Counter, defaultdict
from pathlib import Path

OUTPUT = Path(__file__).resolve().parent / "aggregates"
YEARS = (2, 5, 8, 10)
FACTORS = ("all", "baseline_grade", "sex", "bmi")
MINIMUM_KNEES = 10
RESAMPLES = 1000


def number(text: str) -> float | None:
    return float(text) if text.strip() else None


def read(folder: Path) -> list[dict]:
    """One record per knee."""
    def rows(name: str) -> list[dict]:
        with (folder / name).open() as handle:
            return list(csv.DictReader(handle, delimiter="\t"))

    people = {r["nsin"]: r for r in rows("t0.tab")}
    knees = []
    for r in rows("grades.tab"):
        person = people[r["nsin"]]
        for side in ("li", "re"):
            knees.append({
                "person": r["nsin"],
                "sex": {1.0: "male", 2.0: "female"}[number(person["T0_SEXE"])],
                "bmi": number(person["T0_BMI"]),
                "grade": {y: number(r[f"RontgT10_T{y}_K_KL_{side}_def"]) for y in (0, *YEARS)},
            })
    return knees


def strata(knee: dict) -> dict[str, str]:
    levels = {"all": "all", "baseline_grade": str(int(knee["grade"][0])), "sex": knee["sex"]}
    if knee["bmi"] is not None:
        levels["bmi"] = "under 25" if knee["bmi"] < 25 else "25 to 30" if knee["bmi"] < 30 else "30 and over"
    return levels


def interval(flags: list[tuple[str, bool]], rng: random.Random) -> tuple[float, float]:
    """95% interval from resampling people, since two knees of one person are not independent."""
    people = defaultdict(list)
    for person, flag in flags:
        people[person].append(flag)
    groups = [(sum(f), len(f)) for f in people.values()]
    shares = []
    for _ in range(RESAMPLES):
        drawn = rng.choices(groups, k=len(groups))
        shares.append(100.0 * sum(e for e, _ in drawn) / sum(n for _, n in drawn))
    shares.sort()
    return shares[int(0.025 * RESAMPLES)], shares[int(0.975 * RESAMPLES) - 1]


def write(name: str, rows: list[dict]) -> None:
    OUTPUT.mkdir(exist_ok=True)
    with (OUTPUT / name).open("w", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)


def main() -> None:
    knees = read(Path(sys.argv[1]))
    rng = random.Random(3)

    cells = defaultdict(list)
    for knee in knees:
        if knee["grade"][0] not in (0.0, 1.0):
            continue
        for year in YEARS:
            if knee["grade"][year] is not None:
                for factor, level in strata(knee).items():
                    cells[(year, factor, level)].append((knee["person"], knee["grade"][year] >= 2))
    rows = []
    for (year, factor, level), flags in sorted(cells.items(), key=lambda c: (c[0][0], FACTORS.index(c[0][1]), c[0][2])):
        if len(flags) < MINIMUM_KNEES:
            continue
        events, (low, high) = sum(f for _, f in flags), interval(flags, rng)
        rows.append({"year": year, "factor": factor, "level": level, "n": len(flags), "events": events,
                     "percent": f"{100 * events / len(flags):.1f}", "low": f"{low:.1f}", "high": f"{high:.1f}"})
    write("incident_roa.csv", rows)

    counts = Counter((y, knee["grade"][y]) for knee in knees for y in (0, *YEARS) if knee["grade"][y] is not None)
    total = {y: sum(n for (year, _), n in counts.items() if year == y) for y in (0, *YEARS)}
    names = {0.0: "0", 1.0: "1", 2.0: "2", 3.0: "3 or 4", 4.0: "3 or 4", 5.0: "replaced"}
    grouped = Counter()
    for (year, grade), n in counts.items():
        grouped[(year, names[grade])] += n
    # Percents would give away the visit's total, and so any suppressed count.
    hidden = {y for (y, _), n in grouped.items() if n < MINIMUM_KNEES}
    write("kl_by_visit.csv", [
        {"year": y, "grade": g, "n": n if n >= MINIMUM_KNEES else "under 10",
         "percent": f"{100 * n / total[y]:.1f}" if y not in hidden else ""}
        for (y, g), n in sorted(grouped.items())])

    steps = Counter()
    for knee in knees:
        seen = [knee["grade"][y] for y in (0, *YEARS)]
        for a, b in zip(seen, seen[1:]):
            if a is not None and b is not None:
                steps["higher" if b > a else "lower" if b < a else "same"] += 1
    write("grade_steps.csv", [{"change_between_visits": k, "knee_intervals": steps[k]} for k in ("higher", "same", "lower")])


if __name__ == "__main__":
    main()
