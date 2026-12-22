// The page: scenario, tissue and assumption panels, timeline, readings and charts.
// It holds no knee rules of its own; every number comes from a model run.
import { CARTILAGE_COLOURS, LAYERS, PRESETS, loadAnatomy } from "./knee3d.js";
import { PLANES, SEQUENCES } from "./mri.js";
import { Pane } from "./panes.js";
import * as dicom from "./dicom.js";
import { Scan } from "./scan.js";
import * as tissues from "./tissues.js";
import { chart, nearest } from "./charts.js";
import * as engine from "./engine.js";

const $ = id => document.getElementById(id);
const h = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k in e && k !== "list") e[k] = v; else e.setAttribute(k, v);
  }
  e.append(...kids.filter(k => k != null && k !== false));
  return e;
};
const pct = v => `${Math.round(v * 100)}%`;
const fix = n => v => v.toFixed(n);
const words = s => s.replaceAll("_", " ");
const capital = s => s[0].toUpperCase() + s.slice(1);
const COMPARTMENTS = ["medial", "lateral", "patellofemoral"];
const say = (text, bad) => { $("status").textContent = text; $("status").className = bad ? "bad" : ""; };

const idle = () => {
  if (engine.state === "failed") say("Live runs are unavailable in this browser. Ready-made scenarios still work.", true);
  else if (engine.state === "preview") say("Preview: pick a ready-made scenario");
  else say(engine.state === "ready" ? "Model ready" : "Ready-made run shown while the model loads");
};

const EVENTS = {
  acl_rupture: { label: "ACL rupture" },
  acl_reconstruction: { label: "ACL reconstruction" },
  meniscectomy: { label: "Meniscectomy", extra: { side: "medial", fraction: 0.6 }, fields: { fraction: ["Removed", "%", 1, 100, 100] } },
  synovitis: { label: "Synovitis", extra: { level: 0.15 }, fields: { level: ["Severity", "% of severe", 0, 100, 100] } },
  body_mass: { label: "Body mass becomes", extra: { value: 85 }, fields: { value: ["", "kg", 35, 200, 1] } },
  steps: { label: "Activity becomes", extra: { value: 3000 }, fields: { value: ["", "steps a day", 0, 30000, 1] } },
};
const PERSON = {
  body_mass_kg: ["Body mass", "kg", 40, 160, 1, 70], height_m: ["Height", "m", 1.45, 2.05, 0.01, 1.7],
  steps_per_day: ["Steps a day", "", 0, 20000, 250, 6000], alignment_varus_deg: ["Alignment, varus positive", "°", -10, 10, 0.5, 0],
};
// key -> [title, what the model tracks, how it is drawn, parameter group, readings]
const ABOUT = {
  cartilage: ["cartilage", "Proteoglycan is replaced continuously. Collagen is lost for good, and thickness erodes once collagen is damaged.", "Average thickness, collagen and proteoglycan come from the model, one value per compartment. Where the blisters, cracks and bare patches sit is illustrative: the load-bearing zone wears first, arranged so the average stays the model's.", "cartilage",
    [["thickness_mm", "Thickness, mm", fix(2)], ["collagen", "Collagen", pct, [0, 1]], ["proteoglycan", "Proteoglycan", pct, [0, 1]], ["cells", "Living cells", pct, [0, 1]], ["load_index", "Load, relative to habitual", fix(2)], ["contact_stress_mpa", "Contact stress, MPa", fix(2)]]],
  bone: ["subchondral bone", "Bone remodels to the load it carries, develops marrow lesions under overload, and grows osteophytes.", "Osteophytes are tan bumps at the joint margin, up to 7 mm at a score of 100%. Marrow lesions are red in 3D and bright on fat-suppressed MRI; their position is illustrative.", "bone",
    [["osteophyte", "Osteophyte score", pct, [0, 1]], ["bone_marrow_lesion", "Marrow lesion", pct, [0, 1]], ["density", "Density, relative", fix(2)]]],
  meniscus: ["meniscus", "Load-sharing function. It is lost to surgery, instability and tears, and does not heal.", "Surgery removes tissue from the inner edge, mostly from the body and back horn. What it took shows as a ghost that fades over four years. Any other loss is drawn as fraying, flattening and a tear that deepens; the tear's place and shape are illustrative. The model does not track the matrix inside the meniscus, so yellowing, lost fiber order, surface splits and calcium are drawn from age and from the cartilage damage beside it.", "meniscus",
    [["function", "Function", pct, [0, 1]], ["integrity", "Tissue left", pct, [0, 1]], ["tears", "Spontaneous tears", fix(0)], ["extrusion_mm", "Extrusion, mm", fix(1)]]],
  acl: ["ACL", "One number, integrity. A graft matures towards a set fraction of normal.", "Drawn torn at zero integrity. A graft is amber and thickens as it matures.", "ligament", [["integrity", "Integrity", pct, [0, 1]]]],
  synovium: ["Synovium and joint fluid", "Cartilage and meniscus fragments activate the synovium, which releases cytokine and fluid.", "The lining reddens and thickens with cytokine, and fluid collects above the patella and at the sides.", "synovium",
    [["activation", "Activation", pct, [0, 1]], ["=joint.inflammation", "Cytokine, of severe synovitis", pct], ["=fluid.effusion", "Effusion, model units", fix(2)]]],
  muscle: ["", "Strength falls with disuse and age, and effusion inhibits activation. The model has one value for the whole group.", "Bellies thin and gain fatty streaks as strength falls. The amount of fat is illustrative.", "muscle", [["strength", "Strength", pct, [0, 1.2]], ["activation", "Activation", pct, [0, 1.2]]]],
  ligaments: ["", "The model does not include this yet.", "Drawn for orientation. It does not change with disease.", null, []],
};
const JOINT = "Whole joint", EACH = "Each compartment";
const METRICS = {
  "cartilage_*.thickness_mm": ["Cartilage thickness, mm", EACH, null, fix(1), 0], "cartilage_*.proteoglycan": ["Proteoglycan", EACH, [0, 1], pct],
  "cartilage_*.collagen": ["Collagen", EACH, [0, 1], pct], "cartilage_*.cells": ["Living cells", EACH, [0, 1], pct],
  "cartilage_*.load_index": ["Load, relative to habitual", EACH, null, fix(2)], "bone_*.osteophyte": ["Osteophyte score", EACH, [0, 1], pct],
  "bone_*.density": ["Bone density, relative", EACH, null, fix(2)], "bone_*.bone_marrow_lesion": ["Bone marrow lesion", EACH, [0, 1], pct],
  "observe.narrowing_*": ["Joint space narrowing", EACH, [0, 1], pct], "observe.kl_*": ["Radiographic grade", EACH, [0, 4], fix(0), undefined, 1],
  "meniscus_*.function": ["Meniscus function", EACH, [0, 1], pct], "meniscus_*.extrusion_mm": ["Meniscus extrusion, mm", EACH, null, fix(1), 0],
  "joint.inflammation": ["Cytokine, % of severe synovitis", JOINT, null, v => `${+(v * 100).toFixed(1)}%`, 0], "fluid.effusion": ["Effusion, model units", JOINT, null, fix(2), 0],
  "quadriceps.strength": ["Quadriceps strength", JOINT, [0, 1.2], pct], "acl.integrity": ["ACL integrity", JOINT, [0, 1], pct],
  "joint.varus_deg": ["Varus alignment, degrees", JOINT, null, fix(1)],
};

