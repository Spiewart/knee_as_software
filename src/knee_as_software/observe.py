"""Observation layer: turn model state into what a radiograph would show.

Joint space narrowing in a tibiofemoral compartment combines cartilage thinning and
loss of meniscus (which also holds the joint open). The grade follows the logic of
Kellgren-Lawrence: osteophytes define grade 2, and narrowing raises it further.
Thresholds are placeholders in parameters/registry.yaml.
"""

from __future__ import annotations

from .registry import subset

TIBIOFEMORAL = ("medial", "lateral")


def narrowing(row: dict[str, float], params: dict[str, float], compartment: str) -> float:
    """Joint space narrowing, 0 (none) to 1 (bone on bone)."""
    space = row[f"cartilage_{compartment}.thickness_fraction"]
    if compartment in TIBIOFEMORAL:
        share = params["observe.meniscus_joint_space_share"]
        # Losing the meniscus narrows the joint space only so far (observe.meniscus_narrowing_cap);
        # beyond that, narrowing needs cartilage loss.
        meniscal = min(params["observe.meniscus_narrowing_cap"], share * (1.0 - row[f"meniscus_{compartment}.function"]))
        space *= 1.0 - meniscal
    return 1.0 - space


def grade(row: dict[str, float], params: dict[str, float], compartment: str) -> int:
    """Kellgren-Lawrence-like grade for one compartment, 0 to 4."""
    p = subset(params, "observe")
    osteophyte = row[f"bone_{compartment}.osteophyte"]
    jsn = narrowing(row, params, compartment)
    if osteophyte < p["osteophyte_doubtful"]:
        return 0
    if osteophyte < p["osteophyte_definite"]:
        return 1
    if jsn >= p["narrowing_marked"]:
        return 4
    if jsn >= p["narrowing_definite"]:
        return 3
    return 2


def radiograph(row: dict[str, float], params: dict[str, float]) -> dict[str, float]:
    """Summary measures for one knee at one time."""
    grades = {c: grade(row, params, c) for c in (*TIBIOFEMORAL, "patellofemoral")}
    jsn = {c: narrowing(row, params, c) for c in (*TIBIOFEMORAL, "patellofemoral")}
    tibiofemoral = max(grades[c] for c in TIBIOFEMORAL)
    definite = params["observe.narrowing_definite"]
    return {
        "kl_tibiofemoral": tibiofemoral,
        "kl_patellofemoral": grades["patellofemoral"],
        "narrowing_tibiofemoral": max(jsn[c] for c in TIBIOFEMORAL),
        # Definitions used by the cohort targets:
        "oa_kl2_tibiofemoral": tibiofemoral >= 2,
        "oa_kl2_any": max(grades.values()) >= 2,
        "oa_kl2_patellofemoral": grades["patellofemoral"] >= 2,
        "oa_narrowing_tibiofemoral": max(jsn[c] for c in TIBIOFEMORAL) >= definite,
    }
