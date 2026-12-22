# knee_as_software: architecture spec

Version 0.2, 2026-12-19. Status: build steps 1 to 4 (section 14) are implemented with placeholder parameters. Everything else is design.

## 1. Purpose

A crude, tunable, multiscale simulation of the human knee, from pseudo-genes to an articulating joint, run over a lifetime.

**Goals**

- Reproduce known population-level facts about knee osteoarthritis (OA), such as risk at fixed times after ACL injury, total meniscectomy, and partial meniscectomy.
- Let every assumption be a parameter that can be changed and whose effect on the output can be measured.
- Test hypotheses about mechanism. The first: under a given set of assumptions, does inflammation or biomechanics have more influence on outcome? The second: is the repair response in OA merely ineffective, or actively harmful?

**Non-goals**

- Growing joint anatomy from genes. Anatomy is given; the model simulates maintenance and failure.
- Predicting an individual patient's course.
- Quantitative gene expression. Cell networks are semi-quantitative (activity 0 to 1).
- Pain and symptoms, for now. OA is structural only. Section 10 leaves a hook.
- Acoustic emission as an output. Deferred until the model exists and shows what is worth listening for.

## 2. What the model must reproduce

Targets are split so that a match means something.

| Use | Target |
|---|---|
| Calibrate | Uninjured knee: cartilage survives roughly a lifetime under normal load |
| Calibrate | Total medial meniscectomy: OA risk at fixed time points |
| Validate (held back) | Partial meniscectomy risk, relative to total |
| Validate (held back) | ACL injury with and without reconstruction |
| Validate (held back) | Disuse and overload both cause loss |
| Validate (held back) | Unloading allows partial recovery |
| Validate (held back) | Reduced aggrecanase activity is protective |

A first set of absolute risks is in `parameters/targets.yaml`, each with its OA definition and source. Published figures use differing OA definitions, so each target must record its definition.

## 3. System overview

```
Person (body mass, activity, gait, events)
        |
Joint mechanics provider  <---- reads tissue properties, returns loads
        |
Tissue modules: cartilage, meniscus, subchondral bone,
                ligaments, capsule + synovium, muscle units
        |
Three channels connect tissues (section 6)
        |
Observation layer -> cohort-style outputs (section 10)
```

A virtual cohort is many persons, each with a different parameter set, run through the same code.

## 4. Tissue module interface

Every tissue, at any depth, exposes the same five things.

| Member | Meaning | Example (cartilage) |
|---|---|---|
| `state` | Composition and structure | Collagen, proteoglycan, water, thickness, cell count per zone |
| `properties()` | Mechanical properties computed from state | Modulus, permeability, thickness |
| `secretions()` | What it releases into each channel | Cytokines, proteases, matrix fragments |
| `step(dt, inputs)` | Update state given load and chemistry | Cell network sets synthesis and degradation |
| `observe()` | Measurable quantities | Thickness, T2-like composition index |

Modules never call each other. They communicate only through the channels. See `src/knee_as_software/interfaces.py`.

## 5. Depth levels

| Depth | Definition |
|---|---|
| 0 | Fixed properties |
| 1 | Lumped state with a simple damage and repair rule |
| 2 | Sub-tissues, cell populations, and a regulatory network per cell type |

Any module can be swapped for a deeper one without touching the rest. Sensitivity analysis decides what to deepen next.

## 6. Channels

1. **Mechanical.** The joint mechanics provider reads all tissue properties and returns each tissue's load (contact stress, strain, tension).
2. **Synovial fluid pool.** A well-mixed compartment. Tissues bordering the joint space secrete into it and read from it. Has clearance.
3. **Local interfaces.** Direct exchange between adjacent tissues that does not pass through synovial fluid. First instance: the osteochondral junction between cartilage and subchondral bone. Entheses use the same mechanism.

A fourth, one-way input, **systemic**, carries blood-borne factors (for example adipose-derived signals) to vascular tissues: bone, synovium, muscle, outer meniscus. Cartilage does not receive it directly.

## 7. Tissue inventory