let catalog, anatomy, panes = [], scenario, pinned = null, compare = "uninjured";
let runs = { a: null, b: null }, shown = "a", age = 60, metric = "cartilage_*.thickness_mm", picked = { layer: "cartilage_medial", tissue: "cartilage", key: "cartilage_medial" };
let flexion = 30, minis = [];
const ui = { mri: true, cut: false, both: false, labels: true, layers: { ...PRESETS.Joint }, plane: "sagittal", sequence: "iwfs", at: Object.fromEntries(Object.entries(PLANES).map(([k, p]) => [k, p.start])), colour: "natural", exaggerate: 1 };
let scan = null, cursors = [], ticket = 0, search = "";

const clean = config => {
  const out = {};
  for (const [k, v] of Object.entries(config)) {
    if (v == null || (typeof v === "object" && !Object.keys(v).length)) continue;
    out[k] = v;
  }
  return structuredClone(out);
};
const uninjured = config => clean({ ...config, events: [], seed: null });
const store = { get() { try { return JSON.parse(localStorage.getItem("knee-scenario")); } catch { return null; } },
  set(v) { try { localStorage.setItem("knee-scenario", JSON.stringify(v)); } catch { /* private window */ } } };

// --- Running -------------------------------------------------------------------

let timer;
const rerunSoon = () => { clearTimeout(timer); timer = setTimeout(rerun, 90); };

async function rerun() {
  const mine = ++ticket, config = clean(scenario);
  store.set(config);
  const slow = setTimeout(() => say("Running the model"), 250);
  try {
    const [a, b] = await Promise.all([engine.run(config), compare === "none" ? null : engine.run(compare === "pinned" ? pinned : uninjured(config))]);
    if (mine !== ticket) return;
    runs = { a, b };
    if (!b) { shown = "a"; ui.both = false; }
    layout();
    idle();
    refresh();
  } catch (e) {
    if (mine === ticket) say(e.message, true);
  } finally { clearTimeout(slow); }
}

const rowAt = (run, at) => {
  const i = nearest(run.ages, at);
  return Object.fromEntries(Object.entries(run.series).map(([k, v]) => [k, v[i]]));
};
const names = { a: "This knee", get b() { return compare === "pinned" ? "Pinned knee" : "Same person, no events"; } };

function refresh() {
  drawWhich(); drawTicks(); drawCharts(); setAge(age);
  if (!$("panel-tissues").hidden) drawCard();
}

function setAge(value) {
  age = value;
  $("age").value = age;
  $("ageout").textContent = age.toFixed(0);
  if (!runs.a) return;
  const past = runs.a.events.filter(e => e.age <= age + 0.05);
  $("agetag").textContent = past.length ? past.map(e => `${eventLabel(e.label)} at ${+e.age.toFixed(1)}`).join(", ") : "No events yet";
  $("agetag").title = $("agetag").textContent;
  fill();
  for (const move of [...cursors, ...minis]) move(age);
  drawReadings();
  if (!$("panel-tissues").hidden) drawNumbers();
}
// Put the current time point into the knees on screen.
function fill() {
  panes.forEach((pane, i) => {
    const which = ui.both ? "ab"[i] : shown, run = runs[which];
    if (!run || (i && !ui.both)) return;
    pane.name = runs.b ? names[which] : "";
    pane.knee.setState(rowAt(run, age), surgery(run)); pane.knee.draw();
  });
}
// What an operation took away is known from the scenario; the model keeps only function.
function surgery(run) {
  const removed = { medial: 0, lateral: 0 }, cutAt = {}, done = (run.config.events ?? []).filter(e => e.age <= age + 0.05);
  for (const e of done) if (e.type === "meniscectomy") cutAt[e.side ?? "medial"] = e.age, removed[e.side ?? "medial"] = 1 - (1 - removed[e.side ?? "medial"]) * (1 - (e.fraction ?? 1));
  return { graft: run.events.some(e => e.label === "ACL reconstruction" && e.age <= age + 0.05), removed, cutAt, age };
}
const eventLabel = s => capital(s.replace(/^change \{'(\w+)': ([\d.]+)\}$/, (_, k, v) => `${k === "body_mass_kg" ? "Body mass" : "Steps a day"} ${+v}`));

