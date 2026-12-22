"""Generate the viewer's knee geometry (viewer/static/anatomy.json).

Usage: python viewer/anatomy.py      (needs scikit-image and scipy)

You only need to run this if you change the shapes. The output is committed.

This is a schematic right knee built from smooth mathematical solids, not a scan.
Units are millimetres. Axes: +x medial, +y up, +z towards the front. The origin is
the flexion axis through the femoral condyles. The femur stays still; tibia and
patella positions are solved for every 5 degrees of flexion so that bone surfaces
would just touch. The viewer then separates them by the model's cartilage thickness.

Each bone vertex carries six weights, 0 to 1: how much cartilage covers it (medial,
lateral, patellofemoral) and how much osteophyte can grow there (same order).

Ligaments, tendons, muscles and menisci are in soft_tissue.py.
"""

from __future__ import annotations

import base64
import json
from pathlib import Path

import numpy as np
from scipy.optimize import brentq
from skimage.measure import marching_cubes

import soft_tissue

OUT = Path(__file__).resolve().parent / "static"
FLEXION = list(range(0, 105, 5))
TENDON_MM = 46.0
TUBEROSITY = np.array([-3.0, -66.0, 21.0])


# --- Signed distance helpers (negative inside) -------------------------------

def ellipsoid(p, centre, radii):
    q = (p - np.array(centre)) / np.array(radii)
    k = np.linalg.norm(q, axis=-1)
    g = np.linalg.norm(q / np.array(radii), axis=-1)
    return k * (k - 1.0) / np.maximum(g, 1e-9)


def cone(p, a, b, ra, rb, squash=(1.0, 1.0)):
    """Rounded cone from a to b. squash scales x and z, for oval sections."""
    scale = np.array([squash[0], 1.0, squash[1]])
    a, b = np.array(a, float) / scale, np.array(b, float) / scale
    q = p / scale
    t = np.clip(((q - a) @ (b - a)) / np.dot(b - a, b - a), 0, 1)
    return (np.linalg.norm(q - a - t[..., None] * (b - a), axis=-1) - (ra + (rb - ra) * t)) * min(squash)


