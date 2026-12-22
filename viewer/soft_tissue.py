"""Ligaments, tendons, muscles and menisci for the viewer. Used by anatomy.py.

Every cord-like tissue is a "strand": a path through a few named points, a width and
thickness along it, and a footprint where it meets bone. Attachment centres follow
published cadaver measurements where there are any (see SOURCES), taken from the same
landmarks on this schematic knee, then dropped onto the nearest bone surface.
Footprint sizes, paths between attachments and muscle shapes are drawn by eye.

For every flexion angle the path is pulled tight like a string and pushed off the bone,
so tendons wrap around the condyles instead of passing through them.
"""

from __future__ import annotations

import numpy as np

NODES, RING = 20, 24
BASE = np.linspace(0, 1, NODES)

SOURCES = {
    "medial": ("LaPrade 2007", "10.2106/JBJS.F.01176"),
    "posterolateral": ("LaPrade 2003", "10.1177/03635465030310062101"),
    "acl": ("Ziegler 2011", "10.1177/0363546510387511"),
    "pcl": ("Anderson 2012", "10.2106/JBJS.K.01710"),
    "anterior_roots": ("LaPrade 2014", "10.1177/0363546514544678"),
    "posterior_roots": ("Johannsen 2012", "10.1177/0363546512457642"),
}

# Landmarks on this knee, mm. F: femur frame, T: tibia frame. Medial +x, front +z.
MEDIAL_EPICONDYLE = np.array([41.0, 7, -5])
LATERAL_EPICONDYLE = np.array([-41.0, 7, -5])
ADDUCTOR_TUBERCLE = np.array([34.0, 20, -13])
MEDIAL_EMINENCE = np.array([4.5, -21, -4])
LATERAL_EMINENCE = np.array([-4.5, -21, -4])
JOINT_LINE = -28.0

ROOTS = {  # tibial centres of the meniscal roots, x and z
    ("medial", "posterior"): (MEDIAL_EMINENCE[0] - 0.7, MEDIAL_EMINENCE[2] - 9.6),
    ("medial", "anterior"): (7.5, 16.5),  # published 27.5 mm in front of the eminence; this plateau is shorter
    ("lateral", "posterior"): (LATERAL_EMINENCE[0] + 4.2, LATERAL_EMINENCE[2] - 1.5),
    ("lateral", "anterior"): (-2.5, 10.2),  # 14.4 mm from the lateral eminence, under the ACL's edge
}


def on(frame, point, u, a, b):
    """A footprint: centre, direction of its long axis, half length and half width."""
    return dict(frame=frame, at=np.array(point, float), u=np.array(u, float), a=a, b=b)


def strand(name, label, group, start, vias, end, key=None, w=3.0, t=2.0, note="", source=None):
    """vias: (frame or '~' for free, point, half width, half thickness, muscle 0-1)."""
    return dict(id=name, label=label, group=group, start=start, vias=vias, end=end, key=key, w=w, t=t, note=note, source=source)


def cut_end(point, w, t, m, u=(1, 0, 0)):
    return dict(frame="F" if point[1] > 0 else "T", at=np.array(point, float), u=np.array(u, float), cut=True, w=w, t=t, m=m)


X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)
PES = lambda dy, dz=0: on("T", (15, -72 + dy, 14 + dz), (0.2, 1, 0.1), 6, 2.2)