// --- Stage controls ------------------------------------------------------------

function drawWhich() {
  $("which").hidden = !runs.b || ui.both;
  $("bothbtn").disabled = !runs.b;
  $("which").replaceChildren(...["a", "b"].map(k => h("button", { "aria-pressed": shown === k, onclick() { shown = k; drawWhich(); setAge(age); } }, names[k])));
}
function drawTicks() {
  $("ticks").replaceChildren(...runs.a.events.map(e => h("i", { style: `left:${(e.age - 20) / 60 * 100}%`, title: `${eventLabel(e.label)} at ${e.age}` })));
}
function drawKey() {
  const mode = CARTILAGE_COLOURS[ui.colour];
  for (const { key } of panes) {
    key.hidden = !mode.key;
    key.replaceChildren(`Cartilage: ${mode.label.toLowerCase()}`, h("i"), h("span", {}, h("b", {}, "0%"), h("b", {}, "100%")));
  }
}

const on = {
  pick(what, pane, e, fromFilm) {
    if (!what) return;
    picked = what;
    if (what.point && !fromFilm && ui.mri) { // bring the slice to the point clicked in 3D
      const p = PLANES[ui.plane];
      ui.at[ui.plane] = Math.min(p.hi, Math.max(p.lo, what.point.getComponent(p.axis))); slice();
    }
    const first = { cartilage: "cartilage_*.thickness_mm", bone: "bone_*.osteophyte", meniscus: "meniscus_*.function", acl: "acl.integrity", muscle: "quadriceps.strength", synovium: "joint.inflammation" }[what.tissue];
    if (first && first !== metric) { metric = first; $("metric").value = first; drawCharts(); }
    drawLayers(); tab("tissues"); drawCard();
  },
  hover(what, pane, e) {
    $("hover").hidden = !what || !runs.a;
    if ($("hover").hidden) return;
    const row = pane.knee.row, [, , , , readings] = ABOUT[what.tissue], key = what.key;
    const lines = readings.slice(0, 4).map(([k, label, f]) => [label, row[k[0] === "=" ? k.slice(1) : `${key}.${k}`], f]).filter(([, v]) => v != null);
    $("hover").replaceChildren(h("b", {}, tissueName(what)), ...lines.map(([label, v, f]) => h("div", {}, h("span", {}, label), h("span", {}, f(v)))), what.note ? h("small", {}, what.note) : "");
    const box = $("stage").getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top;
    $("hover").style.left = `${Math.max(4, x + 18 + $("hover").offsetWidth > box.width ? x - 18 - $("hover").offsetWidth : x + 18)}px`;
    $("hover").style.top = `${Math.min(y + 14, box.height - $("hover").offsetHeight - 6)}px`;
  },
  moved(pane) { if (!pane.knee || on.busy) return; on.busy = true; if (ui.both) for (const p of panes) if (p !== pane) p.knee.follow(pane.knee); const { camera, controls } = pane.knee; scan?.follow(camera.position.clone().sub(controls.target), camera.up); on.busy = false; },
  sliced(steps) { const p = PLANES[ui.plane]; ui.at[ui.plane] = Math.min(p.hi, Math.max(p.lo, ui.at[ui.plane] + steps * p.step)); slice(); },
};

// Apply the picture settings to every knee on screen.
function slice() {
  for (const { knee } of panes) knee.mri.set({ plane: ui.plane, sequence: ui.sequence, at: { ...ui.at }, cut: ui.cut });
  if ($("slice")) { $("slice").value = ui.at[ui.plane]; $("sliceout").textContent = `${ui.at[ui.plane].toFixed(1)} mm`; }
}
function newPane() {
  const pane = new Pane(anatomy, "", on), { knee } = pane;
  Object.assign(knee.shown, ui.layers); knee.colourBy = ui.colour; knee.exaggerate = ui.exaggerate; knee.flexion = flexion;
  if (panes[0]) knee.follow(panes[0].knee);
  panes.push(pane);
}
function layout() {
  if (ui.both && panes.length < 2) { newPane(); fill(); drawKey(); }
  $("panes").className = `${ui.both ? "both" : ""} ${ui.mri ? "mri" : ""} ${scan ? "yours" : ""} ${scan?.mode === "block" ? "turning" : ""}`;
  $("stage").classList.toggle("big", !!scan?.big);
  panes.forEach((p, i) => { p.labels = ui.labels; p.show(i === 0 || ui.both, ui.mri && (i === 0 || ui.both)); });
  if (ui.both) panes[1].knee.follow(panes[0].knee);
  for (const [id, key] of [["mribtn", "mri"], ["cutbtn", "cut"], ["bothbtn", "both"], ["labelsbtn", "labels"]]) $(id).setAttribute("aria-pressed", ui[key]);
  $("mribar").hidden = !ui.mri && !ui.cut;
  drawWhich(); fill(); slice();
}

function drawLayers() {
  const groups = {}, set = change => { Object.assign(ui.layers, change); for (const { knee } of panes) knee.setShown(change); drawLayers(); };
  for (const [k, l] of Object.entries(LAYERS)) (groups[l.group] ??= []).push([k, l]);
  $("layers").replaceChildren(
    h("div", { className: "quick" }, ...Object.entries(PRESETS).map(([name, change]) => h("button", { "aria-pressed": Object.keys(change).every(k => ui.layers[k] === change[k]), onclick: () => set(change) }, name))),
    ...Object.entries(groups).map(([name, list]) => {
      const any = list.some(([k]) => ui.layers[k] > 0);
      return h("div", { className: "group" },
        h("button", { className: "head", "aria-pressed": any, title: any ? `Hide all: ${name}` : `Show all: ${name}`, onclick: () => set(Object.fromEntries(list.map(([k]) => [k, any ? 0 : 1]))) }, name),
        ...list.map(([k, l]) => h("div", { className: `item${picked.layer === k ? " on" : ""}` },
          h("button", { className: "eye", "aria-pressed": ui.layers[k] > 0, onclick: () => set({ [k]: ui.layers[k] ? 0 : 1 }) }, l.label),
          h("button", { className: "ghost", "aria-pressed": ui.layers[k] === 0.5, title: `See through: ${name}, ${l.label}`, "aria-label": `See through: ${name}, ${l.label}`, onclick: () => set({ [k]: ui.layers[k] === 0.5 ? 1 : 0.5 }) }))));
    }));
}

