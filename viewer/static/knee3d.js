// The 3D knee. Shapes come from anatomy.json (viewer/anatomy.py, viewer/soft_tissue.py);
// everything that changes with disease is driven by the numbers in one row of a model run.
// Units: mm. Axes: +x medial, +y up, +z front (a right knee).
import * as THREE from "three";
import { OrbitControls } from "./vendor/OrbitControls.js";
import { boneMaterial, cartilageMaterial, cordMaterial, meniscusMaterial, noiseVolume, remaining, synoviumMaterial } from "./shaders.js";
import { Mri } from "./mri.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const RAD = Math.PI / 180;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const COMPARTMENTS = ["medial", "lateral", "patellofemoral"];
const OSTEOPHYTE_MM = 7;
const C = hex => new THREE.Color(hex);
const INK = { bone: C("#e6d8b8"), sclerosis: C("#fffdf4"), lesion: C("#b3261e"), osteophyte: C("#c98f4e"), low: C("#f3e3a0"), high: C("#14507a") };

// Everything that can be shown or hidden. `tissue` and `key` lead to the model's numbers.
export const LAYERS = {
  femur: { label: "Femur", group: "Bone", tissue: "bone" },
  tibia: { label: "Tibia", group: "Bone", tissue: "bone" },
  fibula: { label: "Fibula", group: "Bone", tissue: "bone" },
  patella: { label: "Patella", group: "Bone", tissue: "bone", key: "bone_patellofemoral" },
  cartilage_medial: { label: "Medial", group: "Cartilage", tissue: "cartilage", key: "cartilage_medial" },
  cartilage_lateral: { label: "Lateral", group: "Cartilage", tissue: "cartilage", key: "cartilage_lateral" },
  cartilage_patellofemoral: { label: "Patellofemoral", group: "Cartilage", tissue: "cartilage", key: "cartilage_patellofemoral" },
  meniscus_medial: { label: "Medial", group: "Menisci", tissue: "meniscus", key: "meniscus_medial" },
  meniscus_lateral: { label: "Lateral", group: "Menisci", tissue: "meniscus", key: "meniscus_lateral" },
  acl: { label: "ACL", group: "Ligaments and tendons", tissue: "acl", key: "acl" },
  pcl: { label: "PCL", group: "Ligaments and tendons", tissue: "ligaments" },
  mcl: { label: "MCL and medial side", group: "Ligaments and tendons", tissue: "ligaments" },
  lcl: { label: "LCL and lateral side", group: "Ligaments and tendons", tissue: "ligaments" },
  tendon: { label: "Patellar and quadriceps tendons", group: "Ligaments and tendons", tissue: "ligaments" },
  quadriceps: { label: "Quadriceps", group: "Muscles", tissue: "muscle", key: "quadriceps" },
  hamstrings: { label: "Hamstrings", group: "Muscles", tissue: "muscle", key: "hamstrings" },
  calf: { label: "Calf and popliteus", group: "Muscles", tissue: "muscle", key: "gastrocnemius" },
  pes: { label: "Sartorius, gracilis, IT band", group: "Muscles", tissue: "ligaments" },
  synovium: { label: "Synovium and fluid", group: "Lining and skin", tissue: "synovium", key: "synovium" },
  skin: { label: "Skin", group: "Lining and skin", tissue: "ligaments" },
};
const EVERTED = new THREE.Matrix4().makeTranslation(-66, 2, 26).multiply(new THREE.Matrix4().makeRotationY(Math.PI - 0.12));
// Share of the meniscus's width removed at each place along it, for a total share removed.
// Most comes from the body and back horn, less from the front, and it tapers to the roots.
function resection(total, arcs) {
  const s = Array.from({ length: arcs }, (_, i) => i / (arcs - 1)), ease = x => { const t = clamp(x); return t * t * (3 - 2 * t); };
  const shape = s.map(v => ease(v / 0.16) * ease((1 - v) / 0.12) * (0.45 + 0.55 * ease((v - 0.15) / 0.4)));
  const most = Math.min(0.97, Math.max(0.72, total * 1.25)); // a rim is left where it can be
  const at = k => shape.map(v => most * Math.tanh(k * v)), mean = l => l.reduce((a, b) => a + b, 0) / arcs;
  let lo = 0, hi = 40;
  for (let i = 0; i < 24; i++) { const k = (lo + hi) / 2; if (mean(at(k)) < total) lo = k; else hi = k; }
  return at(lo);
}
const all = v => Object.fromEntries(Object.keys(LAYERS).map(k => [k, v]));
const only = (...groups) => Object.fromEntries(Object.entries(LAYERS).map(([k, l]) => [k, groups.includes(l.group) || groups.includes(k) ? 1 : 0]));
// Opened from the front: a see-through patella, without its tendons and the medial straps, which hide the joint surfaces.
const JOINT = { ...only("Bone", "Cartilage", "Menisci", "acl", "pcl", "lcl"), patella: 0.5 };
export const PRESETS = {
  Joint: JOINT,
  Cartilage: { ...only("Cartilage"), femur: 0.5, tibia: 0.5 },
  Menisci: { ...only("Menisci", "tibia", "fibula", "acl", "pcl"), cartilage_medial: 0, cartilage_lateral: 0 },
  Ligaments: only("Bone", "Ligaments and tendons", "Menisci"),
  Muscles: { ...all(1), synovium: 0, skin: 0 },
  Lining: { ...only("Bone", "Cartilage", "Menisci", "Ligaments and tendons"), synovium: 1 },
};
export const CARTILAGE_COLOURS = {
  natural: { label: "Natural" },
  proteoglycan: { label: "Proteoglycan content", key: "proteoglycan" },
  collagen: { label: "Collagen integrity", key: "collagen" },
  cells: { label: "Living cells", key: "cells" },
  thickness: { label: "Thickness left", key: "thickness_fraction" },
};

export async function loadAnatomy() {
  const a = await fetch("./anatomy.json").then(r => r.json());
  const blob = Uint8Array.from(atob(a.data), c => c.charCodeAt(0)).buffer;
  delete a.data;
  for (const [name, part] of Object.entries(a.parts)) {
    const n = part.vertices;
    part.position = Float32Array.from(new Int16Array(blob, part.position, n * 3), v => v / 100);
    part.normal = Float32Array.from(new Int8Array(blob, part.normal, n * 3), v => v / 127);
    part.weights = Float32Array.from(new Uint8Array(blob, part.weights, n * 6), v => v / 255);
    part.index = new Uint16Array(blob, part.index, part.indices);
    part.patches = COMPARTMENTS.map((_, c) => patch(part, c, name === "patella" ? 1 : 2)).map((p, c) => p && { ...p, name, c });
  }
  a.paths = Float32Array.from(new Int16Array(blob, a.paths, a.poses.length * a.strands.length * a.nodes * 3), v => v / 100);
  COMPARTMENTS.forEach((_, c) => rank(Object.values(a.parts).map(p => p.patches[c]).filter(Boolean), c));
  return a;
}

