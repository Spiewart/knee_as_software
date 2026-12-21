# CHECK aggregates and results

Comparison of the model with the CHECK study (Cohort Hip and Cohort Knee), run 2026-12-21. The [plan](../docs/check_plan.md) and the model's predictions were committed before the data were opened.

**No CHECK participant-level data is stored here.** `derive_check.py` makes the files in `aggregates/` from two tables downloaded from the archive.

## Result

Percent of knees at Kellgren-Lawrence grade 0 or 1 at entry that reach grade 2 or higher (95% interval for CHECK). The model is the one in pull request 3, commit `4ad60d4`.

| Year | From grade 0: model | From grade 0: CHECK | From grade 1: model | From grade 1: CHECK | Overall, same grade mix: model | Overall: CHECK |
|---|---|---|---|---|---|---|
| 2 | 0.1 | 4.3 (3.1 to 5.7) | 17.8 | 26.8 (22.8 to 31.1) | 4.9 | 10.3 |
| 5 | 1.2 | 16.7 (13.9 to 19.3) | 40.8 | 47.1 (41.8 to 52.1) | 11.8 | 24.9 |
| 8 | 3.6 | 25.5 (22.6 to 28.4) | 55.5 | 58.2 (53.1 to 63.3) | 17.6 | 34.3 |
| **10** | **6.2** | **45.7 (42.1 to 49.2)** | **65.4** | **79.3 (75.3 to 83.3)** | **22.1** | **54.7** |

1. **The model fails the main test for grade 0 knees.** It starts far too little new disease.
2. **Grade 1 knees are closer.** The model is within the CHECK interval at year 8 and below it at the other visits.
3. **The order of risk is right.** More disease with higher body mass index and in women, in both, by year 10.

## Checks added after seeing the data

These were not in the plan, so treat them as exploratory. The model figures come from a separate run of 3,000 virtual people.

| By year 10 | Model | CHECK |
|---|---|---|
| Grade 3 or higher or replaced, from grade 0 | 1.0% | 1.3% |
| Grade 3 or higher or replaced, from grade 1 | 30.5% | 10.8% |
| Grade 2 or higher **with an osteophyte scored 2 or more**, from grade 0 | not available | 23.8% |
| Grade 3 or higher at entry, all knees | 9.3% | 0.1% |

So the model has two opposite faults: early disease starts too rarely, and once started it advances to joint space narrowing too often. Adding more early disease without slowing the later step would make the second fault worse.

## Second comparison: measured joint space and osteophytes, entry to year 5

The [plan](../docs/check_plan.md) and predictions were committed before the year 2 and year 5 files were opened. Model: pull request 3, commit `c30c3e8`. Software measured these films, so they depend less on a reader's grade.

**Part B, is the new grade 2 disease real? At least partly.** Knees starting at grade 0:

| Change over 5 years | Graded 2 or higher at year 5 | Still grade 0 or 1 | Difference (95% interval) |
|---|---|---|---|
| Osteophyte area, mm2 | +3.20 (157 knees) | -0.25 (814 knees) | **3.45 (2.22 to 4.79)** |
| Medial joint space, mm | -0.32 (158) | -0.37 (835) | 0.05 (-0.09 to 0.19) |
| Minimum joint space, mm | -0.33 (158) | -0.17 (835) | -0.15 (-0.36 to 0.06) |

By the rule set in advance, the grades reflect real osteophyte growth at least in part. The signal is modest: exploratory figures show 30% of the new grade 2 knees grew more osteophyte than 90% of the other knees did, so for many individual knees the measurement does not confirm the grade.

**Part A, does the model lose joint space at the right rate? It misses every prediction, but this test turned out to be weak.**

| Change over 5 years, mm | Model | CHECK (95% interval) |
|---|---|---|
| Medial, from grade 0 | -0.05 | -0.36 (-0.41 to -0.31) |
| Medial, from grade 1 | -0.20 | -0.42 (-0.51 to -0.33) |
| Lateral, from grade 0 | -0.02 | +0.68 (0.57 to 0.79) |
| Lateral, from grade 1 | -0.05 | +0.77 (0.60 to 0.94) |

The lateral space in CHECK appears to widen by about 0.7 mm. Cartilage does not grow like that, so the measurements drift between visits, probably through knee position or method. The medial loss shares that uncertainty and should not be read as a cartilage loss rate. OAI thickness on MRI is the better source for the rate.

**What this says about the model (exploratory).** In the model, the few grade 0 knees that reach grade 2 lose about six times as much medial joint space as the rest (-0.26 against -0.04 mm). In CHECK they lose no more than the rest. So **early osteophytes appear in CHECK without extra joint space loss, while the model ties the two together.** That fits both faults seen in the grades: too few early osteophytes, then too much narrowing. Because CHECK is for testing only, this idea needs to be checked in OAI before the model is changed.

