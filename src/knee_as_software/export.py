"""Run one knee from a plain dictionary and return the documented run format.

This is the only door between the model and the viewer. The viewer calls it in the
browser, viewer/build.py calls it for the precomputed runs, and it works the same
from a script. The format is described in docs/viewer.md.
"""

from __future__ import annotations

from typing import Any

from .mechanics.force_balance import COMPARTMENTS
from .observe import grade, narrowing
from .simulation import (
    Event, Person, Simulation, acl_reconstruction, acl_rupture, change_person, load_variant, meniscectomy, synovitis,
)

FORMAT = "knee_as_software.run/1"
PERSON_FIELDS = ("sex", "body_mass_kg", "height_m", "steps_per_day", "alignment_varus_deg", "q_angle_deg")

EVENTS = {
    "acl_rupture": lambda e: acl_rupture(e["age"]),
    "acl_reconstruction": lambda e: acl_reconstruction(e["age"]),
    "meniscectomy": lambda e: meniscectomy(e["age"], e["side"], e["fraction"]),
    "synovitis": lambda e: synovitis(e["age"], e["level"]),
    "body_mass": lambda e: change_person(e["age"], body_mass_kg=e["value"]),
    "steps": lambda e: change_person(e["age"], steps_per_day=e["value"]),
}


def build_events(items: list[dict[str, Any]]) -> list[Event]:
    unknown = {item["type"] for item in items} - set(EVENTS)
    if unknown:
        raise ValueError(f"unknown event types: {sorted(unknown)}")
    return [EVENTS[item["type"]](item) for item in items]


def run(config: dict[str, Any]) -> dict[str, Any]:
    """Simulate one knee. Every key of config is optional; see docs/viewer.md."""
    chosen = {k: v for k, v in config.get("person", {}).items() if v is not None}
    unknown = set(chosen) - set(PERSON_FIELDS)
    if unknown:
        raise ValueError(f"unknown person fields: {sorted(unknown)}")
    start, until = float(config.get("start_age", 20.0)), float(config.get("until_age", 80.0))
    items = config.get("events", [])
    sim = Simulation(
        person=Person(age_years=start, **chosen),
        events=build_events(items),
        overrides={**load_variant(*config.get("variants", [])), **config.get("overrides", {})},
        dt_days=float(config.get("dt_days", 14.0)),
        seed=config.get("seed"),
    )
    every = int(config.get("record_every", 2))
    columns: dict[str, list[float]] = {}
    step = 0
    while sim.person.age_years < until:
        sim.step()
        step += 1
        if step % every and sim.person.age_years < until:
            continue
        for key, value in {**_derived(sim), **sim.history[-1]}.items():
            columns.setdefault(key, []).append(float(f"{value:.5g}"))
    ages = columns.pop("age_years")
    return {
        "format": FORMAT,
        "config": config,
        "ages": ages,
        "series": columns,
        "events": [{"age": round(age, 2), "label": label} for age, label in sim.event_log],
    }


def _derived(sim: Simulation) -> dict[str, float]:
    """Quantities the history does not hold: loads, alignment, and radiographic grade."""
    row = sim.history[-1]
    properties = {name: tissue.properties() for name, tissue in sim.tissues.items()}
    person = sim.person.as_loads_input()
    loads = sim.mechanics.loads(person, properties)
    out = {
        "joint.varus_deg": sim.mechanics.effective_varus_deg(person, properties),
        "joint.constitutional_varus_deg": sim.person.alignment_varus_deg,
        # Joint-fluid cytokine as a fraction of severe, rheumatoid-like synovitis.
        "joint.inflammation": row["fluid.cytokine"]
        / (sim.params["synovium.severe_synovitis_rate_per_day"] * sim.fluid.tau["cytokine"]),
        "joint.instability": sim.mechanics.instability(properties),
        "person.body_mass_kg": sim.person.body_mass_kg,
        "person.steps_per_day": sim.person.steps_per_day,
    }
    for name in COMPARTMENTS:
        out[f"cartilage_{name}.contact_stress_mpa"] = loads[f"cartilage_{name}"]["contact_stress_mpa"]
        out[f"cartilage_{name}.load_index"] = loads[f"cartilage_{name}"]["load_index"]
        out[f"observe.kl_{name}"] = grade(row, sim.params, name)
        out[f"observe.narrowing_{name}"] = narrowing(row, sim.params, name)
    return out