// --- Cartilage patches -------------------------------------------------------------

// The part of a bone under one compartment's cartilage, split finely enough to show cracks.
function patch(part, c, rounds) {
  const map = new Map(), pos = [], nor = [], cover = [], coarse = [];
  for (let i = 0; i < part.indices; i += 3) {
    const t = [0, 1, 2].map(k => part.index[i + k]);
    if (!t.some(v => part.weights[v * 6 + c] > 0)) continue;
    for (const v of t) {
      if (!map.has(v)) {
        map.set(v, map.size);
        pos.push(...part.position.subarray(v * 3, v * 3 + 3)); nor.push(...part.normal.subarray(v * 3, v * 3 + 3)); cover.push(part.weights[v * 6 + c]);
      }
      coarse.push(map.get(v));
    }
  }
  if (!coarse.length) return null;
  const bones = [...map.keys()];
  let index = coarse;
  for (let round = 0; round < rounds; round++) {
    const middle = new Map(), next = [], half = (a, b) => {
      const k = a < b ? a * 4194304 + b : b * 4194304 + a;
      let m = middle.get(k);
      if (m === undefined) {
        m = cover.length; middle.set(k, m);
        let n = [0, 1, 2].map(j => nor[a * 3 + j] + nor[b * 3 + j]); const l = Math.hypot(...n) || 1;
        for (let j = 0; j < 3; j++) { pos.push((pos[a * 3 + j] + pos[b * 3 + j]) / 2); nor.push(n[j] / l); }
        cover.push((cover[a] + cover[b]) / 2);
      }
      return m;
    };
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, d] = [index[i], index[i + 1], index[i + 2]], ab = half(a, b), bd = half(b, d), da = half(d, a);
      next.push(a, ab, da, ab, b, bd, da, bd, d, ab, bd, da);
    }
    index = next;
  }
  return { bones, coarse, position: Float32Array.from(pos), normal: Float32Array.from(nor), cover: Float32Array.from(cover), index: Uint32Array.from(index) };
}

// How early a spot wears: the load-bearing zone first, with some irregularity.
function exposure(name, c, x, y, z) {
  const bell = (d, w) => Math.exp(-d * d / (2 * w * w)), side = Math.abs(x);
  if (c < 2 && name === "femur") return bell(Math.atan2(z + 2, -y) / RAD - (c ? -12 : 8), 26) * bell(side - 24, 8);
  if (c < 2) return bell(z + (c ? 6 : 1), 9) * bell(side - (c ? 20 : 23), 7);
  if (name === "patella") return bell(y - 1, 9) * bell(x + 7, 9);
  return bell(Math.atan2(z + 2, -y) / RAD - 78, 17) * bell(x + 8, 10);
}
const cloud = (x, y, z) => { // the same noise the shaders use, sampled on the processor
  const { data, width: n } = noiseVolume().image, f = [x, y, z].map(v => ((v / 24 * n - 0.5) % n + n) % n), i = f.map(Math.floor);
  let sum = 0;
  for (let k = 0; k < 8; k++) {
    const o = [k & 1, k >> 1 & 1, k >> 2], w = o.reduce((p, b, j) => p * (b ? f[j] - i[j] : 1 - f[j] + i[j]), 1), q = o.map((b, j) => (i[j] + b) % n);
    sum += w * data[(q[0] + n * (q[1] + n * q[2])) * 2 + 1];
  }
  return sum / 255;
};
// Replace exposure by its rank: 0 to 1, evenly spread over the compartment's area.
function rank(patches, c) {
  const items = [];
  patches.forEach((p, which) => {
    const area = new Float32Array(p.cover.length), at = p.position;
    for (let i = 0; i < p.index.length; i += 3) {
      const [a, b, d] = [p.index[i] * 3, p.index[i + 1] * 3, p.index[i + 2] * 3];
      const ux = at[b] - at[a], uy = at[b + 1] - at[a + 1], uz = at[b + 2] - at[a + 2], vx = at[d] - at[a], vy = at[d + 1] - at[a + 1], vz = at[d + 2] - at[a + 2];
      const size = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 6;
      area[a / 3] += size; area[b / 3] += size; area[d / 3] += size;
    }
    p.attribute = new Float32Array(p.cover.length * 2);
    for (let i = 0; i < p.cover.length; i++) {
      const [x, y, z] = at.subarray(i * 3, i * 3 + 3);
      items.push([exposure(p.name, c, x, y, z) + 0.42 * (cloud(x * 1.1, y * 1.1, z * 1.1 + 9 * which) - 0.5), area[i] * p.cover[i], which, i]);
    }
  });
  items.sort((a, b) => a[0] - b[0]);
  const total = items.reduce((s, i) => s + i[1], 0);
  let sum = 0;
  for (const [, area, which, i] of items) {
    sum += area;
    patches[which].attribute.set([patches[which].cover[i], sum / total], i * 2);
  }
}

// --- Cords ---------------------------------------------------------------------------

