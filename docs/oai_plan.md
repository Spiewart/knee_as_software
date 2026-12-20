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
