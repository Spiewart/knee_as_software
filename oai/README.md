# OAI aggregates

Aggregate statistics from the Osteoarthritis Initiative (OAI) used by this model.

**No OAI participant-level data is stored here.** The files in `aggregates/` are counts,
means, standard deviations, and percentages only.

## Where they come from

They are produced by the `knee_model_inputs` analysis in the separate
[oai-analytics](https://github.com/Spiewart/oai-analytics) repository, which handles
loading, missing-value codes, visit codes, reading projects, and egress checks:

```bash
# in the oai-analytics checkout
uv run oai run knee_model_inputs
uv run oai check-egress "$OAI_RESULTS_DIR/knee_model_inputs/default"
# then copy the CSVs and assumptions.resolved.json into oai/aggregates/ here
```

Analytic choices (reading project, strata cut points, minimum cell sizes, the
derivation and validation split) are recorded in that analysis's `assumptions.toml`
and in `aggregates/assumptions.resolved.json`.

## Files

| File | Contents | Half |
|---|---|---|
| `population.csv` | Age, body mass, height, and BMI by sex | both, labelled |
| `baseline_kl.csv` | Knees by baseline Kellgren-Lawrence grade | all |
| `alignment.csv` | Hip-knee-ankle angle in degrees of varus, by sex, knees at grade 0 or 1 | derivation |
| `incident_roa.csv` | Knees at grade 0 or 1 reaching grade 2 or higher at 24 and 48 months, by stratum | validation |
| `thickness_baseline.csv` | Mean cartilage thickness by plate and sex, knees at grade 0 or 1 | derivation |
| `thickness_change_1y.csv` | One-year change in compartment thickness by baseline grade, one value per knee | derivation |
| `thickness_change_1y_distribution.csv` | Percentiles and shares thinning or thickening beyond twice the grade 0 SD, by grade and frequent knee pain, one value per knee; small or subtractable cells blank | derivation |

Participants are split by ID: the even half supplies model inputs, the odd half
supplies outcomes the model is compared against.

## Caveats

- OAI enrolled adults aged 45 to 79 with or at risk of knee OA. These are not
  general-population values.
- Quantitative MRI was read for selected subsets, not the whole cohort.
- The cartilage thickness variable meanings are inferred from their names and
  magnitudes and are not yet confirmed against the OAI documentation.
- Incident OA counts knees that had a reading at the follow-up visit, with no
  adjustment for loss to follow-up or for two knees per person.
- `incident_roa.csv` leaves out the "yes" rows for injury, surgery and meniscectomy history.
  Together with the other rows they would show groups under 20 knees or 5 events by
  subtraction. Rerunning `knee_model_inputs` may bring them back, so remove them again;
  `tests/test_oai_aggregates.py` checks this.
