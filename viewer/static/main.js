// The page: scenario, tissue and assumption panels, timeline, readings and charts.
// It holds no knee rules of its own; every number comes from a model run.
import { CARTILAGE_COLOURS, Knee, TISSUES, loadAnatomy } from "./knee3d.js";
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
  cartilage: ["cartilage", "Proteoglycan is replaced continuously. Collagen is lost for good, and thickness erodes once collagen is damaged.", "Thickness is to scale, split evenly between the two surfaces. The model has one value per compartment, so there are no focal defects.", "cartilage",
    [["thickness_mm", "Thickness, mm", fix(2)], ["proteoglycan", "Proteoglycan", pct], ["collagen", "Collagen", pct], ["cells", "Living cells", pct], ["load_index", "Load, relative to habitual", fix(2)]]],
  bone: ["subchondral bone", "Bone remodels to the load it carries, develops marrow lesions under overload, and grows osteophytes.", "Osteophytes are tan bumps at the joint margin, up to 7 mm at a score of 100%. Marrow lesions tint nearby bone red.", "bone",
    [["osteophyte", "Osteophyte score", pct], ["density", "Density, relative", fix(2)], ["bone_marrow_lesion", "Marrow lesion", pct]]],
  meniscus: ["meniscus", "One number, load-sharing function. It is lost to surgery, instability and tears, and does not heal.", "Lost function is drawn as tissue missing from the inner edge.", "meniscus",
    [["function", "Function", pct], ["tears", "Spontaneous tears", fix(0)]]],
  acl: ["ACL", "One number, integrity. A graft matures towards a set fraction of normal.", "Drawn torn at zero integrity. A graft is amber and thickens as it matures.", "ligament", [["integrity", "Integrity", pct]]],
  synovium: ["Synovium and joint fluid", "Cartilage and meniscus fragments activate the synovium, which releases cytokine and fluid.", "The envelope reddens with cytokine and swells with effusion.", "synovium",
    [["activation", "Activation", pct], ["=joint.inflammation", "Cytokine, of severe synovitis", pct], ["=fluid.effusion", "Effusion, model units", fix(2)]]],
  muscle: ["", "Strength falls with disuse and age, and effusion inhibits activation.", "Muscle thickness follows strength.", "muscle", [["strength", "Strength", pct], ["activation", "Activation", pct]]],
  ligaments: ["PCL, MCL, LCL and patellar tendon", "The model does not include these yet.", "Drawn for orientation only. They never change.", null, []],
};
const JOINT = "Whole joint", EACH = "Each compartment";
const METRICS = {
  "cartilage_*.thickness_mm": ["Cartilage thickness, mm", EACH, null, fix(1), 0], "cartilage_*.proteoglycan": ["Proteoglycan", EACH, [0, 1], pct],
  "cartilage_*.collagen": ["Collagen", EACH, [0, 1], pct], "cartilage_*.cells": ["Living cells", EACH, [0, 1], pct],
  "cartilage_*.load_index": ["Load, relative to habitual", EACH, null, fix(2)], "bone_*.osteophyte": ["Osteophyte score", EACH, [0, 1], pct],
  "bone_*.density": ["Bone density, relative", EACH, null, fix(2)], "bone_*.bone_marrow_lesion": ["Bone marrow lesion", EACH, [0, 1], pct],
  "observe.narrowing_*": ["Joint space narrowing", EACH, [0, 1], pct], "observe.kl_*": ["Radiographic grade", EACH, [0, 4], fix(0), undefined, 1],
  "meniscus_*.function": ["Meniscus function", EACH, [0, 1], pct],
  "joint.inflammation": ["Cytokine, % of severe synovitis", JOINT, null, v => `${+(v * 100).toFixed(1)}%`, 0], "fluid.effusion": ["Effusion, model units", JOINT, null, fix(2), 0],
  "quadriceps.strength": ["Quadriceps strength", JOINT, [0, 1.2], pct], "acl.integrity": ["ACL integrity", JOINT, [0, 1], pct],
  "joint.varus_deg": ["Varus alignment, degrees", JOINT, null, fix(1)],
};

