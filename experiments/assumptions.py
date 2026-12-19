"""Compare contested assumptions (parameters/variants.yaml) on the same scenarios.

Usage: python experiments/assumptions.py

Values are placeholders. Read the output for direction and ordering only.
"""

from knee_as_software.simulation import (
    Simulation, acl_reconstruction, acl_rupture, change_person, load_variant, meniscectomy,
)

MEDIAL = "cartilage_medial.thickness_fraction"


def unloading() -> None:
    print("1. Unloading: bed rest from age 30 to 32, then normal activity")
    print("   Medial cartilage thickness, % of initial")
    print(f"   {'Assumption':42}{'age 31':>8}{'age 32':>8}{'age 35':>8}")
    events = lambda: [change_person(30, steps_per_day=200.0), change_person(32, steps_per_day=6000.0)]
    for label, names in (("Baseline (proteoglycan falls only)", ()), ("disuse_thins", ("disuse_thins",))):
        sim = Simulation(events=events(), overrides=load_variant(*names))
        sim.run(36)
        print(f"   {label:42}" + "".join(f"{sim.at_age(age)[MEDIAL]:>8.0%}" for age in (31, 32, 35)))


def inflammation() -> None:
    print()
    print("2. Post-injury inflammation: ACL rupture at 25, reconstruction and 30% medial meniscectomy at 25.5")
    print("   Medial cartilage thickness, % of initial | peak cytokine after age 27, % of severe synovitis")
    print(f"   {'Assumption':46}{'age 40':>8}{'age 60':>8}{'age 80':>8}{'cytokine':>10}")
    rows = (
        ("Baseline (brief pulse only)", ()),
        ("Persistent, 2% of severe", ("injury_inflammation_low",)),
        ("Persistent, 10% of severe", ("injury_inflammation_moderate",)),
        ("Persistent, 30% of severe", ("injury_inflammation_high",)),
        ("Persistent 10%, with 5% threshold", ("injury_inflammation_moderate", "inflammation_threshold")),
        ("Persistent 30%, with 5% threshold", ("injury_inflammation_high", "inflammation_threshold")),
    )
    for label, names in rows:
        sim = Simulation(
            events=[acl_rupture(25), acl_reconstruction(25.5), meniscectomy(25.5, "medial", 0.3)],
            overrides=load_variant(*names),
        )
        sim.run(80)
        severe = sim.params["synovium.severe_synovitis_rate_per_day"] * sim.fluid.tau["cytokine"]
        peak = max(row["fluid.cytokine"] for row in sim.history if row["age_years"] > 27) / severe
        print(f"   {label:46}" + "".join(f"{sim.at_age(age)[MEDIAL]:>8.0%}" for age in (40, 60, 80)) + f"{peak:>10.1%}")


if __name__ == "__main__":
    unloading()
    inflammation()
