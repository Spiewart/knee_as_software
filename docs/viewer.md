# Browser viewer

A static page with a moving 3D knee, driven by the Python model. Code is in `viewer/`.

```
pip install -e .
python viewer/build.py --serve      # then open http://localhost:8000
```

`viewer/dist/` is the finished site. Copy it to any static web host. Rebuild after changing the model or its parameters. The first build downloads three pinned libraries (three.js, Pyodide, PyYAML) and checks their hashes.

`python viewer/build.py --preview` makes a smaller version with the ready-made scenarios only, for hosts that cannot serve the browser's Python.

## How it fits together

| Piece | Role |
|---|---|
| `src/knee_as_software/export.py` | `run(config)` turns a plain dictionary into a run. The only door between model and viewer |
| `viewer/build.py` | Copies the page, the model source, the registry, references and variants, and precomputed runs into `dist/` |
| `viewer/presets.yaml` | The ready-made scenarios |
| `viewer/anatomy.py` | Generates the bone, cartilage, meniscus and capsule shapes. Run it only to change them |
| `viewer/static/worker.js` | Runs the unmodified Python model in the browser through Pyodide |
| `viewer/static/knee3d.js` | Turns one time point into shapes and colours |
| `viewer/static/main.js` | Panels, timeline, readings, charts |

The page has no knee rules of its own. Sliders, ranges, notes and reference links come from `parameters/registry.yaml` and `references/references.yaml`, so a new parameter appears without editing the viewer.

## Approach

- **Chosen: static page, Python in the browser.** One model, no server, hostable anywhere. Costs a download of about 14 MB (uncompressed) on first visit; precomputed runs cover the wait.
- Python server (Dash, Streamlit, FastAPI): simpler Python, but needs hosting, and 3D control is weak.
- Model rewritten in JavaScript: fastest, but two models that would drift apart.

## Run format, `knee_as_software.run/1`

Input to `run`. Every key is optional.

| Key | Meaning |
|---|---|
| `person` | `sex`, `body_mass_kg`, `height_m`, `steps_per_day`, `alignment_varus_deg`, `q_angle_deg` |
| `events` | List of `{type, age, ...}`: `acl_rupture`, `acl_reconstruction`, `meniscectomy` (`side`, `fraction`), `synovitis` (`level`, a fraction of severe), `body_mass` (`value`, kg), `steps` (`value`, per day) |
| `variants` | Names from `parameters/variants.yaml` |
| `overrides` | `{parameter name: value}` |
| `seed` | Integer to allow random meniscal tears; absent for none |
| `start_age`, `until_age`, `dt_days`, `record_every` | Defaults 20, 80, 14, and every second step |

Output:

| Key | Meaning |
|---|---|
| `format`, `config` | The format name and the input |
| `ages` | Age in years at each recorded step |
| `series` | `{"tissue.quantity": [values]}`, each as long as `ages`. Holds everything tissues `observe()`, plus `joint.*`, `person.*`, loads per compartment, and `observe.kl_*` and `observe.narrowing_*` |
| `events` | `{age, label}` for each event that happened |

## What is drawn, and what is not

| Drawn | From |
|---|---|
| Cartilage thickness and spacing between bones | `thickness_mm`, to scale, split evenly between the two surfaces |
| Tibial tilt | Difference between medial and lateral thickness |
| Bow of the shin | The person's alignment |
| Bumps at the joint margin | `osteophyte`, up to 7 mm |
| Red tint in bone | `bone_marrow_lesion` |
| Missing inner rim of a meniscus | 1 minus `function` |
| ACL torn, or amber graft | `integrity` and the reconstruction event |
| Capsule colour and swelling | Cytokine and effusion |
| Muscle thickness | `strength` |

Limits to keep in mind:

- The anatomy is schematic, built from smooth solids. It is not a scan, and sizes do not change with sex or height.
- The model has one value per compartment, so damage is uniform within it. No focal defects are shown because none are simulated.
- The PCL, MCL, LCL and patellar tendon are drawn for orientation. The model does not include them.
- Flexion is for viewing. The model does not simulate movement, only a daily load.
