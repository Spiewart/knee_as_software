// The user's own MRI beside the model: slices as stored, or stacked into a block to turn and cut.
import * as dicom from "./dicom.js";
import { CUTS, LOOKS, Volume, stackable } from "./volume.js";
import { THICK, TISSUES, trace } from "./tissues.js";

export class Scan {
  // h builds elements; onTurn, onClose and onChange tell the page what happened.
  constructor(series, h, { onTurn, onClose, onChange }) {
    Object.assign(this, { series, h, onTurn, onClose, onChange, now: series[0], bright: 1, mode: "slices", linked: true, traced: true, byThickness: false, tinted: false, around: 0, big: false });
    this.film = h("canvas", { "aria-label": "Your MRI, one slice" }); this.block = h("canvas", { "aria-label": "Your MRI as a block. Drag to turn, scroll to zoom." });
    this.out = h("div", { className: "corner" }); this.bar = h("div", { className: "own" });
    this.names = ["L", "R", "S", "I", "A", "P"].map(k => h("b", { title: { L: "Patient's left", R: "Patient's right", S: "Up", I: "Down", A: "Front", P: "Back" }[k] }, k));
    this.flat = h("div", { className: "film" }, this.film); this.solid = h("div", { className: "block", hidden: true }, this.block, h("div", { className: "names" }, ...this.names));
    this.list = h("div", { className: "tissues", hidden: true });
    this.element = h("div", { id: "yours", className: "pane scan" }, this.flat, this.solid, this.out, this.list, this.bar);
    this.film.addEventListener("wheel", e => { e.preventDefault(); this.step(Math.sign(e.deltaY)); }, { passive: false });
    this.tip = h("div", { className: "spot", hidden: true }); this.solid.append(this.tip);
    this.block.addEventListener("pointermove", e => { if (!e.buttons && !this.asked) this.asked = requestAnimationFrame(() => { this.asked = 0; this.point(e); }); else if (e.buttons) this.tip.hidden = true; });
    this.block.addEventListener("pointerleave", () => { this.tip.hidden = true; });
    this.pick(0);
  }
  point(e) { // name the tissue under the pointer, with cartilage thickness there
    const box = this.block.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top, hit = this.volume?.probe(x / box.width * 2 - 1, 1 - y / box.height * 2);
    this.tip.hidden = !hit;
    if (!hit) return;
    const t = this.now.outlines.parts[hit.name].thickness;
    this.tip.textContent = `${TISSUES[hit.name][0]}${t ? `, ${(t[hit.vertex] / 100).toFixed(1)} mm here` : ""}`;
    this.tip.style.transform = `translate(${Math.min(x + 14, box.width - 190)}px,${y + 14}px)`;
  }
  only(names) { // show just these tissues
    const { shown, parts } = this.now.outlines;
    shown.clear();
    for (const k of Object.keys(parts)) { if (names.includes(k)) shown.add(k); const m = this.volume?.group?.getObjectByName(k); if (m) m.visible = shown.has(k); }
    if (this.mode === "block") this.volume.build(this.now.outlines);
    this.draw();
  }
  pick(i) {
    this.now = this.series[i]; this.index = this.now.slices.length >> 1; this.can = stackable(this.now);
    if (!this.can) this.mode = "slices";
    if (this.mode === "block") { this.volume.load(this.now); this.dress(); }
    this.controls(); this.draw();
  }
  step(by) { this.index = Math.min(this.now.slices.length - 1, Math.max(0, this.index + by)); this.draw(); if (this.range) this.range.value = this.index; }
  show(mode) {
    this.mode = mode;
    if (mode === "block") {
      this.solid.hidden = false; this.flat.hidden = true;
      if (!this.volume) { this.volume = new Volume(this.block, v => { if (this.linked) this.onTurn(v); }); this.volume.onDraw = () => this.place(); }
      this.volume.load(this.now); this.volume.set({ bright: this.bright }); this.dress(this.dressed !== this.now); this.dressed = this.now;
    }
    this.controls(); this.draw(); this.onChange();
  }
  dress(first) { // put this series' tissue surfaces in the block, if it has any
    const { volume: v, now: { outlines } } = this;
    v.tissues(outlines, this.byThickness); v.build(outlines);
    if (first) { if (!outlines) this.around = 0.5; v.material.uniforms.uAround.value = this.around; v.set({ look: "knee", cut: "none" }); }
    else if (!outlines && v.look === "tissues") v.set({ look: "knee" });
  }
  legend() { // which tissues are shown, with their size
    const { h, now: { outlines: o } } = this, block = this.mode === "block", on = o && (block ? ["tissues", "knee"].includes(this.volume.look) : this.traced);
    this.list.hidden = !on; this.element.classList.toggle("listed", !!on);
    if (!on) return;
    const all = Object.keys(o.parts), femoral = ["femur", "femoral_cartilage"], tibial = all.filter(k => /tibia|menis/.test(k)), quick = [["All", all], ["Tibial side", tibial], ["Femoral side", femoral], ["Soft", all.filter(k => /cartilage|menis/.test(k))]];
    this.list.replaceChildren(h("div", { className: "quick" }, ...quick.map(([t, names]) => h("button", { "aria-pressed": names.length === o.shown.size && names.every(k => o.shown.has(k)), title: t === "Soft" ? "Cartilage and menisci" : "", onclick: () => this.only(names) }, t))), ...Object.entries(TISSUES).filter(([k]) => o.parts[k]).map(([k, [name, colour]]) => {
      const { mean, volume } = o.parts[k];
      return h("button", { "aria-pressed": o.shown.has(k), title: `${mean ? `Mean thickness ${mean} mm. ` : ""}Volume ${volume.toFixed(1)} mL inside the scan`, onclick: () => {
        o.shown.has(k) ? o.shown.delete(k) : o.shown.add(k);
        const mesh = this.volume?.group?.getObjectByName(k); if (mesh) { mesh.visible = o.shown.has(k); this.volume.build(o); }
        this.draw();
      } }, h("i", { style: `background:${colour}` }), h("span", {}, name), h("small", {}, mean ? `${mean.toFixed(1)} mm` : `${volume.toFixed(1)} mL`));
    }), block && this.byThickness && this.volume.look === "tissues" ? h("div", { className: "ramp" }, h("i"), h("span", {}, "0"), h("span", {}, `${THICK} mm thick`)) : "", h("p", { className: o.warnings.length ? "warn" : "" }, o.warnings.length ? `Check: ${o.warnings.join("; ")}` : "Outlined by a network. Check against the slices."));
  }
  follow(direction, up) { if (this.mode === "block" && this.linked) this.volume.face(direction, up); }
  draw() {
    const { h, now } = this, block = this.mode === "block";
    this.flat.hidden = block; this.solid.hidden = !block;
    if (!block) { dicom.paint(this.film, now, this.index, this.bright); if (now.outlines && this.traced) trace(this.film, now.outlines, this.index); }
    const v = this.volume, where = block ? (v.cut === "none" ? ({ tissues: "Surfaces only", knee: "Built from the scan" }[v.look] ?? "Whole block") : `${CUTS[v.cut][0]} ${v.millimetres < 0 ? "−" : ""}${Math.abs(v.millimetres).toFixed(0)} mm from centre`) : `${this.index + 1} / ${now.slices.length}`;
    this.out.replaceChildren(h("div", {}, "YOUR FILES"), h("div", {}, now.name), h("div", {}, where));
    this.legend();
  }
  place() {
    for (const [k, x, y, hide] of this.volume.letters()) {
      const b = this.names.find(b => b.textContent === k);
      b.hidden = hide; b.style.transform = `translate(${x.toFixed(0)}px,${y.toFixed(0)}px) translate(-50%,-50%)`;
    }
  }
  controls() {
    const { h, series, now } = this, block = this.mode === "block", v = this.volume;
    const pair = (options, value, pick, label) => h("div", { className: "seg", role: "group", "aria-label": label }, ...options.map(([k, t, off]) => h("button", { "aria-pressed": k === value, disabled: !!off, title: off || "", onclick: () => pick(k) }, t)));
    const cut = k => { v.set({ cut: k }); this.controls(); this.draw(); };
    this.range = block ? null : h("input", { type: "range", "aria-label": "Slice", min: 0, max: now.slices.length - 1, value: this.index, oninput: e => { this.index = +e.target.value; this.draw(); } });
    this.bar.replaceChildren(...[
      pair([["slices", "Slices"], ["block", "3D", !this.can && "These images cannot be stacked into a block"]], this.mode, m => this.show(m), "Show as"),
      series.length > 1 && h("select", { "aria-label": "Series", onchange: e => this.pick(+e.target.value) }, ...series.map((s, i) => h("option", { value: i, selected: s === now }, `${s.name} (${s.slices.length})`))),
      this.range,
      block && pair(Object.entries(LOOKS).filter(([k]) => now.outlines || k !== "tissues"), v.look, k => { v.set({ look: k }); this.controls(); this.draw(); }, "Look"),
      !block && now.outlines && h("label", {}, h("input", { type: "checkbox", checked: this.traced, onchange: e => { this.traced = e.target.checked; this.draw(); } }), " Outlines"),
      block && v.look === "tissues" && h("label", {}, h("input", { type: "checkbox", checked: this.byThickness, onchange: e => { this.byThickness = e.target.checked; v.tissues(now.outlines, this.byThickness); this.draw(); } }), " Color by thickness"),
      block && v.look === "knee" && h("label", { title: "Everything the outlines leave out: muscle, fat, ligaments, skin" }, "Other tissue ", h("input", { type: "range", min: 0, max: 1, step: 0.02, value: this.around, oninput: e => { this.around = v.material.uniforms.uAround.value = +e.target.value; v.draw(); } })),
      block && v.look === "knee" && now.outlines && h("label", {}, h("input", { type: "checkbox", checked: this.tinted, onchange: e => { this.tinted = e.target.checked; v.material.uniforms.uTinted.value = +this.tinted; v.draw(); } }), " Tint tissues"),
      block && h("label", {}, "Cut ", h("select", { onchange: e => cut(e.target.value) }, ...[["none", ["None"]], ...Object.entries(CUTS)].map(([k, [t]]) => h("option", { value: k, selected: k === v.cut }, t)))),
      block && v.cut === "here" && h("button", { title: "Turn the block, then press to cut square to your view", onclick: () => cut("here") }, "Cut here"),
      block && v.cut !== "none" && h("input", { type: "range", "aria-label": "Depth of the cut", min: 0, max: 1, step: 0.005, value: v.depth, oninput: e => { v.set({ depth: +e.target.value }); this.draw(); } }),
      block && v.cut !== "none" && v.look !== "tissues" && h("button", { title: "Keep the other half", onclick: () => { v.sign = -v.sign; v.set({}); } }, "Flip"),
      h("label", {}, "Brightness ", h("input", { type: "range", min: 0.3, max: 3, step: 0.05, value: this.bright, oninput: e => { this.bright = +e.target.value; if (block) v.set({ bright: this.bright }); else this.draw(); } })),
      block && h("label", {}, h("input", { type: "checkbox", checked: this.linked, onchange: e => { this.linked = e.target.checked; if (this.linked) this.onTurn(v); } }), " Turn with the model"),
      h("button", { title: this.big ? "Show the model again" : "Hide the model and use the whole space", onclick: () => { this.big = !this.big; this.controls(); this.onChange(); } }, this.big ? "Shrink" : "Enlarge"),
      h("button", { onclick: () => this.close() }, "Close"),
    ].filter(Boolean));
  }
  close() { this.volume?.dispose(); this.element.remove(); this.onClose(); }
}
