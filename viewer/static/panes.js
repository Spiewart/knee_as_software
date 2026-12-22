// One knee on screen: its 3D view with live labels, and its MRI slice.
import { Knee } from "./knee3d.js";
import { PLANES, SEQUENCES } from "./mri.js";

const NS = "http://www.w3.org/2000/svg";
const div = (className, ...kids) => { const e = document.createElement("div"); e.className = className; e.append(...kids); return e; };
const pct = v => `${Math.round(v * 100)}%`;
const lost = f => f > 0.995 ? "full" : `${pct(1 - f)} lost`;
const word = v => v < 0.12 ? "mild" : v < 0.4 ? "moderate" : "severe";
const thickness = side => r => [`${r[`cartilage_${side}.thickness_mm`].toFixed(1)} mm`, lost(r[`cartilage_${side}.thickness_fraction`]), 1 - r[`cartilage_${side}.thickness_fraction`]];
const meniscus = side => r => { // extrusion is named once it reaches 3 mm, the usual reading threshold
  const f = r[`meniscus_${side}.function`], left = r[`meniscus_${side}.integrity`] ?? f, out = left > 0.03 ? r[`meniscus_${side}.extrusion_mm`] ?? 0 : 0;
  return [pct(f), out >= 3 ? `function, ${out.toFixed(1)} mm extruded` : "function", Math.max(1 - f, out >= 3 ? 0.2 : 0)];
};
const grade = (r, key, small = 0.05) => r[key] > small ? [pct(r[key]), word(r[key]), r[key]] : null;

// Labels: where they point (bone frame and position), what they open, what they say, and
// how bad it is from 0 to 1. Those returning null are left out.
const LABELS = [
  ["Medial cartilage", "F", [31, -15, 9], "cartilage_medial", thickness("medial")],
  ["Lateral cartilage", "F", [-31, -15, 9], "cartilage_lateral", thickness("lateral")],
  ["Patellofemoral cartilage", "P", [-17, 2, -8], "cartilage_patellofemoral", thickness("patellofemoral")],
  ["Medial meniscus", "T", [36, -26, 5], "meniscus_medial", meniscus("medial")],
  ["Lateral meniscus", "T", [-35, -26, 5], "meniscus_lateral", meniscus("lateral")],
  ["ACL", "T", [1, -18, 8], "acl", (r, s) => [r["acl.integrity"] < 0.08 ? "torn" : pct(r["acl.integrity"]), s.graft && r["acl.integrity"] >= 0.08 ? "graft integrity" : r["acl.integrity"] < 0.08 ? "" : "integrity", 1 - r["acl.integrity"]]],
  ["Medial osteophytes", "T", [39, -37, 3], "tibia", r => grade(r, "bone_medial.osteophyte"), "bone_medial"],
  ["Lateral osteophytes", "T", [-39, -37, 3], "tibia", r => grade(r, "bone_lateral.osteophyte"), "bone_lateral"],
  ["Medial marrow lesion", "F", [33, 4, 10], "femur", r => grade(r, "bone_medial.bone_marrow_lesion"), "bone_medial"],
  ["Lateral marrow lesion", "F", [-33, 4, 10], "femur", r => grade(r, "bone_lateral.bone_marrow_lesion"), "bone_lateral"],
  ["Patellofemoral osteophytes", "P", [-19, 9, -2], "patella", r => grade(r, "bone_patellofemoral.osteophyte"), "bone_patellofemoral"],
  ["Patellar marrow lesion", "P", [-6, 0, -4], "patella", r => grade(r, "bone_patellofemoral.bone_marrow_lesion"), "bone_patellofemoral"],
  ["Synovium", "F", [22, 26, 24], "synovium", r => [pct(r["synovium.activation"]), "activated", r["synovium.activation"]]],
  ["Quadriceps", "F", [36, 58, 20], "quadriceps", r => [pct(r["quadriceps.strength"]), "strength", 1 - r["quadriceps.strength"]]],
  ["Hamstrings", "F", [26, 55, -44], "hamstrings", r => [pct(r["hamstrings.strength"]), "strength", 1 - r["hamstrings.strength"]]],
];

