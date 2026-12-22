# Joint fluid in the first six weeks after knee injury

Date: 2026-12-22. One paper, read in full with its supplements (journal pre-proof): `bruinen2026_acute_sf`. Used for **validation only**. No parameter was changed.

## Main limit: the samples are unpaired

Each person gave one synovial fluid sample: 370 people with an acute knee injury, sampled 0 to 42 days after it, and 101 reference people. The curves over time compare different people sampled on different days. The authors list this as a limitation.

- They support: the average level in people sampled in a given period, against reference knees.
- They do not support: how one knee changes, who resolves and who does not, or a decay rate or half-life. People sampled at two weeks may also differ from people sampled on day 0 (our inference; the paper does not test it).

Other limits:

- Results are not split by injury type. Most knees had an ACL injury with other damage; 28 had an isolated ACL injury and 9 an isolated meniscal injury.
- No fluid volume (so nothing about effusion size) and no OA outcome.
- Nearly all injured knees had bleeding into the joint. Some reference knees had symptoms with normal arthroscopy or radiographs.
- Protein levels are relative units. IL-6 was above the quantification limit in only 40% of reference samples, so its very large fold changes are imprecise.
- No correction for multiple testing; 37 of 94 markers fitted no profile.

## Values used

Age-adjusted fold change against reference (95% CI), from supplementary table S11. All periods are in `docs/validation/post_injury_fluid.csv`.

| Marker | Day 1 | Days 3 to 5 | Days 12 to 42 (median 14) |
|---|---|---|---|
| IL-6 | 2474 (1630 to 3757) | 327 (202 to 530) | 148 (89 to 246) |
| IL-8 | 24 (18 to 32) | 12 (8 to 16) | 5.5 (3.8 to 7.8) |
| TNF | 1.8 (1.6 to 2.0) | 1.7 (1.5 to 1.9) | 1.6 (1.4 to 1.8) |
| MMP-1 | 12 (8 to 18) | 83 (52 to 133) | 142 (86 to 233) |
| ARGS-aggrecan | 2.0 (1.5 to 2.7) | 9.0 (6.7 to 12.1) | 4.5 (3.3 to 6.1) |
| COMP | 2.2 (1.9 to 2.6) | 2.6 (2.2 to 3.2) | 2.0 (1.6 to 2.4) |

After adjusting for time since injury, ARGS-aggrecan tracked MMP-1 (standardized beta 0.74) but not IL-6 (-0.03).

## Comparison with the model

`python experiments/score_post_injury_fluid.py`: ACL rupture at 25, one average person, 0.25-day steps. Model as of main at 5c40686; PR 6 at 04fe44f gives the same cytokine row, and fragments within a few points.

| | Day 1 | Days 3 to 5 | Days 12 to 42 |
|---|---|---|---|
| IL-6, % of day 1 | 100 | 13 | 6 |
| IL-8, % of day 1 | 100 | 49 | 23 |
| TNF, % of day 1 | 100 | 92 | 89 |
| Model cytokine, % of day 1 | 100 | 50 | 5 |
| ARGS-aggrecan, % of days 3 to 5 | 22 | 100 | 50 |
| Model fragments, % of days 3 to 5 | 12 | 100 | 304 |

- **The model's cytokine is one lumped species and is not directly comparable with IL-6 alone.** The measured markers diverge: some fall quickly, TNF barely moves, and MMP-1 is highest in the last period. The model falls more slowly than IL-6 at first and matches it at two weeks; it matches IL-8 at days 3 to 5 and is lower at two weeks. One decay constant cannot follow all of them, so this is not a reason to change `fluid.cytokine_half_life_days`.
- **Model fragments rise too late:** they peak on day 23, against days 3 to 5 for ARGS-aggrecan. Only the timing can be compared. Model fragments count net matrix loss, so a healthy knee releases almost none and a fold change has no meaning.
- For change beyond six weeks, `struglics2015_acl_cytokines` is the better source, because it sampled the same people repeatedly over five years.

## The early pulse does not explain excess OA after injury

Share of virtual knees with tibiofemoral grade 2 or higher at 15 years (PR 6 at 69002d7, n = 1000 per arm, injury at 26):

| | ACL rupture only | ACL rupture and meniscectomy |
|---|---|---|
| Default pulse | 83.0% | 98.1% |
| No cytokine or effusion pulse | 82.6% | 98.1% |
| Three times the cytokine pulse | 84.8% | 98.3% |

Switching off osteophyte growth from instability and from meniscal loss lowers the ACL-only figure to 45%. The excess is therefore mostly mechanical in origin, and these data cannot correct it.

## Possible later step

Add a cartilage turnover output that counts aggrecan released by normal turnover as well as net loss, so that it can be compared with ARGS-aggrecan. It should be an observed output only. Fragments drive synovial activation in the model, so feeding turnover into that pool would inflame every healthy knee and require recalibration.