function drawMriBar() {
  const p = PLANES[ui.plane];
  $("mribar").replaceChildren(
    h("div", { className: "seg", role: "group", "aria-label": "Slice direction" }, ...Object.entries(PLANES).map(([k, q]) => h("button", { "aria-pressed": k === ui.plane, onclick() { ui.plane = k; drawMriBar(); slice(); } }, q.label))),
    h("select", { id: "sequence", "aria-label": "MRI sequence", onchange(e) { ui.sequence = e.target.value; slice(); } }, ...Object.entries(SEQUENCES).map(([k, q]) => h("option", { value: k, selected: k === ui.sequence }, q.label))),
    h("label", { className: "slice" }, "Slice ", h("input", { id: "slice", type: "range", min: p.lo, max: p.hi, step: 0.5, value: ui.at[ui.plane], oninput(e) { ui.at[ui.plane] = +e.target.value; slice(); } }), h("output", { id: "sliceout" }, `${ui.at[ui.plane].toFixed(1)} mm`)));
}

// Files dropped on the page, looking inside folders.
async function dropped({ items }) {
  const out = [], walk = async entry => {
    if (entry.isFile) return out.push(await new Promise((ok, no) => entry.file(ok, no)));
    for (const reader = entry.createReader(); ;) { // hands over about 100 at a time
      const some = await new Promise((ok, no) => reader.readEntries(ok, no));
      if (!some.length) return;
      for (const e of some) await walk(e);
    }
  };
  for (const entry of [...items].map(i => i.webkitGetAsEntry?.()).filter(Boolean)) await walk(entry);
  return out;
}

// The user's own scan, read in the page and never sent anywhere.
async function openScan(files) {
  say(`Reading ${files.length} files`);
  let series, note = "";
  try {
    const outlines = files.filter(f => f.name === "outlines.json");
    series = await dicom.open(files.filter(f => !outlines.includes(f)));
    for (const f of outlines) if (!await tissues.read(f, series).catch(() => null)) note = "outlines.json does not match these images, so it was left out.";
  } catch (e) { return say(e.message, true); }
  if (note) say(note, true); else idle();
  scan?.close();
  scan = new Scan(series, h, {
    onTurn(v) { if (on.busy) return; on.busy = true; for (const { knee } of panes) knee.turn(v.camera.position); on.busy = false; },
    onClose() { scan = null; layout(); },
    onChange() { layout(); if (scan.mode === "block") on.moved(panes[0]); },
  });
  $("panes").append(scan.element); if (scan.can) ui.mri = false; // room for two knees side by side
  layout(); if (scan.can) scan.show("block");
  scan.element.scrollIntoView({ block: "nearest" });
}

function animate(button, tick, words) {
  let frame = 0, last;
  const stop = () => { cancelAnimationFrame(frame); frame = 0; button.textContent = words[0]; };
  button.addEventListener("click", () => {
    if (frame) return stop();
    button.textContent = words[1]; last = performance.now();
    const loop = now => { const go = tick(Math.min(now - last, 100)); last = now; if (go === false) stop(); else frame = requestAnimationFrame(loop); };
    frame = requestAnimationFrame(loop);
  });
  return stop;
}

function wireStage() {
  const whole = { femur: 1, tibia: 1, cartilage_medial: 1, cartilage_lateral: 1, cartilage_patellofemoral: 1, meniscus_medial: 1, meniscus_lateral: 1, patella: 1 };
  for (const [v, label, title] of [["front", "Front"], ["medial", "Medial"], ["lateral", "Lateral"], ["back", "Back"], ["above", "Above"],
    ["tibial", "Tibial surface", "Look down on the tibia and menisci with the femur lifted away"], ["femoral", "Femoral surface", "Look up at the femoral cartilage with the tibia taken away"],
    ["patellofemoral", "Patella and groove", "The femoral groove, with the patella turned over beside it"]]) {
    $("views").append(h("button", { title: title ?? "", onclick() {
      if (title) { Object.assign(ui.layers, whole); for (const { knee } of panes) knee.setShown(whole); drawLayers(); }
      panes[0].knee.view(v);
    } }, label));
  }
  const flip = (id, key, then) => $(id).addEventListener("click", () => { ui[key] = !ui[key]; then?.(); layout(); });
  flip("mribtn", "mri"); flip("cutbtn", "cut"); flip("bothbtn", "both"); flip("labelsbtn", "labels");
  $("layersbtn").addEventListener("click", () => { const off = $("layers").hidden = !$("layers").hidden; $("layersbtn").setAttribute("aria-pressed", !off); });
  if (innerWidth < 760) { $("layers").hidden = true; $("layersbtn").setAttribute("aria-pressed", false); }
  $("stage").append(h("div", { id: "mribar" }));
  $("which").before(h("label", { className: "file", title: "Pick the folder that holds the scan, or drop it on the page. It is shown here only and not uploaded." }, "Open your MRI",
    h("input", { id: "folder", type: "file", multiple: true, webkitdirectory: true, async onchange(e) { const files = [...e.target.files]; e.target.value = ""; if (files.length) await openScan(files); } })));
  addEventListener("dragover", e => e.preventDefault());
  addEventListener("drop", async e => { e.preventDefault(); const files = await dropped(e.dataTransfer); if (files.length) await openScan(files); });
  drawLayers(); drawMriBar();
  const stopAge = animate($("play"), dt => {
    if (age >= 80) return false;
    setAge(Math.min(80, age + dt * 0.006));
  }, ["Play", "Pause"]);
  $("play").addEventListener("click", () => { if (age >= 80) setAge(20); }, true);
  $("age").addEventListener("input", e => { stopAge(); setAge(+e.target.value); });
  const flex = v => { $("flexion").value = v; $("flexout").textContent = `${Math.round(v)}°`; flexion = v; panes.forEach((p, i) => { if (!i || ui.both) p.knee.setFlexion(v); else p.knee.flexion = v; }); };
  let phase = 0;
  const stopBend = animate($("bend"), dt => { phase += dt / 1000 * 1.3; flex(50 - 50 * Math.cos(phase)); }, ["Bend", "Stop"]);
  $("bend").addEventListener("click", () => { phase = Math.acos(1 - $("flexion").value / 50); }, true);
  $("flexion").addEventListener("input", e => { stopBend(); flex(+e.target.value); });
  flex(30);
}