def strands(tuberosity):
    fcl_femur = LATERAL_EPICONDYLE + [0, 1.4, -3.1]
    out = [
        strand("acl_am", "ACL, anteromedial bundle", "acl", on("T", (2.4, -25, 10.4), (0.3, 0, 1), 5.2, 4.4), [],
               on("F", (-9, 5, -20), (0, 0.8, -0.6), 5.0, 4.0), "acl", 3.5, 2.7,
               "Tibial centre 17.8 mm in front of the retro-eminence ridge; femoral centre high on the lateral notch wall.", "acl"),
        strand("acl_pl", "ACL, posterolateral bundle", "acl", on("T", (0.6, -24, 2.6), (0.3, 0, 1), 4.6, 4.2), [],
               on("F", (-9, -4, -17), (0, 0.8, -0.6), 4.8, 4.0), "acl", 3.1, 2.5,
               "Femoral centre about 10 mm lower on the notch wall than the anteromedial bundle.", "acl"),
        strand("pcl_al", "PCL, anterolateral bundle", "pcl", on("T", (-1.5, -29, -22), X, 5.5, 4.0), [],
               on("F", (9, -7, -1), (0, 0.35, 1), 6.2, 4.6), None, 4.2, 3.4,
               "Femoral centres of the two bundles are 12.1 mm apart, on the medial notch wall.", "pcl"),
        strand("pcl_pm", "PCL, posteromedial bundle", "pcl", on("T", (1.5, -37, -23), X, 5.5, 4.0), [],
               on("F", (9, -1, -11), (0, 0.35, 1), 5.4, 4.0), None, 3.4, 2.8,
               "Tibial centres of the two bundles are 8.9 mm apart, in the facet behind and below the plateau.", "pcl"),
        strand("smcl", "MCL, superficial", "mcl", on("F", MEDIAL_EPICONDYLE + [0, 3.2, -4.8], (0, 0.3, 1), 6, 5),
               [("~", (44, -25, -4), 6.6, 1.1, 0), ("T", (37.5, -43, -2), 6.4, 1.1, 0), ("~", (28, -66, 1), 5.8, 1.1, 0)],
               on("T", (17, JOINT_LINE - 61.2, 4), (0.1, 1, 0), 9, 5), None, 6, 1.2,
               "Femoral centre 3.2 mm above and 4.8 mm behind the medial epicondyle; tibial end 61.2 mm below the joint line.", "medial"),
        strand("dmcl", "MCL, deep", "mcl", on("F", MEDIAL_EPICONDYLE + [0, -9, -2], Z, 7, 2.5), [],
               on("T", (38, JOINT_LINE - 7, -3), Z, 7, 2.5), None, 6.5, 0.9, "Meniscofemoral and meniscotibial parts, drawn as one sheet.", "medial"),
        strand("pol", "Posterior oblique ligament", "mcl", on("F", ADDUCTOR_TUBERCLE + [2, -7.7, -6.4], (0, 1, 0.4), 4.5, 3), [],
               on("T", (27, JOINT_LINE - 8, -21), (1, 0, -0.5), 8, 3), None, 5.5, 0.8,
               "Femoral centre 7.7 mm below and 6.4 mm behind the adductor tubercle.", "medial"),
        strand("mpfl", "Medial patellofemoral ligament", "mcl", on("F", ADDUCTOR_TUBERCLE + [0, -3.8, 1.9], Y, 4.5, 3), [],
               on("P", (19, 8, 0), Y, 7, 2), None, 5.5, 0.7, "Femoral centre 3.8 mm below and 1.9 mm in front of the adductor tubercle.", "medial"),
        strand("fcl", "LCL (fibular collateral)", "lcl", on("F", fcl_femur, (0, 0.8, 0.5), 4.2, 3.2), [],
               on("T", (-39, -47, -18.3), (0, 1, 0.3), 5, 3), None, 2.6, 1.8,
               "Femoral centre 1.4 mm above and 3.1 mm behind the lateral epicondyle; fibular end 8.2 mm behind the front of the fibular head.", "posterolateral"),
        strand("popliteofibular", "Popliteofibular ligament", "lcl", on("T", (-32, -36, -23), X, 2.5, 2), [],
               dict(frame="T", at=np.array([-34.0, -27, -20]), u=np.array([1.0, 0, 0]), cut=True, w=2, t=1, m=0), None, 2, 1,
               "From just below the fibular styloid to the popliteus tendon.", "posterolateral"),
        strand("patellar_tendon", "Patellar tendon", "tendon", on("P", (0, -21, 4), X, 12, 4), [],
               on("T", tuberosity + [0, 0, 2], (1, 0, 0), 9, 7), None, 12, 2.3, "Lower pole of the patella to the tibial tuberosity."),
        strand("quadriceps_tendon", "Quadriceps tendon", "tendon", on("P", (0, 19, 2), X, 16, 5),
               [("~", (0, 40, 38), 13, 3.4, 0)], cut_end((0, 62, 33), 11, 2.4, 0.15), None, 13, 3.2, "Common tendon of the four quadriceps heads."),
        strand("transverse", "Transverse (intermeniscal) ligament", "meniscus", dict(frame="T", at=np.array([17.0, -26, 18.5]), u=np.array([0, 1.0, 0]), cut=True, w=1.2, t=1.2, m=0),
               [("T", (3, -23.5, 21.0), 1.3, 1.3, 0)], dict(frame="T", at=np.array([-15.0, -25.5, 16.5]), u=np.array([0, 1.0, 0]), cut=True, w=1.2, t=1.2, m=0), None, 1.3, 1.3, "Joins the front horns of the two menisci."),
        strand("wrisberg", "Meniscofemoral ligament (Wrisberg)", "meniscus", dict(frame="T", at=np.array([-11.0, -23, -19]), u=np.array([0, 1.0, 0]), cut=True, w=1.8, t=1.2, m=0),
               [("~", (1, -14, -28), 1.7, 1.2, 0)], on("F", (9.5, 3, -14), (0, 0.4, 1), 3.2, 2), None, 1.7, 1.2, "Back horn of the lateral meniscus to the medial femoral condyle, behind the PCL."),

        # Quadriceps
        strand("rectus_femoris", "Rectus femoris", "quadriceps", cut_end((-3, 121, 45), 17, 9, 1), [("F", (-2, 92, 43), 15, 8, 1), ("F", (-1, 70, 39), 9, 3.6, 0.35), ("~", (0, 45, 38), 9, 1.8, 0)],
               on("P", (0, 18, 6), X, 11, 3), "quadriceps", note="Front of the quadriceps. Joins the common tendon."),
        strand("vastus_intermedius", "Vastus intermedius", "quadriceps", cut_end((-3, 121, 25), 21, 8, 1), [("F", (-2, 90, 25), 20, 7.5, 1), ("F", (-1, 64, 26), 14, 4.5, 0.7), ("~", (0, 42, 33), 11, 1.8, 0)],
               on("P", (0, 18, -1), X, 11, 3), "quadriceps", note="Deep head, lying on the front of the femur."),
        strand("vastus_lateralis", "Vastus lateralis", "quadriceps", cut_end((-33, 121, 12), 27, 13, 1, (-0.45, 0, -1)),
               [("F", (-34, 90, 13), 24, 13, 1), ("F", (-31, 62, 18), 18, 10, 1), ("F", (-22, 42, 26), 11, 5, 0.45)],
               on("P", (-14, 15, 2), (0.9, -0.45, 0), 9, 4), "quadriceps", note="Outer head. Inserts on the upper outer patella."),
        strand("vastus_medialis", "Vastus medialis", "quadriceps", cut_end((28, 121, 14), 17, 11, 1, (0.45, 0, -1)),
               [("F", (32, 90, 12), 20, 12, 1), ("F", (34, 62, 13), 21, 13, 1), ("F", (31, 40, 20), 15, 9.5, 1), ("~", (25, 28, 28), 10, 5.5, 0.75)],
               on("P", (17, 10, 2), (0.6, -0.8, 0), 10, 4), "quadriceps", note="Inner head. Its oblique fibres reach further down the patella than the outer head."),
        # Hamstrings and pes anserinus
        strand("biceps_femoris", "Biceps femoris", "hamstrings", cut_end((-25, 121, -38), 16, 14, 1), [("F", (-29, 75, -38), 14, 12, 1), ("~", (-35, 25, -36), 8, 8, 0.8), ("~", (-39, -15, -28), 4.5, 3.4, 0.1)],
               on("T", (-37.5, -42, -21), (0.2, 1, 0), 5.5, 4), "hamstrings", note="Inserts on the fibular head, around the end of the LCL.", source="posterolateral"),
        strand("semimembranosus", "Semimembranosus", "hamstrings", cut_end((19, 121, -38), 19, 13, 1), [("F", (23, 75, -40), 18, 13, 1), ("~", (27, 28, -39), 12, 9, 0.9), ("~", (28, -14, -34), 5, 3.4, 0.1)],
               on("T", (28, -40, -20), (1, 0, 0.4), 6, 3.5), "hamstrings", note="Inserts at the back inner corner of the tibia, just below the joint line."),
        strand("semitendinosus", "Semitendinosus", "hamstrings", cut_end((4, 121, -57), 13, 8.5, 1), [("F", (12, 80, -57), 10, 7, 0.9), ("~", (27, 35, -51), 3, 2.6, 0.05), ("~", (39, -20, -30), 2.3, 1.7, 0), ("~", (34, -55, -6), 2.6, 1.4, 0)],
               PES(-3), "hamstrings", note="A long cord to the pes anserinus on the upper inner shin."),
        strand("gracilis", "Gracilis", "pes", cut_end((40, 121, -32), 8, 5.5, 1, Z), [("F", (43, 75, -32), 6, 4.5, 0.9), ("~", (44, 25, -30), 2.2, 2, 0.05), ("~", (43, -20, -22), 2, 1.5, 0), ("~", (35, -52, -2), 2.4, 1.3, 0)],
               PES(3), note="Shares the pes anserinus insertion. Not in the model."),
        strand("sartorius", "Sartorius", "pes", cut_end((47, 121, -10), 13, 4.5, 1, Z), [("F", (49, 75, -16), 12, 4.5, 1), ("~", (49, 20, -22), 10, 4, 0.9), ("~", (45, -22, -15), 7, 2, 0.35), ("~", (34, -52, 3), 6, 1.2, 0)],
               PES(7, 1), note="The most superficial of the three pes anserinus tendons. Not in the model."),
        strand("itb", "Iliotibial band", "pes", cut_end((-54, 121, 2), 15, 1.6, 0.12, Z), [("F", (-52, 80, 1), 14, 1.4, 0), ("F", (-47, 40, 0), 12, 1.4, 0), ("~", (-44, 5, 3), 10, 1.4, 0)],
               on("T", (-25, -40, 15), (0.5, 0.3, 0.6), 8, 5), note="Runs down the outer thigh to Gerdy's tubercle. Not in the model."),
        # Calf
        strand("gastrocnemius_medial", "Gastrocnemius, medial head", "calf", on("F", (24, 17, -23), X, 9, 4), [("~", (23, -8, -36), 13, 5.5, 0.7), ("T", (18, -62, -38), 20, 10, 1), ("T", (15, -100, -36), 21, 10, 1)],
               cut_end((12, -133, -33), 18, 8, 0.95), "gastrocnemius", note="From the back of the femur just above the medial condyle."),
        strand("gastrocnemius_lateral", "Gastrocnemius, lateral head", "calf", on("F", (-25, 17, -22), X, 8, 4), [("~", (-23, -8, -36), 11, 5.5, 0.7), ("T", (-20, -62, -37), 18, 10, 1), ("T", (-18, -100, -36), 18, 9.5, 1)],
               cut_end((-16, -133, -33), 16, 7.5, 0.95), "gastrocnemius", note="From the back of the femur just above the lateral condyle."),
        strand("soleus", "Soleus", "calf", on("T", (-20, -60, -17), X, 10, 4), [("T", (-6, -85, -23), 24, 5, 1), ("T", (-3, -110, -24), 29, 7, 1)],
               cut_end((-3, -133, -23), 29, 7.5, 1), None, note="Deep to gastrocnemius. Does not cross the knee. Not in the model."),
        strand("popliteus", "Popliteus", "calf", on("F", LATERAL_EPICONDYLE + [1, -12, 7.5], (0, 0.7, 0.7), 4.5, 3), [("~", (-36, -25, -14), 3, 2, 0), ("~", (-22, -38, -26), 8, 3.4, 0.8), ("T", (-6, -52, -20), 14, 4.4, 1)],
               on("T", (7, -72, -13), (0.4, 1, 0), 17, 6), None, note="Femoral centre 18.5 mm below and in front of the LCL's; the belly covers the back of the tibia. Not in the model.", source="posterolateral"),
        strand("tibialis_anterior", "Tibialis anterior", "calf", on("T", (-20, -52, 9), (0.4, 1, 0), 9, 5), [("T", (-19, -85, 13), 12, 8, 1)],
               cut_end((-17, -133, 11), 12, 9, 1), None, note="Outer front of the shin. Not in the model."),
    ]
    return out


