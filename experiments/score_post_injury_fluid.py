"""Early joint-fluid timing after ACL rupture, against synovial fluid from injured knees.

Usage: python experiments/score_post_injury_fluid.py

Validation only: do not tune to this. Observed values are group fold changes against
reference knees (docs/validation/post_injury_fluid.csv, bruinen2026_acute_sf). Each person
gave one sample, so they show how groups sampled on different days differ, not how one knee
changes. The model has one lumped cytokine and its fragments count net matrix loss only, so
only the shape over time is compared, never the size of the rise.
"""

from __future__ import annotations

import csv
from collections import defaultdict
from pathlib import Path

from knee_as_software.simulation import DAYS_PER_YEAR, Person, Simulation, acl_rupture

OBSERVED = Path(__file__).resolve().parents[1] / "docs" / "validation" / "post_injury_fluid.csv"
INJURY_AGE = 25.0
DT_DAYS = 0.25  # the usual 7 to 14 day step cannot resolve the first days


def observed() -> dict[str, list[tuple[str, float, float]]]:
    """Marker -> [(period, median day, fold change)], in time order."""
    markers = defaultdict(list)
    with OBSERVED.open() as handle:
        for row in csv.DictReader(handle):
            markers[row["marker"]].append((row["period_days"], float(row["median_day"]), float(row["fold_change"])))
    return dict(markers)


def model(days: float = 60.0) -> list[tuple[float, float, float]]:
    """(days since rupture, cytokine, matrix fragments) for one average person, no random events."""
    sim = Simulation(person=Person(age_years=INJURY_AGE - 1.0), events=[acl_rupture(INJURY_AGE)], dt_days=DT_DAYS)
    sim.run(INJURY_AGE + days / DAYS_PER_YEAR)
    injured_at = sim.event_log[0][0]
    rows = [((r["age_years"] - injured_at) * DAYS_PER_YEAR, r["fluid.cytokine"], r["fluid.matrix_fragments"]) for r in sim.history]
    return [row for row in rows if row[0] > 0.0]


def main() -> None:
    markers, rows = observed(), model()
    near = lambda day: min(rows, key=lambda r: abs(r[0] - max(day, DT_DAYS)))  # noqa: E731
    periods = [(period, day) for period, day, _ in markers["IL-6"]]

    def line(label: str, values: list[float], scale: float) -> None:
        print(f"{label:28}" + "".join(f"{100 * v / scale:>8.0f}%" for v in values))

    print(f"{'Days since injury':28}" + "".join(f"{period:>9}" for period, _ in periods))
    print("As % of day 1")
    for name in ("IL-6", "IL-8", "TNF", "MMP-1"):
        values = [fold for _, _, fold in markers[name]]
        line(f"  {name}, observed", values, values[1])
    cytokine = [near(day)[1] for _, day in periods]
    line("  Cytokine, model", cytokine, cytokine[1])
    print("As % of days 3-5")
    for name in ("ARGS-aggrecan", "COMP"):
        values = [fold for _, _, fold in markers[name]]
        line(f"  {name}, observed", values, values[3])
    fragments = [near(day)[2] for _, day in periods]
    line("  Matrix fragments, model", fragments, fragments[3])
    print(f"\nModel fragments peak on day {max(rows, key=lambda r: r[2])[0]:.0f}; observed ARGS-aggrecan is highest at days 3-5.")


if __name__ == "__main__":
    main()