def union(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def cut(a, b, k):
    return -union(-a, b, k)


def smoothstep(lo, hi, x):
    t = np.clip((x - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


# --- Bones -------------------------------------------------------------------

def femur(p):
    d = cone(p, (0, 34, -4), (0, 175, 2), 15, 13.5)
    d = union(d, cone(p, (0, 14, -2), (0, 62, -3), 25, 12, (1.25, 0.85)), 16)
    for side, x in ((1, 23.0), (-1, -23.0)):
        condyle = ellipsoid(p, (x, 0, -9), (13.5, 21, 21))
        condyle = union(condyle, ellipsoid(p, (x * 0.95, 1, 4), (14, 22.5, 25)), 7)
        d = union(d, condyle, 7)
        d = union(d, ellipsoid(p, (side * 34, 7, -5), (7, 10, 10)), 8)
    d = union(d, ellipsoid(p, (0, 9, 13), (25, 21, 17)), 9)
    d = cut(d, cone(p, (0, 10, -26), (0, -17, 8), 10.5, 7.5), 5)           # intercondylar notch
    d = union(d, ellipsoid(p, (31.5, 19, -11), (4, 7, 5.5)), 9)           # adductor tubercle
    a = np.arctan2(p[..., 2] - 2, -(p[..., 1] - 4))                       # trochlear groove
    r = np.hypot(p[..., 2] - 2, p[..., 1] - 4)
    groove = np.hypot(p[..., 0] / 1.6, r - 35) - 8.5
    d = cut(d, groove + 12 * smoothstep(0.9, 0.35, a) + 12 * smoothstep(1.9, 2.4, np.abs(a)), 6)
    return d


def tibia(p):
    d = cone(p, (0, -58, -3), (0, -190, -1), 15, 11.5)
    d = union(d, cone(p, (0, -36, -4), (0, -82, -2), 26, 13, (1.3, 0.95)), 10)
    for x in (20, -20):
        d = union(d, ellipsoid(p, (x, -36, -4), (18.5, 11, 24)), 7)
    d = np.maximum(d, p[..., 1] + 24.5 + 0.02 * p[..., 2])
    for x in (21, -21):                                                    # shallow plateau dishes
        d = cut(d, ellipsoid(p, (x, -2, -3), (32, 26.5, 44)), 3)
    for x in (4.5, -4.5):                                                  # tibial spines
        d = union(d, ellipsoid(p, (x, -27, -4), (3, 6, 7)), 4)
    d = union(d, ellipsoid(p, (-24, -40, 12), (6, 6, 6)), 5)               # Gerdy's tubercle
    d = cut(d, ellipsoid(p, (0, -29, -31), (9, 9, 9)), 4)                  # PCL facet
    return union(d, ellipsoid(p, tuple(TUBEROSITY - np.array([0, 0, 5])), (8, 14, 7)), 8)


def fibula(p):
    d = ellipsoid(p, (-32, -47, -19), (8, 11, 8.5))
    d = union(d, ellipsoid(p, (-33.5, -39, -22), (3.5, 6, 3.5)), 4)         # styloid
    return union(d, cone(p, (-32, -52, -19), (-30, -190, -12), 6, 5), 6)


def patella(p):
    """Local frame: origin at the bone's centre, +z away from the femur."""
    d = ellipsoid(p, (0, 2, 0), (21, 19, 9.5))
    d = union(d, ellipsoid(p, (0, -12, 1), (9, 12, 6.5)), 8)
    return union(d, ellipsoid(p, (0, 3, -6), (6, 13, 6)), 9)               # median ridge


# --- Surface weights ---------------------------------------------------------

def lumps(v):
    s = np.sin(v[:, 0] * 0.55 + 1.3) * np.sin(v[:, 1] * 0.48) + np.sin(v[:, 2] * 0.52 + 0.7) * np.sin(v[:, 0] * 0.31 - v[:, 1] * 0.37)
    return 0.35 + 0.65 * smoothstep(-0.5, 0.9, s)


def femur_weights(v, n):
    x, y, z = v.T
    a = np.degrees(np.arctan2(z + 2, -y))
    radial = np.stack([0 * x, y, z + 2], 1)
    radial /= np.linalg.norm(radial, axis=1, keepdims=True)
    out = (n * radial).sum(1)
    facing = smoothstep(0.35, 0.65, out)
    tf = facing * smoothstep(-118, -104, a) * smoothstep(46, 41.5, a) * smoothstep(9.5, 13, np.abs(x)) * smoothstep(38, 34, np.abs(x))
    pf = facing * smoothstep(40.5, 45, a) * smoothstep(118, 106, a) * smoothstep(29, 24, np.abs(x))
    rim = smoothstep(0.75, 0.4, out) * smoothstep(0.0, 0.25, out) * lumps(v)
    notch = smoothstep(16, 24, np.abs(x))
    otf = rim * notch * smoothstep(-125, -95, a) * smoothstep(60, 40, a)
    opf = rim * smoothstep(45, 60, a) * smoothstep(135, 115, a) * smoothstep(14, 22, np.abs(x))
    return np.stack([tf * (x > 0), tf * (x < 0), pf, otf * (x > 0), otf * (x < 0), opf], 1)


def tibia_weights(v, n):
    x, y, z = v.T
    e = np.hypot((np.abs(x) - 21) / 15.5, (z + 4) / 20.5)
    c = smoothstep(1.0, 0.82, e) * smoothstep(0.6, 0.85, n[:, 1]) * (y > -34)
    rim = smoothstep(-42, -36, y) * smoothstep(0.85, 0.4, n[:, 1]) * smoothstep(14, 24, np.hypot(x, z + 4)) * (np.abs(x) > 8) * lumps(v)
    o = np.zeros_like(x)
    return np.stack([c * (x > 0), c * (x < 0), o, rim * (x > 0), rim * (x < 0), o], 1)


def patella_weights(v, n):
    x, y, z = v.T
    c = smoothstep(-0.25, -0.5, n[:, 2]) * smoothstep(-13, -8, y)
    rim = smoothstep(0.55, 0.2, np.abs(n[:, 2] + 0.1)) * lumps(v)
    o = np.zeros_like(x)
    return np.stack([o, o, c, o, o, rim], 1)


def no_weights(v, n):
    return np.zeros((len(v), 6))


def smooth(values, faces, rounds):
    """Average each vertex with its neighbours, repeatedly."""
    count = np.bincount(faces.ravel(), minlength=len(values))[:, None]
    for _ in range(rounds):
        total = np.zeros_like(values)
        for corner in range(3):
            np.add.at(total, faces[:, corner], values[faces].mean(1))
        values = total / count
    return values


def mesh(sdf, lo, hi, step):
    axes = [np.arange(l, h + step, step) for l, h in zip(lo, hi)]
    grid = np.stack(np.meshgrid(*axes, indexing="ij"), -1)
    v, f, _, _ = marching_cubes(sdf(grid), 0.0, spacing=(step,) * 3)
    v = v + np.array(lo)
    for _ in range(2):  # settle vertices exactly onto the surface
        slope = np.stack([sdf(v + d) - sdf(v - d) for d in 0.2 * np.eye(3)], 1) / 0.4
        v = v - (sdf(v) / np.maximum((slope**2).sum(1), 0.2))[:, None] * slope
    n = np.stack([sdf(v + d) - sdf(v - d) for d in 0.4 * np.eye(3)], 1)
    n /= np.linalg.norm(n, axis=1, keepdims=True)
    # Make sure faces wind outward.
    face_n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    if (face_n * n[f[:, 0]]).sum() < 0:
        f = f[:, ::-1]
    return v, n, f


# --- Joint motion ------------------------------------------------------------

def rot_x(v, degrees):
    c, s = np.cos(np.radians(degrees)), np.sin(np.radians(degrees))
    return v @ np.array([[1, 0, 0], [0, c, s], [0, -s, c]])


def rot_z(v, degrees):
    c, s = np.cos(np.radians(degrees)), np.sin(np.radians(degrees))
    return v @ np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]])