// A ligament, tendon or muscle: rings along a path, spreading into its footprint on bone.
class Cord {
  constructor(spec, material, rings, skew) {
    Object.assign(this, { spec, rings, skew });
    const n = rings * 25 + 50, g = this.geometry = new THREE.BufferGeometry(), index = [];
    for (const [name, size] of [["position", 3], ["normal", 3], ["aCord", 4]]) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n * size), size));
    for (let i = 0; i < rings - 1; i++) for (let j = 0; j < 24; j++) {
      const a = i * 25 + j, c = a + 25;
      index.push(a, a + 1, c, a + 1, c + 1, c);
    }
    const start = rings * 25, end = start + 25;
    for (let j = 1; j < 23; j++) index.push(start, start + j + 1, start + j, end, end + j, end + j + 1);
    g.setIndex(index);
    this.girth = Math.PI * spec.w.reduce((s, w, i) => s + w + spec.t[i], 0) / spec.w.length; // one width for the texture, so it does not shear
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
  }

  // path: node positions. ends: footprint rings in world space or null, and width directions.
  set(path, nodes, ends, scale = 1, from = 0, to = 1, ragged = 0) {
    const { rings, spec, geometry } = this, P = geometry.attributes.position.array, U = geometry.attributes.aCord.array;
    const centre = new Float32Array(rings * 3), lerp = (a, x) => { const i = Math.min(Math.floor(x), nodes - 2), f = x - i; return a[i] * (1 - f) + a[i + 1] * f; };
    for (let i = 0; i < rings; i++) {
      const x = (from + (to - from) * i / (rings - 1)) * (nodes - 1), k = Math.min(Math.floor(x), nodes - 2), f = x - k;
      const a = Math.max(k - 1, 0) * 3, b = k * 3, c = b + 3, d = Math.min(k + 2, nodes - 1) * 3;
      for (let j = 0; j < 3; j++) {
        const [p0, p1, p2, p3] = [path[a + j], path[b + j], path[c + j], path[d + j]];
        centre[i * 3 + j] = 0.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f * f * f);
      }
    }
    const lengths = new Float32Array(rings);
    for (let i = 1; i < rings; i++) lengths[i] = lengths[i - 1] + Math.hypot(centre[i * 3] - centre[i * 3 - 3], centre[i * 3 + 1] - centre[i * 3 - 2], centre[i * 3 + 2] - centre[i * 3 - 1]);
    const total = lengths[rings - 1], t = V(), a = V(), b = V(), r = V();
    // Line each footprint up with the cord. A cord can reach bone almost flat, so use
    // whichever axis of the footprint lies more squarely across it.
    const lined = ends.map((end, e) => {
      if (!end.ring) return { u: end.u, turn: 0 };
      const i = e ? (rings - 1) * 3 : 0, k = e ? (rings - 3) * 3 : 6, s = e ? 1 : -1;
      t.set(centre[i] - centre[k], centre[i + 1] - centre[k + 1], centre[i + 2] - centre[k + 2]).multiplyScalar(s).normalize();
      const across = [0, 6].map(j => { r.fromArray(end.ring, j * 3).sub(end.at); return r.addScaledVector(t, -r.dot(t)).clone(); });
      const turn = across[1].length() > across[0].length() * 1.15 ? 6 : 0;
      return { u: across[turn ? 1 : 0].normalize(), turn };
    });
    const u0 = lined[0].u, u1 = lined[1].u, sign = u0.dot(u1) < 0 ? -1 : 1; // a strap has no front or back: take the short way round
    let drift = 0;
    for (let i = 0; i < rings; i++) {
      const s = from + (to - from) * i / (rings - 1), x = s * (nodes - 1), o = i * 3, p = Math.max(i - 1, 0) * 3, n = Math.min(i + 1, rings - 1) * 3;
      t.set(centre[n] - centre[p], centre[n + 1] - centre[p + 1], centre[n + 2] - centre[p + 2]).normalize();
      a.copy(u0).multiplyScalar(1 - s).addScaledVector(u1, s * sign);
      a.addScaledVector(t, -a.dot(t)).normalize(); b.crossVectors(t, a);
      const m = lerp(spec.m, x), grow = 1 + (scale - 1) * clamp(m * 1.5), w = lerp(spec.w, x) * grow, h = lerp(spec.t, x) * grow;
      const flare = Math.min(Math.max(8, 1.6 * Math.max(...spec.w.slice(1, 4))), total * 0.32);
      const near = [ends[0].ring && from === 0 ? clamp(1 - lengths[i] / flare) : 0, ends[1].ring && to === 1 ? clamp(1 - (total - lengths[i]) / flare) : 0].map(v => v * v * (3 - 2 * v));
      if (i) drift += this.skew * clamp((m - 0.15) * 2) * (lengths[i] - lengths[i - 1]); // slant of the muscle fibres
      const shred = ragged ? 1 - ragged * (from === 0 ? i : rings - 1 - i) / (rings - 1) : 1;
      for (let j = 0; j <= 24; j++) {
        const q = j % 24, angle = q / 12 * Math.PI, rough = ragged ? shred * (1 + 0.35 * (1 - shred) * Math.sin(q * 2.3 + i)) : 1, c = Math.cos(angle) * w * rough, d = Math.sin(angle) * h * rough, v = (i * 25 + j) * 3;
        for (let k = 0; k < 3; k++) {
          let off = c * a.getComponent(k) + d * b.getComponent(k);
          for (let e = 0; e < 2; e++) if (near[e] > 0) {
            const at = (q + lined[e].turn + (e && sign < 0 ? 12 : 0)) % 24;
            off += (ends[e].ring[at * 3 + k] - ends[e].at.getComponent(k) - off) * near[e];
          }
          P[v + k] = centre[o + k] + off;
        }
        U.set([j / 24 * this.girth + drift, lengths[i], m, 0], (i * 25 + j) * 4);
      }
    }
    for (const [e, ring] of [[0, 0], [1, rings - 1]]) for (let j = 0; j < 25; j++) {
      const v = (rings * 25 + e * 25 + j), s = ring * 25 + j;
      P.copyWithin(v * 3, s * 3, s * 3 + 3);
      U.set([U[s * 4], U[s * 4 + 1], U[s * 4 + 2], 1], v * 4);
    }
    this.shade();
  }

  shade() {
    const { rings, geometry } = this, P = geometry.attributes.position.array, N = geometry.attributes.normal.array;
    for (let i = 0; i < rings; i++) for (let j = 0; j <= 24; j++) {
      const q = j % 24, l = (i * 25 + (q + 23) % 24) * 3, r = (i * 25 + (q + 1) % 24) * 3, d = (Math.max(i - 1, 0) * 25 + q) * 3, u = (Math.min(i + 1, rings - 1) * 25 + q) * 3, o = (i * 25 + j) * 3;
      const ax = P[r] - P[l], ay = P[r + 1] - P[l + 1], az = P[r + 2] - P[l + 2], bx = P[u] - P[d], by = P[u + 1] - P[d + 1], bz = P[u + 2] - P[d + 2];
      const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, s = Math.hypot(x, y, z) || 1;
      N[o] = x / s; N[o + 1] = y / s; N[o + 2] = z / s;
    }
    for (const [cap, near, far] of [[rings * 25, 0, 25], [rings * 25 + 25, (rings - 1) * 25, (rings - 2) * 25]]) {
      const d = [0, 1, 2].map(k => P[near * 3 + k] - P[far * 3 + k]), s = Math.hypot(...d) || 1;
      for (let j = 0; j < 25; j++) for (let k = 0; k < 3; k++) N[(cap + j) * 3 + k] = d[k] / s;
    }
    for (const name of ["position", "normal", "aCord"]) geometry.attributes[name].needsUpdate = true;
  }
}

// --- The knee --------------------------------------------------------------------------

export class Knee {
  constructor(canvas, anatomy, { onPick, onHover, onMove }) {
    this.a = anatomy;
    this.flexion = 0; this.exaggerate = 1; this.colourBy = "natural"; this.onMove = onMove;
    this.shown = { ...PRESETS.Joint };
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.renderer.localClippingEnabled = true;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1, 10, 3000);
    this.controls = new OrbitControls(this.camera, canvas);
    Object.assign(this.controls, { enableDamping: false, minDistance: 70, maxDistance: 900 });
    this.controls.addEventListener("change", () => { this.draw(); this.onMove?.(this); });

    this.scene.add(new THREE.HemisphereLight("#f4f7fa", "#20262b", 0.95));
    const key = new THREE.DirectionalLight("#fff4e4", 2.7), rim = new THREE.DirectionalLight("#b9d3e6", 1.5);
    key.position.set(-120, 180, 60); rim.position.set(160, 40, -160);
    const fill = new THREE.DirectionalLight("#dfe8ee", 0.9);
    fill.position.set(60, -120, 160);
    this.camera.add(key, rim, fill); this.scene.add(this.camera);

