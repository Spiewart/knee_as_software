# Validation snapshot, 2026-12-21

Model output against observed values, used by the validation scorecard page.
Model columns come from these runs on branch `claude/project-thread-yiigbi`:

- `oai_incidence_48m.csv`, `thickness_change_spread.csv`: `python experiments/score_oai.py 1500`
- `meniscal_tears.csv`: `python experiments/score_tears.py 600`
- `published_targets.csv`: `python experiments/score_targets.py 300` (before: 200 per arm, previous main)

`model_before_pct` is the model at commit f1ec636. OAI values are the validation half
(`oai/aggregates/`); the thickness rows are the derivation half. The tuning note says
which rows a parameter was chosen against, so those rows are not an independent test.
Model thickness change includes simulated measurement noise (SD 0.08 mm).
