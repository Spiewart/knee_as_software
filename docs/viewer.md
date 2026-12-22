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
| `viewer/anatomy.py` | Generates the bone, cartilage and capsule shapes. Run it only to change them |
| `viewer/soft_tissue.py` | Ligaments, tendons, muscles and menisci: attachment sites, their sources, and paths that wrap around bone as the knee bends. Used by `anatomy.py` |
| `viewer/static/worker.js` | Runs the unmodified Python model in the browser through Pyodide |
| `viewer/static/knee3d.js` | Turns one time point into shapes and colours. Holds the list of layers that can be shown or hidden |
| `viewer/static/shaders.js` | Surface detail: cartilage wear, fissures, fibers, meniscal tears |
| `viewer/static/mri.js` | The simulated MRI slice, cut from the same shapes as the 3D view |
| `viewer/static/panes.js` | One knee on screen: 3D view, labels, MRI slice, linked pointer |
| `viewer/static/dicom.js` | Opens the user's own MRI files in the page. Nothing is uploaded |
| `viewer/static/scan.js`, `volume.js` | The pane for the user's own scan: slices, or a block to turn and cut |
| `viewer/static/tissues.js` | Tissue surfaces made from the user's own scan |
| `tools/outline_mri.py` | Outlines bone, cartilage and menisci on a DESS scan, on the user's computer |
| `tools/measure_mri.py` | Prints how bright each tissue is on outlined real scans, to tune the simulated MRI |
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