// --- Scenario panel --------------------------------------------------------------

function slider(id, label, unit, lo, hi, step, value, onInput) {
  const out = h("output", {}, `${value}${unit && unit !== "°" ? " " : ""}${unit}`);
  return h("div", { className: "field" }, h("label", { htmlFor: id }, label), out,
    h("input", { id, type: "range", min: lo, max: hi, step, value, oninput(e) {
      out.textContent = `${+e.target.value}${unit && unit !== "°" ? " " : ""}${unit}`; onInput(+e.target.value);
    } }));
}
const load = config => { scenario = { person: {}, events: [], variants: [], overrides: {}, ...structuredClone(config) }; drawScenario(); drawAssume(); rerun(); };

function drawScenario() {
  const person = scenario.person, set = (k, v) => { person[k] = v; rerunSoon(); };
  const match = catalog.presets.findIndex(p => JSON.stringify(clean(p.config)) === JSON.stringify(clean(scenario)));
  const preset = h("select", { id: "preset", onchange(e) { if (e.target.value >= 0) load(catalog.presets[e.target.value].config); } },
    h("option", { value: -1 }, "Your own"), ...catalog.presets.map((p, i) => h("option", { value: i }, p.name)));
  preset.value = match;
  const events = scenario.events.map((event, i) => {
    const kind = EVENTS[event.type], change = (k, v) => { event[k] = v; preset.value = -1; rerunSoon(); };
    const number = (k, label, unit, lo, hi, scale) => h("label", {}, label ? `${label} ` : "",
      h("input", { id: `event-${i}-${k}`, type: "number", min: lo, max: hi, step: k === "age" ? 0.5 : 1, value: +(event[k] * scale).toFixed(2),
        onchange(e) { const v = Math.min(hi, Math.max(lo, +e.target.value || lo)); e.target.value = v; change(k, v / scale); } }), ` ${unit}`);
    return h("div", { className: "event" }, h("b", {}, kind.label),
      h("button", { className: "plain", "aria-label": `Remove ${kind.label}`, onclick() { scenario.events.splice(i, 1); drawScenario(); rerun(); } }, "Remove"),
      h("div", { className: "nums" }, number("age", "At age", "", 20, 79, 1),
        event.side && h("select", { id: `event-${i}-side`, "aria-label": "Side", value: event.side, onchange: e => change("side", e.target.value) },
          ...["medial", "lateral"].map(s => h("option", { value: s, selected: s === event.side }, s))),
        ...Object.entries(kind.fields ?? {}).map(([k, f]) => number(k, ...f))));
  });
  const add = h("select", { id: "add-event", onchange(e) {
    scenario.events.push({ type: e.target.value, age: Math.min(79, Math.round(age)), ...EVENTS[e.target.value].extra });
    drawScenario(); rerun();
  } }, h("option", { value: "" }, "Add an event"), ...Object.entries(EVENTS).map(([k, v]) => h("option", { value: k }, v.label)));

  $("panel-knee").replaceChildren(...[
    h("h2", {}, h("label", { htmlFor: "preset" }, "Start from")), preset,
    h("h2", {}, "Injuries, surgery and changes"), ...events, h("div", { style: "margin-top:8px" }, add),
    h("h2", {}, "Person"),
    h("div", { className: "field" }, h("label", { htmlFor: "sex" }, "Sex"), h("select", { id: "sex", onchange: e => set("sex", e.target.value) },
      ...["female", "male"].map(s => h("option", { value: s, selected: s === (person.sex ?? "female") }, capital(s))))),
    ...Object.entries(PERSON).map(([k, [label, unit, lo, hi, step, normal]]) => slider(`person-${k}`, label, unit, lo, hi, step, person[k] ?? normal, v => { preset.value = -1; set(k, v); })),
    h("label", { className: "check" }, h("input", { id: "tears", type: "checkbox", checked: scenario.seed != null, onchange(e) { scenario.seed = e.target.checked ? 1 : null; drawScenario(); rerun(); } }),
      h("span", {}, "Random meniscal tears", h("small", {}, "Tears that happen without an injury, more often with age and load."))),
    scenario.seed != null && h("button", { onclick() { scenario.seed += 1; rerun(); } }, "Draw different tears"),
    h("h2", {}, h("label", { htmlFor: "compare" }, "Compare with")),
    h("select", { id: "compare", onchange(e) { compare = e.target.value; rerun(); } },
      ...[["uninjured", "Same person, no events"], pinned && ["pinned", "Pinned knee"], ["none", "Nothing"]].filter(Boolean).map(([v, t]) => h("option", { value: v, selected: v === compare }, t))),
    h("div", { className: "two", style: "margin-top:8px" },
      h("button", { id: "pin", onclick() { pinned = clean(scenario); compare = "pinned"; drawScenario(); rerun(); } }, "Pin this knee"),
      h("button", { id: "copy", async onclick(e) {
        const code = `import json\nfrom knee_as_software.export import run\n\nresult = run(json.loads('''${JSON.stringify(clean(scenario), null, 2)}'''))\n`;
        try { await navigator.clipboard.writeText(code); e.target.textContent = "Copied"; } catch { e.target.textContent = "Copy was blocked"; }
        setTimeout(() => { e.target.textContent = "Copy as Python"; }, 1800);
      } }, "Copy as Python")),
  ].filter(Boolean));
  lock("panel-knee", "#preset, #compare, #pin, #copy");
}
// A preview has no model to run, so controls that need one are switched off.
function lock(panel, except) {
  if (catalog.live) return;
  for (const e of $(panel).querySelectorAll("input, select, button")) e.disabled = !(except && e.matches(except));
}

