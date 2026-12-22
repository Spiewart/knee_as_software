"""Checks of the NHANES III script on made-up records. No real readings are used."""

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "nhanes"))
from derive_nhanes import estimate, read, summarise  # noqa: E402


def exam_line(person, age, sex, bmi, weight, stratum="01", psu="1"):
    line = [" "] * 1600
    for first, text in ((1, f"{person:>5}"), (15, str(sex)), (16, str(age)), (47, psu), (48, stratum),
                        (221, f"{weight:>9.2f}"), (1524, f"{bmi:>4}")):
        line[first - 1:first - 1 + len(text)] = text
    return "".join(line)


def film_line(person, right, left, replaced_right="0", replaced_left="0"):
    return f"{person:>5}{right}{left}" + "0" * 18 + replaced_right + replaced_left


def test_read_keeps_usable_knees(tmp_path):
    (tmp_path / "xr.dat").write_text("\n".join([
        film_line(3, 0, 2), film_line(4, 8, 9), film_line(5, 9, 1, replaced_right="1"), film_line(6, 3, 3)]))
    (tmp_path / "exam.dat").write_text("\n".join([
        exam_line(2, 65, 1, "24.0", 10), exam_line(3, 60, 2, "31.2", 1234.5), exam_line(4, 70, 1, "24.0", 10),
        exam_line(5, 90, 1, "8888", 20), exam_line(6, 75, 1, "25.0", 0)]))
    knees = read(tmp_path)
    assert [(k["person"], k["oa"], k["replaced"]) for k in knees] == [(3, False, False), (3, True, False), (5, True, True), (5, False, False)]
    assert (knees[0]["band"], knees[0]["sex"], knees[0]["bmi"], knees[0]["weight"]) == ("60 to 69", "female", "30 and over", 1234.5)
    assert (knees[2]["band"], knees[2]["bmi"], knees[2]["stratum"], knees[2]["psu"]) == ("80 and over", None, "01", "1")


def knee(oa, weight=1.0, stratum="1", psu="1", **levels):
    return {"oa": oa, "weight": weight, "stratum": stratum, "psu": psu, "replaced": False, **levels}


def test_estimate_is_weighted_and_uses_the_survey_design():
    knees = [knee(True, 3.0, psu="1"), knee(False, 1.0, psu="2")]
    e = estimate(knees, {("1", "1"), ("1", "2")}, [(1.0, {})])
    assert e["percent"] == pytest.approx(75.0)
    # PSU scores are +-0.1875, so the standard error is 0.375; one degree of freedom gives t = 12.71.
    assert e["high"] - e["percent"] == pytest.approx(100 * 12.71 * 0.375)


def test_identical_sampling_units_give_no_width_and_differences_subtract():
    knees = [knee(oa, psu=p, sex=s) for p in "12" for s, oa in (("female", True), ("female", False), ("male", False))]
    e = estimate(knees, {("1", "1"), ("1", "2")}, [(1.0, {"sex": "female"}), (-1.0, {"sex": "male"})])
    assert e["percent"] == pytest.approx(50.0) and e["high"] == pytest.approx(e["low"])


def test_small_cells_are_left_out():
    knees = [knee(i % 2 == 0, psu="12"[i % 4 // 2], band=b, sex="female", bmi="under 25")
             for b, n in (("60 to 69", 40), ("70 to 79", 40), ("80 and over", 9)) for i in range(n)]
    labels = {r["label"] for r in summarise(knees)}
    assert "age 60 to 69" in labels and "age 80 and over" not in labels and "age standardised" not in labels