# --- Baking ----------------------------------------------------------------------

def gradient(sdf, p):
    return np.stack([sdf(p + d) - sdf(p - d) for d in 0.2 * np.eye(3)], -1) / 0.4


def settle(sdf, p, depth=0.0, rounds=25):
    """Move points onto the surface (or `depth` mm inside it)."""
    p = p.copy()
    for _ in range(rounds):
        g = gradient(sdf, p)
        p -= np.clip(sdf(p) + depth, -4, 4)[..., None] * g / np.maximum((g**2).sum(-1), 0.3)[..., None]
    return p


def footprint(sdf, end, is_start):
    centre = settle(sdf, end["at"][None])[0]
    n = gradient(sdf, centre[None])[0]
    n /= np.linalg.norm(n)
    u = end["u"] - (end["u"] @ n) * n
    u /= np.linalg.norm(u)
    v = np.cross(n if is_start else -n, u)
    angle = np.arange(RING) / RING * 2 * np.pi
    ring = centre + end["a"] * np.cos(angle)[:, None] * u + end["b"] * np.sin(angle)[:, None] * v
    return centre, settle(sdf, ring, 0.7), u, n


def ease(x, xs, ys):
    """Interpolate with flat tangents, so bellies swell and taper smoothly."""
    i = np.clip(np.searchsorted(xs, x, side="right") - 1, 0, len(xs) - 2)
    f = (x - xs[i]) / (xs[i + 1] - xs[i])
    f = f * f * (3 - 2 * f)
    return np.asarray(ys)[i] * (1 - f) + np.asarray(ys)[i + 1] * f


