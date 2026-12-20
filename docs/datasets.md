# Public datasets to consider

Status: a starting list for a later working session. Everything below except OAI is recalled from general knowledge and has **not** been checked: names, contents, access terms, and current availability all need confirming before any is relied on.

## What a dataset is for

Each candidate should be judged by which part of the model it can constrain:

| Use | Meaning |
|---|---|
| Derive a parameter | Supplies a value or distribution for an entry in `parameters/registry.yaml` |
| Constrain a link | Quantifies how one layer affects another (for example alignment to compartment load, or meniscal damage to cartilage loss) |
| Validate | Supplies an outcome the model was not tuned to, added to `parameters/targets.yaml` |

A dataset used to derive must not also be used to validate, unless split by participant as was done for OAI.

## In use

| Dataset | Layer | Used for | Where |
|---|---|---|---|
| Osteoarthritis Initiative (OAI) | Person, joint, tissue, cohort | Body size, alignment, and cartilage thickness by sex; thickness change; incident radiographic OA by stratum | `oai/README.md`, `docs/oai_plan.md` |

Still unused within OAI: semi-quantitative MRI (meniscal damage and extrusion, bone marrow lesions, effusion-synovitis), quantitative joint space width, accelerometry and step counts, strength measures, serum and urine biomarkers, and knee replacement outcomes.

## Candidates, by layer

| Layer | Dataset | What it might offer | Could constrain |
|---|---|---|---|
| Cohort | Multicenter Osteoarthritis Study (MOST) | Older adults at risk; radiographs, MRI, alignment, strength | Independent validation of incidence and progression; synovitis and meniscus as predictors |
| Cohort | Cohort Hip and Cohort Knee (CHECK), Netherlands | Early symptomatic OA followed about 10 years | Early-stage progression |
| Cohort | FNIH OA Biomarkers Consortium (a subset of OAI) | Case-control progression set with dense imaging and biochemical markers | Links from matrix turnover markers to structural loss |
| Cohort | Johnston County Osteoarthritis Project | Community cohort, Black and white participants | Background prevalence and incidence by age and sex |
| Cohort | Framingham Osteoarthritis Study | Community cohort with MRI | Meniscal tear prevalence; MRI findings in knees without radiographic OA |
| Person | NHANES | Body size, accelerometry; knee radiographs in an older cycle | General-population covariates in place of OAI's enriched sample |
| Person | UK Biobank | Very large; accelerometry, body composition, genetics, hospital records; imaging subset | Activity and body composition distributions; joint replacement as an outcome |
| Joint loads | Grand Challenge Competition to Predict In Vivo Knee Loads | Instrumented knee implant forces with motion capture and EMG | Peak force, medial share, and their variation with gait |
| Joint loads | Orthoload | Implant load recordings across activities | Loads for activities beyond walking |
| Joint geometry | Open Knee(s) | Cadaver knee geometry, tissue properties, and joint mechanics tests | Contact area and stress with and without meniscus; a route to finite element checks |
| Joint geometry | Natural Knee Data (University of Denver) | Cadaver knee kinematics and geometry | Laxity and kinematics |
| Gait | Public gait datasets with marker and force plate data | Healthy and pathological gait | Load maps once OpenSim is added |
| Tissue and cell | Gene Expression Omnibus series on OA cartilage, synovium, and meniscus | Bulk and single-cell expression, damaged against preserved regions | Which pathways belong in the depth 2 cell networks; relative activity, not absolute rates |
| Tissue and cell | Single-cell atlases of OA joint tissues | Cell types and states | Cell-type inventory for each tissue module |
| Genetics | Genetics of Osteoarthritis consortium summary statistics | Risk loci and effect sizes | Candidates for pseudo-gene modifiers and their plausible spread |
| Post-injury | KANON trial (ACL) | Randomized treatment, serial MRI, synovial fluid markers | Early post-injury course; data access would need a request to the investigators |
| Post-injury | MOON cohort (ACL reconstruction) | Large prospective surgical cohort | Meniscal status at surgery and later OA; access by collaboration |

## Gaps no dataset on this list fills

- Synovial fluid cytokines measured in injured, osteoarthritic, and rheumatoid joints in one assay.
- Anything observed before and at the moment of injury in the same people.
- Contact stress in native, non-implant knees during walking.
- Rates of joint damage in untreated rheumatoid arthritis, to anchor the top of the inflammation scale.

## For the working session

1. Go layer by layer, in the order of the tissue inventory in `docs/architecture.md`.
2. For each layer, list the parameters and cross-layer links that are still guesses, most influential first (from `experiments/sensitivity.py`).
3. Match datasets to those, and record access terms and whether participant-level data may be redistributed.
4. Decide derive-or-validate for each before opening it.
