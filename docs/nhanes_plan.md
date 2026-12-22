# Testing the model against NHANES III

Written 2026-12-22, **before the knee readings were opened**. The readings have not been downloaded.

Results, added later: [nhanes/README.md](../nhanes/README.md).

## What is already known

This test is independent, but only partly blind. The main results were published in 2006 (`dillon2006_nhanes3`), counting **people** with grade 2 or higher in at least one knee, age 60 and over:

- 37.4% overall; 42.1% of women and 31.2% of men.
- Higher odds with greater age and with a body mass index of 30 or more.

Still unknown to us: prevalence per knee, and how large the age and body mass differences are.

The file documentation was read with its counts masked. A few counts of 8 or fewer, and one or two of 88, for single osteophyte and sclerosis scores were seen. No count of Kellgren-Lawrence grades was seen.

## Source

- [NHANES III public files](https://wwwn.cdc.gov/nchs/nhanes/nhanes3/DataFiles.aspx), Series 11: No. 11A (`xr.dat`, knee readings) and No. 1A (`exam.dat`, age, sex, body mass index, survey design).
- Only films from the second phase (1991 to 1994) were read. Grade 2 means a definite osteophyte, with or without possible narrowing.
- Films were taken lying down. Joint space narrowing, and so grade 3 and above, is **not compared**.
- The files are public, but only aggregates are committed. Quantities that rest on a group of fewer than 10 knees are left out.

## Main comparisons

Percent of knees at grade 2 or higher, age 60 and over:

1. Overall, age standardised.
2. Age 80 and over minus age 60 to 69.
3. Women minus men.
4. Body mass index 30 and over minus under 25.

The model agrees on a comparison if its value is inside the survey's 95% interval. Values by age band, sex, body mass, and age within sex are secondary.

## Rules set in advance

- **Unit:** the knee, because the model simulates one knee per person. The published figures are per person and are at least as high as a per-knee figure, so they are not used for scoring.
- **Age standardising:** fixed weights of 0.50, 0.35, and 0.15 for ages 60 to 69, 70 to 79, and 80 and over, for both survey and model. These are round numbers chosen in advance, not census values.
- **Survey weights:** phase 2 examination weight (`WTPFEX2`). Intervals use the phase 2 strata and sampling units (Taylor linearisation), which also covers two knees of one person.
- **Replaced knees** count as grade 2 or higher. A second set leaves them out. The model has no knee replacement.
- **Left out:** knees coded blank or unreadable. People with no body mass index stay in the other comparisons.
- **Nothing is tuned to NHANES III.** The readings are opened once, for one named model version. Any later version is compared separately and labelled as no longer blind.

## Predictions, first version

Pull request 3, commit `8639e87`, default settings, 4,000 virtual people, `experiments/score_nhanes.py`. Full table: `nhanes/predictions/pr3_8639e87.csv`. The error is from simulating a limited number of people.

| Comparison | Model | Simulation error |
|---|---|---|
| **Overall, percent of knees** | 47.4 | 0.8 |
| **Age 80 and over minus 60 to 69, points** | +31.8 | 1.8 |
| **Women minus men, points** | -4.4 | 1.7 |
| **Body mass index 30 and over minus under 25, points** | +24.2 | 2.0 |

**Expected misses, from the published results alone.** The model is too high: the share of knees affected cannot exceed the 37.4% of people affected (replaced knees may add slightly to this), yet the model gives 47%. It also has more disease in men, where the survey found more in women. So for this version only comparisons 2 and 4 are real tests.

If a different model version is used, its predictions are added here and committed before the readings are opened.

## Predictions, version where damage comes and goes

Added 2026-12-22, **readings still not opened**. Pull request 3, commit `8d93e5a`, default settings, same script and number of people. Full table: `nhanes/predictions/pr3_8d93e5a.csv`.

| Comparison | Model | Simulation error |
|---|---|---|
| **Overall, percent of knees** | 39.8 | 0.8 |
| **Age 80 and over minus 60 to 69, points** | +36.0 | 1.8 |
| **Women minus men, points** | -3.6 | 1.6 |
| **Body mass index 30 and over minus under 25, points** | +23.5 | 2.0 |

From the published results alone, this version is closer overall but still too high, and still has more disease in men.

The remodelling rate was then accepted as plausible, so `8d93e5a` is **the version for the blind test**.

## Known mismatches

- Virtual people have the registry's default body size, which is a guess and does not change with age. The body mass comparison is less affected than the overall figure.
- The model leaves out race and ethnicity and occupation, both linked to knee OA in the survey.
- People too ill to travel to the examination centre were not X-rayed.
