"""Build the browser viewer into viewer/dist, a folder of static files.

Usage:
    python viewer/build.py            build
    python viewer/build.py --serve    build, then open it at http://localhost:8000

The page runs the Python model itself, unchanged, inside the browser (Pyodide), so
the viewer always matches the code and parameters it was built from. Rebuild after
changing the model. dist/ can be copied to any static web host.

Needs Python and an internet connection the first time, to download three pinned
libraries. They are checked against the hashes below and cached in viewer/.cache.
"""

from __future__ import annotations

import argparse
import base64
import csv
import functools
import hashlib
import http.server
import io
import json
import shutil
import sys
import tarfile
import urllib.request
from pathlib import Path

import yaml

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
DIST, CACHE = HERE / "dist", HERE / ".cache"
sys.path.insert(0, str(ROOT / "src"))

from knee_as_software.export import run  # noqa: E402

NPM = "https://registry.npmjs.org"
LIBRARIES = {
    "three": dict(
        url=f"{NPM}/three/-/three-0.180.0.tgz",
        sha512="o+qycAMZrh+TsE01GqWUxUIKR1AL0S8pq7zDkYOQw8GqfX8b8VoCKYUoHbhiX5j+7hr8XsuHDVU6+gkQJQKg9w==",
        files={
            "build/three.module.min.js": "three.module.min.js",
            "build/three.core.min.js": "three.core.min.js",
            "examples/jsm/controls/OrbitControls.js": "OrbitControls.js",
            "LICENSE": "three.LICENSE.txt",
        },
    ),
    "pyodide": dict(
        url=f"{NPM}/pyodide/-/pyodide-314.0.8.tgz",
        sha512="74Wq1kXOC+CCEzAfxuRAO701nAcCMLjf8NrwvWpu8S41dVMXwXmLQ05dYB+F4e46AdnGo0oq7YHSVUpHsoarLQ==",
        files={
            "pyodide.mjs": "pyodide.mjs",
            "pyodide.asm.mjs": "pyodide.asm.mjs",
            "pyodide.asm.wasm": "pyodide.asm.wasm",
            "python_stdlib.zip": "python_stdlib.zip",
            "pyodide-lock.json": "pyodide-lock.json",
        },
    ),
}
PYYAML = dict(
    url="https://files.pythonhosted.org/packages/e8/84/61687654a726c5a28b92f74c70745ee9bf769167e0222135399fe183abbe/pyyaml-6.0.5.tar.gz",
    sha256="0a4ff1cc504d5eb9d6b29df2b701379809d9a98a6d30c09a0ae135feb9b3b5f4",
)
PRESETS = HERE / "presets.yaml"


def download(url: str, algorithm: str, expected: str) -> tarfile.TarFile:
    CACHE.mkdir(exist_ok=True)
    path = CACHE / url.rsplit("/", 1)[1]
    if not path.exists():
        print(f"downloading {path.name}")
        with urllib.request.urlopen(url) as response:
            path.write_bytes(response.read())
    data = path.read_bytes()
    digest = hashlib.new(algorithm, data)
    if expected not in (digest.hexdigest(), base64.b64encode(digest.digest()).decode()):
        path.unlink()
        raise SystemExit(f"{path.name} does not match its expected hash; deleted. Try again.")
    return tarfile.open(fileobj=io.BytesIO(data))


def vendor(names: list[str]) -> None:
    target = DIST / "vendor"
    target.mkdir()
    for library in (LIBRARIES[name] for name in names):
        archive = download(library["url"], "sha512", library["sha512"])
        for source, name in library["files"].items():
            (target / name).write_bytes(archive.extractfile(f"package/{source}").read())