// --- Tissues panel ----------------------------------------------------------------

function tissueName({ tissue, key, name, layer }) {
  if (name) return name;
  const title = ABOUT[tissue][0], part = key.includes("_") ? key.split("_")[1] : "";
  if (tissue === "muscle") return capital(key);
  if (tissue === "ligaments") return LAYERS[layer].label;
  return capital(part ? `${part} ${title}` : title);
}
const readingId = k => k[0] === "=" ? k.slice(1) : `${picked.key}.${k}`;
function drawCard() {
  const [, what, drawn, group, readings] = ABOUT[picked.tissue], have = ["a", "b"].filter(k => runs[k]);
  const solo = () => { const l = LAYERS[picked.layer]; const change = Object.fromEntries(Object.keys(LAYERS).map(k => [k, k === picked.layer ? 1 : LAYERS[k].group === "Bone" && l.group !== "Bone" ? 0.5 : 0])); Object.assign(ui.layers, change); panes.forEach(p => p.knee.setShown(change)); drawLayers(); };
  const usable = readings.filter(([k]) => readingId(k) in runs.a.series);
  const cite = picked.source && h("p", { className: "note" }, `${picked.note} `, h("a", { href: `https://doi.org/${picked.source[1]}`, target: "_blank", rel: "noopener" }, picked.source[0]));
  const figures = usable.map(() => h("figure"));
  $("card").replaceChildren(...[h("h2", {}, tissueName(picked)),
    h("div", { className: "actions" }, h("button", { onclick: solo }, "Show only this"), h("button", { onclick() { const c = { [picked.layer]: 0 }; Object.assign(ui.layers, c); panes.forEach(p => p.knee.setShown(c)); drawLayers(); } }, "Hide it")),
    usable.length ? h("div", { id: "numbers" }) : null, ...figures, cite || (picked.note ? h("p", { className: "note" }, picked.note) : null),
    h("p", { className: "note" }, what), h("p", { className: "note" }, drawn),
    group && h("button", { className: "plain", onclick() { search = `${group}.`; drawAssume(); tab("assume"); } }, "Show its parameters and references")].filter(Boolean));
  minis = usable.map(([k, label, format, range], i) => {
    const id = readingId(k), values = have.flatMap(w => runs[w].series[id]), hi = Math.max(...values, 0.01), band = id.endsWith("thickness_mm") ? oaiBand(picked.key.split("_")[1]) : null;
    return chart(figures[i], { title: label, height: 104, format, events: runs.a.events, onAge: setAge, band, range: range ?? [0, Math.max(hi, band?.hi ?? 0)],
      lines: have.map(w => ({ name: names[w], colour: w === "a" ? "var(--accent)" : "var(--other)", dash: w === "b" ? "5 4" : null, ages: runs[w].ages, values: runs[w].series[id] })) });
  });
  minis.forEach(move => move(age));
  drawNumbers();
}
// The part of the card that changes with age.
function drawNumbers() {
  if (!$("numbers")) return;
  const a = rowAt(runs.a, age), b = runs.b && rowAt(runs.b, age), readings = ABOUT[picked.tissue][4].filter(([k]) => readingId(k) in runs.a.series);
  $("numbers").replaceChildren(h("table", {}, h("thead", {}, h("tr", {}, h("th", {}, `Age ${age.toFixed(0)}`), h("th", {}, "This knee"), b && h("th", {}, compare === "pinned" ? "Pinned" : "No events"))),
    h("tbody", {}, ...readings.map(([k, label, f]) => h("tr", {}, h("th", { scope: "row" }, label), h("td", {}, f(a[readingId(k)])), b && h("td", { className: "o" }, f(b[readingId(k)])))))), ...oaiNote(a));
}

// --- Comparison with OAI's MRI measurements -----------------------------------------

