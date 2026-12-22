# Public datasets for the model

Reviewed 2026-12-21. This replaces the earlier list, which was recalled from memory. Access pages, repository records, and papers' data statements were read; **no participant data were downloaded or opened for this review**, so file contents are as described by their owners.

Access, contacts, request status, and next steps are tracked in the [dataset ledger](dataset_ledger.md).

## Summary

1. **Independent validation is available without an application.** CHECK (1,002 people, 10 years of radiographic grades, CC BY 4.0) has been used for a first [validation test](../check/README.md). NHANES III knee films are public and are the best next test. MOST (3,026 plus 1,525 people, with MRI) would be the strongest, but access is uncertain and is a long-term possibility only.
2. **Two quantities literature pass 3 could not find are in public NHANES files:** knee extensor strength by sex and body mass (age 50 and over), and fat mass at a given body mass index by sex.
3. **The most influential parameter is still the hardest to source.** `cartilage.wear_rate_per_year` ranks first in all three scenarios of `experiments/sensitivity.py`. No dataset measures it directly. OAI thickness change can constrain it, and the FORWARD trial's placebo arm gives an independent published check.
4. **Links between tissues are the thinnest evidence.** Most paired-tissue datasets are gene expression from end-stage knees, often from a handful of donors. They can say which signals to include, not how strong they are.
5. **UK Biobank is closed to new projects** at the time of review.

## How to read this

| Mark | Access evidence |
|---|---|
| A | Repository or official access page read |
| B | Data statement read in the paper, not tested |
| C | Access not confirmed |

| Use | Meaning |
|---|---|
| Derive | Supplies a value or spread for `parameters/registry.yaml` |
| Link | Quantifies, or at least orders, how one layer affects another |
| Validate | Supplies an outcome the model was not tuned to, for `parameters/targets.yaml` |
| Structure | Helps decide what a depth 2 cell network contains; gives no rates |

A dataset used to derive must not also validate, unless split by participant as was done for OAI. Keys such as `most2013_cohort` refer to `references/references.yaml`.

## Do these first

| Order | Dataset | Why | Proposed use | Effort |
|---|---|---|---|---|
| 1 | OAI, parts not yet used | Already held locally. Meniscus readings with later thickness change give the meniscus-to-cartilage link | Derive and link (even half), validate (odd half) | An analysis in oai-analytics |
| 2 | NHANES strength, DXA, body size | Public files, and they fill two gaps marked "not found" | Derive | Small |
| 3 | NHANES III knee films | Public, and drawn from the general population rather than people at risk. **Best next independent test**, see below | Validate only | Small |
| 4 | FORWARD placebo arm | Published numbers, no data request | Validate thickness loss | Very small |
| 5 | Open Knee(s) and Denver knees | Geometry and laxity, including with the ACL cut | Derive | Moderate |

CHECK was third on this list and has been used. MOST is not on it: it would be the strongest independent test, but access is not certain or close, may need data use agreements and ethics review, and calls for a well-justified project first.

### Next independent test: NHANES III

- **Why this one.** Of the datasets that need no application, it is the only one besides CHECK found with radiographic knee grades for individual people, and the model has not been tuned to it. The model currently gives too little new disease in healthy knees against OAI and CHECK, whose members had or were at risk of knee trouble, yet its general-population prevalence is somewhat above the published figure it was tuned to. A second general-population source helps show which of these to trust.
- **What it can test.** The share at grade 2 or higher from age 60, and how it changes with age, sex, and body mass index. These patterns matter most, because the model is already tuned to one general-population figure (`jordan2007_johnston`).
- **What it cannot test.** It is one visit per person, so it gives no rate of progression. The films were not weight-bearing, so joint space narrowing, and therefore grade 3 and above, should not be compared.
- **How.** The plan and predictions are in [nhanes_plan.md](nhanes_plan.md). The readings have not been opened. Prevalence overall and by sex has been published (`dillon2006_nhanes3`), so the test is independent but only partly blind.
- **Also ready.** The FORWARD placebo arm gives a published rate of cartilage loss, a quick separate check that needs no download.

## Person and cohort