| Drawn | From the model | Drawn by eye |
|---|---|---|
| Cartilage loss | `thickness_mm`. The mean loss over a compartment equals the model's | Where it is lost: most at the centre of contact |
| Fissures | Collagen loss sets how many, how wide and how deep | Their pattern |
| Yellowed, softened, blistered cartilage | Proteoglycan loss | Colour and texture |
| Meniscal tears, fraying and flattening | `integrity` if the model reports it, otherwise `function`, after allowing for tissue removed by surgery | Position and pattern |
| Meniscal yellowing, lost fiber order, surface splits, calcium, signal inside it on MRI | Not a model output. Drawn from age, `function`, and the `collagen` and thickness of the cartilage beside it. A `degeneration` output from 0 to 1 would set the matrix change, if the model gains one | All of it. The order follows [Pauli 2011](https://doi.org/10.1016/j.joca.2011.05.008): age alters the matrix under an intact surface, first at the inner rim; osteoarthritis adds splits, fraying, tears and calcium; the front horn is spared longest |
| Meniscal extrusion | `extrusion_mm`, drawn only if the model reports it | Shape: the body slides outward and the roots hold |
| Removed meniscus | The meniscectomy in the scenario | Where it goes: mostly the body and back horn, tapering to the horns, with a thin beveled edge. The removed piece stays as a fading outline for four years. The total removed matches the scenario |
| Tibial tilt, bow of the shin | Difference in thickness, alignment | |
| Bumps at the joint margin, the patella's included | `osteophyte`, up to 7 mm | Position |
| Marrow lesions | `bone_marrow_lesion` | Position and shape |
| ACL intact, torn, or graft | `integrity` and the reconstruction event | Shape of the stumps |
| Capsule colour and swelling | Cytokine and effusion | |
| Thigh muscle thickness and fat streaks | `strength` | |

The page says the same in its Measurements tab. "Tibial surface" and "Femoral surface" lift the other bone away, which shows cartilage damage best. "Patella and groove" turns the patella over beside the femur, so both sides of that joint show. Elsewhere the patella starts see-through.

The model has one cartilage value per compartment. The viewer therefore draws the same loss on the femur and tibia, and the same loss on the patella and groove. In the model, lost meniscal function and ACL instability also raise patellofemoral stress (`mechanics.pf_tibiofemoral_coupling`). That link is an assumption, so patellofemoral wear after an ACL tear or a meniscectomy is less certain than the rest.

## Attachment sites

Centres of the ligament and meniscal root attachments follow cadaver studies; each is also linked from the tissue's card.

| Structures | Source |
|---|---|
| MCL, posterior oblique, medial patellofemoral, medial tendons | [LaPrade 2007](https://doi.org/10.2106/JBJS.F.01176) |
| LCL, popliteus, popliteofibular ligament | [LaPrade 2003](https://doi.org/10.1177/03635465030310062101) |
| ACL | [Ziegler 2011](https://doi.org/10.1177/0363546510387511) |
| PCL | [Anderson 2012](https://doi.org/10.2106/JBJS.K.01710) |
| Meniscal roots | [LaPrade 2014](https://doi.org/10.1177/0363546514544678), [Johannsen 2012](https://doi.org/10.1177/0363546512457642) |

The bones are generic, so attachments were moved up to 5.5 mm to sit on the surface. Attachment sizes, and muscle origins and shapes, are drawn by eye.

## MRI

- **Simulated slices.** Sagittal, coronal and axial, in four looks (intermediate-weighted with and without fat suppression, DESS, T1). This is not a physical simulation of a scanner, and no patient image is used.
- **Gray levels.** In the fat-suppressed and DESS looks, fat, marrow, cortex, cartilage, meniscus, muscle and grain are set by hand from `tools/measure_mri.py` on five OAI knees, one per grade. Muscle was measured as all soft tissue behind the joint. Fluid, ligament, marrow lesions, lining, skin and damaged cartilage, and all of the other two looks, are still drawn by eye.
- **OAI comparison.** The cartilage card and chart compare thickness and yearly change with `oai/aggregates/`: means and SDs only. The model's starting thickness was set from the same means, so agreement at the start is built in.
- **Your own scan.** "Open your MRI" opens uncompressed grey-level DICOM files beside the simulated slice. The two are not aligned to each other. The files stay in the browser.
- **Labels.** Drag any label, also onto the MRI, where a yellow line shows the same spot on the slice (dashed when the slice passes more than 8 mm beside it). Arrow keys move a focused label. Double-click one, or press "Put labels back", to undo.
- **Your own scan in 3D.** "Open your MRI" takes a whole folder; you can also drop one on the page. A stack of slices opens in 3D beside the model, and turns with it, using the directions stored in the files. A left knee mirrors the model. Drag to spin, right-drag or two fingers to pan, scroll to zoom.
  - **MRI knee** builds the knee from the scan's own pixels. With `outlines.json` (next item), each bone, cartilage and meniscus can be shown or hidden, "Other tissue" fades in the muscle, fat and ligaments, "Tint tissues" adds color, and a cut shows the raw pixels inside. Light and shade come from the outlines' shape; the gray levels are the scan's. Without outlines the whole limb is shown.
  - **Block** shows the raw stack, and **See-through** the brightest tissue along each line of sight. Either can be cut in any plane, including the one facing you. Thin-slice series such as DESS give the best block; thick slices look stepped.
- **Tissue surfaces from your own scan.** Run `uv run tools/outline_mri.py FOLDER` on a DESS folder. It writes `outlines.json` there. Open the folder in the viewer: the slices show the outlines, and "3D", then "Surfaces", shows the surfaces with a slice of the scan standing among them. Hover for the tissue and the thickness there, or color the cartilage by thickness. "Enlarge" gives the scan the whole stage.
  - The network is [nnunet_knee](https://huggingface.co/aagatti/nnunet_knee) by A. Gatti (MIT license), run through [nnU-Net](https://github.com/MIC-DKFZ/nnUNet) (Apache 2.0). Its authors report Dice scores of 0.86 for cartilage and 0.84 for menisci. We have not checked it ourselves. We use its single-stage model; the published figures may be for the two-stage one.
  - Some OAI DESS scans were in its training set, so good results on OAI do not show how it does elsewhere.
  - Thickness is the distance between the joint side and the bone side of the outline. On a made-up knee with known thickness it read 0% to 8% low. Bone volumes stop at the edge of the scan.
  - `outlines.json` is participant-level data. Keep it out of the repo, like the images.

## Limits to keep in mind

- The anatomy is schematic, built from smooth solids. It is not a scan, and sizes do not change with sex or height.
- The model has one value per compartment. The picture spreads it into focal defects, but their positions are illustration, not prediction.
- The model does not include the PCL, collateral ligaments, tendons, calf muscles or skin. They are drawn for orientation.
- Flexion is for viewing. The model does not simulate movement, only a daily load.