function oaiBand(side) {
  const o = catalog.oai.thickness[side]?.[runs.a.config.person?.sex ?? "female"];
  return o && { from: 45, to: 79, lo: o.mean - 2 * o.sd, hi: o.mean + 2 * o.sd, name: "OAI, knees at grade 0 or 1, mean and 2 SD either side" };
}
function oaiNote(row) {
  const side = picked.key.split("_")[1], sex = runs.a.config.person?.sex ?? "female", o = picked.tissue === "cartilage" && catalog.oai.thickness[side]?.[sex];
  if (!o) return [];
  const now = row[`${picked.key}.thickness_mm`], z = (now - o.mean) / o.sd, grade = Math.round(row[`observe.kl_${side}`]), change = catalog.oai.change[side][grade];
  const { ages, series } = runs.a, i = nearest(ages, Math.max(20, age - 1)), year = ages[nearest(ages, age)] - ages[i], yearly = year > 0.5 ? (now - series[`${picked.key}.thickness_mm`][i]) / year : null;
  const signed = v => `${v < 0 ? "−" : "+"}${Math.abs(v).toFixed(2)}`;
  return [h("div", { className: "oai" }, h("b", {}, "Against OAI knee MRI"),
    h("p", {}, `${now.toFixed(2)} mm is ${Math.abs(z).toFixed(1)} SD ${z < 0 ? "below" : "above"} the mean for ${sex === "male" ? "men" : "women"} at grade 0 or 1 (${o.mean.toFixed(2)} ± ${o.sd.toFixed(2)} mm, n=${o.n}, ages 45 to 79).`),
    yearly != null && change ? h("p", {}, `Change over the past year: ${signed(yearly)} mm. OAI knees at grade ${grade}: ${signed(change.mean)} ± ${change.sd.toFixed(2)} mm, n=${change.n}.`) : null,
    h("p", { className: "note" }, "The model's starting thickness was set from these same OAI means, so agreement at the start is built in."))];
}
function drawTissues() {
  $("panel-tissues").replaceChildren(h("div", { id: "card" }),
    h("h2", {}, h("label", { htmlFor: "colour" }, "Color cartilage by")),
    h("select", { id: "colour", onchange(e) { ui.colour = e.target.value; panes.forEach(p => p.knee.setColourBy(ui.colour)); drawKey(); } }, ...Object.entries(CARTILAGE_COLOURS).map(([k, m]) => h("option", { value: k, selected: k === ui.colour }, m.label))),
    h("div", { style: "margin-top:12px" }, slider("exaggerate", "Exaggerate cartilage thickness", "times", 1, 3, 0.5, ui.exaggerate, v => { ui.exaggerate = v; panes.forEach(p => { p.knee.exaggerate = v; }); setAge(age); })));
  if (runs.a) drawCard();
}

// --- Assumptions panel --------------------------------------------------------------

const GROUPS = { collagen_quality: "Pseudo-genes", inflammatory_gain: "Pseudo-genes", mechanics: "Joint mechanics", cartilage: "Cartilage", bone: "Subchondral bone", meniscus: "Menisci",
  ligament: "ACL", synovium: "Synovium", fluid: "Joint fluid", muscle: "Muscle", anatomy: "Anatomy" };
const tunable = () => Object.entries(catalog.parameters).filter(([k, p]) => p.low < p.high && !/^(population|observe)\./.test(k));
const show = v => String(+(+v).toPrecision(3));

function parameter([name, p]) {
  const value = scenario.overrides[name] ?? p.default, source = catalog.references[p.source];
  const lo = Math.min(p.low, p.default), hi = Math.max(p.high, p.default);
  const out = h("output", {}, show(value)), box = h("div", { className: "param" }), id = `p-${name.replace(".", "-")}`;
  const input = h("input", { id, type: "range", min: lo, max: hi, step: (hi - lo) / 200, value, oninput(e) { scenario.overrides[name] = +e.target.value; mark(); rerunSoon(); } });
  const reset = h("button", { className: "plain", onclick() { delete scenario.overrides[name]; input.value = p.default; mark(); rerun(); } }, "Reset");
  function mark() {
    const changed = name in scenario.overrides;
    box.classList.toggle("changed", changed); reset.hidden = !changed; out.textContent = show(scenario.overrides[name] ?? p.default); countChanged();
  }
  const evidence = source ? `${capital(p.basis ?? "literature")}, ${p.confidence} confidence` : "Guess, no source";
  const targets = p.acts_on ? `Acts on ${p.acts_on.map(t => words(t.target).replace(".", " ")).join(" and ")}. ` : "";
  const about = [targets, p.note ? `${p.note} ` : "", `Default ${show(p.default)}. Range ${show(p.low)} to ${show(p.high)} ${p.units}. `].join("");
  box.append(h("div", { className: "top" }, h("label", { htmlFor: id }, capital(words(name.split(".").pop()))), out), input,
    h("div", { className: "foot" }, h("details", {}, h("summary", {}, evidence), about,
      source && (source.url ? h("a", { href: source.url, target: "_blank", rel: "noopener" }, `${source.title}${source.year ? ` (${source.year})` : ""}`) : source.title),
      source && !source.verified ? " Reference not yet verified." : ""), reset));
  mark();
  return box;
}
function countChanged() {
  const n = Object.keys(scenario.overrides).length;
  if ($("resetall")) { $("resetall").hidden = !n; $("resetall").textContent = `Reset ${n} changed`; }
}
function drawList() {
  const q = search.trim().toLowerCase(), groups = {};
  for (const entry of tunable()) {
    const [name, p] = entry, text = `${name} ${words(name)} ${p.note ?? ""}`.toLowerCase();
    if (q.endsWith(".") ? !name.startsWith(q) : q && !text.includes(q)) continue;
    (groups[GROUPS[name.split(".")[0]] ?? "Other"] ??= []).push(entry);
  }
  const parts = Object.entries(groups);
  $("params").replaceChildren(...parts.map(([title, list]) => h("details", { className: "group", open: !!q || title === "Pseudo-genes" },
    h("summary", {}, `${title} `, h("span", {}, list.length)), ...list.map(parameter))), ...(parts.length ? [] : [h("p", {}, "No parameter matches.")]));
  lock("params", "");
}
function drawAssume() {
  const variants = new Set(scenario.variants);
  $("panel-assume").replaceChildren(h("h2", {}, "Contested assumptions"),
    ...Object.entries(catalog.variants).map(([k, v]) => h("label", { className: "check" },
      h("input", { id: `v-${k}`, type: "checkbox", checked: variants.has(k), onchange(e) {
        // Levels of the same assumption replace each other.
        const family = k.startsWith("injury_inflammation") ? "injury_inflammation" : k;
        scenario.variants = scenario.variants.filter(x => !x.startsWith(family));
        if (e.target.checked) scenario.variants.push(k);
        drawAssume(); rerun();
      } }), h("span", {}, capital(words(k)), h("small", {}, v.description)))),
    h("h2", {}, h("label", { htmlFor: "search" }, "Parameters")),
    h("input", { id: "search", type: "search", placeholder: "Search, such as collagen", value: search, style: "width:100%", oninput(e) { search = e.target.value; drawList(); } }),
    h("button", { id: "resetall", className: "plain", hidden: true, onclick() { scenario.overrides = {}; drawAssume(); rerun(); } }),
    h("div", { id: "params", style: "margin-top:8px" }));
  drawList(); countChanged();
  lock("panel-assume", "#search");
}