let catalog, knee, scenario, pinned = null, compare = "uninjured";
let runs = { a: null, b: null }, shown = "a", age = 60, metric = "cartilage_*.thickness_mm", picked = { tissue: "cartilage", key: "cartilage_medial" };
let cursors = [], ticket = 0, search = "";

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
    if (!b) shown = "a";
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
}

function setAge(value) {
  age = value;
  $("age").value = age;
  $("ageout").textContent = age.toFixed(0);
  if (!runs.a) return;
  const run = runs[shown] ?? runs.a, row = rowAt(run, age);
  const past = run.events.filter(e => e.age <= age + 0.05);
  knee.setState(row, past.some(e => e.label === "ACL reconstruction"));
  knee.draw();
  $("agetag").replaceChildren(`Age ${age.toFixed(0)}`, h("small", {}, past.length ? past.map(e => `${eventLabel(e.label)} at ${+e.age.toFixed(1)}`).join(", ") : "No events yet"));
  cursors.forEach(move => move(age));
  drawReadings();
  if (!$("panel-tissues").hidden) drawCard();
}
const eventLabel = s => capital(s.replace(/^change \{'(\w+)': ([\d.]+)\}$/, (_, k, v) => `${k === "body_mass_kg" ? "Body mass" : "Steps a day"} ${+v}`));

// --- Stage controls ------------------------------------------------------------

