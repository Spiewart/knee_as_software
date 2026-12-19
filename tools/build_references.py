"""Regenerate docs/references.md from references/references.yaml.

Usage: python tools/build_references.py
"""

from __future__ import annotations

from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "references" / "references.yaml"
OUTPUT = ROOT / "docs" / "references.md"

LAYERS = [
    ("gene_protein", "Gene and protein"),
    ("cell", "Cell"),
    ("tissue", "Tissue"),
    ("joint", "Joint"),
    ("person", "Person"),
    ("cohort", "Cohort targets"),
    ("concept", "Concept"),
]
REQUIRED = {"title", "authors", "year", "journal", "doi", "pmid", "url",
            "layers", "role", "used_for", "verified"}
ROLES = {"model", "target", "evidence", "tool", "concept"}


def load() -> dict[str, dict]:
    refs = yaml.safe_load(SOURCE.read_text())
    layer_keys = {key for key, _ in LAYERS}
    for key, ref in refs.items():
        missing = REQUIRED - ref.keys()
        if missing:
            raise ValueError(f"{key}: missing fields {sorted(missing)}")
        if ref["role"] not in ROLES:
            raise ValueError(f"{key}: unknown role {ref['role']!r}")
        unknown = set(ref["layers"]) - layer_keys
        if unknown:
            raise ValueError(f"{key}: unknown layers {sorted(unknown)}")
    return refs


def link(ref: dict) -> str:
    if ref["doi"]:
        return f"https://doi.org/{ref['doi']}"
    return ref["url"] or ""


def render(refs: dict[str, dict]) -> str:
    unverified = sum(1 for ref in refs.values() if not ref["verified"])
    lines = [
        "# References",
        "",
        "Generated from `references/references.yaml` by `tools/build_references.py`. Do not edit by hand.",
        "",
        f"{len(refs)} entries, {unverified} not yet verified. An entry appears under every layer it informs.",
        "",
    ]
    for layer, heading in LAYERS:
        rows = [(key, ref) for key, ref in refs.items() if layer in ref["layers"]]
        if not rows:
            continue
        lines += [f"## {heading}", "", "| Key | Reference | Role | Used for | Verified |", "|---|---|---|---|---|"]
        for key, ref in sorted(rows):
            parts = [ref["authors"], str(ref["year"]) if ref["year"] else None, ref["journal"]]
            detail = ". ".join(part for part in parts if part)
            url = link(ref)
            title = f"[{ref['title']}]({url})" if url else ref["title"]
            cite = f"{title}. {detail}" if detail else title
            mark = "yes" if ref["verified"] else "no"
            lines.append(f"| `{key}` | {cite} | {ref['role']} | {ref['used_for']} | {mark} |")
        lines.append("")
    return "\n".join(lines)


if __name__ == "__main__":
    references = load()
    OUTPUT.write_text(render(references))
    print(f"Wrote {OUTPUT.relative_to(ROOT)} with {len(references)} entries")
