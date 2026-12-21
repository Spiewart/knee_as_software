# /// script
# requires-python = ">=3.11,<3.13"
# dependencies = [
#   "nnunetv2==2.9.0", "huggingface_hub", "pydicom", "scipy", "scikit-image", "numpy",
#   "torch<2.3; sys_platform == 'darwin' and platform_machine == 'x86_64'",
#   "numpy<2; sys_platform == 'darwin' and platform_machine == 'x86_64'",
# ]
# ///
"""Outline bone, cartilage and menisci on a knee DESS scan, on this computer.

    uv run tools/outline_mri.py ~/OAI-knees/KL4/DESS

Writes outlines.json into the scan's folder. The viewer picks it up with "Open your MRI".
The first run downloads a trained network (0.8 GB, MIT license, by A. Gatti,
https://huggingface.co/aagatti/nnunet_knee). No image leaves the computer.

The outlines come from a network, not a reader. Check them against the slices before using a number.
"""
import argparse, base64, faulthandler, gzip, json, os, signal, sys, time
from pathlib import Path

import numpy as np

LABELS = {1: "patellar_cartilage", 2: "femoral_cartilage", 3: "medial_tibial_cartilage", 4: "lateral_tibial_cartilage",
          5: "medial_meniscus", 6: "lateral_meniscus", 7: "femur", 8: "tibia", 9: "patella"}
BONE_UNDER = {1: 9, 2: 7, 3: 8, 4: 8}
MODEL = "aagatti/nnunet_knee"
FOLDER = "models/Dataset500_KneeMRI/nnUNetTrainer__nnUNetResEncUNetMPlans__3d_fullres"


def read_scan(folder):
    """The largest series in the folder: values (slice, row, column), spacing, and index-to-patient geometry."""
    import pydicom
    series = {}
    for path in sorted(Path(folder).expanduser().iterdir()):
        if not path.is_file() or path.name.startswith(".") or path.name == "outlines.json":
            continue
        try:
            d = pydicom.dcmread(path)
            d.ImagePositionPatient, d.PixelSpacing
        except Exception:
            continue
        series.setdefault(d.SeriesInstanceUID, []).append(d)
    if not series:
        sys.exit(f"No MRI images found in {folder}")
    slices = max(series.values(), key=len)
    along_row, down = np.array(slices[0].ImageOrientationPatient, float).reshape(2, 3)
    normal = np.cross(along_row, down)
    slices.sort(key=lambda d: float(np.dot(normal, d.ImagePositionPatient)))
    if len(slices) < 60:
        sys.exit(f"This series has {len(slices)} slices. The network needs a thin-slice scan such as DESS (about 160).")
    first, last = (np.array(d.ImagePositionPatient, float) for d in (slices[0], slices[-1]))
    step = (last - first) / (len(slices) - 1)
    row_mm, column_mm = map(float, slices[0].PixelSpacing)
    values = np.stack([d.pixel_array for d in slices]).astype(np.float32)
    name = str(slices[0].get("SeriesDescription", ""))
    side = next((s for s in ("right", "left") if s in name.lower()), None)
    return {"values": values, "spacing": [float(np.linalg.norm(step)), row_mm, column_mm], "first": first,
            "axes": np.array([step, down * row_mm, along_row * column_mm]), "name": name, "side": side}


def problems(labels, axes, side):
    """Reasons to doubt an outline: missing tissue, or tissue in the wrong place."""
    voxel = abs(np.linalg.det(axes)) / 1000
    out, at = [], {}
    for k, name in LABELS.items():
        where = np.nonzero(labels == k)
        ml = where[0].size * voxel
        if ml < (20 if k in (7, 8) else 3 if k == 9 else 0.15):
            out.append(f"{name.replace('_', ' ')} is missing or tiny ({ml:.2f} mL)")
        if where[0].size:
            at[k] = np.array([w.mean() for w in where]) @ axes
    if 7 in at and 8 in at and at[7][2] < at[8][2]:
        out.append("femur is below tibia")
    if 7 in at and 9 in at and at[9][1] > at[7][1]:
        out.append("patella is behind femur")
    if side and 3 in at and 4 in at and (at[3][0] > at[4][0]) != (side == "right"):
        out.append("medial and lateral are swapped")
    return out


