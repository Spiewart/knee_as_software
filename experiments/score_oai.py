"""Compare the model with incident radiographic OA observed in the OAI validation half.

Usage: python experiments/score_oai.py [n, default 1500] [variant names...]

Virtual people are given the body size of OAI participants and are simulated, uninjured,
from age 20 to an OAI-like baseline age (45 to 79). Knees at grade 0 or 1 at baseline are
followed for 2 and 4 years. Observed values are in oai/aggregates/incident_roa.csv.

The model is uncalibrated. OAI enrolled people at raised risk, many with knee symptoms or
past injury, which this uninjured virtual cohort does not reproduce.
"""

from __future__ import annotations

import csv
import math
import random
import sys
from collections import defaultdict
from pathlib import Path

from knee_as_software.cohort import run_cohort
from knee_as_software.registry import load_registry
from knee_as_software.simulation import load_variant

AGGREGATES = Path(__file__).resolve().parents[1] / "oai" / "aggregates"
NOISE_SD_MM = load_registry()["observe.thickness_noise_sd_mm"]["default"]


def oai_population() -> dict[str, float]:
    """Population overrides taken from the OAI derivation half."""
    rows = [r for r in csv.DictReader(open(AGGREGATES / "population.csv")) if r["half"] == "derivation"]
    value = {(r["sex"], r["variable"]): (float(r["mean"]), float(r["sd"])) for r in rows}
    return {
        "population.body_mass_female_kg": value[("female", "body_mass_kg")][0],
        "population.body_mass_female_sd_kg": value[("female", "body_mass_kg")][1],
        "population.body_mass_male_kg": value[("male", "body_mass_kg")][0],
        "population.body_mass_male_sd_kg": value[("male", "body_mass_kg")][1],
        "population.height_female_m": value[("female", "height_m")][0],
        "population.height_male_m": value[("male", "height_m")][0],
    }


def strata(member) -> dict[str, str]:
    c = member.covariates
    varus = member.outcomes[0.0]["joint.varus_deg"]
    return {
        "all": "all",
        "sex": "female" if c["female"] else "male",
        "baseline_grade": str(int(member.outcomes[0.0]["kl_tibiofemoral"])),
        "bmi": "under 25" if c["bmi"] < 25 else "25 to 30" if c["bmi"] < 30 else "30 and over",
        # OAI measured the hip-knee-ankle angle at baseline, which includes tilt from cartilage already lost.
        "alignment": "varus over 2" if varus > 2 else "valgus over 2" if varus < -2 else "within 2",
    }


def main() -> None:
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 1500
    variant = {**oai_population(), **load_variant(*sys.argv[2:])}
    if sys.argv[2:]:
        print(f"Variants: {', '.join(sys.argv[2:])}")
    members = run_cohort(n, None, age_at_event=(45.0, 79.0), follow_up_years=(0.0, 1.0, 2.0, 4.0),
                         fraction_female=0.58, variant=variant, seed=11)
    at_risk = [m for m in members if m.outcomes[0.0]["kl_tibiofemoral"] <= 1]
    print(f"Virtual people: {n}; with grade 0 or 1 at baseline: {len(at_risk)} ({100 * len(at_risk) / n:.0f}%)")
    print("OAI baseline, all knees: grade 0 or 1 in 56%\n")

    observed = {(r["month"], r["factor"], r["level"]): r for r in csv.DictReader(open(AGGREGATES / "incident_roa.csv"))}
    print(f"{'Stratum':34}{'24 months':>22}{'48 months':>24}")
    print(f"{'':34}{'OAI':>10}{'model':>12}{'OAI':>12}{'model':>12}")
    cells = defaultdict(list)
    for m in at_risk:
        for factor, level in strata(m).items():
            for month, years in (("24", 2.0), ("48", 4.0)):
                cells[(month, factor, level)].append(m.outcomes[years]["kl_tibiofemoral"] >= 2)
    for factor, level in sorted({(f, l) for _, f, l in cells}, key=lambda fl: (["all", "sex", "baseline_grade", "bmi", "alignment"].index(fl[0]), fl[1])):
        line = f"{factor + ': ' + level:34}"
        for month in ("24", "48"):
            flags = cells[(month, factor, level)]
            obs = observed.get((month, factor, level))
            model = f"{100 * sum(flags) / len(flags):.1f}% ({len(flags)})" if len(flags) >= 20 else "too few"
            line += f"{(obs['percent'] + '%') if obs else '':>10}{model:>14}"
        print(line)

    # One-year change in medial compartment thickness, with measurement noise added to the model.
    rng = random.Random(5)
    changes = defaultdict(list)
    for m in members:
        start, end = (m.outcomes[t]["cartilage_medial.thickness_mm"] for t in (0.0, 1.0))
        changes[int(m.outcomes[0.0]["kl_tibiofemoral"])].append(end - start + rng.gauss(0.0, NOISE_SD_MM))
    seen = {r["kl_baseline"].split(".")[0]: r for r in csv.DictReader(open(AGGREGATES / "thickness_change_1y.csv")) if r["plate"] == "medial_compartment"}
    distribution_path = AGGREGATES / "thickness_change_1y_distribution.csv"
    shares = {}
    if distribution_path.exists():
        shares = {r["kl_baseline"]: r for r in csv.DictReader(open(distribution_path))
                  if r["plate"] == "medial_compartment" and r["pain_group"] == "all"}
    cutoff = 2.0 * float(seen["0"]["sd_change_mm"]) if "0" in seen else 0.159
    print("\nOne-year change in medial compartment thickness, mm (mean, SD); model includes measurement noise")
    print(f"Thinning and thickening: change beyond -/+{cutoff:.3f} mm (twice the SD of grade 0 knees in OAI)")
    print(f"{'Baseline grade':16}{'OAI':>18}{'model':>26}{'thinning OAI/model':>22}{'thickening OAI/model':>24}")
    for grade in sorted(changes):
        values = changes[grade]
        if len(values) < 20:
            continue
        mean = sum(values) / len(values)
        sd = math.sqrt(sum((v - mean) ** 2 for v in values) / (len(values) - 1))
        obs = seen.get(str(grade))
        oai = f"{float(obs['mean_change_mm']):+.3f}, {float(obs['sd_change_mm']):.3f}" if obs else ""
        share = shares.get(str(grade), {})
        thin = f"{share.get('share_thinning') or '-'} / {sum(v < -cutoff for v in values) / len(values):.2f}"
        thick = f"{share.get('share_thickening') or '-'} / {sum(v > cutoff for v in values) / len(values):.2f}"
        print(f"{grade:<16}{oai:>18}{f'{mean:+.3f}, {sd:.3f} (n={len(values)})':>26}{thin:>22}{thick:>24}")


if __name__ == "__main__":
    main()
