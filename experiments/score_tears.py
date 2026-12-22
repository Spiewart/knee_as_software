"""Prevalence of spontaneous meniscal tears by age, sex and side, against MRI findings.

Usage: python experiments/score_tears.py [n, default 600]

Uninjured virtual people are followed from age 20. A knee counts as torn once either
meniscus has had a spontaneous tear. Observed values: englund2008_meniscal_findings
(Framingham, tear or destruction on MRI; read from full text, not rechecked).
"""

from __future__ import annotations

import sys

from knee_as_software.cohort import run_cohort

OBSERVED = {"50 to 59": (19, 32), "70 to 79": (51, 56)}  # women, men; the 70s band is 70 to 90 in the source
OBSERVED_SIDE = (28, 12)  # medial, lateral, all ages 50 to 90


def main() -> None:
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 600
    members = run_cohort(n, None, age_at_event=50.0, follow_up_years=(5.0, 15.0, 25.0), fraction_female=0.5, seed=3)

    def share(rows, test) -> int:
        return round(100 * sum(map(test, rows)) / len(rows))

    torn = lambda r: r["meniscus_medial.tears"] > 0 or r["meniscus_lateral.tears"] > 0  # noqa: E731
    print(f"{'Age':10}{'women':>14}{'men':>14}{'medial':>10}{'lateral':>10}")
    print(f"{'':10}{'obs  model':>14}{'obs  model':>14}{'model':>10}{'model':>10}")
    for years, label in ((5.0, "50 to 59"), (15.0, "60 to 69"), (25.0, "70 to 79")):
        women = [m.outcomes[years] for m in members if m.covariates["female"]]
        men = [m.outcomes[years] for m in members if not m.covariates["female"]]
        rows = women + men
        obs = OBSERVED.get(label, ("", ""))
        print(f"{label:10}{str(obs[0]):>8}{share(women, torn):>5}%{str(obs[1]):>8}{share(men, torn):>5}%"
              f"{share(rows, lambda r: r['meniscus_medial.tears'] > 0):>9}%{share(rows, lambda r: r['meniscus_lateral.tears'] > 0):>9}%")
    print(f"\nObserved, ages 50 to 90: medial {OBSERVED_SIDE[0]}%, lateral {OBSERVED_SIDE[1]}%")


if __name__ == "__main__":
    main()
