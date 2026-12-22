# Weight loss, exercise and GLP-1 drugs: effects on osteophytes and knee structure

Date: 2026-12-22. Keys refer to `references/references.yaml`.

**Question.** Has any diet, exercise, surgical or GLP-1 weight-loss study measured osteophytes or structural progression? The model lets osteophytes shrink once their drivers stop (`bone.osteophyte_resorption_per_year` 0.15, in PR #3), on the understanding that nobody had looked.

## Short answer

1. **Osteophytes have been measured in at least two randomised trials, and neither found an effect.** One tested diet plus exercise, the other strength training. The diet trial achieved little weight loss, so it does not rule out an effect of large, sustained loss.
2. **No human GLP-1 study found here reports osteophytes.** Two report cartilage: one observational cohort (slower loss) and one 20-person pilot (thicker cartilage). Neither settles progression.
3. **Osteophytes rarely shrink.** In the one cohort that measured this directly, the MRI osteophyte score fell in 1% of people over 2.6 years. The model gave 11%, and 2% after the refit in PR #6.
4. **Surgical unloading did not shrink them.** They grew after joint distraction and after tibial osteotomy.
5. **The model agrees with both null trials, but weakly.** It predicts a modest benefit from 10 to 20% sustained loss, which no trial has tested (see Virtual weight-loss trials).
6. **A trial that will answer this is running.** TOPS (n=1,230, 4 years of diet and exercise) has MRI structure, including osteophytes, as its primary outcome. Primary completion is July 2029.

## Studies that measured osteophytes

| Study | Design | Osteophyte result | Key |
|---|---|---|---|
| PROOF, diet and exercise | RCT, 2.5 years, 687 knees of 347 women, BMI 27 or over, no clinical OA | Progressed in 16% (56/351) with the programme and 19% (63/336) without; adjusted OR 0.92 (0.57 to 1.49) | landsmeer2016_proof_mri, landsmeer2021_thesis |
| PROOF, by actual weight change | Same women, observational | Lost 9 kg on average (88 knees) vs stable weight: tibiofemoral 17% vs 13%, OR 1.30 (0.56 to 3.02); patellofemoral 11% vs 7%, OR 1.14 (0.43 to 3.02) | landsmeer2018_weight_change, landsmeer2021_thesis |
| PROOF, 6.6 years, by weight lost in year 1 | Same trial, exploratory: 69 knees whose owner lost 5 kg or 5% in year 1 vs 408 others | New grade 2 or higher (a definite osteophyte) in 6% vs 16%, OR 0.28 (0.08 to 0.94); weaker and not significant after filling in missing data. By randomised arm: 14% vs 16%, OR 0.91 (0.48 to 1.72) | landsmeer2021_thesis |
| Strength training vs range of motion | RCT, 30 months, 221 older adults | Grade rose in 36% vs 33% of knees with OA, and 12% vs 11% of knees without | mikesky2006_strength |
| OAI, MOST and CHECK pooled | Observational, 4 to 5 years, 9,683 knees without OA and 6,075 with | Each BMI unit gained went with more new medial femoral osteophytes, OR 1.07 (1.03 to 1.12), and each unit lost with fewer; no association laterally | salis2023_bmi_decrease |
| Exercise vs partial meniscectomy (OMEX) | RCT, 5 years, 140 adults with a meniscal tear | Surgery vs exercise: medial RR 1.15 (0.79 to 1.68), lateral 0.77 (0.42 to 1.42). No untreated arm | berg2020_omex |
| Joint distraction; tibial osteotomy | Cohorts, 2 years, n=58 and about 37 | Area grew 6.2 and 7.0 mm² (both p<0.004); untreated CHECK knees 2.1 mm² (p=0.21) | jansen2021_unloading_osteophytes |

In PROOF only 28% of women kept to the programme, and those lost 1.4 kg on average. The interval still allows roughly 40% less progression or 50% more. The pooled cohorts and the 6.6-year PROOF comparison both suggest that people who lose weight develop fewer osteophytes. Neither compares randomised groups, so they cannot separate weight loss from its causes, and slower growth is not shrinkage.

One finding bears on the meniscus module: in PROOF, meniscal **extrusion** progressed less with diet and exercise plus placebo than with placebo alone (12% vs 22%, OR 0.50, 0.27 to 0.92). It was the only MRI feature that differed.

## Studies that measured other structure, not osteophytes

| Study | Weight loss | Result | Key |
|---|---|---|---|
| IDEA, RCT, 18 months, diet with or without exercise vs exercise | about 10% vs 2% | No difference in joint space (p=0.79) or cartilage thickness (p=0.42) | hunter2015_idea |
| CAROT, RCT, 1 year of maintenance after a 16-week diet, 192 people | Regained 1 to 7 kg | No difference in cartilage, synovitis or effusion; more bone marrow lesions with exercise | henriksen2014_carot |
| Bariatric surgery or medical management, 1 year, 75 people | 20% or more vs less | Structure barely changed; no association with weight loss | jafarzadeh2018_weight_loss |
| OAI, observational, 4 years, 640 people | over 10%, 5 to 10%, stable | Cartilage score worsened by 1.0, 1.6 and 2.3 | gersing2017_weight_loss |

The trials are null at 12 to 18 months and the cohorts are favourable at 4 years. Either structure responds slowly, or people who lose weight differ in other ways.

## GLP-1 drugs

| Study | Result | Limits | Key |
|---|---|---|---|
| Shanghai cohort: 233 users, 1,574 non-users, type 2 diabetes | Medial cartilage loss slower by 0.02 mm; knee surgery 1.7% vs 5.9% | Observational | zhu2023_glp1_cohort |
| Semaglutide plus hyaluronic acid vs hyaluronic acid, 24 weeks, about 20 people | Cartilage about 17% thicker vs under 1% | Tiny; no control for weight loss. Human figures are from press reports; the paper was not readable | qin2026_semaglutide |
| Same paper, obese mice with OA | Less osteophyte formation and cartilage damage than mice fed the same amount | Mice; prevention, not reversal | qin2026_semaglutide |

So progression outcomes with GLP-1 drugs do exist, but they are weak and cover cartilage and surgery only. Registry entries checked:

| Trial | Structure outcome |
|---|---|
| Liraglutide MRI substudy (NCT02928679, completed 2019) | Synovitis, bone marrow lesions and cartilage T2; not osteophytes. No results found |
| Retatrutide, TRIUMPH-4 (NCT05931367, completed) | None listed |
| Tirzepatide, STOP KNEE-OA (NCT06191848, due 2027) | None; knee replacement is primary |
| Berobenatide, VESPER-OA 1 (NCT07919678, due 2028) | None listed |
| Diet and exercise, TOPS (NCT05946044, due 2029) | MRI score including osteophytes, primary |

The liraglutide substudy already has MRI scans a year apart from a randomised trial, so its osteophytes could in principle be scored.

## What this means for the model

**How often osteophytes shrink.** TASOAC scored osteophytes on MRI in 413 people from the general population, 2.6 years apart (zhu2018_osteophyte_history). The same comparison in the model of PR #3 (commit ff58b3d, 500 virtual people aged 51 to 80):

| | Increased | Stable | Decreased |
|---|---|---|---|
| TASOAC | 46% | 53% | **1%** |
| Model, resorption 0.15 (current) | 19% | 70% | **11%** |
| Model, resorption 0.03 | 22% | 76% | **3%** |
| Model, no resorption | 23% | 77% | **0%** |

Run with `experiments/score_osteophyte_shrinkage.py`. The model's score sums 3 compartments and TASOAC's sums 14 sites, so "increased" is not comparable; a finer score would show more decreases in the model, not fewer. Whether TASOAC's reader knew the order of the scans is not stated, and knowing it would hide some shrinkage.

- **The current rate is too fast.** TASOAC fits a rate nearer 0.03 per year or below. The 0.15 value was chosen to fit new OA from grade 0 in OAI, so lowering it reopens that gap, which would then need another explanation.
- **Risk factors were rarely removed in TASOAC.** Shrinkage after a driver is truly removed is not excluded, but the unloading surgery results argue against assuming it.
- **For a weight-loss prediction,** the supportable claim is slower osteophyte growth, not regression. Run it with resorption at 0, 0.03 and 0.15 and show how much of the benefit rests on the assumption.
- **Tests to add:** PROOF (small loss, no osteophyte effect at 2.5 years, less extrusion; possibly less new grade 2 at 6.6 years after early loss of 5%) and IDEA (10% loss, no joint-space effect at 18 months). A model that predicts a large structural benefit in either is wrong.

## Virtual weight-loss trials

`experiments/score_weight_loss_trials.py` runs PROOF and IDEA in the model of PR #3 (commit 02ea07b). Each virtual person enters at the trial's age, BMI and grade, then is copied into arms that differ only in weight lost: 0, 2, 10 or 20%, reached over 6 months and then held. PROOF used 1,200 people and IDEA 500, seed 1. These figures predate the refit of the shrinkage rate; see After the refit below.

**PROOF.** Percent of knees; the 2% arm is closest to what the trial achieved.

| Measure | Shrinkage rate | No loss | 2% | 10% | 20% | Published |
|---|---|---|---|---|---|---|
| Tibiofemoral osteophyte up, 2.5 y | 0 | 21.6 | 21.1 | 20.4 | 20.4 | 19 control, 16 programme |
| | 0.03 | 20.7 | 20.2 | 18.4 | 18.0 | |
| | 0.15 | 16.3 | 15.5 | 13.8 | 12.6 | |
| Tibiofemoral osteophyte up, 6.6 y | 0 | 48.2 | 47.6 | 44.7 | 41.0 | not reported |
| | 0.03 | 43.2 | 42.3 | 38.2 | 33.5 | |
| | 0.15 | 31.2 | 30.3 | 25.7 | 20.6 | |
| New grade 2 or higher, 6.6 y | 0 | 31.3 | 31.0 | 28.5 | 25.0 | 16 control, 14 programme |
| | 0.03 | 27.6 | 27.3 | 24.2 | 20.7 | |
| | 0.15 | 18.5 | 17.9 | 14.5 | 10.9 | |
| Meniscal extrusion up, 2.5 y | 0.03 | 1.5 | 1.5 | 1.5 | 1.2 | 22 placebo, 12 programme + placebo |

The published osteophyte figure may include the patellofemoral joint, so its level is a loose comparison. The standard error of each 10% vs no-loss difference is 0.5 to 0.8 points. A second seed at 0.03 gave the same pattern (new grade 2 or higher at 6.6 years: 28.9, 27.9, 25.2, 20.8).

**IDEA.** With 10% loss, medial cartilage thinned by 0.07 mm over 18 months (0.08 at rate 0.15), the same as with no loss to within 0.001 mm. Published: 0.10 mm with diet and 0.05 with exercise alone, no significant difference.

What this shows:

- **The model agrees with both null trials, but the agreement is weak evidence.** In PROOF the weight loss was too small to matter. In IDEA the model's cartilage hardly responds to body weight at all, so it would predict no benefit from any loss.
- **Large, sustained loss slows new osteophytes in the model.** At rate 0.03, 10% loss cuts new grade 2 or higher at 6.6 years by about an eighth, and 20% by a quarter. This is a prediction from an untested mechanism, not evidence that it happens.
- **Most of that benefit does not need shrinkage.** The absolute fall in tibiofemoral progression at 6.6 years with 10% loss is 3.4, 5.0 and 5.5 points at rates 0, 0.03 and 0.15.
- **The benefit does not depend on the assumed link between BMI and synovitis episodes.** With that link removed (rate 0.03), 10% loss still lowers new grade 2 or higher from 27.1% to 23.2%.

Faults found:

1. **Too little extrusion.** About 1 to 2% of knees progress in 2.5 years, against 12 to 22% in PROOF, and weight does not change it. The model only extrudes a meniscus after a tear.
2. **Too much new grade 2 at the lower rates.** 28% at rate 0.03 against 16% in PROOF. Rate 0.15 fits this better (18%), the opposite of TASOAC, so slowing shrinkage alone will not fix the model; osteophyte growth must also slow.
3. **The tissue re-adapts to a new weight at once.** `habitual_person` recomputes the mass the joint is built for from current mass, cancelling part of the unloading. Holding it at the old mass makes the benefit slightly larger (new grade 2 or higher at 10% loss: 23.0% instead of 24.2%).
4. **Losing weight can grow osteophytes.** Bone turnover is the absolute change in density, so bone thinning after unloading counts as a growth signal. With synovitis episodes off, patellofemoral progression at 2.5 years rises from 4.1% to 5.7% with 20% loss; with the turnover term also off, it falls instead.

### After the refit

PR #6 (commit c9fa0d0) set the shrinkage rate to 0.03, halved turnover-driven osteophyte growth and synovitis episodes, and shortened the bone response to meniscal loss to 5 years. PROOF and IDEA were not used in that refit. PROOF was rerun with 1,200 people and seeds 1 and 2 (averaged below), IDEA with 500.

| PROOF measure | No loss | 2% | 10% | 20% | Published |
|---|---|---|---|---|---|
| Tibiofemoral osteophyte up, 2.5 y | 15.8 | 15.4 | 14.5 | 14.2 | 19 control, 16 programme |
| New grade 2 or higher, 6.6 y | 22.5 | 21.6 | 18.4 | 15.2 | 16 control, 14 programme |
| Meniscal extrusion up, 2.5 y | 2.4 | 2.4 | 2.4 | 2.2 | 22 placebo, 12 programme + placebo |

- **Both null trials still agree, for the same weak reasons.** IDEA cartilage loss is 0.07 mm in every arm.
- **The excess of new grade 2 is smaller but not gone:** 22% against 16%.
- **The predicted benefit holds:** new grade 2 or higher falls by about a fifth with 10% loss and a third with 20%.
- **Osteophytes now shrink in 2% of people over 2.6 years** (n=1,000), against 1% in TASOAC.
- **Faults 1 and 3 are unchanged.** Fault 4 is weaker, because the turnover term was halved, but not fixed.

Virtual people carry their trial BMI from age 20, which overstates lifetime load.

No parameters were changed in this pass.

## Limits of this search

- PubMed, ClinicalTrials.gov and web searches by one reader; not a systematic review. Studies that scored osteophytes without saying so in the abstract could be missed.
- The PROOF osteophyte counts are from tables in Landsmeer's thesis (chapters 2 and 3), checked against the PDF. The scorers recorded improvement as well as progression, but the thesis reports only progression, so PROOF gives no shrinkage rate.
- The pooled-cohort osteophyte OR is from a news report of the paper; the abstract confirms the direction and that it was medial only. The strength-training osteophyte counts are from a web copy of the full text.
- Excluded: a 2026 cohort of 400 adults reporting large structural benefit from weight loss (doi 10.18231/j.ijor.18254.1782817819), because its table captions say the values are "illustrative simulated data".