def frames(pose):
    """For one pose: each bone's (to femur frame, from femur frame)."""
    shift, cap = np.array([0, pose["up"], pose["back"]]), np.array([0, 0, pose["patella"]["radius"]])
    flexion, tilt, turn = pose["flexion"], pose["tilt"], pose["patella"]["turn"]
    return {
        "F": (lambda p: p, lambda p: p),
        "T": (lambda p: rot_x(rot_z(p, tilt) + shift, flexion), lambda p: rot_z(rot_x(p, -flexion) - shift, -tilt)),
        "P": (lambda p: rot_x(p + cap, turn), lambda p: rot_x(p, -turn) - cap),
    }


def solve_tibia(sides, flexion):
    """Slide along the tibia's long axis and tilt until both plateaus touch the femur.

    Pose: v -> rot_x(rot_z(v, tilt) + (0, up, back), flexion).
    """
    back = 5.0 * np.sin(np.radians(min(flexion, 90)))  # femoral rollback, seen from the tibia

    def gap(side, up, tilt):
        return femur(rot_x(rot_z(sides[side], tilt) + np.array([0, up, back]), flexion)).min()

    tilt = up = 0.0
    for _ in range(12):
        up = brentq(lambda u: min(gap(0, u, tilt), gap(1, u, tilt)), -25, 25, xtol=0.01)
        medial, lateral = gap(0, up, tilt), gap(1, up, tilt)
        tilt += np.degrees((medial - lateral) / 42.0) * 0.8  # +tilt lifts the medial side
        if abs(medial - lateral) < 0.05:
            break
    return {"up": round(up, 2), "back": round(float(back), 2), "tilt": round(float(tilt), 2)}