    this.clip = new THREE.Plane(V(1, 0, 0), 0);
    this.meshes = [];
    this.build();
    this.mri = new Mri(this);
    this.view("front");
    this.listen(canvas, onPick, onHover);
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
  }

  // info: what a pointer finds. `probe` is a simpler stand-in shape for the pointer.
  add(layer, mesh, parent, info = {}, probe = null) {
    mesh.userData = { layer, ...info };
    mesh.material.clippingPlanes = [];
    if (probe) { probe.userData = mesh.userData; probe.visible = false; parent.add(probe); mesh.userData.probe = probe; }
    this.meshes.push(mesh);
    parent.add(mesh);
    return mesh;
  }

  build() {
    const { parts } = this.a;
    [this.femurGroup, this.tibiaGroup, this.patellaGroup] = [new THREE.Group(), new THREE.Group(), new THREE.Group()];
    this.scene.add(this.femurGroup, this.tibiaGroup, this.patellaGroup);
    this.tibiaGroup.matrixAutoUpdate = this.patellaGroup.matrixAutoUpdate = false;
    const home = { femur: this.femurGroup, tibia: this.tibiaGroup, fibula: this.tibiaGroup, patella: this.patellaGroup };
    this.bones = []; this.cartilages = [];
    for (const [name, part] of Object.entries(parts)) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(part.position.slice(), 3));
      g.setAttribute("normal", new THREE.BufferAttribute(part.normal.slice(), 3));
      g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(part.vertices * 3), 3));
      g.setIndex(new THREE.BufferAttribute(part.index, 1));
      this.bones.push({ name, part, mesh: this.add(name, new THREE.Mesh(g, boneMaterial()), home[name], { mask: "bone" }), near: this.lesionWeights(name, part) });
      for (const p of part.patches) {
        if (!p) continue;
        const cg = new THREE.BufferGeometry(), low = new THREE.BufferGeometry();
        cg.setAttribute("position", new THREE.BufferAttribute(p.position, 3));
        cg.setAttribute("normal", new THREE.BufferAttribute(p.normal, 3));
        cg.setAttribute("aCover", new THREE.BufferAttribute(p.attribute, 2));
        cg.setIndex(new THREE.BufferAttribute(p.index, 1));
        const n = p.bones.length; // pointer shape: the coarse patch, top and bottom
        low.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 6), 3));
        low.setIndex([...p.coarse, ...p.coarse.map((_, i, l) => l[i - i % 3 + 2 - i % 3] + n)]);
        const compartment = COMPARTMENTS[p.c], uWear = { value: new THREE.Vector4(1, 1, 1, 1) };
        const probe = new THREE.Mesh(low, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
        probe.frustumCulled = false;
        const mesh = this.add(`cartilage_${compartment}`, new THREE.Mesh(cg, cartilageMaterial({ uWear })), home[name], { mask: "cartilage" }, probe);
        this.cartilages.push({ compartment, p, mesh, uWear, low });
      }
    }

    this.menisci = ["medial", "lateral"].map(side => {
      const table = this.a.menisci[side], { arcs, across } = table, n = arcs * across, g = new THREE.BufferGeometry(), index = [];
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 6), 3));
      g.setAttribute("aRim", new THREE.BufferAttribute(new Float32Array(n * 8), 4));
      const at = (i, j, top) => i * across + j + (top ? n : 0), quad = (a, b, c, d) => index.push(a, b, c, b, d, c);
      for (let i = 0; i < arcs - 1; i++) {
        for (let j = 0; j < across - 1; j++) {
          quad(at(i, j, 1), at(i, j + 1, 1), at(i + 1, j, 1), at(i + 1, j + 1, 1));
          quad(at(i, j, 0), at(i + 1, j, 0), at(i, j + 1, 0), at(i + 1, j + 1, 0));
        }
        const e = across - 1;
        quad(at(i, 0, 0), at(i, 0, 1), at(i + 1, 0, 0), at(i + 1, 0, 1));
        quad(at(i, e, 0), at(i + 1, e, 0), at(i, e, 1), at(i + 1, e, 1));
      }
      for (let j = 0; j < across - 1; j++) {
        quad(at(0, j, 0), at(0, j + 1, 0), at(0, j, 1), at(0, j + 1, 1));
        quad(at(arcs - 1, j, 0), at(arcs - 1, j, 1), at(arcs - 1, j + 1, 0), at(arcs - 1, j + 1, 1));
      }
      if (side === "lateral") for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]];
      g.setIndex(index);
      const uTear = { value: new THREE.Vector4(1, 90, side === "medial" ? 0.74 : 0.5, 0) }, uAged = { value: new THREE.Vector3() };
      const note = side === "medial" ? "Back root 9.6 mm behind the medial eminence." : "Back root 4.2 mm medial and 1.5 mm behind the lateral eminence. Front root lies partly under the ACL.";
      // What surgery took away, shown as a ghost that fades in the years after it.
      const lost = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: "#e7b9a6", transparent: true, depthWrite: false, roughness: 0.5, side: THREE.DoubleSide }));
      lost.geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 6), 3)); lost.geometry.setIndex(index); lost.visible = false; this.tibiaGroup.add(lost);
      return { side, table, uTear, uAged, lost, mesh: this.add(`meniscus_${side}`, new THREE.Mesh(g, meniscusMaterial({ uTear, uAged })), this.tibiaGroup, { mask: "meniscus", note, source: "posterior_roots" }) };
    });
    let length;
    for (const m of this.menisci) { // arc length along the middle
      const { points, arcs, across } = m.table; m.arc = new Float32Array(arcs);
      for (let i = 1; i < arcs; i++) { const o = (i * across + 5) * 4, p = o - across * 4; length = Math.hypot(points[o] - points[p], points[o + 1] - points[p + 1]); m.arc[i] = m.arc[i - 1] + length; }
      m.uTear.value.y = m.arc[arcs - 1];
    }

    const SKEW = { rectus_femoris: 0.25, vastus_lateralis: 0.5, vastus_medialis: -0.7, vastus_intermedius: 0, gastrocnemius_medial: 0.3, gastrocnemius_lateral: -0.3, semimembranosus: 0.3, biceps_femoris: 0.35, popliteus: 0, soleus: 0.4 };
    this.cords = [];
    this.a.strands.forEach((spec, row) => {
      const layer = spec.group === "meniscus" ? "pcl" : spec.group, info = { mask: spec.m.some(m => m > 0.3) ? "muscle" : "ligament", name: spec.label, note: spec.note, source: spec.source, key: spec.key };
      for (const e of spec.ends) if (!(e.at instanceof THREE.Vector3)) { e.at = V(...e.at); e.u = V(...e.u); if (e.ring) e.ring = e.ring.flat(); }
      for (const stump of spec.group === "acl" ? [0, 1] : [0]) {
        const cord = new Cord(spec, cordMaterial({}), spec.ends.some(e => !e.ring) && info.mask === "muscle" ? 44 : 30, SKEW[spec.id] ?? 0);
        this.add(layer, cord.mesh, this.scene, info);
        this.cords.push({ cord, spec, row, stump });
      }
    });

    const [down, around] = this.a.capsule.grid, ci = [];
    for (let i = 0; i < down - 1; i++) for (let j = 0; j < around; j++) {
      const a = i * around + j, b = i * around + (j + 1) % around;
      ci.push(a, b, a + around, b, b + around, a + around);
    }
    const shell = () => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(down * around * 3), 3)); g.setIndex(ci); return g; };
    this.capsule = this.add("synovium", new THREE.Mesh(shell(), synoviumMaterial({})), this.scene, { mask: "capsule" });
    this.lining = new THREE.Mesh(shell(), this.capsule.material); // where the capsule would be without extra fluid; only the MRI uses it
    this.lining.userData = { mask: "lining" }; this.lining.visible = false; this.lining.frustumCulled = false; this.scene.add(this.lining);
    this.capsule.frustumCulled = false; this.capsule.renderOrder = 5;

    const sg = new THREE.BufferGeometry(), si = [], R = this.skinRings = 36;
    sg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(R * 48 * 3 + 6), 3));
    for (let i = 0; i < R - 1; i++) for (let j = 0; j < 48; j++) { const a = i * 48 + j, b = i * 48 + (j + 1) % 48; si.push(a, b, a + 48, b, b + 48, a + 48); }
    for (let j = 0; j < 48; j++) si.push(R * 48, (j + 1) % 48, j, R * 48 + 1, (R - 1) * 48 + j, (R - 1) * 48 + (j + 1) % 48);
    sg.setIndex(si);
    this.skin = this.add("skin", new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color: "#c99a80", roughness: 0.6, side: THREE.DoubleSide })), this.scene, { mask: "skin", name: "Skin" });
    this.skin.frustumCulled = false; this.skin.renderOrder = 6;

    this.marker = new THREE.Mesh(new THREE.SphereGeometry(1.6, 16, 12), new THREE.MeshBasicMaterial({ color: "#ffd23f", depthTest: false, transparent: true }));
    this.marker.renderOrder = 20; this.marker.visible = false; this.scene.add(this.marker);
  }

  // How strongly a bone marrow lesion tints each bone vertex, per compartment.
  lesionWeights(name, part) {
    const out = new Float32Array(part.vertices * 3), p = part.position, soft = (d, r) => clamp(1.4 - d / r);
    for (let i = 0; i < part.vertices; i++) {
      const [x, y, z] = p.subarray(i * 3, i * 3 + 3);
      if (name === "femur") {
        out[i * 3] = soft(Math.hypot(x - 24, y + 10, z), 17); out[i * 3 + 1] = soft(Math.hypot(x + 24, y + 10, z), 17); out[i * 3 + 2] = soft(Math.hypot(x, y - 14, z - 26), 17);
      } else if (name === "tibia") {
        out[i * 3] = soft(Math.hypot(x - 24, y + 34, z), 17); out[i * 3 + 1] = soft(Math.hypot(x + 24, y + 34, z), 17);
      } else if (name === "patella") out[i * 3 + 2] = 0.8;
    }
    return out;
  }

  // --- Model state -> shapes and colours -------------------------------------

  // row: one time point as {"tissue.key": value}. surgery: {graft, removed: {medial, lateral}}.
  setState(row, surgery) {
    this.row = row; this.surgery = surgery;
    this.contact = {};
    for (const { compartment, p, mesh, uWear, low } of this.cartilages) {
      const id = `cartilage_${compartment}`, f = clamp(row[`${id}.thickness_fraction`], 0.001, 1), full = row[`${id}.thickness_mm`] * this.exaggerate / f / 2;
      uWear.value.set(f, clamp(row[`${id}.collagen`]), clamp(row[`${id}.proteoglycan`]), full);
      // The bones rest on the worn zone, not on the average.
      this.contact[compartment] = 2 * full * remaining(f, 0.7);
      mesh.userData.empty = f < 0.02;
      const part = this.a.parts[p.name], pos = low.attributes.position, n = p.bones.length;
      p.bones.forEach((v, i) => {
        const h = full * f * part.weights[v * 6 + p.c] + 0.05, [x, y, z] = part.position.subarray(v * 3, v * 3 + 3), [a, b, c] = part.normal.subarray(v * 3, v * 3 + 3);
        pos.setXYZ(i, x + a * h, y + b * h, z + c * h); pos.setXYZ(i + n, x, y, z);
      });
      low.boundingSphere = null;
      this.paintCartilage(mesh, compartment);
    }
    this.updateBones(row);

    for (const { side, table, uTear, uAged, arc, mesh, lost } of this.menisci) {
      // Tissue left. Function also falls when the meniscus is pushed out, which is drawn as such.
      const f = row[`meniscus_${side}.integrity`] ?? row[`meniscus_${side}.function`], { arcs, across, points } = table, n = arcs * across;
      const removed = clamp(surgery.removed[side]), quality = clamp(f / Math.max(1 - removed, 0.02)), lift = this.contact[side] / 2;
      mesh.userData.empty = f < 0.03 || removed > 0.96;
      uTear.value.x = quality;
      const taken = resection(removed, arcs), since = (surgery.age ?? 0) - (surgery.cutAt?.[side] ?? -99), fade = removed > 0 ? clamp(1 - since / 4) : 0;
      lost.userData.fade = fade;
      // Aging alters the matrix under an intact surface; disease next to it frays and splits it (Pauli 2011).
      const ill = clamp(0.8 * (1 - row[`cartilage_${side}.collagen`]) + 0.6 * (1 - row[`cartilage_${side}.thickness_fraction`]) + 0.5 * (1 - quality)), aged = clamp(((surgery.age ?? 20) - 30) / 50);
      uAged.value.set(aged, ill, row[`meniscus_${side}.degeneration`] ?? clamp(0.4 * aged + 0.75 * ill));
      const out = Math.max(0, row[`meniscus_${side}.extrusion_mm`] ?? 0), flat = 0.4 * (1 - quality);
      const pos = mesh.geometry.attributes.position, rim = mesh.geometry.attributes.aRim;
      for (let i = 0; i < arcs; i++) for (let j = 0; j < across; j++) {
        // Surgery takes tissue from the inner edge; other loss shows as tears and fraying.
        const s = i / (arcs - 1), gone = taken[i], t = j / (across - 1), share = gone + (1 - gone) * t;
        const u = share * (across - 1), a = Math.min(Math.floor(u), across - 2), q = u - a, v = i * across + j;
        const at = m => { const o = (i * across + a) * 4 + m; return points[o] * (1 - q) + points[o + 4] * q; };
        // Extruded: the body slides out over the tibial margin while the roots hold.
        const in0 = i * across * 4, out0 = in0 + (across - 1) * 4, dx = points[out0] - points[in0], dz = points[out0 + 1] - points[in0 + 1], push = out * Math.sin(Math.PI * s) ** 1.5 / (Math.hypot(dx, dz) || 1);
        const x = at(0) + dx * push, z = at(1) + dz * push, low = at(2), bevel = 1 - 0.85 * Math.min(1, 4 * gone) * (1 - clamp(t / 0.6)) ** 2; // trimmed to a thin edge, not a step
        const high = low + (at(3) - low) * bevel * (1 - flat * Math.min(1, 8 * Math.min(s, 1 - s)));
        pos.setXYZ(v, x, low + lift, z); pos.setXYZ(v + n, x, high + lift, z);
        rim.setXYZW(v, arc[i], share, s, gone); rim.setXYZW(v + n, arc[i], share, s, gone);
        if (!fade) continue;
        const e = Math.min(gone * t * (across - 1), across - 1.0001), k = (i * across + Math.floor(e)) * 4, g = e % 1, was = m => points[k + m] * (1 - g) + points[k + 4 + m] * g, L = lost.geometry.attributes.position;
        L.setXYZ(v, was(0), was(2) + lift, was(1)); L.setXYZ(v + n, was(0), was(3) + lift, was(1));
      }
      rim.needsUpdate = true;
      if (fade) { lost.geometry.attributes.position.needsUpdate = true; lost.geometry.computeVertexNormals(); lost.geometry.boundingSphere = null; }
      mesh.userData.rest = pos.array.slice();
    }

    const swell = row["fluid.effusion"] / (row["fluid.effusion"] + 1.5), hot = clamp(row["joint.inflammation"]);
    this.swell = 9 * swell; // mm added to the capsule
    this.capsule.material.color.set("#d9a693").lerp(C("#c4161c"), Math.sqrt(hot));
    this.capsule.material.userData.uniforms.uHot.value = Math.sqrt(hot);
    this.capsuleOpacity = 0.26 + 0.3 * Math.sqrt(hot) + 0.12 * swell;
    this.pose();
    this.applyShown();
  }

  updateBones(row) {
    const get = k => COMPARTMENTS.map(c => row[`bone_${c}.${k}`]), grown = get("osteophyte"), lesion = get("bone_marrow_lesion"), density = get("density");
    const bend = Math.tan(row["joint.constitutional_varus_deg"] * RAD), stamp = [...grown, ...lesion, ...density, bend].map(v => v.toFixed(3)).join();
    if (stamp === this.stamp) return;
    this.stamp = stamp;
    const colour = new THREE.Color();
    for (const { name, part, mesh, near } of this.bones) {
      const pos = mesh.geometry.attributes.position, col = mesh.geometry.attributes.color, w = part.weights, base = part.position, nor = part.normal;
      const shin = name === "tibia" || name === "fibula";
      for (let i = 0; i < part.vertices; i++) {
        const k = i * 3, m = i * 6, spur = w[m + 3] * grown[0] + w[m + 4] * grown[1] + w[m + 5] * grown[2], h = spur > 0.005 ? spur * OSTEOPHYTE_MM : 0, y = base[k + 1] + nor[k + 1] * h;
        pos.setXYZ(i, base[k] + nor[k] * h + (shin && y < -48 ? bend * (-48 - y) : 0), y, base[k + 2] + nor[k + 2] * h);
        const dense = clamp(w[m] * (density[0] - 1) + w[m + 1] * (density[1] - 1) + w[m + 2] * (density[2] - 1));
        const sore = clamp(near[k] * lesion[0] + near[k + 1] * lesion[1] + near[k + 2] * lesion[2]);
        colour.copy(INK.bone).lerp(INK.sclerosis, dense).lerp(INK.osteophyte, clamp(spur * 1.1) * 0.75).lerp(INK.lesion, sore * 0.7);
        col.setXYZ(i, colour.r, colour.g, colour.b);
      }
      pos.needsUpdate = col.needsUpdate = true;
      mesh.geometry.computeVertexNormals();
      mesh.geometry.boundingSphere = null;
    }
  }

  paintCartilage(mesh, compartment) {
    const mode = CARTILAGE_COLOURS[this.colourBy], { uTint, uMapped } = mesh.material.userData.uniforms;
    uMapped.value = mode.key ? 1 : 0;
    if (mode.key) uTint.value.copy(INK.low).lerp(INK.high, clamp(this.row[`cartilage_${compartment}.${mode.key}`]));
  }

  // --- Joint motion ------------------------------------------------------------

  setFlexion(degrees) { this.flexion = degrees; this.pose(); this.draw(); }

  pose() {
    if (!this.row) return;
    const poses = this.a.poses, x = clamp(this.flexion / 5, 0, poses.length - 1.0001), i = Math.floor(x), f = x - i, row = this.row;
    const mix = get => get(poses[i]) * (1 - f) + get(poses[i + 1]) * f, M = () => new THREE.Matrix4();
    const { medial, lateral, patellofemoral } = this.contact, theta = this.flexion * RAD, back = mix(p => p.back);
    const shin = (up, tilt) => M().makeRotationX(theta).multiply(M().makeTranslation(0, up, back)).multiply(M().makeRotationZ(tilt));
    const up = mix(p => p.up), tilt = mix(p => p.tilt) * RAD, turn = mix(p => p.patella.turn) * RAD, radius = mix(p => p.patella.radius);
    this.tibiaGroup.matrix.copy(shin(up - (medial + lateral) / 2, tilt + Math.atan((lateral - medial) / 42)));
    const cap = r => M().makeRotationX(turn).multiply(M().makeTranslation(0, 0, r));
    this.seated = cap(radius + patellofemoral); this.patellaGroup.matrix.copy(this.seated);
    for (const g of [this.tibiaGroup, this.patellaGroup]) g.updateMatrixWorld(true);

    // Menisci slide back with the femur, but their roots stay put.
    for (const { mesh, table } of this.menisci) {
      const pos = mesh.geometry.attributes.position, rest = mesh.userData.rest, n = table.arcs * table.across;
      for (let v = 0; v < 2 * n; v++) { const s = Math.floor(v % n / table.across) / (table.arcs - 1); pos.array[v * 3 + 2] = rest[v * 3 + 2] - back * 0.9 * Math.sin(Math.PI * s); }
      pos.needsUpdate = true; mesh.geometry.computeVertexNormals(); mesh.geometry.boundingSphere = null;
    }

    // Cords: paths were solved for bare bones, so carry each point along with the bone it follows.
    const bend = Math.tan(row["joint.constitutional_varus_deg"] * RAD), bow = p => { if (p.y < -48) p.x += bend * (-48 - p.y); return p; };
    const unTibia = shin(up, tilt).invert(), unPatella = cap(radius).invert(), { nodes, strands, paths } = this.a, size = nodes * 3, p = V(), q = V(), sum = V();
    const place = (frame, v, direction) => frame === "T" ? (direction ? v.transformDirection(this.tibiaGroup.matrix) : bow(v).applyMatrix4(this.tibiaGroup.matrix)) : frame === "P" ? (direction ? v.transformDirection(this.patellaGroup.matrix) : v.applyMatrix4(this.patellaGroup.matrix)) : v;
    const torn = row["acl.integrity"] < 0.08, { graft } = this.surgery, path = new Float32Array(size);
    for (const { cord, spec, row: r, stump } of this.cords) {
      const a = (i * strands.length + r) * size, b = a + strands.length * size;
      for (let k = 0; k < nodes; k++) {
        for (let j = 0; j < 3; j++) p.setComponent(j, paths[a + k * 3 + j] * (1 - f) + paths[b + k * 3 + j] * f);
        const h = spec.home[k];
        sum.copy(p).multiplyScalar(h[0]);
        if (h[1]) sum.addScaledVector(bow(q.copy(p).applyMatrix4(unTibia)).applyMatrix4(this.tibiaGroup.matrix), h[1]);
        if (h[2]) sum.addScaledVector(q.copy(p).applyMatrix4(unPatella).applyMatrix4(this.patellaGroup.matrix), h[2]);
        sum.toArray(path, k * 3);
      }
      const ends = spec.ends.map(e => {
        const ring = e.ring && new Float32Array(e.ring.length);
        if (ring) for (let j = 0; j < ring.length; j += 3) place(e.frame, q.fromArray(e.ring, j)).toArray(ring, j);
        return { ring, at: place(e.frame, e.at.clone()), u: place(e.frame, e.u.clone(), true) };
      });
      const uniforms = cord.mesh.material.userData.uniforms;
      if (spec.group === "acl") {
        cord.mesh.userData.empty = !torn && stump === 1;
        const whole = Math.sqrt(clamp(row["acl.integrity"], 0.25, 1)), thin = { ...spec, w: spec.w.map(w => w * whole), t: spec.t.map(t => t * whole) };
        cord.spec = torn ? spec : thin;
        uniforms.uTendon.value.set(graft && !torn ? "#dca24a" : torn ? "#cdb9a0" : "#e9e2cd");
        if (torn) { for (let k = 0; k < nodes; k++) path[k * 3 + 1] -= stump ? 3.5 * Math.sin(Math.PI * (1 - k / nodes)) : 5 * Math.sin(Math.PI * k / nodes); }
        cord.set(path, nodes, ends, 1, torn && stump ? 0.72 : 0, torn && !stump ? 0.34 : 1, torn ? 0.55 : 0);
      } else {
        const strength = spec.key ? clamp(row[`${spec.key}.strength`], 0.05, 1.3) : 1;
        uniforms.uFat.value = spec.key ? clamp((1 - strength) * 1.3) : 0;
        cord.set(path, nodes, ends, Math.sqrt(strength));
      }
    }

    const { grid: [down, around], reach } = this.a.capsule;
    // Fluid collects above the patella and in the side gutters; the fat pad and the back stay snug.
    const pool = (x, y, z) => 0.12 + 1.0 * Math.exp(-((y - 0.72) ** 2 + (z - 0.62) ** 2 + 0.5 * x * x) / 0.18) + 0.4 * x * x;
    for (const [mesh, extra] of [[this.capsule, this.swell + 0.3], [this.lining, 0]]) {
      const cp = mesh.geometry.attributes.position;
      for (let k = 0; k < down * around; k++) {
        const polar = Math.floor(k / around) / (down - 1) * Math.PI, turned = (k % around) / around * 2 * Math.PI;
        const r = reach[i][k] * (1 - f) + reach[i + 1][k] * f + extra * Math.sin(polar) * pool(Math.sin(polar) * Math.cos(turned), Math.cos(polar), Math.sin(polar) * Math.sin(turned));
        cp.setXYZ(k, r * Math.sin(polar) * Math.cos(turned), r * Math.cos(polar), r * Math.sin(polar) * Math.sin(turned));
      }
      cp.needsUpdate = true;
      mesh.geometry.computeVertexNormals();
    }
    this.poseSkin(place);
    this.mri?.stale();
  }

  // Skin: ovals through points a few millimetres outside muscle, patella and shin.
  poseSkin(place) {
    const F = (y, z) => V(0, y, z), T = (y, z) => place("T", V(0, y, z)), P = (y, z) => place("P", V(0, y, z)), s = Math.sqrt(clamp(this.row["quadriceps.strength"], 0.05, 1.3)) - 1;
    const front = [F(121, 63 + 12 * s), F(85, 60 + 12 * s), F(55, 52 + 5 * s), P(22, 14), P(0, 16), P(-22, 14), T(-52, 30), T(-70, 32), T(-100, 24), T(-134, 20)];
    const rear = [F(121, -76), F(85, -74), F(55, -68), F(25, -60), F(5, -56), T(-22, -56), T(-45, -58), T(-70, -62), T(-100, -60), T(-134, -55)];
    const wide = [70, 67, 62, 56, 53, 52, 51, 50, 48, 44], R = this.skinRings, pos = this.skin.geometry.attributes.position;
    const a = new THREE.CatmullRomCurve3(front), b = new THREE.CatmullRomCurve3(rear), p = V(), q = V(), c = V(), h = V();
    for (let i = 0; i < R; i++) {
      const t = i / (R - 1), x = t * (wide.length - 1), k = Math.min(Math.floor(x), wide.length - 2), w = wide[k] + (wide[k + 1] - wide[k]) * (x - k);
      a.getPoint(t, p); b.getPoint(t, q); c.addVectors(p, q).multiplyScalar(0.5); h.subVectors(p, q).multiplyScalar(0.5);
      for (let j = 0; j < 48; j++) {
        const an = j / 24 * Math.PI, u = Math.cos(an), v = Math.sin(an);
        pos.setXYZ(i * 48 + j, c.x + Math.sign(u) * Math.pow(Math.abs(u), 0.88) * w, c.y + h.y * v, c.z + h.z * v);
      }
      if (i === 0 || i === R - 1) pos.setXYZ(R * 48 + (i ? 1 : 0), c.x, c.y, c.z);
    }
    pos.needsUpdate = true; this.skin.geometry.computeVertexNormals();
  }

  // Do something with the patella in its groove, wherever the picture has it.
  assembled(work) {
    const g = this.patellaGroup, now = g.matrix.clone();
    g.matrix.copy(this.seated); g.updateMatrixWorld(true);
    const result = work();
    g.matrix.copy(now); g.updateMatrixWorld(true);
    return result;
  }
  // For the patellofemoral view: beside the groove, turned over to show its cartilage.
  evert() {
    const g = this.patellaGroup;
    g.matrix.copy(this.surface === "patella" ? EVERTED : this.seated); g.updateMatrixWorld(true);
  }

  // --- Display -----------------------------------------------------------------

  setShown(change) { Object.assign(this.shown, change); this.applyShown(); this.draw(); }

  applyShown() {
    const cutting = this.mri?.cut, planes = cutting ? [this.clip] : [];
    for (const mesh of this.meshes) {
      const { layer, empty } = mesh.userData, level = this.shown[layer], m = mesh.material;
      const see = layer === "synovium" ? this.capsuleOpacity * (level < 1 ? 0.55 : 1) : layer === "skin" ? (level < 1 ? 0.12 : 0.3) : level < 1 ? 0.2 : 1;
      const onShow = !this.surface || mesh.parent === this[`${this.surface}Group`] || (this.surface === "patella" && mesh.parent === this.femurGroup);
      mesh.visible = level > 0 && !empty && !(mesh.parent === this.patellaGroup && !this.shown.patella) && onShow;
      if (m.transparent !== see < 1) { m.transparent = see < 1; m.needsUpdate = true; }
      m.opacity = see; m.depthWrite = see >= 1;
      if (m.clippingPlanes.length !== planes.length) m.needsUpdate = true;
      m.clippingPlanes = planes;
    }
    for (const { side, lost } of this.menisci) { // the ghost of what was cut out
      lost.visible = lost.userData.fade > 0 && this.shown[`meniscus_${side}`] > 0 && (!this.surface || this.surface === "tibia");
      lost.material.opacity = 0.45 * lost.userData.fade; lost.material.clippingPlanes = planes;
    }
  }

  setColourBy(mode) {
    this.colourBy = mode;
    for (const { mesh, compartment } of this.cartilages) this.paintCartilage(mesh, compartment);
    this.draw();
  }

  view(name) {
    // Three views show joint surfaces alone, as if the other bone had been lifted away.
    this.surface = { tibial: "tibia", femoral: "femur", patellofemoral: "patella" }[name] ?? null;
    const d = (this.distance ?? 330) * (this.surface === "patella" ? Math.max(0.68, 0.85 / Math.min(this.camera.aspect, 1.25)) : this.surface ? 0.62 : 1);
    const [x, y, z] = { tibial: [0.03, 1, 0.3], femoral: [0.03, -1, 0.3], patellofemoral: [0.03, -0.3, 1], front: [0.32, 0.12, 1], medial: [1, 0.08, 0.06], lateral: [-1, 0.08, 0.06], back: [-0.2, 0.1, -1], above: [0.02, 1, 0.12] }[name];
    this.controls.target.set(...(this.surface === "patella" ? [-22, 0, 10] : [0, this.surface ? -20 : -8, 0]));
    this.camera.position.set(x, y, z).normalize().multiplyScalar(d).add(this.controls.target);
    this.controls.update();
    if (this.row) this.applyShown();
    this.draw(); this.onMove?.(this);
  }
  turn(direction) { // face the same way as another view, keeping this one's distance
    const { camera, controls: { target } } = this, d = camera.position.distanceTo(target);
    camera.position.copy(direction).normalize().multiplyScalar(d).add(target); camera.lookAt(target); this.controls.update(); this.draw();
  }
  follow(other) { // copy another knee's camera
    this.camera.position.copy(other.camera.position); this.camera.quaternion.copy(other.camera.quaternion);
    this.controls.target.copy(other.controls.target); this.distance = other.distance;
    if (this.surface !== other.surface) { this.surface = other.surface; if (this.row) this.applyShown(); }
    this.draw();
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.renderer.domElement.parentElement;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    const wanted = w / h < 0.95 ? 330 * 0.95 / (w / h) : 330;
    if (this.distance !== wanted) {
      const offset = this.camera.position.clone().sub(this.controls.target).multiplyScalar(wanted / (this.distance ?? 330));
      this.camera.position.copy(this.controls.target).add(offset);
      this.distance = wanted;
    }
    this.camera.updateProjectionMatrix();
    this.draw();
  }

  draw() {
    if (this.queued || !this.row) return;
    this.queued = requestAnimationFrame(() => {
      this.queued = 0;
      this.assembled(() => this.mri.update()); this.evert();
      this.renderer.render(this.scene, this.camera);
      this.onDraw?.(this);
    });
  }

  // Screen position of a point given in a bone's frame, for labels.
  world(frame, xyz) { const p = V(...xyz); return frame === "T" ? p.applyMatrix4(this.tibiaGroup.matrix) : frame === "P" ? p.applyMatrix4(this.patellaGroup.matrix) : p; }
  project(frame, xyz) {
    const p = this.world(frame, xyz), { clientWidth: w, clientHeight: h } = this.renderer.domElement;
    if (this.mri.cut && this.clip.distanceToPoint(p) < -8) return [-1, -1]; // cut away
    p.project(this.camera);
    return [(p.x + 1) / 2 * w, (1 - p.y) / 2 * h];
  }

  describe(hit) {
    if (!hit) return null;
    const { layer, key, name, note, source } = hit.object.userData, l = LAYERS[layer], point = hit.point.clone?.() ?? null;
    if (point && this.surface === "patella" && hit.object.parent === this.patellaGroup) point.applyMatrix4(this.patellaGroup.matrix.clone().invert()).applyMatrix4(this.seated);
    const side = l.tissue === "bone" && !l.key ? (hit.point.x > 0 ? "bone_medial" : "bone_lateral") : null;
    return { layer, tissue: key || l.tissue !== "muscle" ? l.tissue : "ligaments", key: side ?? key ?? l.key ?? layer, name: name ?? (l.tissue === "bone" ? l.label : null), note, source: source && this.a.sources[source], point };
  }

  listen(canvas, onPick, onHover) {
    const ray = new THREE.Raycaster(), m = new THREE.Vector2();
    const hit = e => {
      const box = canvas.getBoundingClientRect();
      m.set((e.clientX - box.left) / box.width * 2 - 1, 1 - (e.clientY - box.top) / box.height * 2);
      ray.setFromCamera(m, this.camera);
      const cast = list => ray.intersectObjects(list.map(x => x.userData.probe ?? x), false).find(h => !this.mri.cut || this.clip.distanceToPoint(h.point) >= 0);
      const seen = this.meshes.filter(x => x.visible);
      return cast(seen.filter(x => x.material.opacity === 1)) ?? cast(seen);
    };
    let down;
    canvas.addEventListener("pointerdown", e => { down = [e.clientX, e.clientY]; });
    canvas.addEventListener("pointerup", e => {
      if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) onPick(this.describe(hit(e)), this, e);
      down = null;
    });
    canvas.addEventListener("pointermove", e => {
      if (e.buttons || e.pointerType === "touch" || this.busy || !this.row) return;
      this.busy = true;
      requestAnimationFrame(() => { this.busy = false; onHover(this.describe(hit(e)), this, e); });
    });
    canvas.addEventListener("pointerleave", () => onHover(null, this));
  }
}
