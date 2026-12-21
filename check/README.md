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

## Limits

- **CHECK's grades probably overstate new disease.** Not one of 6,790 knee intervals between visits shows a lower grade, which is not credible for independent readings. The films were probably read together in known order, though the variable guide does not say so. Mild change is most exposed: many knees at grade 2 have only a small osteophyte, and the share of these knees at grade 2 or higher jumps from 36% to 56% between years 8 and 10. Even with the stricter osteophyte rule, CHECK is about four times the model for grade 0 knees.
- For context, 4.2% of grade 0 knees in the OAI validation half reached grade 2 by 4 years, against 16.7% at 5 years here. The model also falls short of OAI, by less.
- CHECK people had knee or hip pain at entry, which the model cannot select for.
- The entry grades in the current file (61% grade 0, 28% grade 1, 11% grade 2) differ from the published baseline (68%, 25%, 6%). The reason is not documented in the files read; these figures are per knee. The overall columns use the published mix for both, as planned.
- Grade 5 is not explained in the variable guide. It is read as a replaced knee, because all other features of those knees are also coded 5 and none leaves the code.
- Of knees at grade 0 or 1 at entry, 16% have no grade at year 10. No adjustment was made.

No parameter was changed in response to these results.

## Reproduce

```bash
python check/derive_check.py FOLDER_WITH_CHECK_TABLES
python experiments/score_check.py 3000
```

## Source and acknowledgement

J.W.J. Bijlsma; J. Wesseling, 2015, "CHECK (Cohort Hip & Cohort Knee) data of baseline and 9-10 years follow-up", https://doi.org/10.17026/DANS-XU3-GCAT, DANS Data Station Life Sciences, V4. CC BY 4.0. The files in `aggregates/` are summaries made from it. The study is described in its cohort profile (`check2016_cohort`).

The CHECK-cohort study is funded by the Dutch Arthritis Foundation. Involved are: Erasmus Medical Center Rotterdam; Kennemer Gasthuis Haarlem; Leiden University Medical Center; Maastricht University Medical Center; Martini Hospital Groningen / Allied Health Care Center for Rheumatology and Rehabilitation Groningen; Medical Spectrum Twente Enschede / Ziekenhuisgroep Twente Almelo; Reade Center for Rehabilitation and Rheumatology; St. Maartens-kliniek Nijmegen; University Medical Center Utrecht and Wilhelmina Hospital Assen.
