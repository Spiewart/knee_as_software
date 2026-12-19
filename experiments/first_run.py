"""First closed-loop run: one knee, ages 20 to 80, under several scenarios.

Usage: python experiments/first_run.py

Values are placeholders. Read the output for direction and ordering only.
"""

from knee_as_software.simulation import (
    Person, Simulation, acl_reconstruction, acl_rupture, change_person, cytokine_source, meniscectomy,
)

SCENARIOS = {
    "Uninjured": dict(),
    "Varus 5 degrees": dict(person=Person(alignment_varus_deg=5.0)),
    "Body mass 110 kg": dict(person=Person(body_mass_kg=110.0)),
    "Bed rest from 30 (200 steps)": dict(events=[change_person(30, steps_per_day=200.0)]),
    "Partial medial meniscectomy at 30 (30%)": dict(events=[meniscectomy(30, "medial", 0.3)]),
    "Partial medial meniscectomy at 30 (60%)": dict(events=[meniscectomy(30, "medial", 0.6)]),
    "Total medial meniscectomy at 30": dict(events=[meniscectomy(30, "medial", 1.0)]),
    "ACL rupture at 25, no reconstruction": dict(events=[acl_rupture(25)]),
    "ACL rupture at 25, reconstruction at 25.5": dict(events=[acl_rupture(25), acl_reconstruction(25.5)]),
    "ACL rupture + 60% medial meniscectomy at 25": dict(events=[acl_rupture(25), acl_reconstruction(25.5), meniscectomy(25.5, "medial", 0.6)]),
    "Mild chronic synovitis from 30": dict(events=[cytokine_source(30, 0.05)]),
    "Severe chronic synovitis from 30": dict(events=[cytokine_source(30, 0.3)]),
}


def main() -> None:
    ages = (40, 60, 80)
    print("Medial compartment: cartilage thickness % | proteoglycan % | meniscus function % | osteophyte %")
    print(f"{'Scenario':46}" + "".join(f"age {age:<22}" for age in ages))
    for label, config in SCENARIOS.items():
        sim = Simulation(**config)
        sim.run(80)
        cells = []
        for age in ages:
            row = sim.at_age(age)
            cells.append(
                f"{row['cartilage_medial.thickness_fraction']:4.0%} |{row['cartilage_medial.proteoglycan']:4.0%} |"
                f"{row['meniscus_medial.function']:4.0%} |{row['bone_medial.osteophyte']:4.0%}"
            )
        print(f"{label:46}" + "   ".join(cells))


if __name__ == "__main__":
    main()
