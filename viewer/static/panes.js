// One knee on screen: its 3D view with live labels, and its MRI slice.
import { Knee } from "./knee3d.js";
import { PLANES, SEQUENCES } from "./mri.js";

const NS = "http://www.w3.org/2000/svg";
const div = (className, ...kids) => { const e = document.createElement("div"); e.className = className; e.append(...kids); return e; };
const pct = v => `${Math.round(v * 100)}%`;
const lost = f => f > 0.995 ? "full" : `${pct(1 - f)} lost`;
const word = v => v < 0.12 ? "mild" : v < 0.4 ? "moderate" : "severe";
const thickness = side => r => [`${r[`cartilage_${side}.thickness_mm`].toFixed(1)} mm`, lost(r[`cartilage_${side}.thickness_fraction`]), 1 - r[`cartilage_${side}.thickness_fraction`]];
const grade = (r, key, small = 0.05) => r[key] > small ? [pct(r[key]), word(r[key]), r[key]] : null;

// Labels: where they point (bone frame and position), what they open, what they say, and
// how bad it is from 0 to 1. Those returning null are left out.
const LABELS = [
  ["Medial cartilage", "F", [31, -15, 9], "cartilage_medial", thickness("medial")],
  ["Lateral cartilage", "F", [-31, -15, 9], "cartilage_lateral", thickness("lateral")],
  ["Patellofemoral cartilage", "P", [-17, 2, -8], "cartilage_patellofemoral", thickness("patellofemoral")],
  ["Medial meniscus", "T", [36, -26, 5], "meniscus_medial", r => [pct(r["meniscus_medial.function"]), "function", 1 - r["meniscus_medial.function"]]],
  ["Lateral meniscus", "T", [-35, -26, 5], "meniscus_lateral", r => [pct(r["meniscus_lateral.function"]), "function", 1 - r["meniscus_lateral.function"]]],
  ["ACL", "T", [1, -18, 8], "acl", (r, s) => [r["acl.integrity"] < 0.08 ? "torn" : pct(r["acl.integrity"]), s.graft && r["acl.integrity"] >= 0.08 ? "graft integrity" : r["acl.integrity"] < 0.08 ? "" : "integrity", 1 - r["acl.integrity"]]],
  ["Medial osteophytes", "T", [39, -37, 3], "tibia", r => grade(r, "bone_medial.osteophyte"), "bone_medial"],
  ["Lateral osteophytes", "T", [-39, -37, 3], "tibia", r => grade(r, "bone_lateral.osteophyte"), "bone_lateral"],
  ["Medial marrow lesion", "F", [33, 4, 10], "femur", r => grade(r, "bone_medial.bone_marrow_lesion"), "bone_medial"],
  ["Lateral marrow lesion", "F", [-33, 4, 10], "femur", r => grade(r, "bone_lateral.bone_marrow_lesion"), "bone_lateral"],
  ["Synovium", "F", [22, 26, 24], "synovium", r => [pct(r["synovium.activation"]), "activated", r["synovium.activation"]]],
  ["Quadriceps", "F", [36, 58, 20], "quadriceps", r => [pct(r["quadriceps.strength"]), "strength", 1 - r["quadriceps.strength"]]],
  ["Hamstrings", "F", [26, 55, -44], "hamstrings", r => [pct(r["hamstrings.strength"]), "strength", 1 - r["hamstrings.strength"]]],
];

// With one joint surface on show, label only what is on it.
function onSurface(surface, frame, layer, at) {
  if (!surface) return [frame, at];
  if (surface === "tibia" && layer in PLATEAU) return ["T", PLATEAU[layer]];
  return frame === (surface === "tibia" ? "T" : "F") && /cartilage|meniscus|femur|tibia/.test(layer) ? [frame, at] : null;
}
const PLATEAU = { cartilage_medial: [24, -32, -4], cartilage_lateral: [-24, -31, -4] };

export class Pane {
  // on: {pick, hover, moved, sliced}. pick and hover receive what was found and the pane.
  constructor(anatomy, name, on) {
    this.on = on; this.labels = true;
    this.canvas = document.createElement("canvas");
    this.canvas.setAttribute("aria-label", "3D view of a right knee. Drag to turn, scroll to zoom, click a tissue for its measurements.");
    this.lines = document.createElementNS(NS, "svg"); this.lines.setAttribute("class", "leaders");
    this.tags = div("tags"); this.title = div("title"); this.key = div("key");
    this.three = div("pane three", this.canvas, this.lines, this.tags, this.title, this.key);

    this.film = document.createElement("canvas"); this.cross = div("cross"); this.cross.hidden = true;
    this.film.setAttribute("aria-label", "Simulated MRI slice of the same knee. Scroll to move through slices, click a tissue for its measurements.");
    this.corner = div("corner"); this.sides = ["w", "e", "n", "s"].map(k => div(`side ${k}`));
    this.filmTitle = div("title right"); this.frame = div("film", this.film, this.cross);
    this.scan = div("pane scan", this.frame, this.corner, ...this.sides, this.filmTitle);
    document.getElementById("panes").append(this.three, this.scan);

    this.knee = new Knee(this.canvas, anatomy, {
      onPick: (what, _, e) => on.pick(what, this, e), onHover: (what, _, e) => { this.point(what?.point); on.hover(what, this, e); }, onMove: () => on.moved(this),
    });
    this.knee.onDraw = () => { this.place(); this.annotate(); };
    this.buttons = LABELS.map(([label, , , layer, , key]) => {
      const b = document.createElement("button");
      b.className = "tag"; b.addEventListener("click", () => on.pick(this.found(label, layer, key), this));
      const line = document.createElementNS(NS, "path"), dot = document.createElementNS(NS, "circle"); dot.setAttribute("r", 3);
      this.lines.append(line, dot); this.tags.append(b);
      return { b, line, dot, label };
    });
    this.name = name;
    this.wireFilm();
  }
  set name(text) { this.title.textContent = text; this.filmTitle.textContent = text; }
  found(name, layer, key) { return { ...this.knee.describe({ object: { userData: { layer } }, point: { x: 0, clone() { return null; } } }), ...(key ? { key } : {}), point: null }; }

