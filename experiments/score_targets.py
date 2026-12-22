"""Score the model against the population targets in parameters/targets.yaml.

Usage: python experiments/score_targets.py [n per arm, default 200] [variant names...]

Each target is mapped to a scenario below. The mappings contain assumptions of their
own (age at event, how much meniscus was removed, sex mix) which are stated in the
table. Parameters are uncalibrated, so this shows how far off the model is, not a fit.
"""

from __future__ import annotations

import sys
from multiprocessing import Pool

from knee_as_software.cohort import percent, run_cohort
from knee_as_software.simulation import (
    acl_reconstruction, acl_rupture, change_person, load_variant, meniscectomy,
)

KL_TF, KL_ANY, KL_PF, NARROWING = "oa_kl2_tibiofemoral", "oa_kl2_any", "oa_kl2_patellofemoral", "oa_narrowing_tibiofemoral"


def none(rng, age):
    return []

def total_medial(rng, age):
    return [meniscectomy(age, "medial", 1.0)]

def resection_mixed(rng, age):
    side = "medial" if rng.random() < 0.7 else "lateral"
    return [meniscectomy(age, side, rng.uniform(0.3, 1.0))]

def partial_medial(rng, age):
    return [meniscectomy(age, "medial", rng.uniform(0.2, 0.5))]

def acl_only(rng, age):
    return [acl_rupture(age)]

def acl_meniscectomy(rng, age):
    return [acl_rupture(age), meniscectomy(age + 1.0, "medial", rng.uniform(0.3, 1.0))]

def aclr(rng, age):
    return [acl_rupture(age), acl_reconstruction(age + 0.5)]

def aclr_meniscectomy(rng, age):
    return aclr(rng, age) + [meniscectomy(age + 0.5, "medial", rng.uniform(0.3, 1.0))]

def aclr_mixed(rng, age):
    """ACL reconstruction with the meniscal surgery mix seen at reconstruction (fetzer2009_moon_meniscus):
    medial tear in 36% (55% resected) and lateral tear in 44% (67% resected). Amount resected is assumed."""
    events = aclr(rng, age)
    if rng.random() < 0.36 * 0.55:
        events.append(meniscectomy(age + 0.5, "medial", rng.uniform(0.2, 0.6)))
    if rng.random() < 0.44 * 0.67:
        events.append(meniscectomy(age + 0.5, "lateral", rng.uniform(0.2, 0.6)))
    return events

def unloaded(rng, age):
    return [change_person(age, steps_per_day=0.0)]


# label, scenario, age at event, years, fraction female, measure, observed %, [comparison scenario, observed %]
ARMS = [
    ("Open total meniscectomy, 21 y", total_medial, 34, 21, 0.26, KL_TF, 48, none, 7),
    ("Meniscectomy, 16 y", total_medial, 38, 16, 0.25, KL_TF, 43, None, None),
    ("Meniscal resection, mixed extent, 18 y", resection_mixed, 36, 18, 0.25, KL_ANY, 27, none, 10),
    ("Same, patellofemoral OA", resection_mixed, 36, 18, 0.25, KL_PF, 21, none, 8),
    ("Partial meniscectomy, traumatic, 11.6 y", partial_medial, 31.5, 11.6, 0.3, KL_TF, 48, None, None),
    # Comparison: ACL injury alone, keeping only knees whose menisci stayed intact (see CONTROL_FILTERS).
    ("ACL, no reconstruction, meniscectomy, 15 y", acl_meniscectomy, 26, 15, 0.4, KL_TF, 37, acl_only, 0),
    ("ACL reconstruction with meniscectomy, 10 y", aclr_meniscectomy, 25, 10, 0.4, NARROWING, 50, aclr, 16),
    # chen2019_aclr_meta counts OA in either the tibiofemoral or the patellofemoral joint ("overall knee"); scored as
    # tibiofemoral only until 2026-12-22, which understated the model.
    ("ACL reconstruction, 10 y, vs other knee", aclr_mixed, 25, 10, 0.4, KL_ANY, 51.6, none, 15.5),
    ("ACL tear, male soccer players, 14 y", aclr_mixed, 24, 14, 0.0, KL_TF, 41, none, 4),
    ("ACL injury, female soccer players, 12 y", aclr_mixed, 19, 12, 1.0, KL_TF, 51, None, None),
    # Johnston County's 28% counts people with OA in either knee; the model simulates one knee.
    # Per knee, divided by OAI's per-person to per-knee ratio (about 1.3; oai_by_sex_age_bmi): about 21.5%.
    # Comparisons with 28% before 2026-12-22 understated the model's excess.
    ("General population aged 45 to 85, per knee", none, (45, 85), 0, 0.62, KL_TF, 21.5, None, None),
]

N = 200
VARIANT: dict[str, float] = {}


def intact_menisci(member, years: float) -> bool:
    """No meniscal tear and both menisci at 80% or more of their tissue: a knee that would not have needed meniscal surgery."""
    row = member.outcomes[years]
    return all(row[f"meniscus_{side}.tears"] == 0 and row[f"meniscus_{side}.integrity"] >= 0.8 for side in ("medial", "lateral"))


# Comparison groups defined by what happened later, not only by the injury (index into ARMS -> filter).
# Neuman 2008's 0% group is the knees that never had a meniscectomy in 15 years.
CONTROL_FILTERS = {5: intact_menisci}


def run_arm(index: int) -> tuple[float, float | None]:
    label, scenario, age, years, female, measure, observed, control, control_observed = ARMS[index]
    common = dict(age_at_event=age, follow_up_years=(years,), fraction_female=female, variant=VARIANT, seed=index)
    model = percent(run_cohort(N, scenario, **common), years, measure)
    model_control = None
    if control:
        members = run_cohort(N, control, **common)
        keep = CONTROL_FILTERS.get(index)
        if keep:
            members = [m for m in members if keep(m, years)]
        model_control = percent(members, years, measure) if members else float("nan")
    return model, model_control


def run_unloading(index: int) -> float:
    variant = dict(VARIANT, **(load_variant("disuse_thins") if index else {}))
    members = run_cohort(N, unloaded, age_at_event=30, follow_up_years=(1.0,), variant=variant, seed=99)
    change = [m.outcomes[1.0]["cartilage_medial.thickness_fraction"] - 1.0 for m in members]
    return 100.0 * sum(change) / len(change)


def main() -> None:
    global N, VARIANT
    args = sys.argv[1:]
    if args and args[0].isdigit():
        N = int(args.pop(0))
    VARIANT = load_variant(*args)
    print(f"n = {N} per arm; variants: {', '.join(args) or 'none (baseline)'}")
    print(f"{'Target':44}{'observed':>9}{'model':>7}   {'comparison: observed':>21}{'model':>7}")
    with Pool() as pool:
        results = pool.map(run_arm, range(len(ARMS)))
        unloading = pool.map(run_unloading, (0, 1))
    for arm, (model, model_control) in zip(ARMS, results):
        line = f"{arm[0]:44}{arm[6]:>8}%{model:>6.0f}%"
        if model_control is not None:
            line += f"   {arm[8]:>20}%{model_control:>6.0f}%"
        print(line)
    print()
    print("Unloading, cartilage thickness change at 1 year (observed after spinal cord injury: -16 to -24%)")
    print(f"  baseline assumptions: {unloading[0]:+.0f}%    with disuse_thins: {unloading[1]:+.0f}%")


if __name__ == "__main__":
    main()
