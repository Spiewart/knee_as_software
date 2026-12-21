# Testing the model against CHECK

Written 2026-12-21, **before any CHECK data file was opened**. Only the dataset page, its conditions of use, and the published baseline paper (`wesseling2009_check`) had been read.

Results, added later: [check/README.md](../check/README.md). The first part of this page is unchanged; the second comparison was added below on the same day.

## Source and terms

- [CHECK, baseline and 9 to 10 years](https://doi.org/10.17026/dans-xu3-gcat), version 4.1. 1,002 people. Listed under CC BY 4.0 with unrestricted files.
- The conditions of use add: describe the study as in its cohort profile (`check2016_cohort`), name CHECK in the title of any article that uses only CHECK data, and include a set acknowledgement. CHECK also recommends emailing a manuscript to the study team before submission.
- Participant-level files stay out of this public repository. Only aggregates are committed, with cells of fewer than 10 knees suppressed.

## Question

Among knees at Kellgren-Lawrence grade 0 or 1 at entry, what share reach grade 2 or higher by years 2, 5, 8, and 10?

**Main comparison:** year 10, separately for knees starting at grade 0 and at grade 1.

**Secondary:** years 2, 5, and 8; and by sex and body mass index.

## Rules set in advance

- Unit: the knee, tibiofemoral grade. Knees need a grade at entry and at the follow-up visit. A knee replaced during follow-up counts as having reached grade 2 or higher.
- Confidence intervals are resampled by person, because two knees of one person are not independent.
- The comparison is by starting grade because the model starts too few knees at grade 1 (12 to 13% against 25% published). An overall figure is given with the model reweighted to the published mix of grades.
- No parameter is changed in response to CHECK. It is used for validation only.
- The primary model is the one in pull request 3, commit `4ad60d4`, with default settings. The model on `main` is shown for reference.

## Predictions

Percent of knees reaching grade 2 or higher, 3,000 virtual people, `experiments/score_check.py`. Full tables are in `check/predictions/`.

| Year | Grade 0, primary model | Grade 1, primary model | Reweighted overall, primary model | Grade 0, `main` | Grade 1, `main` |
|---|---|---|---|---|---|
| 2 | 0.1 | 17.8 | 4.9 | 0.1 | 17.4 |
| 5 | 1.2 | 40.8 | 11.8 | 1.4 | 40.3 |
| 8 | 3.6 | 55.5 | 17.6 | 4.2 | 60.2 |
| 10 | 6.2 | 65.4 | 22.1 | 6.2 | 68.8 |

The model expects almost no change from grade 0 in the first five years, and most grade 1 knees to progress by year 10. Against OAI it already fell short for grade 0, so the likely miss is too little early disease from grade 0.

## Known mismatches

- CHECK people entered with knee or hip pain. The model has no symptoms, so it cannot select for them.
- CHECK excluded known ligament or meniscus damage. The model includes silent meniscal tears at entry, as MRI studies find; results for virtual knees with intact menisci are listed separately.
- CHECK graders may use grade 1 differently from OAI graders.

# Second comparison: joint space width in mm

Written 2026-12-21, after the grade results were known and **before the year 2 and year 5 files were opened**. The entry file had been opened for age, sex, and body mass index only.

**Why.** CHECK's grades never fall between visits, so they may overstate mild new disease. The same films were also measured with software (Knee Images Digital Analysis), which gives joint space in mm and osteophyte area in square mm. The variable guide lists these measurements at entry, year 2, and year 5 only, so year 10 cannot be compared.

**Source.** [CHECK, baseline to 5 years](https://doi.org/10.17026/dans-xex-hzww), version 4, same licence and conditions of use.

**Part A: does the model lose joint space at the right rate?**

- Main comparison: mean change in medial joint space from entry to year 5, for knees starting at grade 0 and at grade 1.
- Secondary: year 2, and the lateral compartment.
- CHECK variables: mean medial and mean lateral joint space width. Intervals are resampled by person.
- Means are compared, not spread, because the measured spread includes positioning error, which the model leaves out.
- The model counts as consistent where its mean is inside the CHECK interval.

**Part B: is the new grade 2 disease in CHECK real?**

- Among knees at grade 0 at entry, compare those graded 2 or higher at year 5 with those graded 0 or 1.
- Main measure: change in total osteophyte area, summed over the four sites. Grade 2 is defined by an osteophyte, so this is the direct check. Secondary: change in medial and in minimum joint space.
- If the measured osteophyte area grows clearly more in the first group (interval for the difference above zero), the grades reflect real change at least in part. If not, much of the new grade 2 is likely to come from grading.
- Limit: it is not known whether the measurements were made without sight of the grades or visit order.

**Model version.** Pull request 3, commit `c30c3e8`, default settings, 3,000 virtual people. Later versions tuned to OAI should be compared separately and labelled. Nothing is tuned to CHECK.

Predicted change in joint space, mm (`check/predictions/joint_space_pr3_model.csv`):

| Year | Medial, from grade 0 | Medial, from grade 1 | Lateral, from grade 0 | Lateral, from grade 1 |
|---|---|---|---|---|
| 2 | -0.016 | -0.076 | -0.005 | -0.017 |
| **5** | **-0.047** | **-0.202** | -0.015 | -0.051 |