## Rerun on the revised model (2026-12-21)

Pull request 3, commit `513df84`, which lets osteophytes grow with age and after new meniscal loss, and ties them less to bone turnover. It was tuned to OAI and published targets, not to CHECK. Both comparisons were run with unchanged scripts and rules. **This run is not blind:** the revision was made after the first CHECK results were known, and its aim came partly from them.

| By year 10, percent unless stated | First version | Revised | CHECK |
|---|---|---|---|
| Grade 0 to grade 2 or higher | 6.2 | 6.7 | 45.7 |
| Grade 1 to grade 2 or higher | 65.4 | 46.7 | 79.3 |
| Overall, same grade mix | 22.1 | 17.5 | 54.7 |
| Grade 1 to grade 3 or higher (exploratory) | 30.5 | 22.0 | 10.8 |
| Knees at grade 1 at entry | 13 | 21 | 28 |
| Medial joint space change by year 5 from grade 0, mm | -0.05 | -0.04 | -0.36 (unreliable, see above) |
| Extra medial joint space loss by year 5 in knees going from grade 0 to 2, mm (exploratory) | 0.22 | 0.15 | -0.05 (-0.19 to 0.09) |

- **Better:** more knees sit at grade 1 at entry, fewer move on to narrowing, and early osteophytes are less tied to joint space loss.
- **Not better:** new disease from grade 0 is unchanged.
- **Worse:** progression from grade 1 to grade 2 moved further from CHECK, so the overall figure did too. This is partly a disagreement between cohorts: the revision was tuned to OAI, where 20.7% of grade 1 knees reached grade 2 by 4 years, against 47.1% in CHECK by 5 years. The higher risk in women is no longer reproduced (women 17.0%, men 18.9%), though that difference is within sampling noise.

The first version is `4ad60d4` for grades and `c30c3e8` for joint space. Tables: `predictions/revised_513df84_*.csv`.

## Limits

- **CHECK's grades probably overstate new disease.** Not one of 6,790 knee intervals between visits shows a lower grade, which is not credible for independent readings. The films were probably read together in known order, though the variable guide does not say so. Mild change is most exposed: many knees at grade 2 have only a small osteophyte, and the share of these knees at grade 2 or higher jumps from 36% to 56% between years 8 and 10. Even with the stricter osteophyte rule, CHECK is about four times the model for grade 0 knees.
- For context, 4.2% of grade 0 knees in the OAI validation half reached grade 2 by 4 years, against 16.7% at 5 years here. The model also falls short of OAI, by less.
- CHECK people had knee or hip pain at entry, which the model cannot select for.
- The entry grades in the current file (61% grade 0, 28% grade 1, 11% grade 2) differ from the published baseline (68%, 25%, 6%). The reason is not documented in the files read; these figures are per knee. The overall columns use the published mix for both, as planned.
- Grade 5 is not explained in the variable guide. It is read as a replaced knee: all other features of those knees are also coded 5, none leaves the code, and 36 of the 43 are recorded as replaced in the year 10 clinical file.
- Of knees at grade 0 or 1 at entry, 16% have no grade at year 10. No adjustment was made.

No parameter was changed in response to these results.

## Reproduce

```bash
python check/derive_check.py FOLDER_WITH_CHECK_TABLES
python check/derive_check_jsw.py FOLDER_WITH_CHECK_TABLES   # needs pandas
python experiments/score_check.py 3000
python experiments/score_check_jsw.py
```

## Source and acknowledgement

J.W.J. Bijlsma; J. Wesseling, 2015, "CHECK (Cohort Hip & Cohort Knee) data of baseline and 9-10 years follow-up", https://doi.org/10.17026/DANS-XU3-GCAT, DANS Data Station Life Sciences, V4. CC BY 4.0. Year 2 and 5 measurements are from the companion set, "CHECK (Cohort Hip & Cohort Knee) data of baseline to 5 years follow-up", https://doi.org/10.17026/dans-xex-hzww, V4. CC BY 4.0. The files in `aggregates/` are summaries made from it. The study is described in its cohort profile (`check2016_cohort`).

The CHECK-cohort study is funded by the Dutch Arthritis Foundation. Involved are: Erasmus Medical Center Rotterdam; Kennemer Gasthuis Haarlem; Leiden University Medical Center; Maastricht University Medical Center; Martini Hospital Groningen / Allied Health Care Center for Rheumatology and Rehabilitation Groningen; Medical Spectrum Twente Enschede / Ziekenhuisgroep Twente Almelo; Reade Center for Rehabilitation and Rheumatology; St. Maartens-kliniek Nijmegen; University Medical Center Utrecht and Wilhelmina Hospital Assen.
