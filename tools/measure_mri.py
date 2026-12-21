# /// script
# requires-python = ">=3.10"
# dependencies = ["numpy", "scipy", "pydicom"]
# ///
"""How bright each tissue is on real knee scans, to tune the viewer's simulated MRI.

    uv run tools/measure_mri.py ~/OAI-knees/KL*

Each folder holds DESS (already outlined by outline_mri.py) and, if you have it, TSE.
Prints brightness as a percentage of joint fluid. No image, name or number of a participant is printed.
"""
import base64, gzip, json, sys
from pathlib import Path

import numpy as np
import pydicom
from scipy import ndimage

TISSUES = {"patellar cartilage": [1], "femoral cartilage": [2], "tibial cartilage": [3, 4], "meniscus": [5, 6]}


def read(folder):
    """Values (slice, row, column) of the largest series, and the matrix from index to patient position."""
    series = {}
    for path in Path(folder).iterdir():
        try:
            d = pydicom.dcmread(path)
            d.ImagePositionPatient, d.PixelSpacing
        except Exception:
            continue
        series.setdefault(d.SeriesInstanceUID, []).append(d)
    if not series:
        return None
    s = max(series.values(), key=len)
    along, down = np.array(s[0].ImageOrientationPatient, float).reshape(2, 3)
    s.sort(key=lambda d: float(np.dot(np.cross(along, down), d.ImagePositionPatient)))
    first, last = (np.array(d.ImagePositionPatient, float) for d in (s[0], s[-1]))
    axes = np.array([(last - first) / max(1, len(s) - 1), down * float(s[0].PixelSpacing[0]), along * float(s[0].PixelSpacing[1])])
    return np.stack([d.pixel_array for d in s]).astype(np.float32), axes, first


def measure(values, axes, labels):
    mm = np.linalg.norm(axes, axis=1)
    solid = np.isin(labels, (7, 8, 9))
    inside, outside = (ndimage.distance_transform_edt(m, sampling=mm) for m in (solid, labels == 0))
    leg = values > np.percentile(values, 99) * 0.08
    leg = ndimage.binary_closing(ndimage.binary_opening(leg, iterations=2), iterations=3)
    soft_mean = ndimage.uniform_filter(values, (1, 5, 5))
    near = np.isin(labels, (1, 2, 3, 4))
    joint = ndimage.distance_transform_edt(~near, sampling=mm)
    fluid = np.percentile(values[(labels == 0) & (joint < 12)], 99.7)  # the brightest things beside cartilage
    where = {"marrow": inside > 4, "bone edge": solid & (inside < 1.2)}
    for name, ks in TISSUES.items():
        m = np.isin(labels, ks)
        core = ndimage.binary_erosion(m, np.ones((1, 3, 3)))
        where[name] = core if core.sum() > 200 else m
    edge = ndimage.distance_transform_edt(leg, sampling=mm)
    where["fat under the skin"] = (labels == 0) & leg & (edge > 2.5) & (edge < 6)
    where["soft tissue behind"] = (labels == 0) & leg & (edge > 15) & (outside > 8)
    rows = {}
    for name, m in where.items():
        if m.sum() < 50:
            continue
        v = values[m] / fluid * 100
        grain = np.std((values - soft_mean)[m]) / fluid * 100
        rows[name] = [*np.percentile(v, (10, 50, 90)), grain]
    air = values[~leg]
    rows["air"] = [*np.percentile(air, (10, 50, 90)) / fluid * 100, np.std(air) / fluid * 100] if air.size else [0] * 4
    window = [np.percentile(values, q) / fluid * 100 for q in (2, 50, 99.2)]
    return rows, window


def main():
    for folder in map(Path, sys.argv[1:]):
        dess = read(folder / "DESS") if (folder / "DESS").is_dir() else None
        outlines = folder / "DESS" / "outlines.json"
        if dess is None or not outlines.exists():
            print(f"{folder.name}: skipped, no outlined DESS scan (run outline_mri.py on {folder}/DESS first)")
            continue
        o = json.loads(outlines.read_text())
        labels = np.frombuffer(gzip.decompress(base64.b64decode(o["labels"])), np.uint8).reshape(o["shape"])
        scans = {"DESS": (*dess, labels)}
        tse = read(folder / "TSE") if (folder / "TSE").is_dir() else None
        if tse:  # look up each TSE voxel's tissue at the same place in the DESS scan
            values, axes, first = tse
            back = np.linalg.inv(dess[1])
            at = np.indices(values.shape, np.float32).reshape(3, -1).T @ axes + first - dess[2]
            scans["TSE"] = values, axes, first, ndimage.map_coordinates(labels, (at @ back).T, order=0, cval=255).reshape(values.shape)
        for name, (values, axes, _, lab) in scans.items():
            rows, window = measure(values, axes, lab)
            print(f"\n{folder.name} {name}, percent of fluid: 10th, middle, 90th percentile, grain")
            for tissue, r in rows.items():
                print(f"  {tissue:20}" + "".join(f"{x:7.0f}" for x in r[:3]) + f"{r[3]:7.1f}")
            print("  whole picture       " + "".join(f"{x:7.0f}" for x in window), flush=True)


if __name__ == "__main__":
    main()