def model_files() -> dict[str, str]:
    """Everything the browser's Python needs, as {path: text}."""
    files = {}
    for path in sorted((ROOT / "src" / "knee_as_software").rglob("*.py")):
        files[path.relative_to(ROOT).as_posix()] = path.read_text()
    for name in ("registry.yaml", "variants.yaml"):
        files[f"parameters/{name}"] = (ROOT / "parameters" / name).read_text()
    archive = download(PYYAML["url"], "sha256", PYYAML["sha256"])
    for member in archive.getmembers():
        if "/lib/yaml/" in member.name and member.name.endswith(".py"):
            files["src/yaml/" + member.name.rsplit("/", 1)[1]] = archive.extractfile(member).read().decode()
    return files


def precomputed(presets: list[dict]) -> list[dict]:
    """Each preset, and the same person without events, which the page compares it with."""
    configs = []
    for preset in presets:
        for config in (preset["config"], {k: v for k, v in preset["config"].items() if k != "events"}):
            if config not in configs:
                configs.append(config)
    return [run(config) for config in configs]


def oai() -> dict:
    """OAI's MRI cartilage thickness, for comparison: means and SDs only, no participant data."""
    def rows(name):
        with open(ROOT / "oai" / "aggregates" / name, newline="") as f:
            return [r for r in csv.DictReader(f) if r["plate"].endswith("_compartment")]

    out = {"thickness": {}, "change": {}}
    for r in rows("thickness_baseline.csv"):
        side = r["plate"].removesuffix("_compartment")
        out["thickness"].setdefault(side, {})[r["sex"]] = {"n": int(r["n"]), "mean": float(r["mean_mm"]), "sd": float(r["sd_mm"])}
    for r in rows("thickness_change_1y.csv"):
        side = r["plate"].removesuffix("_compartment")
        out["change"].setdefault(side, {})[int(float(r["kl_baseline"]))] = {"n": int(r["n"]), "mean": float(r["mean_change_mm"]), "sd": float(r["sd_change_mm"])}
    return out


def catalog() -> dict:
    registry = yaml.safe_load((ROOT / "parameters" / "registry.yaml").read_text())
    references = yaml.safe_load((ROOT / "references" / "references.yaml").read_text())
    used = {entry["source"] for entry in registry.values() if entry.get("source")}
    fields = ("title", "authors", "year", "journal", "url", "verified")
    return {
        "parameters": registry,
        "references": {key: {f: references[key].get(f) for f in fields} for key in sorted(used)},
        "variants": yaml.safe_load((ROOT / "parameters" / "variants.yaml").read_text()),
        "presets": yaml.safe_load(PRESETS.read_text()),
        "oai": oai(),
    }


def dump(path: Path, data) -> None:
    path.write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False))


def build(preview: bool = False) -> None:
    shutil.rmtree(DIST, ignore_errors=True)
    shutil.copytree(HERE / "static", DIST)
    vendor(["three"] if preview else list(LIBRARIES))
    data = {**catalog(), "live": not preview}
    if preview:
        (DIST / "worker.js").unlink()
    else:
        dump(DIST / "model.json", model_files())
    dump(DIST / "catalog.json", data)
    # Precomputed runs: shown at once, before the browser's Python has loaded.
    dump(DIST / "runs.json", precomputed(data["presets"]))
    size = sum(p.stat().st_size for p in DIST.rglob("*") if p.is_file())
    print(f"built {DIST} ({size / 1e6:.0f} MB)")


def serve(port: int) -> None:
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(DIST))
    handler.extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                              ".mjs": "text/javascript", ".js": "text/javascript", ".wasm": "application/wasm"}
    handler.func.extensions_map = handler.extensions_map
    print(f"open http://localhost:{port}  (Ctrl+C to stop)")
    http.server.ThreadingHTTPServer(("127.0.0.1", port), handler).serve_forever()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--serve", action="store_true", help="serve the result on localhost")
    parser.add_argument("--preview", action="store_true", help="ready-made scenarios only, for hosts that cannot serve the browser's Python")
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()
    build(args.preview)
    if args.serve:
        try:
            serve(args.port)
        except KeyboardInterrupt:
            pass