function tab(name) {
  for (const t of ["knee", "tissues", "assume"]) {
    $(`tab-${t}`).setAttribute("aria-selected", t === name);
    $(`panel-${t}`).hidden = t !== name;
  }
  if (name === "tissues" && runs.a) drawCard();
}

// --- Readings and charts ----------------------------------------------------------------

function drawReadings() {
  const a = rowAt(runs.a, age), b = runs.b && rowAt(runs.b, age);
  const cell = (key, f) => h("td", {}, f(a[key]), b ? h("small", {}, f(b[key])) : null);
  $("readings").replaceChildren(h("table", {},
    h("caption", { className: "note", style: "text-align:left;padding-bottom:4px" }, b ? `At age ${age.toFixed(0)}. Small figures: ${names.b.toLowerCase()}.` : `At age ${age.toFixed(0)}.`),
    h("thead", {}, h("tr", {}, ...["Compartment", "Cartilage, mm", "Joint space lost", "Osteophytes", "Grade (0–4)"].map(t => h("th", { scope: "col" }, t)))),
    h("tbody", {}, ...COMPARTMENTS.map(c => h("tr", {}, h("th", { scope: "row" }, capital(c)), cell(`cartilage_${c}.thickness_mm`, fix(2)),
      cell(`observe.narrowing_${c}`, pct), cell(`bone_${c}.osteophyte`, pct), cell(`observe.kl_${c}`, fix(0)))))));
}

function drawCharts() {
  const [title, group, range, format, floor, step] = METRICS[metric];
  const colours = { a: "var(--accent)", b: "var(--other)" }, have = ["a", "b"].filter(k => runs[k]);
  $("legend").replaceChildren(...have.map(k => h("span", {}, h("i", { style: `border-color:${colours[k]};border-top-style:${k === "a" ? "solid" : "dashed"}` }), names[k])),
    metric.endsWith("thickness_mm") ? h("span", {}, h("i", { className: "band" }), "OAI knees at grade 0 or 1, mean ± 2 SD") : "",
    runs.a.events.length ? h("span", {}, h("i", { style: "border-color:var(--bad);border-top-style:dotted" }), "Event") : "");
  const keys = group === EACH ? COMPARTMENTS.map(c => [capital(c), metric.replace("*", c)]).filter(([, k]) => k in runs.a.series) : [[title, metric]];
  $("charts").className = keys.length === 1 ? "one" : "";
  const values = have.flatMap(k => keys.flatMap(([, key]) => runs[k].series[key]));
  let shared = range;
  if (!shared) {
    let lo = floor ?? Math.min(...values), hi = Math.max(...values);
    if (hi - lo < 0.02 * Math.abs(hi) + 1e-6) { const pad = 0.05 * Math.abs(hi) + 0.05; lo = floor ?? lo - pad; hi += pad; }
    shared = [lo, hi];
  }
  const figures = keys.map(() => h("figure"));
  $("charts").replaceChildren(...figures);
  cursors = keys.map(([name, key], i) => chart(figures[i], {
    title: name, range: shared, format, step, events: runs.a.events, onAge: setAge, band: metric.endsWith("thickness_mm") ? oaiBand(name.toLowerCase()) : null,
    lines: have.map(k => ({ name: names[k], colour: colours[k], dash: k === "b" ? "5 4" : null, ages: runs[k].ages, values: runs[k].series[key] })),
  }));
  cursors.forEach(move => move(age));
}

// --- Start -----------------------------------------------------------------------------

async function main() {
  const json = f => fetch(f).then(r => { if (!r.ok) throw new Error(`${f} did not load`); return r.json(); });
  const [data, precomputed, shapes] = await Promise.all([json("./catalog.json"), json("./runs.json"), loadAnatomy()]);
  catalog = data; anatomy = shapes;
  const all = tunable(), guesses = all.filter(([, p]) => !p.source).length;
  $("caveat").textContent = `An uncalibrated research sketch, not a clinical tool. ${guesses} of its ${all.length} adjustable parameters are guesses.`;
  newPane();
  wireStage(); drawTissues();
  for (const t of ["knee", "tissues", "assume"]) $(`tab-${t}`).addEventListener("click", () => tab(t));
  const groups = {};
  for (const [k, [title, group]] of Object.entries(METRICS)) if (group === JOINT || COMPARTMENTS.some(c => k.replace("*", c) in precomputed[0].series)) (groups[group] ??= h("optgroup", { label: group })).append(h("option", { value: k }, title));
  $("metric").append(...Object.values(groups));
  $("metric").addEventListener("change", e => { metric = e.target.value; drawCharts(); });
  let width = 0;
  new ResizeObserver(() => { const w = $("charts").clientWidth; if (w !== width && runs.a) { width = w; drawCharts(); } }).observe($("charts"));

  engine.start(precomputed, catalog.live, () => { if (runs.a || engine.state === "failed") idle(); });
  const saved = store.get();
  load(catalog.presets[0].config);  // precomputed, so the page is never empty
  if (saved && catalog.live && Object.keys(saved).length) load(saved);
}
main().catch(e => { console.error(e); say(`The page could not start: ${e.message}`, true); });