def solve_patella(points, flexion, tibia_pose):
    """Slide the patella round the femur until the patellar tendon has its fixed length."""
    tuberosity = rot_x(rot_z(TUBEROSITY, tibia_pose["tilt"]) + np.array([0, tibia_pose["up"], tibia_pose["back"]]), flexion)

    def at(angle):
        turn = 90 - angle
        out = rot_x(np.array([0, 0, 1.0]), turn)
        local = rot_x(points, turn)
        r = brentq(lambda r: femur(local + r * out).min(), 15, 90, xtol=0.02)
        return r, turn, out

    def tendon(angle):
        r, turn, out = at(angle)
        pole = rot_x(np.array([0, -22, 2.0]), turn) + r * out
        return np.linalg.norm(pole - tuberosity)

    angles = np.arange(-20, 116, 4.0)
    lengths = np.array([tendon(a) for a in angles])
    i = np.where((lengths[:-1] < TENDON_MM) & (lengths[1:] >= TENDON_MM))[0]
    angle = brentq(lambda a: tendon(a) - TENDON_MM, angles[i[-1]], angles[i[-1] + 1], xtol=0.05) if len(i) else angles[np.argmin(abs(lengths - TENDON_MM))]
    r, turn, _ = at(angle)
    return {"radius": round(r, 2), "turn": round(float(turn), 2)}


# --- Helper for the menisci --------------------------------------------------

def surface_y(sdf, xz, lo, hi, from_top):
    ys = np.arange(lo, hi, 0.25)
    p = np.stack([np.repeat(xz[:, :1], len(ys), 1), np.repeat(ys[None], len(xz), 0), np.repeat(xz[:, 1:], len(ys), 1)], -1)
    inside = sdf(p) < 0
    index = len(ys) - 1 - inside[:, ::-1].argmax(1) if from_top else inside.argmax(1)
    return np.where(inside.any(1), ys[index], np.nan)


# --- Joint capsule ---------------------------------------------------------------

CAPSULE_GRID = (28, 48)  # from top to bottom, and around


def capsule(pose):
    """Distance from the origin to the capsule in every direction, for one pose, in mm.

    The capsule wraps the bones loosely near the joint line and dives into the bone
    where it attaches, so its outer rim is hidden inside femur and tibia.
    """
    polar = np.linspace(0, np.pi, CAPSULE_GRID[0])[:, None]
    around = np.linspace(0, 2 * np.pi, CAPSULE_GRID[1], endpoint=False)[None]
    out = np.stack(np.broadcast_arrays(np.sin(polar) * np.cos(around), np.cos(polar), np.sin(polar) * np.sin(around)), -1)
    r = np.arange(16, 80, 1.0)
    p = out[..., None, :] * r[:, None]
    shin = rot_z(rot_x(p, -pose["flexion"]) - np.array([0, pose["up"], pose["back"]]), -pose["tilt"])
    cap = pose["patella"]
    knee_cap = rot_x(p, -cap["turn"]) - np.array([0, 0, cap["radius"]])
    d = union(union(femur(p), tibia(shin), 14), patella(knee_cap), 22)
    middle = rot_x(p - np.array([0, 0, 4.0]), -pose["flexion"] * 0.5)
    limit = np.linalg.norm(middle / np.array([62, 46, 60]), axis=-1)
    inside = (d < 4.0) & (limit < 1)
    reach = np.where(inside.any(-1), r[len(r) - 1 - inside[..., ::-1].argmax(-1)], 26.0)  # 26: across the open notch
    for _ in range(3):
        padded = np.pad(np.pad(reach, ((1, 1), (0, 0)), mode="edge"), ((0, 0), (1, 1)), mode="wrap")
        reach = (4 * reach + padded[:-2, 1:-1] + padded[2:, 1:-1] + padded[1:-1, :-2] + padded[1:-1, 2:]) / 8
    reach[0], reach[-1] = reach[0].mean(), reach[-1].mean()
    return np.round(reach, 1).ravel().tolist()


