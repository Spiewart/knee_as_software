"""Regenerate docs/dataset_ledger.md from references/datasets.yaml.

Usage: python tools/build_dataset_ledger.py
"""

from __future__ import annotations

from datetime import date
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "references" / "datasets.yaml"
OUTPUT = ROOT / "docs" / "dataset_ledger.md"

LAYERS = {"gene_protein", "cell", "tissue", "joint", "person", "cohort"}
ACCESS = [
    ("held", "Held"),
    ("open", "Open download"),
    ("on_request", "On request"),
    ("planned", "Release planned"),
    ("unclear", "Access unclear"),
    ("not_shared", "Registered as not shared"),
    ("closed", "Closed to new applications"),
]
CHOICES = {
    "access": {key for key, _ in ACCESS},
    "request": {"not_needed", "not_requested", "requested", "granted", "refused"},
    "model": {"not_started", "published_values", "in_use"},
}
ROLES = {"derive", "link", "validate", "structure"}
REQUIRED = {"name", "size", "layers", "route", "contact", "role", "gives", "next_step", "checked"} | CHOICES.keys()


def load() -> dict[str, dict]:
    datasets = yaml.safe_load(SOURCE.read_text())
    for key, entry in datasets.items():
        if entry.keys() != REQUIRED:
            raise ValueError(f"{key}: missing or unknown fields {sorted(entry.keys() ^ REQUIRED)}")
        for field, allowed in CHOICES.items():
            if entry[field] not in allowed:
                raise ValueError(f"{key}: unknown {field} {entry[field]!r}")
        for field, allowed in (("layers", LAYERS), ("role", ROLES)):
            if not entry[field] or set(entry[field]) - allowed:
                raise ValueError(f"{key}: bad {field} {entry[field]!r}")
        if not isinstance(entry["checked"], date):
            raise ValueError(f"{key}: checked must be a date")
    return datasets


def words(value: str) -> str:
    return value.replace("_", " ")


def render(datasets: dict[str, dict]) -> str:
    lines = [
        "# Dataset ledger",
        "",
        "Generated from `references/datasets.yaml` by `tools/build_dataset_ledger.py`. Do not edit by hand.",
        "",
        "Tracks what each dataset could give the model, who controls it, and where any request stands. "
        "The review behind it is in [datasets.md](datasets.md).",
        "",
        "| Access | Datasets |",
        "|---|---|",
    ]
    groups = [(heading, [d for d in datasets.values() if d["access"] == key]) for key, heading in ACCESS]
    groups = [(heading, rows) for heading, rows in groups if rows]
    lines += [f"| {heading} | {len(rows)} |" for heading, rows in groups]
    lines += [
        "",
        "In the model column, *published values* means only summary results from papers are in use, "
        "and *in use* means the data themselves are.",
        "",
    ]
    for heading, rows in groups:
        lines += [
            f"## {heading}",
            "",
            "| Dataset | Size | Gives | Role | Contact | Request | Model | Next step | Checked |",
            "|---|---|---|---|---|---|---|---|---|",
        ]
        for d in rows:
            name = f"[{d['name']}]({d['route']})" if d["route"] else d["name"]
            cells = [name, d["size"], d["gives"], ", ".join(d["role"]), d["contact"],
                     words(d["request"]), words(d["model"]), d["next_step"], d["checked"].isoformat()]
            lines.append("| " + " | ".join(cells) + " |")
        lines.append("")
    return "\n".join(lines)


if __name__ == "__main__":
    ledger = load()
    OUTPUT.write_text(render(ledger))
    print(f"Wrote {OUTPUT.relative_to(ROOT)} with {len(ledger)} entries")
