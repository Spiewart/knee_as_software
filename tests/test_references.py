"""Checks that citations are consistent across the repo."""

from pathlib import Path
import sys

import yaml

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))

import build_references  # noqa: E402


def test_references_are_well_formed():
    assert build_references.load()


def test_parameter_sources_exist():
    refs = build_references.load()
    registry = yaml.safe_load((ROOT / "parameters" / "registry.yaml").read_text())
    for name, parameter in registry.items():
        source = parameter.get("source")
        assert source is None or source in refs, f"{name} cites unknown reference {source!r}"


def test_generated_page_is_current():
    expected = build_references.render(build_references.load())
    assert (ROOT / "docs" / "references.md").read_text() == expected, "run tools/build_references.py"


def test_target_sources_exist():
    refs = build_references.load()
    targets = yaml.safe_load((ROOT / "parameters" / "targets.yaml").read_text())
    for name, target in targets.items():
        assert target["source"] in refs, f"{name} cites unknown reference {target['source']!r}"
        assert target["use"] in {"calibrate", "validate"}