| Tissue | Sub-tissues | Cell types | Starting depth |
|---|---|---|---|
| Articular cartilage | Superficial, middle, deep zones | Chondrocytes | 2 (currently 1) |
| Subchondral bone | Calcified cartilage and tidemark, subchondral plate, trabecular bone, marrow | Hypertrophic chondrocytes, osteocytes, osteoblasts, osteoclasts, marrow immune and vascular cells | 2 (currently 1) |
| Meniscus | Body, horns, roots; inner (avascular) and outer (vascular) | Fibrochondrocytes | 1 |
| Capsule and synovium | Fibrous capsule, synovial membrane, synovial fluid | Synovial fibroblasts, macrophages | 1 |
| Ligaments (ACL, PCL, MCL, LCL) | Midsubstance, enthesis | Fibroblasts | 1 |
| Muscle units (quadriceps, hamstrings, gastrocnemius) | Muscle, tendon, enthesis | Myofibers, tenocytes | 1 |

Cartilage and bone are each instantiated per compartment. There are three from the start: medial tibiofemoral, lateral tibiofemoral, and patellofemoral (patella on trochlea). The patellofemoral compartment is loaded through the quadriceps and patellar tendon, so its load depends on quadriceps force and knee flexion angle.

Subchondral bone notes:

- Mechanical loop: bone remodels to load over months, and plate stiffness changes stress in the overlying cartilage.
- Biochemical: exchanges signals with deep cartilage over the local interface; receives systemic input.
- Outputs it owns: osteophytes, sclerosis, bone marrow lesions.

Cross-tissue loop that must work without special wiring: effusion (synovium) -> quadriceps inhibition (muscle unit) -> altered joint load (mechanics) -> cartilage and bone.

## 8. Time

Four clocks. Each passes summaries to the next slower one.

| Clock | Step | Handles |
|---|---|---|
| Gait | Seconds | Load per step. Precomputed as load maps, not simulated in the main loop |
| Signaling | Hours to days | Cell network responses |
| Remodeling | Weeks to months | Matrix and bone turnover |
| Lifespan | Years | Aging, scheduled events |

**Exposure, not instantaneous signal.** Cells respond to leaky integrators of each input:

```
dE/dt = x(t) - E / tau
```

Each input has at least two integrators: a fast one (tau of hours) for acute exposure and a slow one (tau of months) for chronic exposure. Brief spikes barely move the slow one; sustained exposure saturates it. Cumulative mechanical load uses the same mechanism.

**Irreversibility.** Phenotype switches trigger off slow integrators and have hysteresis. Collagen network damage is one-way.

**Events.** Injury, surgery, flare, weight change, and activity change are scheduled on the lifespan clock. Each can change state (ACL stiffness to zero), parameters, or inject a pulse into a channel (post-injury hemarthrosis).

**Logging.** Every state variable is recorded over time so that area under any curve is available as an output.

## 9. Parameter registry

One file, `parameters/registry.yaml`, holds every tunable parameter. Each entry has:

| Field | Meaning |
|---|---|
| `name`, `units` | Identity |
| `default`, `low`, `high`, `distribution` | Central value and spread for cohort sampling |
| `kind` | `direct` (the entry is one `module.target` value) or `modifier` (a pseudo-gene that scales several targets) |
| `acts_on` | For modifiers: list of (target, weight). One parameter may act at several levels |
| `source`, `confidence` | Provenance from the literature review |
| `basis` | `measured`, `derived`, or `calibrated` (see `docs/literature/README.md`). Absent until reviewed |

Pseudo-genes are parameters whose `acts_on` spans several tissues (for example collagen quality acts on cartilage, meniscus, ligament, and tendon). Placeholder values are marked `confidence: guess` until reviewed.

Every `source` is a key in `references/references.yaml` (section 16). A test fails if a parameter cites a key that does not exist.

**Person covariates.** Present from the first version: sex, age, age at injury, frontal-plane alignment, and body mass. Sex is not a single multiplier. It selects an anatomical template (for example Q angle, joint dimensions, and muscle strength relative to body mass) and can shift parameter distributions. The template differences are to be taken from the literature, not assumed.

