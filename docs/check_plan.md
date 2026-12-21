# Testing the model against CHECK

Written 2026-12-21, **before any CHECK data file was opened**. Only the dataset page, its conditions of use, and the published baseline paper (`wesseling2009_check`) had been read.

Results, added later: [check/README.md](../check/README.md). The rest of this page is unchanged.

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
