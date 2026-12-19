# References

Generated from `references/references.yaml` by `tools/build_references.py`. Do not edit by hand.

23 entries, 8 not yet verified. An entry appears under every layer it informs.

## Gene and protein

| Key | Reference | Role | Used for | Verified |
|---|---|---|---|---|
| `chondrocyte_network2022_biochemical` | [Regulatory network-based model to simulate the biochemical regulation of chondrocytes in healthy and osteoarthritic environments](https://pmc.ncbi.nlm.nih.gov/articles/PMC8907219) | model | Inflammatory regulation of structural protein and protease production. | no |
| `echo2021_cell_fate` | [An ECHO in biology II: insights in chondrocyte cell fate (model checking to prioritise combination treatments)](https://doi.org/10.3389/fbioe.2021.732917). 2021. Frontiers in Bioengineering and Biotechnology | model | ECHO applied to the permanent versus hypertrophic cartilage switch; wet-lab validation. | no |
| `glasson2005_adamts5` | ADAMTS5 knockout mice are protected from cartilage degradation after surgical joint destabilisation. Glasson SS, et al.. 2005 | evidence | Held-back validation target: reduced aggrecanase activity is protective. | no |
| `lesage2018_grn_review` | [Computational Modeling and Reverse Engineering to Reveal Dominant Regulatory Interactions Controlling Osteochondral Differentiation: Potential for Regenerative Medicine](https://pmc.ncbi.nlm.nih.gov/articles/pmid/30483498). Lesage R, Kerkhofs J, Geris L. 2018 | model | Methods for building and inferring chondrocyte gene regulatory networks. | no |
| `multiscale2026_cartilage` | [A multiscale modeling approach to study the role of mechanics and inflammation in pathophysiology of articular cartilage](https://doi.org/10.1016/j.compbiomed.2026.111737). 2026. Computers in Biology and Medicine 211:111737 | model | Closest prior work: tissue and cell finite element models linked to a gene network by a Hill function. | yes |
| `schivo2020_echo` | [ECHO, the executable CHOndrocyte: A computational model to study articular chondrocytes in health and disease](https://doi.org/10.1016/j.cellsig.2019.109471). Schivo S, Khurana S, Govindaraj K, Scholma J, et al.. 2020. Cellular Signalling 68:109471 | model | Starting topology for the chondrocyte network (SOX9 versus RUNX2 switch). | yes |
| `segarraqueralt2023_mechano` | [Network-based modelling of mechano-inflammatory chondrocyte regulation in early osteoarthritis](https://doi.org/10.3389/fbioe.2023.1006066). Segarra-Queralt M, Piella G, Noailly J. 2023. Frontiers in Bioengineering and Biotechnology 11:1006066 | model | Mechanosensitive chondrocyte network (118 nodes, 358 edges); reports inflammation as the strongest influence in its sensitivity analysis. | yes |

## Cell

| Key | Reference | Role | Used for | Verified |
|---|---|---|---|---|
| `celldeath2023_ros_il1` | [Injury-related cell death and proteoglycan loss in articular cartilage: Numerical model combining necrosis, reactive oxygen species, and inflammatory cytokines](https://pmc.ncbi.nlm.nih.gov/articles/PMC9879441) | model | Rules for injury-triggered cell death. | no |
| `chondrocyte_network2022_biochemical` | [Regulatory network-based model to simulate the biochemical regulation of chondrocytes in healthy and osteoarthritic environments](https://pmc.ncbi.nlm.nih.gov/articles/PMC8907219) | model | Inflammatory regulation of structural protein and protease production. | no |
| `echo2021_cell_fate` | [An ECHO in biology II: insights in chondrocyte cell fate (model checking to prioritise combination treatments)](https://doi.org/10.3389/fbioe.2021.732917). 2021. Frontiers in Bioengineering and Biotechnology | model | ECHO applied to the permanent versus hypertrophic cartilage switch; wet-lab validation. | no |
| `lesage2018_grn_review` | [Computational Modeling and Reverse Engineering to Reveal Dominant Regulatory Interactions Controlling Osteochondral Differentiation: Potential for Regenerative Medicine](https://pmc.ncbi.nlm.nih.gov/articles/pmid/30483498). Lesage R, Kerkhofs J, Geris L. 2018 | model | Methods for building and inferring chondrocyte gene regulatory networks. | no |
| `multiscale2026_cartilage` | [A multiscale modeling approach to study the role of mechanics and inflammation in pathophysiology of articular cartilage](https://doi.org/10.1016/j.compbiomed.2026.111737). 2026. Computers in Biology and Medicine 211:111737 | model | Closest prior work: tissue and cell finite element models linked to a gene network by a Hill function. | yes |
| `schivo2020_echo` | [ECHO, the executable CHOndrocyte: A computational model to study articular chondrocytes in health and disease](https://doi.org/10.1016/j.cellsig.2019.109471). Schivo S, Khurana S, Govindaraj K, Scholma J, et al.. 2020. Cellular Signalling 68:109471 | model | Starting topology for the chondrocyte network (SOX9 versus RUNX2 switch). | yes |
| `segarraqueralt2023_mechano` | [Network-based modelling of mechano-inflammatory chondrocyte regulation in early osteoarthritis](https://doi.org/10.3389/fbioe.2023.1006066). Segarra-Queralt M, Piella G, Noailly J. 2023. Frontiers in Bioengineering and Biotechnology 11:1006066 | model | Mechanosensitive chondrocyte network (118 nodes, 358 edges); reports inflammation as the strongest influence in its sensitivity analysis. | yes |

## Tissue

| Key | Reference | Role | Used for | Verified |
|---|---|---|---|---|
| `celldeath2023_ros_il1` | [Injury-related cell death and proteoglycan loss in articular cartilage: Numerical model combining necrosis, reactive oxygen species, and inflammatory cytokines](https://pmc.ncbi.nlm.nih.gov/articles/PMC9879441) | model | Rules for injury-triggered cell death. | no |
| `glasson2005_adamts5` | ADAMTS5 knockout mice are protected from cartilage degradation after surgical joint destabilisation. Glasson SS, et al.. 2005 | evidence | Held-back validation target: reduced aggrecanase activity is protective. | no |
| `heinemeier2016_collagen_turnover` | Radiocarbon dating study showing negligible adult turnover of articular cartilage collagen. Heinemeier KM, et al.. 2016 | evidence | Justifies treating the collagen network as write-once. | no |
| `knee_joint_distraction` | Knee joint distraction studies reporting cartilage regrowth after temporary unloading | evidence | Held-back validation target: unloading allows partial recovery. | no |
| `mechanobio2020_il1_shear` | [Mechanobiological model for simulation of injured cartilage degradation via pro-inflammatory cytokines and mechanical stimulus](https://doi.org/10.1371/journal.pcbi.1007998). 2020. PLoS Computational Biology | model | Coupling of cytokine diffusion and shear-strain damage to proteoglycan loss. | yes |
| `multiscale2026_cartilage` | [A multiscale modeling approach to study the role of mechanics and inflammation in pathophysiology of articular cartilage](https://doi.org/10.1016/j.compbiomed.2026.111737). 2026. Computers in Biology and Medicine 211:111737 | model | Closest prior work: tissue and cell finite element models linked to a gene network by a Hill function. | yes |

## Joint

| Key | Reference | Role | Used for | Verified |
|---|---|---|---|---|
| `chokhandre2022_openknees` | [Open Knee(s): A Free and Open Source Library of Specimen-Specific Models and Related Digital Assets for Finite Element Analysis of the Knee Joint](https://doi.org/10.1007/s10439-022-03074-0). Chokhandre S, Schwartz A, Klonowski E, Landis B, Erdemir A. 2022. Annals of Biomedical Engineering | tool | Eight specimen-specific finite element knees; candidate geometry and a later FEBio route. | yes |
| `erdemir2015_openknee` | [Open Knee: Open Source Modeling & Simulation to Enable Scientific Discovery and Clinical Care in Knee Biomechanics](https://doi.org/10.1055/s-0035-1564600). Erdemir A. 2015. Journal of Knee Surgery | tool | First-generation open tibiofemoral model, including a meniscectomy use case. | yes |
| `knee_joint_distraction` | Knee joint distraction studies reporting cartilage regrowth after temporary unloading | evidence | Held-back validation target: unloading allows partial recovery. | no |
| `lenhart_knee_model` | [Multibody knee model with ligament bundles and elastic foundation cartilage contact, used to simulate walking](https://pmc.ncbi.nlm.nih.gov/articles/PMC4886716). Lenhart RL, et al. | model | The knee underlying OpenSim-JAM: 14 ligament bundles, contact pressure during gait. | no |
| `opensim_jam` | [OpenSim Joint and Articular Mechanics (JAM)](https://simtk.org/projects/opensim-jam). Smith CR, et al.. SimTK project | tool | Planned v1 mechanics provider. | yes |

## Person

| Key | Reference | Role | Used for | Verified |
|---|---|---|---|---|
| `opensim_jam` | [OpenSim Joint and Articular Mechanics (JAM)](https://simtk.org/projects/opensim-jam). Smith CR, et al.. SimTK project | tool | Planned v1 mechanics provider. | yes |

## Cohort targets

| Key | Reference | Role | Used for | Verified |
|---|---|---|---|---|
| `aclr_longterm2022` | [Clinical Outcomes and Osteoarthritis at Very Long-term Follow-up After ACL Reconstruction: A Systematic Review and Meta-analysis](https://doi.org/10.1177/23259671211062238). 2022. Orthopaedic Journal of Sports Medicine 10(1):23259671211062238 | target | Outcomes and laxity at 20 or more years. | yes |
| `aclr_vs_nonop2021` | [Anterior Cruciate Ligament Reconstruction versus Nonoperative Treatment: Better Function and Less Secondary Meniscectomies But No Difference in Knee Osteoarthritis - A Meta-Analysis](https://doi.org/10.1177/19476035211046041). 2021. Cartilage 13(1 Suppl):1658S-1670S | target | Reconstruction versus no reconstruction: a test of whether restoring the ACL alone changes OA risk in the model. | yes |
| `moon2019_early_predictors` | [Predictors of Radiographic Osteoarthritis 2 to 3 Years After Anterior Cruciate Ligament Reconstruction: Data From the MOON On-site Nested Cohort](https://doi.org/10.1177/2325967119867085). MOON Knee Group. 2019. Orthopaedic Journal of Sports Medicine | target | Early predictors; meniscectomy associated, cartilage lesions not. | yes |
| `moon2021_ten_year` | [The Clinical Radiographic Incidence of Posttraumatic Osteoarthritis 10 Years After Anterior Cruciate Ligament Reconstruction: Data From the MOON Nested Cohort](https://pmc.ncbi.nlm.nih.gov/articles/PMC8375261). MOON Knee Group. 2021. American Journal of Sports Medicine 49(5):1251-1261 | target | Ten-year radiographic OA after ACLR, with the contralateral knee as comparison. | yes |
| `optiknee2022_risk_factors` | [Risk factors for knee osteoarthritis after traumatic knee injury: a systematic review and meta-analysis of randomised controlled trials and cohort studies for the OPTIKNEE Consensus](https://pmc.ncbi.nlm.nih.gov/articles/PMC9726975). 2022. British Journal of Sports Medicine | target | Odds of structural OA with ACLR plus cartilage injury (2.31), partial meniscectomy (1.87), total medial meniscectomy (3.14). Very low certainty. | yes |
| `vanmeer2015_determinants` | [Which determinants predict tibiofemoral and patellofemoral osteoarthritis after anterior cruciate ligament injury? A systematic review](https://repub.eur.nl/pub/79645). van Meer BL, Meuffels DE, van Eijsden WA, Verhaar JAN, Bierma-Zeinstra SMA, Reijman M. 2015. British Journal of Sports Medicine | target | Medial versus lateral meniscal injury as predictors; includes patellofemoral OA. | yes |

## Concept

| Key | Reference | Role | Used for | Verified |
|---|---|---|---|---|
| `thornburg2026_minimal_cell` | [Bringing the genetically minimal cell to life on a computer in 4D](https://doi.org/10.1016/j.cell.2026.02.009). Thornburg ZR, Maytin A, Kwon J, Brier TA, Gilbert BR, Fu E, Gao YL, Quenneville J, Wu T, Li H, Long T, Pezeshkian W, Sun L, Glass JI, Mehta AP, Ha T, Luthey-Schulten Z. 2026. Cell | concept | State of the art for whole-cell simulation; shows why this project stays coarse. | yes |
| `yan2010_genome_vs_linux` | [Comparing genomes to computer operating systems in terms of the topology and evolution of their regulatory control networks](https://doi.org/10.1073/pnas.0914771107). Yan KK, Fang G, Bhardwaj N, Alexander RP, Gerstein M. 2010. PNAS 107(20):9186-9191 | concept | Background for the software framing. | yes |