## 10. Outputs

The observation layer converts state into quantities cohorts report:

- Structural: cartilage thickness per compartment, joint space width proxy, osteophyte score, sclerosis, bone marrow lesion volume.
- Composite: a radiographic grade computed from joint space and osteophytes. OA is defined on this grade by default so results are comparable with published risks.
- Functional: laxity, muscle strength, effusion.
- Cohort: percent with OA at year N after an event; percentile of a given person within the cohort.

Symptom hook: bone marrow lesions, synovitis, and effusion are exposed as candidate inputs to a later pain layer.

## 11. Experiments

- **Global sensitivity analysis** (Sobol indices) across all parameters, reported over time. First-order and total-order indices are both reported, because an initiate-then-amplify mechanism shows up as interaction.
- **Model variants**, not one model. Each structural assumption is a switch, and results are reported per variant: "X dominates only if A holds."
  Variants are named sets of parameter overrides in `parameters/variants.yaml`, and can be combined. Each switch defaults to off. Current switches:
  - `cartilage.proteoglycan_thickness_fraction`: whether unloading thins cartilage reversibly.
  - `synovium.injury_cytokine_level` and `synovium.injury_half_life_years`: whether injury leaves long-lasting low-grade inflammation, and how large.
  - `cartilage.cytokine_threshold`: whether low-level cytokine exposure has any effect.
- **Inflammation is expressed relative to severe, rheumatoid-like synovitis (1.0)**, so "detectable but small" is a number that can be varied, not a yes or no.
- **First variant pair:** repair response weak versus repair response destructive, same injury, same cohort.

## 12. Joint mechanics provider

An interface with two planned implementations.

| Version | Implementation |
|---|---|
| v0 | Three-compartment force balance in Python (medial and lateral tibiofemoral, patellofemoral). Meniscus load-sharing, alignment, Q angle, laxity, and muscle strength as simple terms |
| v1 | OpenSim with the JAM knee, run offline over a grid of tissue states to produce load maps the main loop looks up |

Known limits of v1 to plan around:

- Elastic foundation contact gives surface pressure only. Stress through cartilage depth and in bone comes from a layered column model in this repo, or FEBio later.
- Whether the JAM knee includes menisci needs checking. If not, meniscal load-sharing stays our rule.
- JAM is a fork of OpenSim; installation on Apple Silicon needs testing.

### Load index, tears and osteophytes (added 2026-12-20)

- **Load index.** Cartilage and meniscus respond to compartment stress relative to the
  stress that knee is taken to be built for: the same person with healthy tissues, at a
  body mass and alignment partly adapted to their own (`mechanics.reference_bmi`,
  `mechanics.body_mass_adaptation`, `mechanics.alignment_adaptation`). This puts the
  lateral compartment and the two sexes on the same scale, which absolute stress did not.
- **Spontaneous meniscal tears.** Each meniscus can tear at random, with a hazard that
  rises with age and load index. A simulation takes a `seed`; without one there are no
  random tears and the run is deterministic. Cohort members each get their own seed.
- **Osteophytes** grow from cytokine exposure, bone overload, and instability or loss of
  meniscus, all scaled by a per-person propensity (`bone.osteophyte_propensity`, drawn in
  cohorts with `population.osteophyte_propensity_cv`).

### Compartments and alignment (added 2026-12-21)

- **Partial compartment adaptation.** The medial and lateral references are pulled toward
  the mean of the two (`mechanics.compartment_adaptation`, 0.5). At neutral alignment the
  medial compartment now runs above its reference and the lateral below, so varus knees
  cross the damage thresholds and medial disease predominates. With full adaptation (the
  previous behaviour) each compartment was judged only against its own share, and
  moderate varus did nothing.
- **Lateral meniscus carries more of its compartment.** The lateral meniscus covers 70% of
  the intact lateral contact area (`mechanics.lateral_meniscus_load_share`), against
  about half medially, so losing it raises lateral stress more.