def load_model(folder=None, device=None, careful=False):
    os.environ.setdefault("PYTORCH_ENABLE_MPS_FALLBACK", "1")
    for k in ("nnUNet_raw", "nnUNet_preprocessed", "nnUNet_results"):
        os.environ.setdefault(k, os.devnull)
    import torch
    from nnunetv2.inference.predict_from_raw_data import nnUNetPredictor
    if folder is None:
        from huggingface_hub import hf_hub_download
        print("Getting the network (0.8 GB, first run only)", flush=True)
        for name in ("dataset.json", "plans.json", "fold_1/checkpoint_final.pth"):
            path = hf_hub_download(MODEL, f"{FOLDER}/{name}")
        folder = Path(path).parent.parent
    if device is None:
        device = "cuda" if torch.cuda.is_available() else "mps" if torch.backends.mps.is_available() else "cpu"
    print({"mps": "Using the Mac's graphics chip", "cpu": "Using the processor. This can be slow"}.get(device, f"Using {device}"), flush=True)
    p = nnUNetPredictor(device=torch.device(device), use_mirroring=careful, perform_everything_on_device=device == "cuda")
    p.initialize_from_trained_model_folder(str(folder), (1,), "checkpoint_final.pth")
    return p


def outline(predictor, scan):
    """Probability of each tissue at each voxel. Tries other directions if the first result makes no sense."""
    best = None
    for flips in ((), (0,), (1,), (0, 1)):
        turned = np.ascontiguousarray(np.flip(scan["values"], flips))[None]
        print("  Outlining: a progress bar, then a quiet minute or so", flush=True)
        _, p = predictor.predict_single_npy_array(turned, {"spacing": scan["spacing"]}, None, None, True)
        p = np.flip(np.asarray(p, np.float32), [f + 1 for f in flips])
        wrong = problems(p.argmax(0), scan["axes"], scan["side"])
        if best is None or len(wrong) < len(best[1]):
            best = p, wrong
        # Worn or removed cartilage and meniscus can truly be missing. Only a misplaced or missing bone means a bad direction.
        if not any("cartilage" not in w and "meniscus" not in w for w in wrong):
            break
        print("  This result looks wrong: " + "; ".join(wrong) + ". Trying the scan the other way round.", flush=True)
    return best


def clean(labels):
    """Drop stray islands: keep pieces at least a tenth the size of the largest."""
    from scipy import ndimage
    out = np.zeros_like(labels)
    for k in LABELS:
        pieces, n = ndimage.label(labels == k)
        if n:
            size = np.bincount(pieces.ravel())
            size[0] = 0
            out[(size >= size.max() / 10)[pieces] & (pieces > 0)] = k
    return out


def surface(p, labels, k, axes, fine):
    """The boundary where tissue k stops being the likeliest, as vertices (mm from the first voxel) and triangles."""
    from scipy import ndimage
    from skimage.measure import marching_cubes
    found = ndimage.find_objects((labels == k).astype(np.uint8))
    if not found:
        return None
    box = tuple(slice(max(0, s.start - 3), s.stop + 3) for s in found[0])
    here = p[(slice(None), *box)]
    lead = here[k] - np.delete(here, k, 0).max(0)
    lead[(lead > 0) & (labels[box] != k)] = -1  # islands dropped by clean()
    lead = np.pad(ndimage.gaussian_filter(lead, (0.5, 0.7, 0.7)), 2, constant_values=-1)
    skip = 1 if fine else 2
    points, triangles, _, _ = marching_cubes(lead[:, ::skip, ::skip], 0)
    points = (points * [1, skip, skip] - 2 + [s.start for s in box]) @ axes
    a, b, c = (points[triangles[:, i]] for i in range(3))
    if (np.einsum("ij,ij->i", a, np.cross(b, c)).sum()) < 0:
        triangles = triangles[:, ::-1]
    return points.astype(np.float32), triangles.astype(np.uint32)


def normals(points, triangles):
    a, b, c = (points[triangles[:, i]] for i in range(3))
    face, out = np.cross(b - a, c - a), np.zeros_like(points)
    for i in range(3):
        np.add.at(out, triangles[:, i], face)
    size = np.linalg.norm(out, axis=1)
    return out / np.maximum(size, 1e-9)[:, None], size  # direction, and a share of the area