function drawWhich() {
  $("which").hidden = !runs.b;
  $("which").replaceChildren(...["a", "b"].map(k => h("button", { "aria-pressed": shown === k, onclick() { shown = k; drawWhich(); setAge(age); } }, names[k])));
}
function drawTicks() {
  $("ticks").replaceChildren(...runs.a.events.map(e => h("i", { style: `left:${(e.age - 20) / 60 * 100}%`, title: `${eventLabel(e.label)} at ${e.age}` })));
}
function drawKey() {
  const mode = CARTILAGE_COLOURS[knee.colourBy];
  $("key").hidden = !mode.key;
  $("key").replaceChildren(`Cartilage: ${mode.label.toLowerCase()}`, h("i"), h("span", {}, h("b", {}, "0%"), h("b", {}, "100%")));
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
  $("views").append(...["front", "medial", "lateral", "back"].map(v => h("button", { onclick: () => knee.view(v) }, capital(v))));
  $("side").textContent = "Right knee. Drag to turn, click a tissue.";
  const stopAge = animate($("play"), dt => {
    if (age >= 80) return false;
    setAge(Math.min(80, age + dt * 0.006));
  }, ["Play", "Pause"]);
  $("play").addEventListener("click", () => { if (age >= 80) setAge(20); }, true);
  $("age").addEventListener("input", e => { stopAge(); setAge(+e.target.value); });
  const flex = v => { $("flexion").value = v; $("flexout").textContent = `${Math.round(v)}°`; knee.setFlexion(v); };
  let phase = 0;
  const stopBend = animate($("bend"), dt => { phase += dt / 1000 * 1.3; flex(50 - 50 * Math.cos(phase)); }, ["Bend", "Stop"]);
  $("bend").addEventListener("click", () => { phase = Math.acos(1 - $("flexion").value / 50); }, true);
  $("flexion").addEventListener("input", e => { stopBend(); flex(+e.target.value); });
  flex(20);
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

function tissueName({ tissue, key }) {
  const title = ABOUT[tissue][0], part = key.includes("_") ? key.split("_")[1] : "";
  if (tissue === "muscle") return capital(key);
  return capital(part ? `${part} ${title}` : title);
}
function drawCard() {
  const [, what, drawn, group, readings] = ABOUT[picked.tissue];
  const key = picked.tissue === "muscle" && picked.key === "muscle" ? "quadriceps" : picked.key;
  const a = rowAt(runs.a, age), b = runs.b && rowAt(runs.b, age);
  const id = k => k[0] === "=" ? k.slice(1) : `${key}.${k}`;
  $("card").replaceChildren(h("h2", {}, tissueName({ ...picked, key })), h("p", { className: "note" }, what),
    h("dl", {}, ...readings.flatMap(([k, label, f]) => [h("dt", {}, label), h("dd", {}, f(a[id(k)])), h("dd", { className: "o", title: names.b }, b ? f(b[id(k)]) : "")])),
    readings.length && b ? h("p", { className: "note" }, `Age ${age.toFixed(0)}. Right column: ${names.b.toLowerCase()}.`) : null,
    h("p", { className: "note" }, drawn),
    group && h("button", { className: "plain", onclick() { search = `${group}.`; drawAssume(); tab("assume"); } }, "Show its parameters and references"));
}
function drawTissues() {
  $("panel-tissues").replaceChildren(h("div", { id: "card", className: "card" }), h("h2", {}, "Show"),
    ...Object.entries(TISSUES).map(([k, t]) => {
      const seg = h("div", { className: "seg", role: "group", "aria-label": t.label });
      const paint = () => seg.replaceChildren(...[["Solid", 1], ["Ghost", 0.5], ["Hide", 0]].map(([label, v]) =>
        h("button", { "aria-pressed": knee.shown[k] === v, onclick() { knee.setShown(k, v); paint(); } }, label)));
      paint();
      return h("div", { className: "layer" }, h("span", {}, t.label), seg);
    }),
    h("h2", {}, h("label", { htmlFor: "colour" }, "Colour cartilage by")),
    h("select", { id: "colour", onchange(e) { knee.setColourBy(e.target.value); drawKey(); } }, ...Object.entries(CARTILAGE_COLOURS).map(([k, m]) => h("option", { value: k, selected: k === knee.colourBy }, m.label))),
    h("h2", {}, "Thickness"),
    slider("exaggerate", "Exaggerate cartilage", "times", 1, 3, 0.5, knee.exaggerate, v => { knee.exaggerate = v; setAge(age); }));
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
    title: name, range: shared, format, step, events: runs.a.events, onAge: setAge,
    lines: have.map(k => ({ name: names[k], colour: colours[k], dash: k === "b" ? "5 4" : null, ages: runs[k].ages, values: runs[k].series[key] })),
  }));
  cursors.forEach(move => move(age));
}

// --- Start -----------------------------------------------------------------------------

async function main() {
  const json = f => fetch(f).then(r => { if (!r.ok) throw new Error(`${f} did not load`); return r.json(); });
  const [data, precomputed, anatomy] = await Promise.all([json("./catalog.json"), json("./runs.json"), loadAnatomy()]);
  catalog = data;
  const all = tunable(), guesses = all.filter(([, p]) => !p.source).length;
  $("caveat").textContent = `An uncalibrated research sketch, not a clinical tool. ${guesses} of its ${all.length} adjustable parameters are guesses.`;
  const hover = (what, e) => {
    $("hover").hidden = !what;
    if (!what) return;
    $("hover").textContent = tissueName(what);
    const box = $("stage").getBoundingClientRect(), x = e.clientX - box.left;
    $("hover").style.left = `${Math.min(x + 14, box.width - $("hover").offsetWidth - 6)}px`;
    $("hover").style.top = `${e.clientY - box.top + 14}px`;
  };
  knee = new Knee($("scene"), anatomy, what => { if (what) { picked = what; tab("tissues"); drawCard(); } }, hover);
  wireStage(); drawTissues();
  for (const t of ["knee", "tissues", "assume"]) $(`tab-${t}`).addEventListener("click", () => tab(t));
  const groups = {};
  for (const [k, [title, group]] of Object.entries(METRICS)) (groups[group] ??= h("optgroup", { label: group })).append(h("option", { value: k }, title));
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