def bake(specs, sdfs, frames):
    """sdfs: {'F','T','P'} -> distance function in its own frame.
    frames: per pose, {'F','T','P'} -> (to world, from world) functions."""
    built = []
    for s in specs:
        ends = []
        for which, end in (("start", s["start"]), ("end", s["end"])):
            if end.get("cut"):
                ends.append(dict(frame=end["frame"], at=end["at"], u=end["u"], w=end["w"], t=end["t"], m=end["m"]))
            else:
                centre, ring, u, n = footprint(sdfs[end["frame"]], end, which == "start")
                ends.append(dict(frame=end["frame"], at=centre, u=u, ring=ring, normal=n, w=s["w"] if not s["vias"] else None, t=s["t"], m=0))
        knots = [(ends[0]["frame"], ends[0]["at"], ends[0]["w"], ends[0]["t"], ends[0]["m"])]
        knots += [(v[0], np.array(v[1], float), *v[2:]) for v in s["vias"]]
        knots += [(ends[1]["frame"], ends[1]["at"], ends[1]["w"], ends[1]["t"], ends[1]["m"])]
        knots = [list(k) for k in knots]
        for i, j in ((0, 1), (-1, -2)):  # width at a footprint: that of the next point, unless given
            if knots[i][2] is None:
                knots[i][2] = max(1.6, min(knots[j][2], s["w"] if not s["vias"] else 9) * 0.9)
                knots[i][3] = max(0.9, min(knots[j][3], 3.0) * 0.9)
        # Spread the nodes by length along the path as first drawn, in extension.
        world = frames[0]
        first = np.array([world[k[0] if k[0] != "~" else ("F" if k[1][1] > JOINT_LINE + 3 else "T")][0](k[1][None])[0] for k in knots])
        at = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(first, axis=0), axis=1))])
        at /= at[-1]
        index = np.round(at * (NODES - 1)).astype(int)
        index[-1] = NODES - 1
        x = index / (NODES - 1)
        pins = {int(i): k for i, k in zip(index, knots) if k[0] != "~"}
        start = np.stack([np.interp(BASE, x, first[:, a]) for a in range(3)], 1)
        home = np.zeros((NODES, 3))
        order = sorted(pins)
        for a, b in zip(order[:-1], order[1:]):
            for i in range(a, b + 1):
                f = (i - a) / (b - a)
                home[i] = 0
                home[i, "FTP".index(pins[a][0])] += 1 - f
                home[i, "FTP".index(pins[b][0])] += f
        profile = {n: ease(BASE, x, [k[c] for k in knots]) for n, c in (("w", 2), ("t", 3), ("m", 4))}
        attached = np.ones(NODES)
        for side, end in ((BASE, ends[0]), (BASE[::-1], ends[1])):
            if "ring" in end:
                attached = np.minimum(attached, np.clip(np.arange(NODES) if side is BASE else np.arange(NODES)[::-1], 0, 3) / 3)
        built.append(dict(spec=s, ends=ends, pins=pins, path=start, home=home, attached=attached, **profile))

    clearance = np.stack([(b["t"] * 0.95 + 0.4) * b["attached"] for b in built])
    free = np.stack([[i not in b["pins"] for i in range(NODES)] for b in built])
    homes = np.stack([b["home"] for b in built])
    path = np.stack([b["path"] for b in built])
    paths, before = [], frames[0]
    for number, now in enumerate(frames):
        # Carry the previous solution along with the bones, then tighten.
        path = sum(homes[..., k, None] * now[f][0](before[f][1](path)) for k, f in enumerate("FTP"))
        for row, b in enumerate(built):
            for i, (frame, point, *_) in b["pins"].items():
                path[row, i] = now[frame][0](point[None])[0]
        for step in range(160 if number == 0 else 70):
            middle = (path[:, :-2] + path[:, 2:]) / 2
            path[:, 1:-1] = np.where(free[:, 1:-1, None], 0.15 * path[:, 1:-1] + 0.85 * middle, path[:, 1:-1])
            for f in "FTP":
                local = now[f][1](path)
                d = sdfs[f](local)
                push = np.where(free, np.clip(clearance - d, 0, 6), 0)
                near = push > 0
                if near.any():
                    g = gradient(sdfs[f], local[near])
                    g /= np.maximum(np.linalg.norm(g, axis=-1, keepdims=True), 1e-6)
                    local[near] += push[near][:, None] * g
                    path[near] = now[f][0](local[near])
        paths.append(path.copy())
        before = now
    return built, np.array(paths)