def thickness(cartilage, bone):
    """Cartilage thickness at each vertex (mm), and its area-weighted mean over the joint side.

    The distance from each point on the joint side to the nearest point on the bone side, and back.
    """
    from scipy.spatial import cKDTree
    points, triangles = cartilage
    n, area = normals(points, triangles)
    gap, nearest = cKDTree(bone[0]).query(points)
    towards = np.einsum("ij,ij->i", n, bone[0][nearest] - points) / np.maximum(gap, 1e-6)
    deep = gap < 0.8
    # Points almost touching the bone have no useful direction to it: use the bone's own outward direction there.
    out = normals(*bone)[0][nearest]
    facing = np.einsum("ij,ij->i", n, out)
    under, over = (facing < -0.3) & (gap < 1.2), (facing > 0.7) & (~deep | (towards < 0))
    if under.sum() < 50 or over.sum() < 50:
        return None, None
    mm = np.full(len(points), np.nan)
    mm[over] = cKDTree(points[under]).query(points[over])[0]
    mm[under] = cKDTree(points[over]).query(points[under])[0]
    known = np.flatnonzero(~np.isnan(mm))
    _, near = cKDTree(points[known]).query(points, 12)
    mm = mm[known][near].mean(1)  # smooths, and fills the rim
    return mm.astype(np.float32), float(np.average(mm[over], weights=area[over]))


def pack(array):
    return base64.b64encode(gzip.compress(np.ascontiguousarray(array).tobytes(), 6)).decode()


def build(p, scan, wrong=()):
    """Everything the viewer needs, as a plain dictionary. Positions are hundredths of a mm from `first`."""
    axes, labels = scan["axes"], clean(p.argmax(0).astype(np.uint8))
    shapes = {k: surface(p, labels, k, axes, k < 7) for k in LABELS}
    voxel, tissues = abs(np.linalg.det(axes)) / 1000, {}
    for k, name in LABELS.items():
        if shapes[k] is None:
            continue
        points, triangles = shapes[k]
        t = {"label": k, "volume_ml": round(float((labels == k).sum() * voxel), 3)}
        if k in BONE_UNDER and shapes[BONE_UNDER[k]] is not None:
            mm, mean = thickness(shapes[k], shapes[BONE_UNDER[k]])
            if mm is not None:
                t |= {"mean_thickness_mm": round(mean, 2), "thickness": pack(np.clip(mm * 100, 0, 65535).astype("<u2"))}
        t |= {"points": pack(np.round(points * 100).clip(-32768, 32767).astype("<i2")), "triangles": pack(triangles.astype("<u4"))}
        tissues[name] = t
    return {"format": "knee_as_software.outlines/1", "made_with": f"{MODEL}, 3d_fullres, fold 1 (MIT license)", "warnings": list(wrong),
            "side": scan["side"], "shape": list(labels.shape), "first": scan["first"].tolist(), "axes": axes.tolist(), "labels": pack(labels), "tissues": tissues}


def main():
    a = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    a.add_argument("folders", nargs="+", help="one or more folders, each holding one DESS scan")
    a.add_argument("--side", choices=["left", "right"], help="if the scan's name does not say")
    a.add_argument("--device", choices=["mps", "cpu", "cuda"])
    a.add_argument("--careful", action="store_true", help="average eight mirrored passes: slower, slightly better")
    a.add_argument("--redo", action="store_true", help="outline again scans that already have outlines.json")
    a.add_argument("--model", help="a model folder already on this computer")
    args = a.parse_args()
    if hasattr(signal, "SIGINFO"):
        faulthandler.register(signal.SIGINFO)  # on a Mac, Control-T prints what it is doing
    folders = [Path(f).expanduser() for f in args.folders]
    todo = [f for f in folders if args.redo or not (f / "outlines.json").exists()]
    for f in folders:
        if f not in todo:
            print(f"{f}: already outlined, skipped (use --redo to repeat)")
    if not todo:
        return
    predictor = load_model(args.model, args.device, args.careful)
    for number, folder in enumerate(todo, 1):
        scan = read_scan(folder)
        scan["side"] = args.side or scan["side"]
        print(f"\nKnee {number} of {len(todo)}, {folder}: {len(scan['values'])} slices, {scan['side'] or 'side unknown'}", flush=True)
        start = time.time()
        p, wrong = outline(predictor, scan)
        print(f"  Building surfaces ({(time.time() - start) / 60:.1f} minutes so far)", flush=True)
        result = build(p, scan, wrong)
        del p
        out = folder / "outlines.json"
        part = out.with_suffix(".part")  # a stopped run leaves no half-written outlines
        part.write_text(json.dumps(result))
        part.replace(out)
        for name, t in result["tissues"].items():
            thick = f"  mean thickness {t['mean_thickness_mm']:.2f} mm" if "mean_thickness_mm" in t else ""
            print(f"  {name.replace('_', ' '):26}{t['volume_ml']:8.1f} mL{thick}")
        for w in wrong:
            print("  CHECK: " + w)
        print(f"  Wrote {out} ({out.stat().st_size / 1e6:.0f} MB) in {(time.time() - start) / 60:.1f} minutes", flush=True)


if __name__ == "__main__":
    main()
