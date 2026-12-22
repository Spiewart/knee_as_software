"""The run format the viewer depends on (docs/viewer.md)."""

import json
import re
from pathlib import Path

import pytest
import yaml

from knee_as_software.export import EVENTS, FORMAT, run
from knee_as_software.registry import load_registry
from knee_as_software.simulation import Simulation, acl_rupture

VIEWER = Path(__file__).resolve().parents[1] / "viewer"
PRESETS = yaml.safe_load((VIEWER / "presets.yaml").read_text())
COMPARTMENTS = ("medial", "lateral", "patellofemoral")


def test_run_matches_the_simulation_it_wraps():
    result = run({"events": [{"type": "acl_rupture", "age": 25}], "until_age": 40, "record_every": 1})
    sim = Simulation(events=[acl_rupture(25)], dt_days=14.0)
    sim.run(40)
    assert result["format"] == FORMAT
    assert len(result["ages"]) == len(sim.history)
    for key, value in sim.history[-1].items():
        if key != "age_years":
            assert result["series"][key][-1] == pytest.approx(value, rel=1e-4), key
    assert result["events"] == [{"age": pytest.approx(25, abs=0.05), "label": "ACL rupture"}]


def test_series_line_up_and_survive_json():
    result = run({"until_age": 25})
    assert json.loads(json.dumps(result, allow_nan=False)) == result
    assert {len(values) for values in result["series"].values()} == {len(result["ages"])}


def test_every_event_type_runs():
    details = {"meniscectomy": {"side": "lateral", "fraction": 0.5}, "synovitis": {"level": 0.2}, "body_mass": {"value": 90}, "steps": {"value": 500}}
    for kind in EVENTS:
        result = run({"events": [{"type": kind, "age": 21, **details.get(kind, {})}], "until_age": 22})
        assert len(result["events"]) == 1, kind


def test_mistakes_are_reported():
    with pytest.raises(ValueError):
        run({"events": [{"type": "nonsense", "age": 30}]})
    with pytest.raises(ValueError):
        run({"person": {"shoe_size": 9}})
    with pytest.raises(KeyError):
        run({"overrides": {"cartilage.nonsense": 1.0}})


@pytest.mark.parametrize("preset", PRESETS, ids=lambda p: p["name"])
def test_presets_run(preset):
    assert run({**preset["config"], "until_age": 45})["ages"][-1] >= 45


def test_everything_the_page_reads_is_in_a_run():
    """Renaming a model output should fail here, not as a blank chart in the browser."""
    series = set(run({"until_age": 21})["series"])
    page = "".join(path.read_text() for path in (VIEWER / "static").glob("*.js"))
    modules = "cartilage|bone|meniscus|acl|synovium|quadriceps|fluid|joint|observe"
    # Drawn when present: asked for from the model, not in it yet.
    awaited = {"meniscus_*.extrusion_mm", "meniscus_*.integrity", "meniscus_*.degeneration"}
    wanted = set()
    for key in re.findall(rf'["`=]((?:{modules})(?:_\*|_\$\{{\w+\}})?\.\w+(?:_\*|_\$\{{\w+\}})?)["`]', page):
        base = re.sub(r"\$\{\w+\}", "*", key)
        if base in awaited:
            continue
        options = [base.replace("*", c) for c in COMPARTMENTS]
        assert any(option in series for option in options), key
        wanted.add(base)
    assert len(wanted) > 15


def test_parameters_offered_as_sliders_have_usable_ranges():
    for name, entry in load_registry().items():
        if entry["low"] < entry["high"]:
            assert min(entry["low"], entry["default"]) < max(entry["high"], entry["default"]), name