# --- Menisci -----------------------------------------------------------------------

OUTLINE = {  # outer edge from front root to back root, and width there (x is mirrored for lateral)
    "medial": [(19, 20.2, 8), (30.5, 14, 8.5), (36.8, 2, 9.5), (36, -11, 11), (29, -21, 13.5), (18, -24.5, 13), (9, -22, 9)],
    "lateral": [(12, 17.3, 9.5), (23, 18, 10.5), (32.5, 11, 11), (36, -1, 11), (33.5, -12.5, 11), (25, -20.5, 11), (13, -20, 10.5), (5, -13.5, 7.5)],
}
ARCS, ACROSS = 65, 11


def spline(points, n):
    """Catmull-Rom through the points, n samples evenly spaced along it."""
    p = np.asarray(points, float)
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for i in range(1, len(p) - 2):
        f = np.linspace(0, 1, 40, endpoint=False)[:, None]
        a, b, c, d = p[i - 1 : i + 3]
        out.append(0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f**2 + (3 * b - a - 3 * c + d) * f**3))
    q = np.vstack([*out, p[-2:-1]])
    at = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q[:, :2], axis=0), axis=1))])
    return np.stack([np.interp(np.linspace(0, at[-1], n), at, q[:, k]) for k in range(q.shape[1])], 1)


