"""Checks that the dataset ledger is well formed and its page is current."""

from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))

import build_dataset_ledger  # noqa: E402


def test_ledger_is_well_formed():
    assert build_dataset_ledger.load()


def test_ledger_has_no_email_addresses():
    assert "@" not in build_dataset_ledger.SOURCE.read_text()


def test_generated_page_is_current():
    expected = build_dataset_ledger.render(build_dataset_ledger.load())
    assert build_dataset_ledger.OUTPUT.read_text() == expected, "run tools/build_dataset_ledger.py"
