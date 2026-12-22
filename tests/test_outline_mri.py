"""Surfaces and thickness from tools/outline_mri.py, on a made-up joint of known size."""
import importlib.util
from pathlib import Path

import numpy as np
import pytest

pytest.importorskip("skimage")
ndimage = pytest.importorskip("scipy.ndimage")
spec = importlib.util.spec_from_file_location("outline_mri", Path(__file__).parents[1] / "tools" / "outline_mri.py")
tool = importlib.util.module_from_spec(spec)
spec.loader.exec_module(tool)

AXES = np.array([[-0.7, 0, 0], [0, 0, -0.4], [0, 0.4, 0]])  # sagittal slices, as in OAI


@pytest.fixture(scope="module")
def joint():
    """A right knee: bones as blocks, 2 mm of femoral and 3.2 mm of tibial cartilage."""
    labels = np.zeros((90, 120, 120), np.uint8)
    labels[10:80, 5:50, 20:100] = 7
    labels[10:80, 50:55, 20:100] = 2
    labels[10:40, 57:65, 20:100], labels[50:80, 57:65, 20:100] = 3, 4
    labels[10:80, 65:115, 20:100] = 8
    labels[25:65, 12:50, 2:14], labels[30:60, 15:50, 14:20] = 9, 1
    labels[12:20, 55:57, 20:60], labels[70:78, 55:57, 20:60] = 5, 6
    p = np.stack([ndimage.gaussian_filter((labels == k).astype(np.float32), 0.5) for k in range(10)])
    return p, {"values": None, "axes": AXES, "first": np.zeros(3), "side": "right"}


def test_a_sensible_outline_raises_no_doubts_and_a_mirrored_one_does(joint):
    labels = joint[0].argmax(0)
    assert not [w for w in tool.problems(labels, AXES, "right") if "tiny" not in w]
    assert "medial and lateral are swapped" in tool.problems(labels, AXES, "left")
    assert "femur is below tibia" in tool.problems(labels[:, ::-1], AXES, "right")


def test_thickness_and_volume_match_the_made_up_joint(joint):
    tissues = tool.build(*joint)["tissues"]
    assert set(tissues) == set(tool.LABELS.values())
    assert tissues["femoral_cartilage"]["mean_thickness_mm"] == pytest.approx(2.0, abs=0.25)
    assert tissues["medial_tibial_cartilage"]["mean_thickness_mm"] == pytest.approx(3.2, abs=0.3)
    assert tissues["femur"]["volume_ml"] == pytest.approx(70 * 45 * 80 * 0.7 * 0.4 * 0.4 / 1000, rel=0.05)


def test_surfaces_face_outward(joint):
    p, scan = joint
    points, triangles = tool.surface(p, tool.clean(p.argmax(0).astype(np.uint8)), 7, AXES, False)
    out, _ = tool.normals(points, triangles)
    assert (np.einsum("ij,ij->i", out, points - points.mean(0)) > 0).mean() > 0.95
