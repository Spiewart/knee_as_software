"""Load the parameter registry and resolve it into flat "module.target" values."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

import yaml

DEFAULT_PATH = Path(__file__).resolve().parents[2] / "parameters" / "registry.yaml"


@lru_cache(maxsize=None)
def load_registry(path: Path | str | None = None) -> dict[str, dict]:
    """Read the registry. Cached: treat the result as read-only."""
    return yaml.safe_load(Path(path or DEFAULT_PATH).read_text())


def resolve(registry: dict[str, dict], overrides: dict[str, float] | None = None) -> dict[str, float]:
    """Return {"module.target": value} after applying overrides and modifiers.

    Overrides are keyed by registry entry name, direct or modifier.
    """
    overrides = overrides or {}
    unknown = set(overrides) - set(registry)
    if unknown:
        raise KeyError(f"unknown parameters: {sorted(unknown)}")

    values = {name: float(overrides.get(name, entry["default"])) for name, entry in registry.items()}
    flat = {name: values[name] for name, entry in registry.items() if entry["kind"] == "direct"}

    for name, entry in registry.items():
        if entry["kind"] != "modifier":
            continue
        for action in entry["acts_on"]:
            target = action["target"]
            if target not in flat:
                raise KeyError(f"{name} acts on unknown target {target!r}")
            flat[target] *= values[name] ** action["weight"]
    return flat


def subset(params: dict[str, float], module: str) -> dict[str, float]:
    """Parameters for one module, with the "module." prefix removed."""
    prefix = module + "."
    return {key[len(prefix):]: value for key, value in params.items() if key.startswith(prefix)}
