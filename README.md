# knee_as_software

A crude, tunable, multiscale simulation of the human knee: pseudo-genes, cells, tissues, and an articulating joint, run over a lifetime to study how osteoarthritis develops.

**Status:** first closed loop running. One knee can be simulated from age 20 to 80 with three cartilage compartments, a simple force-balance joint, a synovial fluid pool, and injury events. The other tissues are fixed placeholders, and **every parameter value is a hand-set guess**. Outputs show direction and ordering only. The design is in [docs/architecture.md](docs/architecture.md).

## Idea

Treat the knee as a software system. Tissues are modules with a common interface. They interact through three channels: mechanical load, synovial fluid, and local tissue interfaces. A person is a configuration of parameters; a cohort is many configurations. The model is judged by whether it reproduces known osteoarthritis risks after ACL injury and meniscectomy.

The long-term aim is an interactive browser viewer: a moving knee, tissues you can show or hide, and tunable parameters with the reference behind each one.

## Layout

- `docs/architecture.md`: the spec
- `docs/references.md`: reference list by layer (generated)
- `references/references.yaml`: the source for all citations
- `parameters/registry.yaml`: every tunable parameter
- `src/knee_as_software/`: code
- `tools/build_references.py`: regenerates the reference list

## Setup

```
python -m venv .venv
source .venv/bin/activate
pip install -e . pytest
python tools/build_references.py
pytest
python experiments/first_run.py
```

Requires Python 3.10 or later.

## Caveat

This is a research sketch, not a clinical tool. Many references are marked unverified and all parameters are currently guesses.

## License

MIT. See [LICENSE](LICENSE).
