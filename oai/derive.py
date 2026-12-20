"""Aggregate statistics from the Osteoarthritis Initiative (OAI) for this model.

Usage: python oai/derive.py "/path/to/OAI Complete Data_ASCII"

Reads the OAI ASCII release from a local folder and writes oai/aggregates/oai_aggregates.json.
Only aggregates are written: counts, means, standard deviations, and proportions. Any cell
with fewer than MIN_CELL knees or people is suppressed. Participant-level OAI data must
never be committed to this repository. See docs/oai_plan.md.

Participants are split in two by ID: the derivation half supplies model inputs, the
validation half supplies outcomes to compare the model against.

Standard library only, so it runs without installing anything.
"""

from __future__ import annotations

import csv
import json
import math
import os
import sys
from collections import defaultdict
from pathlib import Path

MIN_CELL = 20
OUT = Path(__file__).resolve().parent / "aggregates" / "oai_aggregates.json"
MAIN_XRAY_PROJECT = "15"  # central reading project covering most knees
FOLLOW_UP = {"12m": "01", "24m": "03", "36m": "05", "48m": "06", "72m": "08", "96m": "10"}
THICKNESS = {  # Chondrometrics variables; meanings inferred from names, to be confirmed against OAI documentation
    "medial_tibia_mean_thickness_mm": "WMTMTH",
    "central_medial_femur_mean_thickness_mm": "BMFMTH",
    "medial_compartment_mean_thickness_mm": "WMTFMTH",
    "lateral_tibia_mean_thickness_mm": "WLTMTH",
    "central_lateral_femur_mean_thickness_mm": "BLFMTH",
    "lateral_compartment_mean_thickness_mm": "WLTFMTH",
}


def code(value: str | None) -> str | None:
    """'2: Female' -> '2'; missing codes and blanks -> None."""
    if value is None:
        return None
    head = value.split(":")[0].strip()
    return None if head in ("", ".") or head.startswith(".") else head


def number(value: str | None) -> float | None:
    head = code(value)
    try:
        return float(head) if head is not None else None
    except ValueError:
        return None


class Release:
    def __init__(self, folder: str):
        self.folder = Path(folder)
        self.names = {name.lower(): name for name in os.listdir(folder)}

    def rows(self, filename: str):
        actual = self.names.get(filename.lower())
        if actual is None:
            return
        with open(self.folder / actual, encoding="latin-1", newline="") as handle:
            for row in csv.DictReader(handle, delimiter="|"):
                yield {key.upper(): value for key, value in row.items() if key}


def summary(values: list[float]) -> dict | None:
    values = [v for v in values if v is not None]
    if len(values) < MIN_CELL:
        return None
    mean = sum(values) / len(values)
    sd = math.sqrt(sum((v - mean) ** 2 for v in values) / (len(values) - 1))
    return {"n": len(values), "mean": round(mean, 3), "sd": round(sd, 3)}


def proportion(flags: list[bool]) -> dict | None:
    if len(flags) < MIN_CELL:
        return None
    return {"n": len(flags), "percent": round(100.0 * sum(flags) / len(flags), 1)}


def side_of(row: dict) -> str | None:
    return {"1": "R", "2": "L"}.get(code(row.get("SIDE")))


