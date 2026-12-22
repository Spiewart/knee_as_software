"""How often do the model's osteophytes shrink, against a cohort that measured it?

Usage: python experiments/score_osteophyte_shrinkage.py [n, default 500] [seed] [parameter=value ...]

TASOAC (zhu2018_osteophyte_history): 413 people aged 51 to 81 from the general population, MRI
osteophyte score 2.6 years apart: increased in 46%, stable in 53%, decreased in 1%.

The model holds one osteophyte size (0 to 1) per compartment. It is binned to 0 to 3 at the
doubtful and definite thresholds and halfway from definite to 1, then summed over three
compartments. TASOAC summed 14 sites, so the model's score is coarser and shows fewer changes
of either kind. Compare the share decreasing, not the share increasing.
"""

from __future__ import annotations

import sys

from knee_as_software.cohort import run_cohort
from knee_as_software.registry import load_registry


def main() -> None:
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 500
    seed = int(sys.argv[2]) if len(sys.argv) > 2 else 1
    variant = {name: float(value) for name, value in (a.split("=") for a in sys.argv[3:])}
    registry = load_registry()
    unknown = variant.keys() - registry.keys()
    if unknown:
        sys.exit(f"Not in the registry: {sorted(unknown)}")
    doubtful, definite = (
        next(e["default"] for name, e in registry.items() if name.endswith(suffix))
        for suffix in ("osteophyte_doubtful", "osteophyte_definite")
    )
    cuts = (doubtful, definite, (1.0 + definite) / 2.0)

    def score(row: dict[str, float]) -> int:
        return sum(sum(v >= c for c in cuts) for k, v in row.items() if k.startswith("bone_") and k.endswith(".osteophyte"))

    members = run_cohort(n, None, age_at_event=(51.0, 80.0), follow_up_years=(0.0, 2.6), variant=variant, seed=seed)
    change = [score(m.outcomes[2.6]) - score(m.outcomes[0.0]) for m in members]
    print(f"{'':10}{'increased':>11}{'stable':>9}{'decreased':>11}")
    print(f"{'TASOAC':10}{46:>10}%{53:>8}%{1:>10}%")
    shares = [100.0 * sum(test) / n for test in ((c > 0 for c in change), (c == 0 for c in change), (c < 0 for c in change))]
    print(f"{'model':10}{shares[0]:>10.0f}%{shares[1]:>8.0f}%{shares[2]:>10.0f}%   (n={n}, seed={seed})")


if __name__ == "__main__":
    main()