| Dataset | Size | What it measures | Access | Could supply |
|---|---|---|---|---|
| **OAI**, [NIMH Data Archive](https://nda.nih.gov/oai) (in use) | 4,796 people, age 45 to 79 | Radiographs, MRI, strength, activity, biomarkers | A. Registration. Archive includes the FNIH biomarker subset | See "Unused parts of OAI" below |
| **OAI genotypes** (GeCKO), [dbGaP phs000955](https://www.ncbi.nlm.nih.gov/projects/gap/cgi-bin/study.cgi?study_id=phs000955.v1.p1) | 4,482 people before cleaning | Genome-wide genotypes | A. Controlled access | Link: gene to structure in the same knees. Already handled in oai-analytics |
| **MOST**, [NIA AgingResearchBiobank](https://agingresearchbiobank.nia.nih.gov/studies/most/details) (`most2013_cohort`) | 3,026 original, age 50 to 79, plus 1,525 new | Radiographs, full-limb films, MRI, strength, gait; original cohort followed to 168 months | A. Request, **outcome uncertain; long-term possibility only**. Osteoarthritis and related conditions only; no commercial use. [Images requestable since February 2024](https://agingresearchbiobank.nia.nih.gov/news/23) | Validate: incidence by sex, body mass, alignment; effect of meniscal damage and synovitis |
| **CHECK**, [DANS, 10-year set](https://doi.org/10.17026/dans-xu3-gcat) (`check2016_cohort`) | 1,002 people, age 45 to 65, early hip or knee symptoms | Kellgren-Lawrence grade at years 0, 2, 5, 8, 10; radiographs; clinical and biochemical variables | A. Catalogued as open access, CC BY 4.0 | Validate: slow early progression, where the model does worst (grade 0 and grade 1 conversion) |
| **NHANES III knee films**, [CDC](https://wwwn.cdc.gov/Nchs/data/nhanes3/48a/NH3_XRay.htm) | Readings for 2,589 people, images for 4,908, age 60 and over, 1988 to 1994 | Knee radiographs; readings cover the second survey phase | A. Public files | Validate: general-population prevalence at 60 and over. Films were **not weight-bearing**, so joint space is not comparable with OAI |
| **NHANES knee strength**, [CDC, 2001 to 2002](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2001/DataFiles/MSX_B.htm); also [1999 to 2000](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/1999/DataFiles/MSX.htm) | Age 50 and over | Peak knee extensor force at 60 degrees per second | A. Public files | Derive: sex difference in strength; `muscle.age_loss_per_year_after_50` (cross-sectional, so ageing and birth cohort are mixed) |
| **NHANES DXA**, [CDC, 2017 to 2018](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/DXX_J.htm) and [earlier cycles](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2011/DataFiles/DXX_G.htm) | Age range not confirmed | Fat and lean mass by body region, including the legs | A. Public files; confirm the eligible ages in each cycle before use | Derive: fat mass at a given body mass index by sex, for the systemic channel; `population.body_mass_*`, `population.height_*` |
| **NHANES step counts**, [PhysioNet](https://www.physionet.org/content/minute-level-step-count-nhanes/) (`koffman2025_steps`) | 14,693 people with raw files, 2011 to 2014 | Minute-level steps from a wrist sensor, five algorithms | A. Open access | Derive with care: `population.steps_per_day` and its SD. **Mean daily steps range from 2,453 to 12,169 depending on algorithm**, so use it for relative spread and age trend, not the absolute mean |
| **UK Biobank**, [access page](https://www.ukbiobank.ac.uk/use-our-data/apply-for-access/) | Not reviewed further | Activity, body composition, genetics, hospital records | A. **New applications not accepted**; reopening was planned for late 2026 | Defer |
| **IMI-APPROACH** (`approach2022_moaks`) | Five centres, 2 years | Multi-tissue MRI scores | B. Held by the steering committee, on request | Validate: two-year multi-tissue change. Low priority |
| **Framingham**, [request page](https://www.bumc.bu.edu/fhs-bap/for-researchers/access-our-data/requesting-data-biospecimens-from-framingham-heart-study/) | Not checked | Community cohort | A for the parent study (dbGaP and BioLINCC, no fee). C for the knee MRI and radiograph readings, which were not located | Keep using published prevalence (`englund2008_meniscal_findings`) |
| **Johnston County OA Project**, [UNC](https://www.med.unc.edu/tarc/research/clinical-and-epidemiological-science-1/johnston-county-osteoarthritis-project) | About 7,500 people across its data sets | Community cohort: radiographic, clinical, and genetic data on knees, hips, hands, spine, and feet | C. No download or request form found, so contact the investigators (led by Amanda Nelson and Yvonne Golightly) | Validate: prevalence and incidence in a general, not at-risk, population. Until then, published prevalence (`jordan2007_johnston`) |

### Unused parts of OAI

| OAI measure | Model target |
|---|---|
| Meniscal damage and extrusion against later thickness change | Contact area with and without meniscus, checked through its effect; `meniscus.tear_hazard_per_year_at_50` from new tears between visits |
| Quantitative thickness over more than one year | `cartilage.wear_rate_per_year`; `observe.thickness_noise_sd_mm` |
| Fixed-location joint space width against grade | `observe.narrowing_definite`, `observe.narrowing_marked`, `observe.osteophyte_definite` |
| Bone marrow lesions against alignment and later loss | `bone.lesion_stress_ratio` |
| Effusion-synovitis against strength and later loss | `muscle.effusion_inhibition_gain`; order of the inflammatory loop |
| Strength against later structural change | `mechanics.quad_weakness_stress_factor` |

A practical guide to OAI's repositories, file structure, and missing codes was published in November 2026 (`driban2026_oai_guide`).

## MOST in detail

**Status: a long-term possibility, not a planned test.** Nothing has been requested. Either route may involve data use agreements and ethics review, and approval is not assured. The detail below records what it could offer if a well-justified project develops.

Two routes, from the [study's own rules](https://www.bumc.bu.edu/most/research-proposals/) and the NIA biobank page:

| Route | Covers | Needs |
|---|---|---|
| [NIA AgingResearchBiobank](https://agingresearchbiobank.nia.nih.gov/studies/most/details) | Data and images through month 168; stored blood, urine, and DNA | An online request; osteoarthritis and related conditions only, no commercial use |
| MOST study team (principal investigator Tuhina Neogi, Boston University) | Also Year 20, completed December 2025; Year 22 is pending | A funded MOST investigator as partner and an approved proposal. Existing core data is an "analysis plan". Raw images, raw gait or sensor data, and new assays are an "ancillary study", which the executive committee votes on. Year 20 data needs a senior MOST investigator |

| What MOST has | When and how many | Model use |
|---|---|---|
| Kellgren-Lawrence and joint space grades, both knees | Months 0, 15 (subset), 30, 60, 84 for the original 3,026; months 144 and 168 for eligible original and 1,525 new people | Validate incidence and progression, by compartment, sex, body mass, and alignment |
| Hip-knee-ankle alignment | Months 0 and 60; month 144 for new people | Input to each virtual knee. Checks `mechanics.medial_share_per_varus_deg` through its effect |
| MRI scores of meniscus, cartilage, bone lesions, synovitis, and ligaments | Several visits; 1,854 knees with paired readings at 144 and 168 months | Validate the meniscus-to-cartilage and inflammation links |
| Quantitative cartilage thickness | One substudy found, 196 knees over 30 months ([PMID 26162806](https://pubmed.ncbi.nlm.nih.gov/26162806/)) | Independent check on `cartilage.wear_rate_per_year` |
| Weight-bearing CT, 3D joint space in mm | Ancillary study at 144 and 168 months, change in 265 people ([PMID 36526151](https://pubmed.ncbi.nlm.nih.gov/36526151/)); core at Year 20 | Joint space under load; `observe.meniscus_joint_space_share` |
| Force-plate walking and 7-day activity monitoring | Month 144; 947 legs in one analysis ([PMID 36868795](https://pubmed.ncbi.nlm.nih.gov/36868795/)) | Measured steps and external load for `population.steps_per_day`. Not joint contact force |
| Isokinetic knee strength | Months 0 and 60 | Validate `mechanics.quad_weakness_stress_factor` |
| Blood CRP, TNF, leptin, adiponectin, MMP-3, COMP | Main assay study, 1,076 people, months 0 and 30 | Systemic inflammation. Not joint levels |
| Synovial fluid | Year 20; number not found | Joint-level inflammation, for the gap listed below |

Limits: people were enrolled for being at risk, as in OAI; inflammatory arthritis was excluded; MRI is 1.0 or 1.5 tesla against 3 tesla in OAI; MRI at 144 months was limited to knees below grade 3 in the original cohort; joint space on the core radiographs is graded, not measured; and osteophytes were not scored on the 144 and 168 month MRI. Visit columns in the [table of measures](https://www.bumc.bu.edu/most/files/2026/01/PilotGrant_TableofMeasures_MOST1-4.20260106.pdf) were hard to read, so confirm timing with the study team.

## Joint loads, geometry, and gait

| Dataset | Size | What it measures | Access | Could supply |
|---|---|---|---|---|
| **Grand Challenge**, [SimTK](https://simtk.org/projects/kneeloads) (`fregly2012_grand_challenge`) | Six yearly sets, patients with force-measuring implants | Tibial force with motion, ground reaction, and EMG | A. Download; licence is set per release and was not read | Derive: `mechanics.tf_peak_force_bw`, `mechanics.medial_share_neutral`. Validate the later OpenSim step |
| **OrthoLoad**, [database](https://orthoload.com/database/) (`bergmann2014_standardized`) | Eight people in the standardized-loads paper | Implant loads across activities | A. Online database; fuller data on request, scientific and non-commercial | Derive: loads for stairs and other activities. **Already the source of `mechanics.tf_peak_force_bw` and the alignment slope, so it cannot validate them** |
| **CAMS-Knee**, [project page](https://cams-knee.orthoload.com/) (`taylor2017_cams_knee`) | 6 people, from the same Berlin implant group | Implant forces and moments with fluoroscopy, motion, and EMG | C. Page describes the data; access terms not confirmed | Validate OpenSim load maps. Not independent of OrthoLoad |
| **Open Knee(s)**, [SimTK](https://simtk.org/projects/openknee), [data](https://doi.org/10.18735/4e78-1311), [models](https://doi.org/10.18735/b0zv-n395) (`chokhandre2022_openknees`, `chokhandre2021_openknee_data`) | Eight knees | Imaging, joint testing, finite element models | A. CC BY 4.0 | Derive: `mechanics.contact_area_bare_mm2`, `mechanics.contact_area_meniscus_mm2`, `mechanics.condyle_spacing_mm`, `mechanics.pf_contact_area_mm2` |
| **Denver natural knees**, [repository](https://digitalcommons.du.edu/natural_knee_data/) (`harris2016_laxity`) | 7 knees, 5 donors, age 37 to 72 | Geometry, laxity, knee extension; four knees tested [intact and with ACL or PCL cut](https://simtk.org/projects/knee_model) | A. Free for non-commercial use; citation required, co-authorship "where applicable" | Link: ligament loss to laxity, for the shape behind `mechanics.acl_deficiency_stress_factor`. Laxity is not stress |
| **Bologna compliance set**, [AMS Acta](https://amsacta.unibo.it/id/eprint/8903/) | Six cadaver limbs | Tibiofemoral motion under external load | A. CC BY 4.0. A newer version exists | Derive: laxity by flexion angle |
| **Schreiber and Moissenet gait** (`schreiber2019_gait`) | 50 healthy adults, 5 speeds | Markers, ground reaction, EMG | B. figshare | Validate OpenSim: how load varies with speed |
| **Kuopio gait**, [Zenodo](https://zenodo.org/records/10559504) | 51 people | Markers, ground reaction, wearable sensors, video | A. Open | As above, with wearable sensors |
| **GaitRec** (`horsak2020_gaitrec`) | 2,084 patients, 211 controls | Ground reaction force after hip, knee, ankle, and heel injury or surgery | B. Data descriptor read as abstract only | Link: injury to limb loading. No joint moments, so no compartment loads |
| **ACL jump-landing**, [figshare](https://doi.org/10.6084/m9.figshare.28890545.v1) (`calisti2025_acl_landing`) | 43 people, 2,199 trials | Motion and force in jumps, fresh and fatigued, after ACL injury | B. CC BY 4.0 | Later: loading in sport after ACL injury |

All direct force measurements come from replaced knees. No public dataset gives contact stress in a native knee during walking.

## Tissue

| Dataset | Size | What it measures | Access | Could supply |
|---|---|---|---|---|
| **Liverpool cadaver series** (`peters2018_cartilage_bone`, `peters2022_ligaments`) | 12 donors, age 31 to 88, grades 0 to 4 | Cartilage shear modulus, bone elastic modulus, and tensile properties of four ligaments **in the same knees** | B for ligaments (article and supplement). C for cartilage and bone | Link: grade and age to stiffness across three tissues, for `cartilage.modulus_*` and `mechanics.bone_stiffness_stress_factor`. Indentation at this scale does not give `cartilage.modulus_mpa` directly |
| **FORWARD trial, placebo arm** (`eckstein2024_forward`) | 57 people read blinded | Thickness change, years 2 to 5: total joint -8.2 micrometres per year (SD 21), medial -12 (SD 32), lateral -4 (SD 25) | Published values only. No participant data route found | Validate: loss rate and spread in mild disease, independent of OAI. Entry required joint space over 2.5 mm, so apply the same filter to virtual knees |
| **SKM-TEA**, [Stanford](https://aimi.stanford.edu/datasets/skm-tea-knee-mri) | 155 clinical knee scans | Quantitative MRI with cartilage and meniscus outlines | A. Download page; terms not read | Structure for the viewer and a T2-like output. Clinical sample, one time point |
| **Knee cartilage turnover** (`hsueh2019_turnover`) | Not checked | Protein ageing across hip, knee, and ankle; turnover is higher in the more distal joints | C. Article and supplement; the rest from the authors | Derive, indirectly: relative renewal of matrix proteins, for `cartilage.synthesis_reserve` and `cartilage.pg_half_life_years` |

## Cells, genes, and synovial fluid

GEO series below are public downloads, and sizes come from their GEO records or papers. They measure relative expression, so they inform **structure** or ordering, never rates.

| Dataset | Size | Content | Use here |
|---|---|---|---|
| [GSE114007](https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE114007) (`fisch2018_cartilage_rnaseq`) | 18 normal, 20 OA | Bulk RNA, knee cartilage | Which chondrocyte pathways shift in OA |
| [GSE57218](https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE57218) (`ramos2014_raak`) | 33 patients with paired samples, 73 arrays | Damaged against preserved cartilage in the same joint | Separates local damage from person effects |
| [GSE255460](https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE255460) (`fan2024_cartilage_sc`) | 8 OA, 3 control donors, 19 samples | Single cell, weight-bearing and non-weight-bearing cartilage | Chondrocyte states by loading site |
| [GSE216651](https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE216651) (`tang2024_fat_pad`) | 4 healthy, 5 OA | Single cell, fat pad and synovium | Whether the fat pad needs its own module |
| [GSE253200](https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE253200) (`peters2025_fat_pad`) | 6 healthy, 15 OA donors | Fat pad by sex and obesity | Obesity to local inflammation; systemic channel |
| [GSE283079](https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE283079) (`miyahara2025_synovium`) | 41 samples | OA and non-OA synovium: inflammatory and fibrotic groups | Case for two synovial states instead of one activation level |
| [AMP RA phase 2](https://doi.org/10.7303/syn52297840) (`zhang2023_amp_ra`) | 79 donors, over 314,000 cells | RA synovium | Defines the top of the inflammation scale in cell terms. Access B, through Synapse |
| **STEpUP OA** (`deng2024_stepup`) | 1,746 synovial fluid samples, 1,650 people | Over 7,000 protein probes in OA, joint injury, healthy, and inflammatory arthritis | **Best route to placing injury, OA, and inflammatory arthritis on one scale**, for `synovium.injury_cytokine_level`. Relative units. Access B: apply to the consortium, a fee may apply; whether applications are open yet was not confirmed |
| **GO Consortium**, [downloads](https://msk.hugeamp.org/downloads.html) (`hatzikotoulas2025_go`) | 489,975 cases, 1,472,094 controls | Genome-wide results, including knee OA and knee replacement | Plausible spread for `collagen_quality` and `inflammatory_gain`. Access A, public |
| **OATargets**, [code and data](https://github.com/soulj/OATargets) (`soul2021_oatargets`) | 459 genes | Effect on joint damage when each gene is altered in animals | Validate the direction of gene perturbations. Access B; the web version did not load on the review date |

## Datasets that link layers

| Link | Best dataset | What it can give | Limit |
|---|---|---|---|
| Alignment, body mass, sex to structural OA | OAI; MOST to validate, if ever available | Size of effect by stratum | At-risk cohorts |
| Meniscus to cartilage loss | OAI MRI readings; MOST | Loss rate by grade of damage or extrusion | Reading subsets were selected for particular studies |
| Alignment to compartment load | OrthoLoad (`halder2012_alignment`), Grand Challenge | Medial share per degree | Replaced knees, few people |
| Ligament to joint motion | Denver, Open Knee(s) | Laxity with and without ligament | Cadavers; motion, not cartilage stress |
| **Load against inflammation in chondrocytes** | [GSE193185](https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE193185) (`hikida2025_load_il1`), 12 arrays | Cyclic compression and IL-1 beta in one experiment: the closest match to the model's first hypothesis | Cells in gel, short exposure |
| Injurious load to cartilage | Leiden explants (`houtman2021_explants`), 14 loaded and 14 control | Response to 65% strain in aged human cartilage; 156 genes, MMP13 up about fivefold | Gene list in the supplement; a raw-data deposit was not found |
| Compartment to bone | [GSE51588](https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE51588) (`chou2013_bone`), 20 OA and 5 non-OA knees | Medial against lateral subchondral bone | End-stage disease; association only |
| Synovium to cartilage | [GSE152805](https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE152805) (`chou2020_crosstalk`) | Which tissue makes which cytokine | **3 people** |
| Cartilage to meniscus | [GSE220243](https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE220243) (`swahn2023_senescent`), 26 samples | Cell states shared by both tissues, healthy and OA | Expression only |
| Genes to cartilage and synovium | Molecular trait map (`steinberg2021_qtl`), 115 patients | Genotype to RNA and protein in both tissues | RNA is in EGA (application); protein is in PRIDE |
| Cartilage, bone, and synovium | Transcriptome atlas (`yuan2020_subtypes`), SRA PRJNA505578 | Four OA subtypes and predicted signals between tissues | Predicted, not measured, signalling |
| ACL tear to quadriceps | [GSE211681](https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE211681) (`keeble2023_quadriceps`), 32 samples | Injured against uninjured leg | Expression, not strength; keep `girdwood2025_strength` for the deficit |
| Joint injury to synovial fluid over time | Serial ACL samples (`rai2023_serial_sf`), 29 patients, two time points | Early change in fluid proteins | Access C |

A combined single-cell atlas of cartilage, meniscus, synovium, and bone exists (`raut2025_atlas`). It pools GSE220243, GSE255460, GSE216651, and two others, so it is **not independent evidence** alongside them.

[GSE327890](https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE327890) looks ideal, since it covers synovium from OA, RA, ACL rupture, and meniscal tear. Its sample list shows 32, 4, 2, and 1 respectively, so it cannot support a comparison of the injury groups.

## Post-injury cohorts

No open participant-level cohort with long-term structural outcomes was found. Sharing plans below were read in the trial registries on 2026-12-21; a "no" there is the registered plan, not a refusal.

| Dataset | Who and how long | Access | Use |
|---|---|---|---|
| **OAI and MOST knees with earlier surgery or injury** | OAI: meniscal surgery against joint space loss and knee replacement ([PMID 27697006](https://pubmed.ncbi.nlm.nih.gov/27697006/)); 37 people with ACL tears in one analysis ([PMID 32100947](https://pubmed.ncbi.nlm.nih.gov/32100947/)) | OAI held locally | Validate meniscectomy in older knees. Surgery is self-reported and confounded by the reason for it |
| **Brown/Rhode Island graft tension trial**, [NCT00434837](https://clinicaltrials.gov/study/NCT00434837) | 90 ACL reconstructions and 60 matched controls, 15 years; 47 and 30 completed | A. **Group results are public**, including joint space width in mm. Participant data on request | Validate ACL reconstruction with little meniscal loss (over one third removed was excluded). Three measurement methods were used over time; do not join them. 15-year results are now in `parameters/targets.yaml` |
| **ESCAPE**, [5-year registration](https://clinicaltrials.gov/study/NCT05068843) | 321 people, meniscectomy or exercise, radiographs at 5 years | On request | Validate meniscectomy: joint space and osteophyte grades |
| **FIDELITY** ([PMC7606577](https://pmc.ncbi.nlm.nih.gov/articles/PMC7606577/)) | 146 people, meniscectomy or placebo surgery, 5 years | Paper says on reasonable request; consent limits full sharing | As above, with the cleanest comparison |
| **MeTeOR** (Katz), [NCT00597012](https://clinicaltrials.gov/study/NCT00597012) | 351 people aged 45 and over with a tear and OA; MRI at 0, 18, and 60 months | Registered as not shared; ask the investigators | [Published MRI score change by arm](https://doi.org/10.1002/art.42105) now in `parameters/targets.yaml` |
| **TeMPO** (Katz), [NCT03059004](https://clinicaltrials.gov/study/NCT03059004) | 879 people with a tear and OA, physical therapy only | On request with an analysis plan; core baseline and primary outcome data | No surgery arm. Limited use |
| OMEX, [NCT01002794](https://clinicaltrials.gov/study/NCT01002794) | 140 people, meniscectomy or exercise | Registered as not shared | Published values |
| KANON, [ISRCTN84752559](https://www.isrctn.com/ISRCTN84752559) | 121 young adults, early or optional delayed reconstruction | Registered as not shared | Published values already in use (`struglics2015_acl_cytokines`, `roemer2021_kanon_mri`) |
| MOON, [NCT02717559](https://clinicaltrials.gov/study/NCT02717559) | ACL reconstruction, onsite 10-year subset of 225 | Registered as not shared | Published values |
| Delaware-Oslo ([PMC12003075](https://pmc.ncbi.nlm.nih.gov/articles/PMC12003075/)) | 276 enrolled, 191 at 10 years, radiographs | No statement found | Published values |
| STABILITY 2, [NCT03935750](https://clinicaltrials.gov/study/NCT03935750) | 1,272 ACL reconstructions, still running | A public-use dataset is planned | Later |

Open downloads do exist for movement after ACL injury, but they are small and short-term, for example 43 people landing from jumps ([PMID 41093902](https://pubmed.ncbi.nlm.nih.gov/41093902/)) and 92 people walking, 40 of them injured ([PMID 41366255](https://pubmed.ncbi.nlm.nih.gov/41366255/)). They do not measure joint damage.

This is still the largest hole for the model: ACL injury and meniscectomy are its main scenarios, and their targets rest on published summaries.

## Coverage of the most influential inputs

Ranked by the screen in `experiments/sensitivity.py`, rerun on 2026-12-21 (400 virtual people per scenario; rank correlation with joint space narrowing). The ranking depends on the registry ranges, most of which are guesses.

| Input | Rank correlation (uninjured / meniscectomy / ACL) | Best dataset | Verdict |
|---|---|---|---|
| `cartilage.wear_rate_per_year` | 0.48 / 0.63 / 0.76 | OAI to derive, FORWARD placebo to validate | Constrained indirectly. The parameter is loss at zero collagen, which nobody observes |
| `cartilage.synthesis_reserve` | -0.32 / -0.19 / -0.13 | None | Gap |
| `cartilage.proteoglycan_thickness_fraction` | 0.20 / 0.33 / 0.28 | None public | Keep as a named variant; existing unloading targets test it |
| Body mass index | 0.22 / 0.25 / not in top ten | NHANES | Good |
| `cartilage.cell_loss_per_year` | 0.18 / not in top ten / not in top ten | None found | Keep `quintero1984_cell_density` |
| `synovium.cytokine_output_per_day` | 0.17 / 0.13 / 0.11 | STEpUP OA, if access is granted | Relative levels only, not output |
| `meniscus.tear_hazard_per_year_at_50` | 0.14 / not in top ten / not in top ten | OAI repeat MRI | Good |

## Gaps that remain

- Contact stress in native knees during walking.
- The same people before and after an injury.
- Rates of cytokine production and clearance in the joint. Every fluid dataset is a level at one or two moments.
- Matrix synthesis capacity in living human cartilage.
- Structural response to unloading with participant-level data.
- Joint damage rates in untreated rheumatoid arthritis.
- Synovial fluid across injury, OA, and inflammatory arthritis in absolute units. STEpUP OA covers the groups in relative units; `meehan2021_sf_cytokines` has absolute units but few people and no injury group.

## Rules for using any of these

- This repository is public. Commit only aggregate results from OAI, MOST, or any other controlled dataset.
- Record derive or validate for each dataset **before** opening it. Proposed: CHECK, MOST, NHANES III films, and FORWARD validate only.
- Check the licence at download. MOST and the Denver knees exclude commercial use; OrthoLoad limits its fuller data the same way.

## Seen but not reviewed

Found late or by title only: AddBiomechanics (pooled motion data), Emory Knee Radiograph dataset (PMID 41807882), Fukuchi treadmill and overground gait (PMC5922232), histology of synovium in OA and knee trauma (PMID 35392626, Mendeley Data), and the [RE-JOIN](https://sparc.science/about/consortia/re-join) knee innervation programme, which is still preparing datasets and matters only once pain is modelled.
