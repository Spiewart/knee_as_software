# Dataset ledger

Generated from `references/datasets.yaml` by `tools/build_dataset_ledger.py`. Do not edit by hand.

Tracks what each dataset could give the model, who controls it, and where any request stands. The review behind it is in [datasets.md](datasets.md).

| Access | Datasets |
|---|---|
| Held | 1 |
| Open download | 12 |
| On request | 8 |
| Release planned | 1 |
| Access unclear | 6 |
| Registered as not shared | 4 |
| Closed to new applications | 1 |

In the model column, *published values* means only summary results from papers are in use, and *in use* means the data themselves are.

## Held

| Dataset | Size | Gives | Role | Contact | Request | Model | Next step | Checked |
|---|---|---|---|---|---|---|---|---|
| [Osteoarthritis Initiative (OAI)](https://nda.nih.gov/oai) | 4,796 people | Incidence and progression, thickness change, meniscus, strength | derive, link, validate | NIMH Data Archive | granted | in use | Use the unread parts listed in docs/datasets.md | 2026-12-21 |

## Open download

| Dataset | Size | Gives | Role | Contact | Request | Model | Next step | Checked |
|---|---|---|---|---|---|---|---|---|
| [Cohort Hip and Cohort Knee (CHECK)](https://doi.org/10.17026/dans-xu3-gcat) | 1,002 people, 10 years | Slow early progression by radiographic grade | validate | DANS repository | not needed | in use | Two comparisons are in check/README.md; rerun after the model's disease timing is revised | 2026-12-21 |
| [NHANES III knee radiographs](https://wwwn.cdc.gov/Nchs/data/nhanes3/48a/NH3_XRay.htm) | Readings for 2,589 people aged 60 and over | General-population prevalence; films were not weight-bearing | validate | CDC public files | not needed | not started | Best next independent test. Fix predictions of grade 2 or higher by age, sex, and body mass index, then open the readings | 2026-12-21 |
| [NHANES knee strength and body composition](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2001/DataFiles/MSX_B.htm) | National samples, 1999 to 2018, by cycle | Extensor strength by sex and age; fat mass at a given body mass index | derive | CDC public files | not needed | not started | Download and derive the two values | 2026-12-21 |
| [NHANES minute-level steps](https://www.physionet.org/content/minute-level-step-count-nhanes/) | 14,693 people | Spread of daily steps and age trend, not the absolute mean | derive | PhysioNet | not needed | not started | Low priority | 2026-12-21 |
| [Grand Challenge knee loads](https://simtk.org/projects/kneeloads) | Six yearly sets | Measured tibial force and medial share, replaced knees | derive, validate | SimTK | not needed | not started | Read the licence on each release, then download | 2026-12-21 |
| [OrthoLoad](https://orthoload.com/database/) | Eight people in the standardized-loads paper | Implant loads across activities; cannot validate the load values it set | derive | OrthoLoad; fuller data on request | not needed | published values | Add stairs and other activities | 2026-12-21 |
| [Open Knee(s)](https://simtk.org/projects/openknee) | Eight knees | Contact areas and condyle spacing | derive | SimTK, CC BY 4.0 | not needed | not started | Download and measure the four geometry parameters | 2026-12-21 |
| [Denver natural knees](https://digitalcommons.du.edu/natural_knee_data/) | 7 knees, 5 donors | Laxity with the ACL intact and cut | link | University of Denver, non-commercial use | not needed | not started | Use after Open Knee(s) | 2026-12-21 |
| Open gait sets (Bologna, Schreiber, Kuopio, GaitRec, ACL landing) | 6 to 2,295 people each | Motion and ground force, no direct joint load | derive, link, validate | Links in docs/datasets.md | not needed | not started | Wait for the OpenSim step | 2026-12-21 |
| [SKM-TEA knee MRI](https://aimi.stanford.edu/datasets/skm-tea-knee-mri) | 155 scans | Cartilage and meniscus outlines for the viewer | structure | Stanford AIMI | not needed | not started | Read the terms before download | 2026-12-21 |
| [GEO knee expression series](https://www.ncbi.nlm.nih.gov/geo/) | 3 to 41 samples or donors in most series | Which signals to include, never rates | structure, link | Series listed in docs/datasets.md | not needed | not started | Start with GSE193185, load against IL-1 beta | 2026-12-21 |
| [Genetics of Osteoarthritis Consortium](https://msk.hugeamp.org/downloads.html) | 489,975 cases | Plausible spread for the pseudo-genes | derive | Musculoskeletal Knowledge Portal | not needed | not started | Low priority | 2026-12-21 |

## On request

| Dataset | Size | Gives | Role | Contact | Request | Model | Next step | Checked |
|---|---|---|---|---|---|---|---|---|
| [Multicenter Osteoarthritis Study (MOST)](https://www.bumc.bu.edu/most/research-proposals/) | 3,026 people plus 1,525 new | Independent incidence by alignment, sex, and body mass; meniscus and synovitis effects | validate | Tuhina Neogi, Boston University; or the NIA AgingResearchBiobank (through month 168) | not requested | not started | Long-term possibility, not a planned test. Access is uncertain and may need data use agreements and ethics review; first build a project that justifies asking | 2026-12-21 |
| IMI-APPROACH | Five centres, 2 years | Two-year change in several tissues on MRI | validate | Study steering committee | not requested | not started | Low priority | 2026-12-21 |
| [Brown/Rhode Island ACL graft tension trial](https://clinicaltrials.gov/study/NCT00434837) | 90 reconstructions, 60 controls, 15 years | ACL reconstruction with little meniscal loss; group results are public | validate | Braden Fleming, Brown University | not requested | published values | Score the model against the published 15-year results | 2026-12-21 |
| [ESCAPE meniscectomy trial](https://clinicaltrials.gov/study/NCT05068843) | 321 people, 5 years | Joint space and osteophyte grades after meniscectomy or exercise | validate | Listed in the registry | not requested | not started | Best candidate for a meniscectomy data request | 2026-12-21 |
| [FIDELITY placebo surgery trial](https://pmc.ncbi.nlm.nih.gov/articles/PMC7606577/) | 146 people, 5 years | Meniscectomy against placebo surgery, the cleanest comparison | validate | Corresponding author; consent limits full sharing | not requested | not started | Consider adding the published results as a target | 2026-12-21 |
| [TeMPO physical therapy trial](https://clinicaltrials.gov/study/NCT03059004) | 879 people | Little for this model; there is no surgery arm | validate | Jeffrey Katz, Brigham and Women's Hospital | not requested | not started | None planned | 2026-12-21 |
| STEpUP OA synovial fluid proteomics | 1,746 samples, 1,650 people | Injury, OA, and inflammatory arthritis on one relative scale | link | STEpUP OA consortium; a fee may apply | not requested | not started | Confirm that applications are open | 2026-12-21 |
| [AMP RA phase 2 synovium](https://doi.org/10.7303/syn52297840) | 79 donors | Top of the inflammation scale in cell terms | structure | Synapse | not requested | not started | Wait for the cell network work | 2026-12-21 |

## Release planned

| Dataset | Size | Gives | Role | Contact | Request | Model | Next step | Checked |
|---|---|---|---|---|---|---|---|---|
| [STABILITY 2 ACL trial](https://clinicaltrials.gov/study/NCT03935750) | 1,272 reconstructions | A public-use dataset is planned | validate | Listed in the registry | not requested | not started | Recheck when the trial completes | 2026-12-21 |

## Access unclear

| Dataset | Size | Gives | Role | Contact | Request | Model | Next step | Checked |
|---|---|---|---|---|---|---|---|---|
| [Johnston County Osteoarthritis Project](https://www.med.unc.edu/tarc/research/clinical-and-epidemiological-science-1/johnston-county-osteoarthritis-project) | About 7,500 people across its data sets | Prevalence and incidence in a general population | validate | Amanda Nelson and Yvonne Golightly, University of North Carolina | not requested | published values | Ask the investigators how outside analyses are approved | 2026-12-21 |
| [Framingham knee readings](https://www.bumc.bu.edu/fhs-bap/for-researchers/access-our-data/requesting-data-biospecimens-from-framingham-heart-study/) | Not checked | Meniscal and radiographic findings in the community | validate | Framingham Heart Study | not requested | not started | Locate the knee readings before asking | 2026-12-21 |
| [Delaware-Oslo ACL cohort](https://pmc.ncbi.nlm.nih.gov/articles/PMC12003075/) | 276 enrolled, 191 at 10 years | Radiographs 10 years after ACL injury, with and without surgery | validate | Corresponding author | not requested | not started | Consider adding the published results as a target | 2026-12-21 |
| FORWARD trial, placebo arm | 57 people read blinded | Thickness loss rate and spread, independent of OAI | validate | No participant data route found | not requested | not started | Add the published rate as a target | 2026-12-21 |
| [CAMS-Knee](https://cams-knee.orthoload.com/) | 6 people | Implant forces with fluoroscopy; not independent of OrthoLoad | validate | Project page | not requested | not started | Confirm terms when OpenSim work starts | 2026-12-21 |
| Liverpool cadaver series | 12 donors | Cartilage, bone, and ligament stiffness in the same knees | link | Paper authors; ligament data are in the article supplement | not requested | not started | Take the ligament values from the supplement | 2026-12-21 |

## Registered as not shared

| Dataset | Size | Gives | Role | Contact | Request | Model | Next step | Checked |
|---|---|---|---|---|---|---|---|---|
| [MeTeOR meniscal tear trial](https://clinicaltrials.gov/study/NCT00597012) | 351 people, MRI to 5 years | Timing of extra damage after partial meniscectomy | validate | Jeffrey Katz, Brigham and Women's Hospital | not requested | published values | Score the model against the published MRI change | 2026-12-21 |
| [OMEX meniscectomy or exercise trial](https://clinicaltrials.gov/study/NCT01002794) | 140 people | Published values only | validate | Listed in the registry | not requested | not started | None planned | 2026-12-21 |
| [KANON ACL trial](https://www.isrctn.com/ISRCTN84752559) | 121 young adults | Joint cytokines and MRI osteophytes after ACL injury | validate | Listed in the registry | not requested | published values | None planned | 2026-12-21 |
| [MOON ACL reconstruction cohort, onsite subset](https://clinicaltrials.gov/study/NCT02717559) | 225 people, 10 years | Published values only | validate | Listed in the registry | not requested | not started | None planned | 2026-12-21 |

## Closed to new applications

| Dataset | Size | Gives | Role | Contact | Request | Model | Next step | Checked |
|---|---|---|---|---|---|---|---|---|
| [UK Biobank](https://www.ukbiobank.ac.uk/use-our-data/apply-for-access/) | Not reviewed | Activity, body composition, genetics, hospital records | validate | UK Biobank | not requested | not started | Check whether new applications have reopened | 2026-12-21 |