  show(three, scan) {
    this.three.hidden = !three; this.scan.hidden = !scan;
    this.knee.mri.canvas = three && scan ? this.film : null; this.knee.mri.stale();
    if (three) { this.knee.resize(); this.knee.draw(); }
  }

  wireFilm() {
    const spot = e => { const b = this.film.getBoundingClientRect(); return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height]; };
    const look = e => { const at = this.knee.mri.pointAt(...spot(e)), what = this.knee.mri.tissueAt(at); return what && { ...what, point: at }; };
    this.film.addEventListener("pointermove", e => {
      if (this.busy || e.pointerType === "touch" || !this.knee.row) return;
      this.busy = true;
      requestAnimationFrame(() => { this.busy = false; const what = look(e); this.marker(this.knee.mri.pointAt(...spot(e))); this.on.hover(what, this, e); });
    });
    this.film.addEventListener("pointerleave", () => { this.marker(null); this.on.hover(null, this); });
    this.film.addEventListener("click", e => this.on.pick(look(e), this, e, true));
    let rolled = 0;
    this.film.addEventListener("wheel", e => {
      e.preventDefault(); rolled += e.deltaY;
      const steps = Math.trunc(rolled / 25); rolled -= steps * 25;
      if (steps) this.on.sliced(-steps);
    }, { passive: false });
  }
  // The yellow point: where the pointer on the MRI is in 3D, and the other way round.
  marker(at) { const m = this.knee.marker; m.visible = !!at; if (at) m.position.copy(at); this.knee.draw(); }
  point(at) {
    const mri = this.knee.mri;
    if (!at || !mri.canvas) { this.cross.hidden = true; return; }
    const [x, y] = mri.locate(at);
    this.cross.hidden = x < 0 || x > 1 || y < 0 || y > 1; this.cross.style.left = `${x * 100}%`; this.cross.style.top = `${y * 100}%`;
  }

  annotate() {
    const { plane, sequence, at } = this.knee.mri, p = PLANES[plane];
    this.corner.replaceChildren(div("", "SIMULATED"), div("", `${p.label.slice(0, 3).toUpperCase()} ${SEQUENCES[sequence].short}`), div("", `${at[plane] < 0 ? "−" : ""}${Math.abs(at[plane]).toFixed(1)} mm`));
    this.sides.forEach((s, i) => { s.textContent = p.sides[i]; });
  }

  place() {
    const { knee } = this, { clientWidth: w, clientHeight: h } = this.three, on = this.labels && w > 330 && knee.row;
    this.lines.style.display = this.tags.style.display = on ? "" : "none";
    if (!on) return;
    this.lines.setAttribute("viewBox", `0 0 ${w} ${h}`);
    const left = [], right = [];
    LABELS.forEach(([label, frame, at, layer, read], i) => {
      const item = this.buttons[i], spot = onSurface(knee.surface, frame, layer, at), text = knee.shown[layer] === 1 && spot ? read(knee.row, knee.surgery) : null, [x, y] = text ? knee.project(...spot) : [0, 0];
      const seen = text && (w > 560 || text[2] > 0.12) && x > 0 && x < w && y > 0 && y < h;
      item.b.hidden = !seen; item.line.style.display = item.dot.style.display = seen ? "" : "none";
      if (!seen) return;
      const level = text[2] > 0.4 ? "bad" : text[2] > 0.12 ? "warn" : "fine", stamp = text.join() + level;
      if (item.stamp !== stamp) {
        item.stamp = stamp; item.b.className = `tag ${level}`;
        const strong = document.createElement("b"); strong.textContent = text[0];
        item.b.replaceChildren(label, document.createElement("br"), strong, ` ${text[1]}`);
      }
      (x < w / 2 ? left : right).push({ item, x, y });
    });
    for (const [list, side] of [[left, 0], [right, 1]]) {
      list.sort((a, b) => a.y - b.y);
      const gap = 44, room = h - 24, first = w > 560 ? 40 : Math.max(40, Math.min(h * (knee.surface ? 0.7 : 0.58), room - list.length * gap)); // in a narrow pane, below the joint
      let last = -99;
      list.forEach(l => { l.at = Math.max(l.y - 20, last + gap, first); last = l.at; });
      for (let i = list.length - 1, limit = room - gap + 10; i >= 0; i--) { list[i].at = Math.min(list[i].at, limit); limit = list[i].at - gap; }
      for (const { item, x, y, at } of list) {
        item.b.style.top = `${at}px`; item.b.style.left = side ? "auto" : "8px"; item.b.style.right = side ? "8px" : "auto"; item.b.style.textAlign = side ? "right" : "left";
        const edge = side ? w - 12 - item.b.offsetWidth : 12 + item.b.offsetWidth;
        item.line.setAttribute("d", `M${edge} ${at + 18}L${x.toFixed(1)} ${y.toFixed(1)}`);
        item.dot.setAttribute("cx", x); item.dot.setAttribute("cy", y);
      }
    }
  }
}
