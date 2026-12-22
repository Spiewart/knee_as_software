# Validation snapshot, 2026-12-21

Model output against observed values, used by the validation scorecard page.
**This snapshot predates the current model.** It was made with the model at commit 9284b9e
(thickness rows refreshed at ea002a1, model as of 4ad60d4). Later commits changed the model
substantially (osteophyte timing, tears, extrusion, osteophyte remodelling, synovitis
episodes); at 8d93e5a OAI incidence by 48 months is about 11.5% overall and 4.9% from
grade 0, against 8.3% and 1.1% here. See docs/literature/2026-12-21_pass_4.md.

Model columns come from these runs:

- `oai_incidence_48m.csv`, `thickness_change_spread.csv`: `python experiments/score_oai.py 1500`
- `meniscal_tears.csv`: `python experiments/score_tears.py 600`
- `published_targets.csv`: `python experiments/score_targets.py 300` (before: 200 per arm, previous main)

`model_before_pct` is the model at commit f1ec636. OAI values are the validation half
(`oai/aggregates/`); the thickness rows are the derivation half. The tuning note says
which rows a parameter was chosen against, so those rows are not an independent test.
Model thickness change includes simulated measurement noise (SD 0.08 mm).

`post_injury_fluid.csv` is separate from the snapshot above: published group fold changes in
synovial fluid 0 to 42 days after knee injury (bruinen2026_acute_sf), one sample per person.
Validation only; compare with `python experiments/score_post_injury_fluid.py`. See
docs/literature/2026-12-22_post_injury_fluid.md for what it can and cannot support.
