"""v0 joint mechanics: a three-compartment force balance.

Tibiofemoral: peak gait force is a multiple of body weight, split medial and lateral
by frontal-plane alignment. Each compartment's contact area is a bare-cartilage area
plus what its meniscus adds. ACL deficiency creates instability (partly offset by the
hamstrings), which raises tibiofemoral stress and is passed to the menisci as a
damage signal. Weak quadriceps and stiff subchondral bone also raise cartilage stress.

Alignment feedback: uneven cartilage loss tilts the joint toward the thinner side,
which shifts more load onto it.

Patellofemoral: peak force is a multiple of body weight, adjusted by Q angle.

All constants are placeholders. This is to be replaced by OpenSim-JAM load maps.
"""

from __future__ import annotations

import math

G = 9.81


class ForceBalanceMechanics:
    def __init__(self, params: dict[str, float]):
        self.p = params

    def effective_varus_deg(self, person: dict[str, float], props: dict[str, dict[str, float]]) -> float:
        medial_loss = props["cartilage_medial"]["thickness_loss_mm"]
        lateral_loss = props["cartilage_lateral"]["thickness_loss_mm"]
        tilt = math.degrees(math.atan((medial_loss - lateral_loss) / self.p["condyle_spacing_mm"]))
        return person["alignment_varus_deg"] + tilt

    def loads(self, person: dict[str, float], tissue_properties: dict[str, dict[str, float]]) -> dict[str, dict[str, float]]:
        p = self.p
        body_weight_n = person["body_mass_kg"] * G
        cycles = person["steps_per_day"]
        size = (person["height_m"] / p["reference_height_m"]) ** 2

        varus = self.effective_varus_deg(person, tissue_properties)
        medial_share = p["medial_share_neutral"] + p["medial_share_per_varus_deg"] * varus
        medial_share = min(0.95, max(0.05, medial_share))

        acl = tissue_properties["acl"]["integrity"]
        hamstrings = tissue_properties["hamstrings"]["strength"]
        instability = (1.0 - acl) * max(0.0, 1.0 - p["hamstring_protection"] * hamstrings)
        quadriceps = tissue_properties["quadriceps"]["strength"]
        dynamic = (1.0 + p["acl_deficiency_stress_factor"] * instability) * (
            1.0 + p["quad_weakness_stress_factor"] * max(0.0, 1.0 - quadriceps)
        )
        tf_force = p["tf_peak_force_bw"] * body_weight_n

        def bone_factor(compartment: str) -> float:
            density = tissue_properties[f"bone_{compartment}"]["density"]
            return 1.0 + p["bone_stiffness_stress_factor"] * (density - 1.0)

        loads: dict[str, dict[str, float]] = {name: {"cycles_per_day": cycles} for name in ("quadriceps", "hamstrings", "gastrocnemius")}
        for side, share in (("medial", medial_share), ("lateral", 1.0 - medial_share)):
            meniscus = tissue_properties[f"meniscus_{side}"]["function"]
            area = size * (p["contact_area_bare_mm2"] + p["contact_area_meniscus_mm2"] * meniscus)
            stress = dynamic * tf_force * share / area
            loads[f"cartilage_{side}"] = {"contact_stress_mpa": stress * bone_factor(side), "cycles_per_day": cycles}
            loads[f"bone_{side}"] = {"contact_stress_mpa": stress}
            loads[f"meniscus_{side}"] = {"instability": instability, "cycles_per_day": cycles}

        q_factor = 1.0 + p["pf_stress_per_q_deg"] * (person["q_angle_deg"] - p["q_angle_reference_deg"])
        pf_area = size * p["pf_contact_area_mm2"]
        pf_stress = p["pf_peak_force_bw"] * body_weight_n * q_factor / pf_area
        loads["cartilage_patellofemoral"] = {
            "contact_stress_mpa": pf_stress * bone_factor("patellofemoral"),
            "cycles_per_day": cycles,
        }
        loads["bone_patellofemoral"] = {"contact_stress_mpa": pf_stress}
        return loads