- **Observed alignment.** Each logged row has `joint.varus_deg`, the constitutional
  alignment plus tilt from uneven cartilage loss, which is what a long-limb radiograph
  measures. The OAI comparison stratifies on it.

## 13. Repo layout

```
knee_as_software/
  README.md
  docs/
    architecture.md        this file
    references.md          generated from references/references.yaml
    literature/            one extraction table per layer
  references/
    references.yaml        single source of truth for citations
  tools/
    build_references.py    regenerates docs/references.md
  parameters/
    registry.yaml
  src/knee_as_software/
    interfaces.py          module, channel, and integrator definitions
    tissues/               one file per tissue
    mechanics/             providers (v0, v1)
    cohort.py              sampling and batch runs
    observe.py             observation layer
  experiments/             sensitivity runs, variant comparisons
  viewer/                  interactive browser viewer (section 17)
  tests/
```

## 14. Build order

1. Interfaces, integrators, clocks, event scheduler. *Done, with a single remodeling step; see `simulation.py`.*
2. v0 mechanics plus cartilage at depth 1. Close the loop; run 80 years. *Done, placeholder values.*
3. All other tissues at depth 1; three channels working. *Done, placeholder values. Gastrocnemius exists but does not yet affect loading; collateral ligaments and PCL are not yet separate tissues; the systemic channel carries only age.*
4. Observation layer, cohort runner, first sensitivity run with placeholder values. *Done: `observe.py`, `cohort.py`, `experiments/score_targets.py`, `experiments/sensitivity.py`. The sensitivity run is a rank-correlation screen, not yet Sobol.*
5. Literature review. This now runs alongside each stage (see `docs/literature/README.md`), with the deepest review reserved for parameters that sensitivity flags.
6. Cartilage and bone to depth 2.
7. Calibrate, then test on held-back targets.
8. OpenSim-JAM as v1 mechanics.

## 15. Decisions and open questions

Decided (2026-12-19):

- OA is structural only at first.
- The patellofemoral compartment is included from the start.
- Sex, age at injury, and alignment are cohort covariates from the start, and anatomy varies by sex.
- Acoustic emission waits until the model is built.

Open:

- Which sex-specific anatomical differences to encode first, and their sources.
- Whether the JAM knee includes menisci (section 12).
- Whether disuse-related proteoglycan loss should activate the synovium. It currently does so only weakly (`cartilage.proteoglycan_fragment_weight`).

## 16. References

All citations live in `references/references.yaml`. Each entry has a stable key, bibliographic fields, identifiers (DOI, PMID, URL), the layers it informs, its role (`model`, `target`, `evidence`, `tool`, or `concept`), what it is used for here, and a `verified` flag.

- `verified: true` means the identifiers were checked against the source page.
- `verified: false` means the entry was recalled or seen only second-hand and must be checked before it is relied on.

`python tools/build_references.py` regenerates `docs/references.md`, grouped by layer. Parameters and calibration targets cite entries by key, so the viewer can show the evidence behind any number.

## 17. Interactive viewer

The long-term goal is a browser page with a moving knee, tissues that can be shown or hidden, sliders for parameters, and the reference behind each parameter one click away. It should be hostable as static files on an existing site.

A first version exists: see [viewer.md](viewer.md). It relies on these constraints:

- **The core model stays pure Python with numpy only**, so it can run in the browser through Pyodide, or be ported. OpenSim cannot run in a browser, which is one more reason it produces offline load maps rather than sitting in the main loop.
- **Runs emit one documented JSON format** (time series per tissue and compartment, plus events). The viewer reads that format, whether the run was live or precomputed.
- **The parameter registry and reference list are data files**, so the viewer builds its sliders and citation links from them without duplication.
- **Each tissue's `observe()` includes what is needed to draw it** (thickness, damage, activity level), so visual state and model state cannot drift apart.

Likely form: three.js for the knee, with geometry driven by flexion angle and tissue state; cohort results as precomputed files for anything too slow to run live.
