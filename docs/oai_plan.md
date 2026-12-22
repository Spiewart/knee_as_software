# Using the Osteoarthritis Initiative (OAI)

Status: first aggregates produced (2026-12-20). See `oai/README.md` and `oai/aggregates/`.

## Ground rules

- OAI participant-level data stays out of this repository, which is public. Only aggregate results (means, rates, proportions with their n) are committed here.
- All OAI loading and derivation is done in the separate oai-analytics repository, in its `knee_model_inputs` analysis. Nothing here reads OAI files directly.
- Each aggregate is recorded like any other source: a reference entry for the OAI dataset and release, the variable names used, and the script that produced it.

## What OAI can and cannot do for this model

OAI enrolled adults aged 45 to 79 with or at risk of knee OA and followed them for years. It observes the late part of the course the model simulates.

| Use | OAI files (ASCII release) | Model quantity |
|---|---|---|
| Derive | `AllClinical`, `Enrollees`, `SubjectChar` | Body mass, height, sex, age distributions; injury and surgery history |
| Derive | `kxr_fta_duryea`, `flxr_kneealign_*` | Alignment distribution by sex |
| Derive | `Accelerometry`, `AccelDataByDay`, step files | Steps per day distribution |
| Derive | `kMRI_QCart_Eckstein` | Cartilage thickness by plate and sex; rate of thickness loss |
| Derive | `kxr_qjsw_duryea` | Rate of joint space loss |
| Validate | `kxr_sq_bu` | Incident and progressive radiographic OA by Kellgren-Lawrence grade |
| Validate | `kMRI_SQ_MOAKS_BICL`, `kmri_sq_BLKSBML_bicl` | Meniscal damage and extrusion, bone marrow lesions, synovitis and effusion against later cartilage loss |
| Validate | `AllClinical` strength measures | Quadriceps strength against later structural change |
| Validate | `Biomarkers`, `Biospec_FNIH_*` | Serum and urine turnover markers against matrix-loss outputs (indirect) |

Limits to keep in view:

- No observation before or at the time of injury; injury and surgery history are self-reported and often undated.
- No synovial fluid measurements, so the inflammatory inputs cannot be derived from OAI.
- Quantitative MRI and semi-quantitative MRI readings exist for subsets selected for particular studies, not for the whole cohort, so they are not population-representative without care.
- Enrolment was enriched for risk factors, so prevalence in OAI is not general-population prevalence.

## Proposed first analyses

1. Population inputs: distributions of body mass, height, alignment, and steps per day by sex, to replace the guessed `population.*` entries.
2. Cartilage thickness by plate and sex in knees without radiographic OA, and annual thickness change by baseline grade, to constrain `cartilage.thickness_*` and the wear rate.
3. A validation scorecard in the same form as `experiments/score_targets.py`: for people free of radiographic OA at baseline, the proportion reaching grade 2 or higher at 4 and 8 years, split by sex, body mass index, alignment, and reported prior injury or surgery. The model is run on virtual people matched to those strata.

Split derivation and validation by participant, so the same people are not used for both.

## First results (2026-12-20)

Derived inputs now in the registry:

- Cartilage thickness by sex and compartment (tibia plus central femur): medial 3.22 mm in women and 3.94 mm in men; lateral 3.53 and 4.27 mm (one value per knee).
- Alignment by sex among knees without radiographic OA: 0.31 degrees varus in women, 1.73 in men, SD about 2.65.
- One-year change in medial compartment thickness by baseline grade: the spread between knees is several times the mean at every grade (for example grade 2: -0.038 mm, SD 0.180; grade 3: -0.087 mm, SD 0.199; one value per knee). This is the heterogeneity the model does not yet reproduce.

Validation, `experiments/score_oai.py` (uncalibrated model, uninjured virtual people with OAI body size):

| Knees at grade 0 or 1 reaching grade 2 or higher by 48 months | OAI | Model |
|---|---|---|
| All | 9.5% | 2.1% |
| Women | 11.1% | 1.9% |
| Men | 7.2% | 2.3% |
| Baseline grade 0 | 4.2% | 0.0% |
| Baseline grade 1 | 20.7% | 13.0% |
| BMI under 25 | 5.7% | 0.8% |
| BMI 30 and over | 13.7% | 4.0% |
| Varus over 2 degrees | 13.2% | 4.2% |
| Valgus over 2 degrees | 11.8% | 0.4% |
| Within 2 degrees | 7.9% | 1.3% |

Reading: the model has the direction right for body mass, varus alignment, and baseline grade, but its incidence is about a quarter of that observed. It misses the excess in women and the risk with valgus alignment entirely. Part of the gap is the population: OAI enrolled people at raised risk, many with symptoms or prior injury, and the virtual cohort is uninjured. In OAI only 56% of knees were at grade 0 or 1 at baseline, against 90% of virtual knees.

Reported knee injury history made little difference in OAI (10.1% against 9.1% at 48 months), which may reflect how injury was recorded more than its real effect.

## Second results (2026-12-20, after the structural changes)

Changes: load index, spontaneous meniscal tears, osteophyte growth from instability and
meniscal loss, and a between-person osteophyte propensity. All new values are guesses;
none was fitted to the figures below. 1,200 virtual people, `experiments/score_oai.py`.

| Incident grade 2 or more at 48 months | OAI | Model before | Model now |
|---|---|---|---|
| All knees at grade 0 or 1 | 9.5% | 2.1% | 7.8% |
| Women | 11.1% | 1.9% | 8.3% |
| Men | 7.2% | 2.3% | 7.1% |
| Baseline grade 0 | 4.2% | 0.0% | 1.0% |
| Baseline grade 1 | 20.7% | 13.0% | 39.0% |
| Body mass index under 25 | 5.7% | 0.8% | 5.3% |
| Body mass index 30 and over | 13.7% | 4.0% | 10.3% |
| Varus over 2 degrees | 13.2% | 4.2% | 5.9% |
| Valgus over 2 degrees | 11.8% | 0.4% | 10.7% |
| Within 2 degrees | 7.9% | 1.3% | 8.3% |

Still wrong:

- Grade 1 knees convert about twice as often as in OAI, and grade 0 knees a quarter as
  often. The model's osteophyte score rises too steadily once it has started.
- Varus knees are now below neutral knees. Partial adaptation to constitutional
  alignment (`mechanics.alignment_adaptation`) removes too much of the varus effect, or
  under-loading of the lateral side is not harmful enough.
- One-year thickness change: the model's spread (SD about 0.08 mm at every grade) does
  not widen with grade as OAI's does (0.08 at grade 0 to 0.19 at grade 3). The model
  spread is almost all measurement noise; real knees at grade 2 and 3 differ much more
  from each other than model knees do.
- 69% of virtual knees are grade 0 or 1 at baseline against 56% in OAI, which was
  enriched for risk.

Meniscal damage in the virtual population (600 people, no injuries): 32 to 35% at age 55
and about 70% at age 80, against 19% (women) and 32% (men) at 50 to 59 and 51 to 56% at
70 to 90 in Framingham (englund2008_meniscal_findings). The model has lateral damage
nearly as common as medial; Framingham has medial more than twice as common.
