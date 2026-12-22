import csv
from collections import defaultdict
from pathlib import Path

INCIDENT = Path(__file__).resolve().parents[1] / "oai" / "aggregates" / "incident_roa.csv"
MIN_KNEES, MIN_EVENTS = 20, 5  # cells.min_n and cells.min_events in assumptions.resolved.json


def test_incident_table_hides_no_small_group():
    """No row is small, and neither is what is left when a factor's rows are taken from the total."""
    total, factors = {}, defaultdict(list)
    for r in csv.DictReader(INCIDENT.open()):
        cell = int(r["n"]), int(r["events"])
        assert cell[0] >= MIN_KNEES and cell[1] >= MIN_EVENTS, r
        if r["factor"] == "all":
            total[r["month"]] = cell
        else:
            factors[r["month"], r["factor"]].append(cell)
    assert total and factors
    for (month, factor), cells in factors.items():
        n, events = (whole - sum(part) for whole, part in zip(total[month], zip(*cells)))
        assert (n, events) == (0, 0) or (n >= MIN_KNEES and events >= MIN_EVENTS), (month, factor, n, events)


def test_overlapping_surgery_rows_are_left_out():
    """Meniscectomy is part of surgery history, so the two together show the few other operations."""
    factors = {r["factor"] for r in csv.DictReader(INCIDENT.open())}
    assert not {"surgery_history", "meniscectomy_history"} <= factors
