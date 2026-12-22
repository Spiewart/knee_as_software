# knee_as_software

A crude, tunable, multiscale simulation of the human knee: pseudo-genes, cells, tissues, and an articulating joint, run over a lifetime to study how osteoarthritis develops.

**Status:** whole-joint loop and virtual cohorts running, uncalibrated. One knee can be simulated from age 20 to 80 with cartilage and subchondral bone in three compartments, menisci, ACL, synovium, three muscle units, a synovial fluid pool, and injury events. Every tissue is a simple lumped model, and **most parameter values are hand-set guesses**; ten now come from the literature. Outputs show direction and ordering only. The design is in [docs/architecture.md](docs/architecture.md).

## Idea

Treat the knee as a software system. Tissues are modules with a common interface. They interact through three channels: mechanical load, synovial fluid, and local tissue interfaces. A person is a configuration of parameters; a cohort is many configurations. The model is judged by whether it reproduces known osteoarthritis risks after ACL injury and meniscectomy.

An interactive browser viewer shows a moving knee, tissues you can show or hide, and tunable parameters with the reference behind each one.

## Layout

- `docs/architecture.md`: the spec
- `docs/references.md`: reference list by layer (generated)
- `references/references.yaml`: the source for all citations
- `docs/datasets.md`: review of datasets by layer
- `docs/dataset_ledger.md`: access and request status of each dataset (generated from `references/datasets.yaml`)
- `parameters/registry.yaml`: every tunable parameter
- `parameters/targets.yaml`: population risks the model should reproduce
- `docs/literature/`: literature workflow and findings for each stage
- `check/`: comparison with the CHECK cohort, aggregates only
- `nhanes/`: comparison with NHANES III knee films, aggregates only
- `src/knee_as_software/`: code
- `viewer/`: interactive browser viewer ([docs/viewer.md](docs/viewer.md))
- `tools/build_references.py`, `tools/build_dataset_ledger.py`: regenerate the reference list and dataset ledger

## Setup

```
python -m venv .venv
source .venv/bin/activate
pip install -e . pytest
python tools/build_references.py
pytest
python experiments/first_run.py      # one knee, several scenarios
python experiments/assumptions.py    # contested assumptions side by side
python experiments/score_targets.py  # virtual cohorts against published risks
python experiments/score_check.py    # predictions against the CHECK cohort
python experiments/score_post_injury_fluid.py  # early joint-fluid timing after ACL rupture
python experiments/sensitivity.py    # which inputs move the outcome most
```

To explore the model in a 3D browser viewer:

```
python viewer/build.py --serve       # then open http://localhost:8000
```

Requires Python 3.10 or later.

## Caveat

This is a research sketch, not a clinical tool. Most references are marked unverified, sources were read as abstracts only, and most parameters are guesses.

## License

MIT. See [LICENSE](LICENSE).
