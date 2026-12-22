"""Virtual cohorts: sample people and parameters, run them, and summarise.

Two kinds of spread are kept separate:
- People differ in covariates (sex, size, activity, alignment). Distributions are
  the population.* entries in the registry.
- Parameters are sampled in one of two modes (see sample_parameters): "person" for
  variability between people in a cohort, centred on the defaults, and
  "uncertainty" to explore each entry's full low-to-high range in a sensitivity run.
"""

from __future__ import annotations

import math
import random
from dataclasses import dataclass, field
from typing import Callable

from .observe import radiograph
from .registry import load_registry
from .simulation import Event, Person, Simulation

EventFactory = Callable[[random.Random, float], list[Event]]


def sample_person(rng: random.Random, pop: dict[str, float], age_years: float, fraction_female: float) -> Person:
    sex = "female" if rng.random() < fraction_female else "male"

    def lognormal(mean: float, sd: float) -> float:
        sigma = math.sqrt(math.log(1.0 + (sd / mean) ** 2))
        return rng.lognormvariate(math.log(mean) - sigma**2 / 2.0, sigma)

    return Person(
        sex=sex,
        age_years=age_years,
        body_mass_kg=lognormal(pop[f"population.body_mass_{sex}_kg"], pop[f"population.body_mass_{sex}_sd_kg"]),
        height_m=rng.gauss(pop[f"population.height_{sex}_m"], pop["population.height_sd_m"]),
        steps_per_day=lognormal(pop["population.steps_per_day"], pop["population.steps_per_day_sd"]),
        alignment_varus_deg=rng.gauss(pop[f"population.alignment_varus_{sex}_deg"], pop["population.alignment_sd_deg"]),
        q_angle_deg=rng.gauss(pop[f"anatomy.q_angle_{sex}_deg"], pop["population.q_angle_sd_deg"]),
    )


def sample_parameters(rng: random.Random, registry: dict[str, dict], spread: float, fixed: dict[str, float], mode: str = "person") -> dict[str, float]:
    """Overrides for one person. Entries in `fixed`, and entries with no range, are not sampled.

    mode "person": person-to-person variability. Each value is its default times a
    lognormal factor with coefficient of variation `spread`, kept within low..high.
    Centred on the default, so a default of 0 (a switch that is off) stays 0.

    mode "uncertainty": how wrong the default might be. Each value is drawn from a
    triangular distribution over low..high peaking at the default; `spread` scales
    the distance from the default (1.0 = the full range).
    """
    overrides = dict(fixed)
    for name, entry in registry.items():
        if name in fixed or name.startswith(("population.", "observe.")) or entry["low"] >= entry["high"]:
            continue
        default = entry["default"]
        if mode == "person":
            value = default * math.exp(rng.gauss(0.0, spread))
            overrides[name] = min(entry["high"], max(entry["low"], value)) if default else default
        else:
            peak = min(entry["high"], max(entry["low"], default))
            overrides[name] = default + spread * (rng.triangular(entry["low"], entry["high"], peak) - peak)
    return overrides


@dataclass
class Member:
    person: Person
    overrides: dict[str, float]
    covariates: dict[str, float]
    outcomes: dict[float, dict[str, float]] = field(default_factory=dict)  # years since event -> measures


def run_cohort(
    n: int,
    events: EventFactory | None = None,
    age_at_event: float | tuple[float, float] = 30.0,
    follow_up_years: tuple[float, ...] = (10.0,),
    fraction_female: float = 0.5,
    spread: float = 0.15,
    mode: str = "person",
    variant: dict[str, float] | None = None,
    seed: int = 0,
    start_age: float = 20.0,
    dt_days: float = 14.0,
    random_events: bool = True,
) -> list[Member]:
    """Run n sampled people. Outcomes are recorded at each follow-up time after the event."""
    rng = random.Random(seed)
    registry = load_registry()
    defaults = {name: entry["default"] for name, entry in registry.items()}
    defaults.update(variant or {})  # lets a caller describe a different population
    members = []
    for _ in range(n):
        person = sample_person(rng, defaults, start_age, fraction_female)
        overrides = sample_parameters(rng, registry, spread, variant or {}, mode)
        if "bone.osteophyte_propensity" not in (variant or {}):
            sigma = math.sqrt(math.log(1.0 + defaults["population.osteophyte_propensity_cv"] ** 2))
            median = defaults.get("population.osteophyte_propensity_median")
            mu = -sigma**2 / 2.0 if median is None else math.log(median)
            overrides["bone.osteophyte_propensity"] = rng.lognormvariate(mu, sigma)
        event_age = rng.uniform(*age_at_event) if isinstance(age_at_event, tuple) else age_at_event
        event_age = max(start_age, event_age)
        covariates = {
            "female": float(person.sex == "female"),
            "body_mass_kg": person.body_mass_kg,
            "height_m": person.height_m,
            "steps_per_day": person.steps_per_day,
            "alignment_varus_deg": person.alignment_varus_deg,
            "q_angle_deg": person.q_angle_deg,
            "age_at_event": event_age,
            "bmi": person.body_mass_kg / person.height_m**2,
        }
        sim = Simulation(person=person, events=events(rng, event_age) if events else [], overrides=overrides, dt_days=dt_days,
                         seed=rng.randrange(2**31) if random_events else None)
        member = Member(person, overrides, covariates)
        for years in sorted(follow_up_years):
            sim.run(event_age + years)
            row = sim.history[-1]
            member.outcomes[years] = {**radiograph(row, sim.params), **row}
        members.append(member)
    return members


def percent(members: list[Member], years: float, measure: str) -> float:
    return 100.0 * sum(bool(m.outcomes[years][measure]) for m in members) / len(members)


def _ranks(values: list[float]) -> list[float]:
    order = sorted(range(len(values)), key=values.__getitem__)
    ranks = [0.0] * len(values)
    i = 0
    while i < len(order):
        j = i
        while j + 1 < len(order) and values[order[j + 1]] == values[order[i]]:
            j += 1
        for k in range(i, j + 1):
            ranks[order[k]] = (i + j) / 2.0
        i = j + 1
    return ranks


def rank_correlation(x: list[float], y: list[float]) -> float:
    """Spearman correlation. Returns 0 when either input does not vary."""
    rx, ry = _ranks(x), _ranks(y)
    mx, my = sum(rx) / len(rx), sum(ry) / len(ry)
    sxx = sum((a - mx) ** 2 for a in rx)
    syy = sum((b - my) ** 2 for b in ry)
    if sxx == 0 or syy == 0:
        return 0.0
    return sum((a - mx) * (b - my) for a, b in zip(rx, ry)) / math.sqrt(sxx * syy)


def sensitivity(members: list[Member], years: float, measure: str) -> list[tuple[str, float]]:
    """Rank correlation of every sampled input with an outcome, strongest first.

    A screening measure: it sees monotonic effects of single inputs, not interactions.
    """
    outcome = [float(m.outcomes[years][measure]) for m in members]
    inputs = {name: [m.covariates[name] for m in members] for name in members[0].covariates}
    for name in members[0].overrides:
        inputs[name] = [m.overrides[name] for m in members]
    scores = [(name, rank_correlation(values, outcome)) for name, values in inputs.items()]
    return sorted(scores, key=lambda item: -abs(item[1]))
