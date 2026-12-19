# Literature workflow

Parameters are sourced stage by stage, as each part of the model is built. The model is built first with placeholder values so that sensitivity analysis can show which parameters deserve the most careful review.

## Steps for each stage

1. Build the stage with placeholder values (`confidence: guess`).
2. List the quantities the new code needs and send focused searches for them.
3. Record what comes back in a file in this folder, one per search, using the table below.
4. Add each source to `references/references.yaml` with `verified: false`.
5. Spot-check sources against their pages; set `verified: true` only then.
6. Update `parameters/registry.yaml`: value, range, `source`, `basis`, `confidence`.

## Basis of a parameter

| Basis | Meaning |
|---|---|
| `measured` | Reported directly in the literature (for example cartilage thickness) |
| `derived` | Computed from measured quantities by a stated formula |
| `calibrated` | A model abstraction with no direct measurement; set by fitting to targets, within limits the literature suggests |

Entries without a `basis` are still unreviewed guesses.

## Extraction table

| Field | Notes |
|---|---|
| Quantity | What was measured, exactly. One surface or two? Peak or mean? |
| Value | Mean, spread, units |
| Population and method | Species, site, sample, technique |
| Caveat | Anything that limits use in the model |
| Reference key | Key in `references/references.yaml` |
