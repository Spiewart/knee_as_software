"""Screening sensitivity analysis: which inputs move the outcome most?

Usage: python experiments/sensitivity.py [n, default 400]

Every parameter is sampled across its full low-to-high range (spread = 1.0) along with
person covariates, and each input is rank-correlated with the outcome. This sees
monotonic single-input effects only, not interactions, and the answer depends on the
ranges in the registry, most of which are guesses. A Sobol analysis comes later.
"""

from __future__ import annotations

import sys
from multiprocessing import Pool

from knee_as_software.cohort import run_cohort, sensitivity
from knee_as_software.simulation import acl_reconstruction, acl_rupture, meniscectomy

OUTCOME = "narrowing_tibiofemoral"

INFLAMMATORY = ("cytokine", "synovium.", "inflammatory_gain", "fragment", "fluid.", "osteophyte_rate_per_year", "bone_signal")
MECHANICAL = ("mechanics.", "meniscus.", "body_mass", "height", "steps", "alignment", "q_angle", "strain", "fatigue",
              "modulus", "wear", "collagen_quality", "remodeling", "density", "lesion", "thin_cartilage", "muscle.",
              "ligament.", "osteophyte_mechanical", "overload")


def family(name: str) -> str:
    if any(token in name for token in INFLAMMATORY):
        return "inflammatory"
    if any(token in name for token in MECHANICAL):
        return "mechanical"
    return "other"


def uninjured(rng, age):
    return []

def partial(rng, age):
    return [meniscectomy(age, "medial", 0.5)]

def aclr(rng, age):
    return [acl_rupture(age), acl_reconstruction(age + 0.5)]


SCENARIOS = [("Uninjured to age 70", uninjured, 30, 40), ("50% medial meniscectomy at 30, 20 y", partial, 30, 20),
             ("ACL rupture and reconstruction at 25, 20 y", aclr, 25, 20)]
N = 400


def run(index: int):
    label, scenario, age, years = SCENARIOS[index]
    members = run_cohort(N, scenario, age_at_event=age, follow_up_years=(years,), spread=1.0, mode="uncertainty", seed=index)
    return sensitivity(members, years, OUTCOME)


def main() -> None:
    global N
    if len(sys.argv) > 1:
        N = int(sys.argv[1])
    with Pool() as pool:
        results = pool.map(run, range(len(SCENARIOS)))
    for (label, *_), scores in zip(SCENARIOS, results):
        print(f"\n{label}  (outcome: tibiofemoral joint space narrowing; n = {N})")
        total = sum(score**2 for _, score in scores) or 1.0
        shares = {}
        for name, score in scores:
            shares[family(name)] = shares.get(family(name), 0.0) + score**2 / total
        print("  share of explained rank variance: " + ", ".join(f"{k} {v:.0%}" for k, v in sorted(shares.items(), key=lambda kv: -kv[1])))
        for name, score in scores[:10]:
            print(f"  {score:+.2f}  {name}  [{family(name)}]")


if __name__ == "__main__":
    main()
