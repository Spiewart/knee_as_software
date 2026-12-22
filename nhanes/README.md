# NHANES III aggregates and results

Comparison of the model with knee films from the Third National Health and Nutrition Examination Survey, age 60 and over, 1991 to 1994. Run 2026-12-22. The [plan](../docs/nhanes_plan.md), this version's predictions, and the choice of version (pull request 3, commit `8d93e5a`) were committed before the readings were opened. Overall prevalence and prevalence by sex, per person, were already published, so those two comparisons were only partly blind.

`derive_nhanes.py` makes `aggregates/prevalence.csv` from two public files. No individual records are stored here.

## Result

**The model fails all four main comparisons.** Percent of knees at Kellgren-Lawrence grade 2 or higher, 4,846 knees of 2,426 people:

| Main comparison | Model | NHANES III (95% interval) | Inside? |
|---|---|---|---|
| Overall, age standardised | 39.8% | 31.0% (29.3 to 32.8) | No, too high |
| Age 80 and over minus 60 to 69 | +36.0 points | +16.3 (8.8 to 23.7) | No, too steep |
| Women minus men | -3.6 points | +8.6 (2.8 to 14.4) | No, wrong direction |
| Body mass index 30 and over minus under 25 | +23.5 points | +34.6 (25.7 to 43.4) | No, slightly too shallow |

The last miss is small: 2.2 points below the interval, with a simulation error of 2.0.

| Percent of knees | Model | NHANES III (95% interval) |
|---|---|---|
| Age 60 to 69 | 28.2 | 26.5 (23.6 to 29.4) |
| Age 70 to 79 | 46.0 | 32.4 (28.1 to 36.8) |
| Age 80 and over | 64.2 | 42.8 (37.0 to 48.6) |
| Women | 38.3 | 34.6 (31.4 to 37.8) |
| Men | 41.9 | 26.0 (22.4 to 29.7) |
| Body mass index under 25 | 29.3 | 17.6 (12.9 to 22.4) |
| Body mass index 25 to 30 | 40.0 | 29.7 (25.6 to 33.7) |
| Body mass index 30 and over | 52.8 | 52.2 (46.7 to 57.7) |

1. **The level is right in the 60s and then climbs too fast.** The excess is after 70.
2. **The excess is mostly in men,** by 16 points against 4 in women.
3. **Obese people match. Lean people have too much OA,** by 12 points. Something in the model produces OA with age regardless of weight, too strongly.

Leaving out replaced knees changes no conclusion.

## Against the earlier version

`8639e87`, before damage could come and go, predicted 47.4% overall, +31.8 points for age, -4.4 for sex, and +24.2 for body mass index. The new version is closer overall and at age 60 to 69 (28.2% against 36.1%). It is not better on age, sex, or body mass differences. No later version can be tested blind here.

## Checks

These were not in the plan.

- **The readings and weights are read correctly.** Counted per person, the same script's data give 37.9% overall, 42.6% in women, and 31.6% in men. The published figures are 37.4%, 42.1%, and 31.2% (`dillon2006_nhanes3`).
- **Body size does not explain the misses.** Mean body mass index in the survey is 27.1 in women and 27.2 in men, against about 27.1 and 27.5 in the model. Survey members aged 80 and over are leaner (about 25.7), which the model leaves out; that can explain only part of the excess at that age, because lean virtual people also have too much OA.

## Limits

- **One visit cannot separate ageing from birth cohort.** People aged 80 in 1991 may have been leaner through adult life than those aged 60, and those with severe disease may have been less able to attend. Either would flatten the survey's age difference, so the model's true excess with age may be smaller than it looks.
- Films were taken lying down, so narrowing and grade 3 or higher are not compared.
- The model simulates one knee per person and has no knee replacement.
- Four comparisons were made with no correction for multiple tests.

No parameter was changed in response to these results.

## Reproduce

```bash
python nhanes/derive_nhanes.py FOLDER   # xr.dat and exam.dat from CDC
python experiments/score_nhanes.py 4000 # with the model version to test
```

## Source

U.S. Department of Health and Human Services, National Center for Health Statistics. Third National Health and Nutrition Examination Survey, 1988 to 1994, Series 11, No. 11A (knee osteoarthritis X-ray data) and No. 1A (examination data). Hyattsville, MD: Centers for Disease Control and Prevention. https://wwwn.cdc.gov/nchs/nhanes/nhanes3/DataFiles.aspx