// With one joint surface on show, label only what is on it.
function onSurface(surface, frame, layer, at) {
  if (!surface) return [frame, at];
  if (surface === "patella") return /patell/.test(layer) ? [frame, at] : null;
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
    this.back = document.createElement("button"); this.back.className = "tag back"; this.back.textContent = "Put labels back"; this.back.hidden = true;
    this.back.addEventListener("click", () => { for (const item of this.buttons) item.moved = null; this.place(); });
    this.tags.append(this.back);
    this.notes = div("notes", this.lines, this.tags); // lies over both pictures, so labels can be moved from one to the other
    this.three = div("pane three", this.canvas, this.title, this.key);

    this.film = document.createElement("canvas"); this.cross = div("cross"); this.cross.hidden = true;
    this.film.setAttribute("aria-label", "Simulated MRI slice of the same knee. Scroll to move through slices, click a tissue for its measurements.");
    this.corner = div("corner"); this.sides = ["w", "e", "n", "s"].map(k => div(`side ${k}`));
    this.filmTitle = div("title right"); this.frame = div("film", this.film, this.cross);
    this.scan = div("pane scan", this.frame, this.corner, ...this.sides, this.filmTitle);
    document.getElementById("panes").append(this.three, this.scan, this.notes);

    this.knee = new Knee(this.canvas, anatomy, {
      onPick: (what, _, e) => on.pick(what, this, e), onHover: (what, _, e) => { this.point(what?.point); on.hover(what, this, e); }, onMove: () => on.moved(this),
    });
    this.knee.onDraw = () => { this.place(); this.annotate(); };
    this.buttons = LABELS.map(([label, , , layer, , key]) => {
      const b = document.createElement("button");
      b.className = "tag"; b.title = "Click for the measurements. Drag to move, double-click to put back.";
      const make = (kind, name = "") => { const e = document.createElementNS(NS, kind); e.setAttribute("class", name); if (kind === "circle") e.setAttribute("r", 3); this.lines.append(e); return e; };
      const item = { b, label, line: make("path"), dot: make("circle"), line2: make("path", "onfilm"), dot2: make("circle", "onfilm"), moved: null };
      this.tags.append(b); this.draggable(item, () => on.pick(this.found(label, layer, key), this));
      return item;
    });
    this.name = name;
    this.wireFilm();
  }
  set name(text) { this.title.textContent = text; this.filmTitle.textContent = text; }
  found(name, layer, key) { return { ...this.knee.describe({ object: { userData: { layer } }, point: { x: 0, clone() { return null; } } }), ...(key ? { key } : {}), point: null }; }

  // Labels can be dragged anywhere over the pictures. Where one was put is kept as a share
  // of the 3D pane, beyond 1 when it lies over the MRI, so it stays put when the page resizes.
  draggable(item, click) {
    const { b } = item; let from = null;
    b.addEventListener("pointerdown", e => { if (e.button) return; from = { x: e.clientX, y: e.clientY, left: b.offsetLeft, top: b.offsetTop, dragged: false }; b.setPointerCapture(e.pointerId); });
    b.addEventListener("pointermove", e => {
      if (!from) return;
      const dx = e.clientX - from.x, dy = e.clientY - from.y;
      if (!from.dragged && Math.hypot(dx, dy) < 4) return;
      from.dragged = true; b.classList.add("held");
      this.move(item, from.left + dx, from.top + dy);
    });
    const end = () => { if (from?.dragged) this.swallow = true; from = null; b.classList.remove("held"); setTimeout(() => { this.swallow = false; }); };
    b.addEventListener("pointerup", end); b.addEventListener("pointercancel", end);
    b.addEventListener("click", () => { if (!this.swallow) click(); });
    b.addEventListener("dblclick", () => { item.moved = null; this.place(); });
    b.addEventListener("keydown", e => {
      const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (step) { e.preventDefault(); this.move(item, b.offsetLeft + step[0] * 12, b.offsetTop + step[1] * 12); }
    });
  }
  move(item, left, top) {
    const { offsetLeft: x, offsetTop: y, clientWidth: w, clientHeight: h } = this.three;
    item.moved = [(left - x) / w, (top - y) / h]; this.place();
  }

  show(three, scan) {
    this.notes.hidden = !three; this.three.hidden = !three; this.scan.hidden = !scan;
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
    const { knee } = this, { clientWidth: w, clientHeight: h, offsetLeft: ox, offsetTop: oy } = this.three, on = this.labels && w > 330 && knee.row;
    this.lines.style.display = this.tags.style.display = on ? "" : "none";
    if (!on) return;
    const { clientWidth: W, clientHeight: H } = this.notes;
    this.lines.setAttribute("viewBox", `0 0 ${W} ${H}`);
    const left = [], right = [], free = [];
    LABELS.forEach(([label, frame, at, layer, read], i) => {
      const item = this.buttons[i], { moved } = item, spot = onSurface(knee.surface, frame, layer, at), text = knee.shown[layer] > 0 && spot ? read(knee.row, knee.surgery) : null, [x, y] = text ? knee.project(...spot) : [-1, -1];
      const inside = x > 0 && x < w && y > 0 && y < h, seen = text && (moved || (inside && (w > 560 || text[2] > 0.12)));
      item.b.hidden = !seen; item.b.classList.toggle("moved", !!moved); for (const e of [item.line2, item.dot2]) e.style.display = "none";
      item.line.style.display = item.dot.style.display = seen && inside ? "" : "none";
      if (!seen) return;
      const level = text[2] > 0.4 ? "bad" : text[2] > 0.12 ? "warn" : "fine", stamp = text.join() + level;
      if (item.stamp !== stamp) {
        item.stamp = stamp; item.b.classList.remove("bad", "warn", "fine"); item.b.classList.add(level);
        const strong = document.createElement("b"); strong.textContent = text[0];
        item.b.replaceChildren(label, document.createElement("br"), strong, ` ${text[1]}`);
      }
      (moved ? free : x < w / 2 ? left : right).push({ item, x, y, spot });
    });
    this.back.hidden = !free.length; this.back.style.left = `${ox + 8}px`; this.back.style.top = `${oy + h - 34}px`;
    // From the nearest side of a label to a spot.
    const lead = (line, dot, b, x, y) => {
      const l = b.offsetLeft, t = b.offsetTop, r = l + b.offsetWidth, m = t + b.offsetHeight, a = x < l ? l : x > r ? r : x, c = x < l || x > r ? (t + m) / 2 : y < t ? t : m;
      line.setAttribute("d", `M${a} ${c}L${x.toFixed(1)} ${y.toFixed(1)}`); dot.setAttribute("cx", x); dot.setAttribute("cy", y);
    };
    for (const [list, side] of [[left, 0], [right, 1]]) {
      list.sort((a, b) => a.y - b.y);
      const gap = 44, room = h - 24, first = w > 560 ? 40 : Math.max(40, Math.min(h * (knee.surface ? 0.7 : 0.58), room - list.length * gap)); // in a narrow pane, below the joint
      let last = -99;
      list.forEach(l => { l.at = Math.max(l.y - 20, last + gap, first); last = l.at; });
      for (let i = list.length - 1, limit = room - gap + 10; i >= 0; i--) { list[i].at = Math.min(list[i].at, limit); limit = list[i].at - gap; }
      for (const { item, x, y, at } of list) {
        item.b.style.textAlign = side ? "right" : "left"; item.b.style.top = `${oy + at}px`; item.b.style.left = `${ox + (side ? w - 8 - item.b.offsetWidth : 8)}px`;
        lead(item.line, item.dot, item.b, ox + x, oy + y);
      }
    }
    const film = !this.scan.hidden && knee.mri.canvas && this.frame;
    for (const { item, x, y, spot } of free) {
      const { b } = item, l = Math.min(Math.max(ox + item.moved[0] * w, 2), W - b.offsetWidth - 2), t = Math.min(Math.max(oy + item.moved[1] * h, 2), H - b.offsetHeight - 2);
      b.style.textAlign = "left"; b.style.left = `${l}px`; b.style.top = `${t}px`;
      lead(item.line, item.dot, b, ox + x, oy + y);
      const s = this.scan; // over the MRI: point at the same place on the slice too, dashed when the slice passes beside it
      if (!film || l + b.offsetWidth < s.offsetLeft + 4 || l > s.offsetLeft + s.offsetWidth || t + b.offsetHeight < s.offsetTop || t > s.offsetTop + s.offsetHeight) continue;
      const at = knee.assembled(() => knee.world(...spot)), [u, v] = knee.mri.locate(at);
      if (u < 0 || u > 1 || v < 0 || v > 1) continue;
      item.line2.style.display = item.dot2.style.display = ""; item.line2.classList.toggle("beside", knee.mri.away(at) > 8); item.dot2.classList.toggle("beside", knee.mri.away(at) > 8);
      lead(item.line2, item.dot2, b, s.offsetLeft + film.offsetLeft + u * film.offsetWidth, s.offsetTop + film.offsetTop + v * film.offsetHeight);
    }
  }
}