def meniscus(side, tibia, femoral, surface_y):
    """A wedge as a grid [front root to back root][inner to outer] -> x, z, bottom, top.

    The ends narrow into flat roots that dive into the tibia at their published centres.
    """
    sign = 1 if side == "medial" else -1
    outline = np.array(OUTLINE[side], float)
    middle = []
    centre = np.array([20.5, -3.0])
    for x, z, width in outline:  # work with the band's middle line
        inward = centre - [x, z]
        inward /= np.linalg.norm(inward)
        middle.append([*(np.array([x, z]) + inward * width / 2), width])
    roots = [np.array(ROOTS[side, end]) * [sign, 1] for end in ("anterior", "posterior")]
    line = spline([[*roots[0], 6.5], *middle, [*roots[1], 6.0]], ARCS)
    tangent = np.gradient(line[:, :2], axis=0)
    tangent /= np.linalg.norm(tangent, axis=1, keepdims=True)
    outward = np.stack([-tangent[:, 1], tangent[:, 0]], 1)
    outward *= np.sign((outward * (line[:, :2] - centre)).sum(1).mean())
    u = np.linspace(0, 1, ACROSS)
    s = np.linspace(0, 1, ARCS)
    rounded = np.sqrt(1 - np.clip(1 - np.minimum(s, 1 - s) / 0.06, 0, 0.97) ** 2)  # no square-cut ends
    grid = line[:, None, :2] + outward[:, None] * ((u - 0.5) * (line[:, 2] * rounded)[:, None])[..., None]
    flat = grid.reshape(-1, 2) * [sign, 1]
    body = np.clip(np.minimum(s, 1 - s) / 0.15, 0, 1)
    body = body * body * (3 - 2 * body)
    shape = (ARCS, ACROSS)
    bottom = surface_y(tibia, flat, -50, -15, True).reshape(shape)
    bottom = np.where(np.isnan(bottom), -31.5, np.maximum(bottom, -31.5))
    roof = surface_y(femoral, flat, -34, 12, False).reshape(shape)
    roof = np.where(np.isnan(roof), 99, roof)
    rim = 6.6 if side == "medial" else 7.0
    wedge = 0.5 + rim * u ** 0.9
    strap = 0.3 + 2.6 * np.sqrt(np.clip(1 - (2 * u - 1) ** 2, 0, 1))
    thick = body[:, None] * wedge + (1 - body[:, None]) * strap
    top = np.maximum(np.minimum(bottom + thick, roof), bottom + 0.35)
    for _ in range(4):
        for table in (top, bottom):
            table[1:-1] = (table[:-2] + 2 * table[1:-1] + table[2:]) / 4
    dive = np.clip(1 - np.minimum(s, 1 - s) / 0.05, 0, 1)[:, None]  # ends sink into bone
    top, bottom = top - 3.0 * dive, bottom - 1.2 * dive
    top = np.maximum(top, bottom + 0.3)
    points = np.concatenate([flat, bottom.reshape(-1, 1), top.reshape(-1, 1)], 1)
    return {"arcs": ARCS, "across": ACROSS, "points": np.round(points, 2).ravel().tolist()}