def main(folder: str) -> None:
    oai = Release(folder)
    derive = lambda pid: int(pid) % 2 == 0  # derivation half; the rest is validation

    # ---- people
    people: dict[str, dict] = {}
    for row in oai.rows("Enrollees.txt"):
        people[row["ID"]] = {"sex": {"1": "male", "2": "female"}.get(code(row["P02SEX"])), "cohort": code(row["V00COHORT"])}
    for row in oai.rows("AllClinical00.txt"):
        person = people.setdefault(row["ID"], {})
        person.update(
            age=number(row.get("V00AGE")), weight=number(row.get("P01WEIGHT")), bmi=number(row.get("P01BMI")),
            height=(number(row.get("P01HEIGHT")) or 0) / 1000.0 or None,
        )
        for side in "RL":
            person[f"injury_{side}"] = code(row.get(f"P01INJ{side}"))
            person[f"surgery_{side}"] = code(row.get(f"P01KSURG{side}"))
            person[f"meniscectomy_{side}"] = code(row.get(f"P01MEN{side}"))

    # ---- knees: baseline and follow-up Kellgren-Lawrence grade
    def grades(suffix: str) -> dict[tuple[str, str], int]:
        best: dict[tuple[str, str], tuple[int, int]] = {}
        for row in oai.rows(f"kxr_sq_bu{suffix}.txt"):
            side, grade = side_of(row), number(row.get(f"V{suffix}XRKL"))
            if side is None or grade is None:
                continue
            rank = 0 if code(row.get("READPRJ")) == MAIN_XRAY_PROJECT else 1
            key = (row["ID"], side)
            if key not in best or rank < best[key][0]:
                best[key] = (rank, int(grade))
        return {key: value[1] for key, value in best.items()}

    baseline = grades("00")
    later = {label: grades(suffix) for label, suffix in FOLLOW_UP.items()}

    # ---- alignment (hip-knee-ankle angle from full-limb films at 12 months; OAI sign: negative is varus)
    hka: dict[tuple[str, str], float] = {}
    for row in oai.rows("flxr_kneealign_cooke01.txt"):
        side, angle = side_of(row), number(row.get("V01HKANGLE"))
        if side and angle is not None:
            hka[(row["ID"], side)] = -angle  # stored as degrees of varus

    result: dict = {
        "source": "Osteoarthritis Initiative, ASCII release, local copy",
        "note": f"Aggregates only. Cells with fewer than {MIN_CELL} observations are null. Participants split by ID parity into derivation (even) and validation (odd) halves.",
    }

    # ---- A. population inputs (derivation half)
    population = {}
    for sex in ("female", "male"):
        group = [p for pid, p in people.items() if p.get("sex") == sex and derive(pid)]
        population[sex] = {
            "age_years": summary([p.get("age") for p in group]),
            "body_mass_kg": summary([p.get("weight") for p in group]),
            "height_m": summary([p.get("height") for p in group]),
            "bmi": summary([p.get("bmi") for p in group]),
        }
    result["population_derivation_half"] = {
        "caveat": "OAI enrolled people aged 45 to 79 with or at risk of knee OA; not general-population values.",
        **population,
    }

    # ---- B. alignment by sex, knees without radiographic OA at baseline (derivation half)
    alignment = {}
    for sex in ("female", "male"):
        values = [angle for (pid, side), angle in hka.items()
                  if derive(pid) and people.get(pid, {}).get("sex") == sex and baseline.get((pid, side), 9) <= 1]
        alignment[sex] = summary(values)
    result["alignment_varus_deg_kl0_1_derivation_half"] = {"caveat": "Hip-knee-ankle angle at the 12-month visit; positive is varus.", **alignment}

    # ---- C. baseline grade distribution (all knees)
    counts = defaultdict(int)
    for grade in baseline.values():
        counts[grade] += 1
    result["baseline_kl_grade_counts_all_knees"] = {str(k): counts[k] for k in sorted(counts)}

    # ---- D. incident radiographic OA among knees at grade 0 or 1 at baseline (validation half)
    def strata(pid: str, side: str) -> dict[str, str | None]:
        person = people.get(pid, {})
        bmi, angle = person.get("bmi"), hka.get((pid, side))
        return {
            "all": "all",
            "sex": person.get("sex"),
            "bmi": None if bmi is None else ("under 25" if bmi < 25 else "25 to 30" if bmi < 30 else "30 and over"),
            "baseline_grade": str(baseline[(pid, side)]),
            "injury_history": {"1": "yes", "0": "no"}.get(person.get(f"injury_{side}") or ""),
            "surgery_history": {"1": "yes", "0": "no"}.get(person.get(f"surgery_{side}") or ""),
            "meniscectomy_history": {"1": "yes", "0": "no"}.get(person.get(f"meniscectomy_{side}") or ""),
            "alignment": None if angle is None else ("varus over 2" if angle > 2 else "valgus over 2" if angle < -2 else "within 2"),
        }

    incident = {}
    for label in ("48m", "96m"):
        cells: dict[tuple[str, str], list[bool]] = defaultdict(list)
        for (pid, side), grade in baseline.items():
            if derive(pid) or grade > 1 or (pid, side) not in later[label]:
                continue
            reached = later[label][(pid, side)] >= 2
            for factor, level in strata(pid, side).items():
                if level is not None:
                    cells[(factor, level)].append(reached)
        table: dict[str, dict] = defaultdict(dict)
        for (factor, level), flags in sorted(cells.items()):
            table[factor][level] = proportion(flags)
        incident[label] = table
    result["incident_kl2_among_kl0_1_validation_half"] = {
        "caveat": "Knees with a reading at that visit only; no adjustment for loss to follow-up or for two knees per person.",
        **incident,
    }

    # ---- E. cartilage thickness: baseline level by sex, and one-year change by baseline grade (derivation half)
    def thickness(suffix: str) -> dict[tuple[str, str, str], dict[str, float]]:
        table = {}
        for row in oai.rows(f"kmri_qcart_eckstein{suffix}.txt"):
            side = side_of(row)
            if side is None:
                continue
            values = {name: number(row.get(f"V{suffix}{var}")) for name, var in THICKNESS.items()}
            table[(row["ID"], side, code(row.get("READPRJ")) or "")] = values
        return table

    year0, year1 = thickness("00"), thickness("01")
    levels = {}
    for sex in ("female", "male"):
        levels[sex] = {
            name: summary([values[name] for (pid, side, _), values in year0.items()
                           if derive(pid) and people.get(pid, {}).get("sex") == sex and baseline.get((pid, side), 9) <= 1])
            for name in THICKNESS
        }
    change = {}
    for grade in range(5):
        change[str(grade)] = {}
        for name in ("medial_compartment_mean_thickness_mm", "lateral_compartment_mean_thickness_mm"):
            deltas = []
            for key, start in year0.items():
                pid, side, _ = key
                if not derive(pid) or baseline.get((pid, side)) != grade or key not in year1:
                    continue
                if start[name] is not None and year1[key][name] is not None:
                    deltas.append(year1[key][name] - start[name])
            change[str(grade)][name] = summary(deltas)
    result["cartilage_thickness_derivation_half"] = {
        "caveat": "Quantitative MRI was read for selected subsets, not the whole cohort. Variable meanings inferred from names; confirm against OAI documentation.",
        "baseline_kl0_1_by_sex": levels,
        "one_year_change_mm_by_baseline_kl": change,
    }

    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps(result, indent=1))


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else os.environ["OAI_DATA_DIR"])