def main() -> None:
    parts = {
        "femur": (femur, femur_weights, (-48, -32, -40), (48, 128, 42), 1.5),
        "tibia": (tibia, tibia_weights, (-46, -140, -36), (46, -16, 34), 1.5),
        "fibula": (fibula, no_weights, (-44, -140, -32), (-20, -34, -4), 1.6),
        "patella": (patella, patella_weights, (-26, -28, -16), (26, 26, 14), 1.0),
    }
    header, blob, built = {"parts": {}}, bytearray(), {}

    def put(array, dtype):
        while len(blob) % 4:
            blob.append(0)
        start = len(blob)
        blob.extend(array.astype(dtype).tobytes())
        return start

    for name, (sdf, weights, lo, hi, step) in parts.items():
        if name in ("femur", "tibia", "fibula"):  # sawn flat where the picture ends
            limit = {"femur": 122, "tibia": -134, "fibula": -134}[name]
            shape = sdf
            sdf = (lambda p, s=shape, c=limit: np.maximum(s(p), p[..., 1] - c)) if limit > 0 else (lambda p, s=shape, c=limit: np.maximum(s(p), c - p[..., 1]))
        v, n, f = mesh(sdf, lo, hi, step)
        w = np.clip(weights(v, n), 0, 1)
        w[:, 3:] = smooth(w[:, 3:], f, 3)  # rounded bumps, no spikes
        assert len(v) < 65536
        built[name] = (v, n, w)
        header["parts"][name] = {
            "vertices": len(v), "indices": int(f.size),
            "position": put(np.round(v * 100), "<i2"), "normal": put(np.round(n * 127), "i1"),
            "weights": put(np.round(w * 255), "u1"), "index": put(f, "<u2"),
        }
        print(f"{name:8} {len(v):6} vertices, cartilage {w[:, :3].any(1).mean():.0%}")

    v, _, w = built["tibia"]
    sides = [v[w[:, 0] > 0.3][::3], v[w[:, 1] > 0.3][::3]]
    pv, _, pw = built["patella"]
    poses = []
    for angle in FLEXION:
        pose = solve_tibia(sides, angle)
        pose["patella"] = solve_patella(pv[pw[:, 2] > 0.3][::4], angle, pose)
        poses.append({"flexion": angle, **pose})
    header["poses"] = poses
    header["capsule"] = {"grid": CAPSULE_GRID, "reach": [capsule(pose) for pose in poses]}
    femoral = lambda p: femur(rot_z(p, poses[0]["tilt"]) + np.array([0, poses[0]["up"], poses[0]["back"]]))
    header["menisci"] = {side: soft_tissue.meniscus(side, tibia, femoral, surface_y) for side in ("medial", "lateral")}

    shins = lambda p: np.minimum(tibia(p), fibula(p))
    strands, paths = soft_tissue.bake(soft_tissue.strands(TUBEROSITY), {"F": femur, "T": shins, "P": patella}, [frames(p) for p in poses])
    header["paths"] = put(np.round(paths * 100), "<i2")  # [pose][strand][node][xyz], femur frame
    header["nodes"], header["ring"] = soft_tissue.NODES, soft_tissue.RING
    tidy = lambda a, n=2: np.round(np.asarray(a, float), n).tolist()
    header["strands"] = [
        {**{k: b["spec"][k] for k in ("id", "label", "group", "key", "note", "source")},
         "w": tidy(b["w"]), "t": tidy(b["t"]), "m": tidy(b["m"]), "home": tidy(b["home"]),
         "ends": [{"frame": e["frame"], "at": tidy(e["at"]), "u": tidy(e["u"], 3), **({"ring": tidy(e["ring"])} if "ring" in e else {})} for e in b["ends"]]}
        for b in strands
    ]
    header["sources"] = soft_tissue.SOURCES
    header["tuberosity"] = TUBEROSITY.tolist()
    OUT.mkdir(exist_ok=True)
    header["data"] = base64.b64encode(bytes(blob)).decode()  # some static hosts refuse .bin files
    text = json.dumps(header, separators=(",", ":")) + "\n"
    (OUT / "anatomy.json").write_text(text)
    print(f"anatomy.json {len(text) / 1e6:.2f} MB")


if __name__ == "__main__":
    main()
