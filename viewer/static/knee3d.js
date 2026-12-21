// The 3D knee. Shapes come from anatomy.json (viewer/anatomy.py); everything that
// changes with disease is driven by the numbers in one row of a model run.
// Units: mm. Axes: +x medial, +y up, +z front (a right knee).
import * as THREE from "three";
import { OrbitControls } from "./vendor/OrbitControls.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const RAD = Math.PI / 180;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const COMPARTMENTS = ["medial", "lateral", "patellofemoral"];
const OSTEOPHYTE_MM = 7;
const C = hex => new THREE.Color(hex);
const INK = {
  bone: C("#e6d8b8"), sclerosis: C("#fbf7ec"), lesion: C("#b3261e"), osteophyte: C("#c98f4e"),
  cartilage: C("#a9cfdc"), worn: C("#c8b67c"), low: C("#f3e3a0"), high: C("#14507a"),
};

// Clickable things. `keys` are model tissues; an empty list means drawn for context only.
export const TISSUES = {
  bone: { label: "Femur, tibia, fibula", keys: ["bone_medial", "bone_lateral"], shown: 1 },
  patella: { label: "Patella and its tendon", keys: ["bone_patellofemoral"], shown: 0.5 },
  cartilage: { label: "Cartilage", keys: ["cartilage_medial", "cartilage_lateral", "cartilage_patellofemoral"], shown: 1 },
  meniscus: { label: "Menisci", keys: ["meniscus_medial", "meniscus_lateral"], shown: 1 },
  acl: { label: "ACL", keys: ["acl"], shown: 1 },
  ligaments: { label: "PCL, MCL, LCL", keys: [], shown: 1 },
  synovium: { label: "Synovium and fluid", keys: ["synovium"], shown: 0.5 },
  muscle: { label: "Muscles", keys: ["quadriceps", "hamstrings", "gastrocnemius"], shown: 0 },
};

export const CARTILAGE_COLOURS = {
  natural: { label: "Natural" },
  proteoglycan: { label: "Proteoglycan content", key: "proteoglycan", lo: 0, hi: 1, unit: "%" },
  collagen: { label: "Collagen integrity", key: "collagen", lo: 0, hi: 1, unit: "%" },
  cells: { label: "Living cells", key: "cells", lo: 0, hi: 1, unit: "%" },
  thickness: { label: "Thickness", key: "thickness_fraction", lo: 0, hi: 1, unit: "%" },
};

export async function loadAnatomy() {
  const header = await fetch("./anatomy.json").then(r => r.json());
  const blob = Uint8Array.from(atob(header.data), c => c.charCodeAt(0)).buffer;
  delete header.data;
  for (const part of Object.values(header.parts)) {
    const n = part.vertices;
    part.position = Float32Array.from(new Int16Array(blob, part.position, n * 3), v => v / 100);
    part.normal = Float32Array.from(new Int8Array(blob, part.normal, n * 3), v => v / 127);
    part.weights = Float32Array.from(new Uint8Array(blob, part.weights, n * 6), v => v / 255);
    part.index = new Uint16Array(blob, part.index, part.indices);
  }
  return header;
}

// A tube along a smooth path, rewritten in place whenever the joint moves.
class Strand {
  constructor(material, rings = 28, sides = 14) {
    this.rings = rings; this.sides = sides;
    const g = this.geometry = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array((rings * sides + 2) * 3), 3));
    const index = [];
    for (let i = 0; i < rings - 1; i++) for (let j = 0; j < sides; j++) {
      const a = i * sides + j, b = i * sides + (j + 1) % sides, c = a + sides, d = b + sides;
      index.push(a, b, c, b, d, c);
    }
    const start = rings * sides, end = start + 1, last = (rings - 1) * sides;
    for (let j = 0; j < sides; j++) {
      index.push(start, (j + 1) % sides, j, end, last + j, last + (j + 1) % sides);
    }
    g.setIndex(index);
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
  }
  // radius(t) -> half width; flat -> thickness relative to width; wide -> direction of the width
  set(points, radius, flat = 1, wide = V(1, 0, 0), from = 0, to = 1) {
    const curve = new THREE.CatmullRomCurve3(points, false, "centripetal");
    const p = this.geometry.attributes.position, c = V(), t = V(), a = V(), b = V(), q = V();
    for (let i = 0; i < this.rings; i++) {
      const s = from + (to - from) * i / (this.rings - 1), k = clamp(s, 0.0005, 0.9995);
      curve.getPoint(k, c); curve.getTangent(k, t);
      a.copy(wide).addScaledVector(t, -wide.dot(t)).normalize();
      b.crossVectors(t, a);
      const r = radius(s);
      for (let j = 0; j < this.sides; j++) {
        const w = j / this.sides * 2 * Math.PI;
        q.copy(c).addScaledVector(a, Math.cos(w) * r).addScaledVector(b, Math.sin(w) * r * flat);
        p.setXYZ(i * this.sides + j, q.x, q.y, q.z);
      }
      if (i === 0) p.setXYZ(this.rings * this.sides, c.x, c.y, c.z);
      if (i === this.rings - 1) p.setXYZ(this.rings * this.sides + 1, c.x, c.y, c.z);
    }
    p.needsUpdate = true;
    this.geometry.computeVertexNormals();
  }
}

export class Knee {
  constructor(canvas, anatomy, onPick, onHover) {
    this.a = anatomy;
    this.flexion = 0; // degrees
    this.exaggerate = 1;
    this.colourBy = "natural";
    this.shown = Object.fromEntries(Object.entries(TISSUES).map(([k, t]) => [k, t.shown]));
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.95;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1, 10, 3000);
    this.controls = new OrbitControls(this.camera, canvas);
    Object.assign(this.controls, { enableDamping: false, minDistance: 110, maxDistance: 800 });
    this.controls.addEventListener("change", () => this.draw());

    this.scene.add(new THREE.HemisphereLight("#ffffff", "#3c464e", 1.1));
    const key = new THREE.DirectionalLight("#fff1dc", 2.7), rim = new THREE.DirectionalLight("#a9d4ee", 1.6);
    key.position.set(120, 160, 200); rim.position.set(-160, 40, -160);
    this.camera.add(key); this.camera.add(rim); this.scene.add(this.camera);
    key.position.set(-120, 180, 60);

    this.meshes = Object.fromEntries(Object.keys(TISSUES).map(k => [k, []]));
    this.build();
    this.view("front");
    this.applyShown();
    this.listen(canvas, onPick, onHover);
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
  }

  material(colour, extra = {}) {
    return new THREE.MeshStandardMaterial({ color: colour, roughness: 0.62, metalness: 0, side: THREE.DoubleSide, ...extra });
  }

  add(tissue, mesh, parent, key = null) {
    mesh.userData = { tissue, key };
    this.meshes[tissue].push(mesh);
    parent.add(mesh);
    return mesh;
  }

  build() {
    const { parts } = this.a;
    this.femurGroup = new THREE.Group();
    this.tibiaGroup = new THREE.Group();
    this.patellaGroup = new THREE.Group();
    this.scene.add(this.femurGroup, this.tibiaGroup, this.patellaGroup);
    this.tibiaGroup.matrixAutoUpdate = this.patellaGroup.matrixAutoUpdate = false;
    const home = { femur: this.femurGroup, tibia: this.tibiaGroup, fibula: this.tibiaGroup, patella: this.patellaGroup };

    this.bones = []; this.cartilages = [];
    for (const [name, part] of Object.entries(parts)) {
      const g = new THREE.BufferGeometry();
      part.base = part.position.slice();
      g.setAttribute("position", new THREE.BufferAttribute(part.position.slice(), 3));
      g.setAttribute("normal", new THREE.BufferAttribute(part.normal.slice(), 3));
      g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(part.vertices * 3), 3));
      g.setIndex(new THREE.BufferAttribute(part.index, 1));
      const mesh = this.add(name === "patella" ? "patella" : "bone", new THREE.Mesh(g, this.material("#ffffff", { vertexColors: true, roughness: 0.75 })), home[name]);
      this.bones.push({ name, part, mesh, near: this.lesionWeights(name, part) });

      COMPARTMENTS.forEach((compartment, c) => {
        const keep = [];
        for (let i = 0; i < part.indices; i += 3) {
          const w = k => part.weights[part.index[i + k] * 6 + c];
          if (w(0) + w(1) + w(2) > 0) keep.push(part.index[i], part.index[i + 1], part.index[i + 2]);
        }
        if (!keep.length) return;
        const map = new Map(), ids = [];
        const index = keep.map(v => { if (!map.has(v)) { map.set(v, ids.length); ids.push(v); } return map.get(v); });
        const cg = new THREE.BufferGeometry();
        cg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(ids.length * 3), 3));
        cg.setAttribute("normal", new THREE.BufferAttribute(Float32Array.from(ids.flatMap(v => [...part.normal.subarray(v * 3, v * 3 + 3)])), 3));
        // The weight goes in as alpha, so the edge is cut smoothly rather than along triangles.
        cg.setAttribute("color", new THREE.BufferAttribute(Float32Array.from(ids.flatMap(v => [1, 1, 1, part.weights[v * 6 + c]])), 4));
        cg.setIndex(index);
        const cm = this.add(name === "patella" ? "patella" : "cartilage", new THREE.Mesh(cg, this.material("#ffffff", { roughness: 0.32, vertexColors: true, alphaTest: 0.2 })), home[name], `cartilage_${compartment}`);
        this.cartilages.push({ compartment, c, part, ids, mesh: cm });
      });
    }

    this.menisci = ["medial", "lateral"].map(side => {
      const table = this.a.menisci[side], n = table.arcs * table.across;
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 6), 3));
      const index = [], at = (i, j, top) => i * table.across + j + (top ? n : 0);
      const quad = (a, b, c, d) => index.push(a, b, c, b, d, c);
      for (let i = 0; i < table.arcs - 1; i++) {
        for (let j = 0; j < table.across - 1; j++) {
          quad(at(i, j, 1), at(i, j + 1, 1), at(i + 1, j, 1), at(i + 1, j + 1, 1));
          quad(at(i, j, 0), at(i + 1, j, 0), at(i, j + 1, 0), at(i + 1, j + 1, 0));
        }
        const e = table.across - 1;
        quad(at(i, 0, 0), at(i, 0, 1), at(i + 1, 0, 0), at(i + 1, 0, 1));
        quad(at(i, e, 0), at(i + 1, e, 0), at(i, e, 1), at(i + 1, e, 1));
      }
      for (const i of [0, table.arcs - 1]) for (let j = 0; j < table.across - 1; j++) quad(at(i, j, 0), at(i, j + 1, 0), at(i, j, 1), at(i, j + 1, 1));
      g.setIndex(index);
      const mesh = this.add("meniscus", new THREE.Mesh(g, this.material("#c9785f", { roughness: 0.5 })), this.tibiaGroup, `meniscus_${side}`);
      return { side, table, mesh };
    });

    const strand = (tissue, colour, key, rings) => {
      const s = new Strand(this.material(colour, { roughness: 0.55 }), rings);
      this.add(tissue, s.mesh, this.scene, key);
      return s;
    };
    this.acl = [strand("acl", "#f0ead6", "acl", 18), strand("acl", "#f0ead6", "acl", 18)];
    this.ligaments = Object.fromEntries(["pcl", "mcl", "lcl", "tendon"].map(k => [k, strand(k === "tendon" ? "patella" : "ligaments", "#d9d3bd", k)]));
    const muscle = key => strand("muscle", "#a33a32", key, 36);
    this.muscles = {
      quadriceps: [muscle("quadriceps")], hamstrings: [muscle("hamstrings"), muscle("hamstrings")],
      gastrocnemius: [muscle("gastrocnemius"), muscle("gastrocnemius")],
    };

    const [down, around] = this.a.capsule.grid, cg = new THREE.BufferGeometry(), ci = [];
    cg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(down * around * 3), 3));
    for (let i = 0; i < down - 1; i++) for (let j = 0; j < around; j++) {
      const a = i * around + j, b = i * around + (j + 1) % around;
      ci.push(a, b, a + around, b, b + around, a + around);
    }
    cg.setIndex(ci);
    this.capsule = this.add("synovium", new THREE.Mesh(cg, this.material("#d98f86", { roughness: 0.3, depthWrite: false })), this.scene, "synovium");
    this.capsule.frustumCulled = false;
    this.capsule.renderOrder = 5;
  }

  // How strongly a bone marrow lesion tints each bone vertex, per compartment.
  lesionWeights(name, part) {
    const out = new Float32Array(part.vertices * 3), p = part.position;
    const soft = (d, r) => clamp(1.4 - d / r);
    for (let i = 0; i < part.vertices; i++) {
      const [x, y, z] = p.subarray(i * 3, i * 3 + 3);
      if (name === "femur") {
        out[i * 3] = soft(Math.hypot(x - 24, y + 10, z), 17);
        out[i * 3 + 1] = soft(Math.hypot(x + 24, y + 10, z), 17);
        out[i * 3 + 2] = soft(Math.hypot(x, y - 14, z - 26), 17);
      } else if (name === "tibia") {
        out[i * 3] = soft(Math.hypot(x - 24, y + 34, z), 17);
        out[i * 3 + 1] = soft(Math.hypot(x + 24, y + 34, z), 17);
      } else if (name === "patella") out[i * 3 + 2] = 0.8;
    }
    return out;
  }

  // --- Model state -> shapes and colours -------------------------------------

  // row: one time point as {"tissue.key": value}. graft: true once the ACL has been reconstructed.
  setState(row, graft) {
    this.row = row; this.graft = graft;
    const t = this.thickness = Object.fromEntries(COMPARTMENTS.map(c => [c, row[`cartilage_${c}.thickness_mm`] * this.exaggerate]));
    const p = V();

    for (const { compartment, c, part, ids, mesh } of this.cartilages) {
      const pos = mesh.geometry.attributes.position, half = t[compartment] / 2;
      ids.forEach((v, i) => {
        const h = half * part.weights[v * 6 + c] + 0.04, k = v * 3;
        pos.setXYZ(i, part.base[k] + part.normal[k] * h, part.base[k + 1] + part.normal[k + 1] * h, part.base[k + 2] + part.normal[k + 2] * h);
      });
      pos.needsUpdate = true;
      mesh.userData.empty = row[`cartilage_${compartment}.thickness_fraction`] < 0.02;
      this.paintCartilage(mesh, compartment);
    }

    const grown = COMPARTMENTS.map(c => row[`bone_${c}.osteophyte`]);
    const lesion = COMPARTMENTS.map(c => row[`bone_${c}.bone_marrow_lesion`]);
    const density = COMPARTMENTS.map(c => row[`bone_${c}.density`]);
    const bend = Math.tan(row["joint.constitutional_varus_deg"] * RAD);
    const colour = new THREE.Color();
    for (const { name, part, mesh, near } of this.bones) {
      const pos = mesh.geometry.attributes.position, col = mesh.geometry.attributes.color, w = part.weights;
      const shin = name === "tibia" || name === "fibula";
      for (let i = 0; i < part.vertices; i++) {
        const k = i * 3, m = i * 6;
        const spur = w[m + 3] * grown[0] + w[m + 4] * grown[1] + w[m + 5] * grown[2];
        p.set(part.base[k], part.base[k + 1], part.base[k + 2]);
        if (spur > 0.005) p.set(p.x + part.normal[k] * spur * OSTEOPHYTE_MM, p.y + part.normal[k + 1] * spur * OSTEOPHYTE_MM, p.z + part.normal[k + 2] * spur * OSTEOPHYTE_MM);
        if (shin && p.y < -48) p.x += bend * (-48 - p.y);
        pos.setXYZ(i, p.x, p.y, p.z);
        const dense = clamp(w[m] * (density[0] - 1) + w[m + 1] * (density[1] - 1) + w[m + 2] * (density[2] - 1));
        const sore = clamp(near[k] * lesion[0] + near[k + 1] * lesion[1] + near[k + 2] * lesion[2]);
        colour.copy(INK.bone).lerp(INK.sclerosis, dense).lerp(INK.osteophyte, clamp(spur * 1.1) * 0.75).lerp(INK.lesion, sore * 0.7);
        col.setXYZ(i, colour.r, colour.g, colour.b);
      }
      pos.needsUpdate = col.needsUpdate = true;
      if (name !== "fibula") mesh.geometry.computeVertexNormals();
    }

    for (const { side, table, mesh } of this.menisci) {
      const f = row[`meniscus_${side}.function`];
      mesh.userData.empty = f < 0.03;
      const pos = mesh.geometry.attributes.position, n = table.arcs * table.across, lift = t[side] / 2;
      for (let i = 0; i < table.arcs; i++) for (let j = 0; j < table.across; j++) {
        // Lost function is drawn as tissue missing from the inner edge.
        const u = (1 - f + f * j / (table.across - 1)) * (table.across - 1), a = Math.min(Math.floor(u), table.across - 2), q = u - a;
        const at = m => { const o = (i * table.across + a) * 4 + m; return table.points[o] * (1 - q) + table.points[o + 4] * q; };
        const v = i * table.across + j;
        pos.setXYZ(v, at(0), at(2) + lift, at(1));
        pos.setXYZ(v + n, at(0), at(3) + lift, at(1));
      }
      pos.needsUpdate = true;
      mesh.geometry.computeVertexNormals();
    }

    const swell = row["fluid.effusion"] / (row["fluid.effusion"] + 1.5), hot = clamp(row["joint.inflammation"]);
    this.swell = 1 + 9 * swell; // mm added to the capsule
    this.capsule.material.color.set("#e3b3a4").lerp(C("#c4161c"), Math.sqrt(hot));
    this.capsuleOpacity = 0.2 + 0.3 * Math.sqrt(hot) + 0.12 * swell;
    this.pose();
    this.applyShown();
  }

  paintCartilage(mesh, compartment) {
    const mode = CARTILAGE_COLOURS[this.colourBy], get = k => this.row[`cartilage_${compartment}.${k}`];
    if (mode.key) mesh.material.color.copy(INK.low).lerp(INK.high, clamp((get(mode.key) - mode.lo) / (mode.hi - mode.lo)));
    else mesh.material.color.copy(INK.cartilage).lerp(INK.worn, clamp(1 - (get("proteoglycan") + get("collagen")) / 2));
  }

  // --- Joint motion ------------------------------------------------------------

  setFlexion(degrees) { this.flexion = degrees; this.pose(); this.draw(); }

  pose() {
    if (!this.row) return;
    const poses = this.a.poses, x = clamp(this.flexion / 5, 0, poses.length - 1.0001), i = Math.floor(x), f = x - i;
    const mix = get => get(poses[i]) * (1 - f) + get(poses[i + 1]) * f;
    const { medial, lateral, patellofemoral } = this.thickness;
    const back = mix(p => p.back), theta = this.flexion * RAD;
    const tilt = mix(p => p.tilt) * RAD + Math.atan((lateral - medial) / 42);
    this.tibiaGroup.matrix.makeRotationX(theta)
      .multiply(new THREE.Matrix4().makeTranslation(0, mix(p => p.up) - (medial + lateral) / 2, back))
      .multiply(new THREE.Matrix4().makeRotationZ(tilt));
    const turn = mix(p => p.patella.turn) * RAD, radius = mix(p => p.patella.radius) + patellofemoral;
    this.patellaGroup.matrix.makeRotationX(turn).multiply(new THREE.Matrix4().makeTranslation(0, 0, radius));
    for (const { mesh } of this.menisci) mesh.position.z = -back * 0.9;
    for (const g of [this.tibiaGroup, this.patellaGroup]) g.updateMatrixWorld(true);

    const row = this.row, bend = Math.tan(row["joint.constitutional_varus_deg"] * RAD);
    const T = (x, y, z) => V(x + (y < -48 ? bend * (-48 - y) : 0), y, z).applyMatrix4(this.tibiaGroup.matrix);
    const P = (x, y, z) => V(x, y, z).applyMatrix4(this.patellaGroup.matrix);
    const X = V(1, 0, 0), Z = V(0, 0, 1);

    // ACL: intact, thinner while a graft matures, or torn into two stumps.
    const whole = row["acl.integrity"], foot = T(2, -27, 7), roof = V(-10, 5, -16), sag = foot.clone().lerp(roof, 0.5);
    const aclR = 3.9 * Math.sqrt(clamp(whole, 0.25, 1));
    const torn = whole < 0.08;
    if (torn) {
      this.acl[0].set([foot, foot.clone().lerp(roof, 0.28).add(V(1, -1, 3))], t => 3.4 - 2.2 * t);
      this.acl[1].set([roof, roof.clone().lerp(foot, 0.3).add(V(0, -4, -2))], t => 3.4 - 2.2 * t);
    } else this.acl[0].set([foot, sag, roof], t => aclR * (1 + 0.35 * Math.pow(Math.abs(2 * t - 1), 2)));
    this.acl[1].mesh.userData.empty = !torn;
    for (const s of this.acl) s.mesh.material.color.set(this.graft && !torn ? "#e8b04b" : "#f4eeda");

    this.ligaments.pcl.set([T(1, -37, -20), T(3, -28, -20), V(9, -3, -4)], () => 4.2);
    this.ligaments.mcl.set([V(37, 8, -5), V(44, 0, -5), T(43, -30, -3), T(33, -58, 0), T(13, -82, 2)], t => 6 - 1.5 * t, 0.28, Z);
    this.ligaments.lcl.set([V(-37, 8, -6), V(-43, 0, -7), T(-42, -30, -15), T(-34, -45, -19)], () => 2.6);
    this.ligaments.tendon.set([P(0, -20, 4), P(0, -24, 3).lerp(T(...this.a.tuberosity), 0.5), T(-3, -68, 20)], t => 11.5 - 3.5 * t, 0.26);

    // Muscles: cross-section follows strength.
    const size = m => Math.sqrt(clamp(row[`${m}.strength`], 0.05, 1.3));
    const arc = [];
    for (let a = turn / RAD - 30; a > 2; a -= 25) arc.push(V(0, -(radius - 3) * Math.sin(a * RAD), (radius - 3) * Math.cos(a * RAD)));
    const q = size("quadriceps");
    this.muscles.quadriceps[0].set([P(0, 18, 3), ...arc, V(0, 46, 33), V(0, 80, 32), V(0, 121, 30)], t => (t < 0.35 ? 8 + 6 * t : 10.1 + 19 * q * Math.sin((t - 0.35) * 1.9)), 0.62);
    const h = size("hamstrings");
    const belly = (r, k) => t => 3 + (r * k - 3) * Math.pow(1 - t, 1.6);
    this.muscles.hamstrings[0].set([V(17, 121, -34), V(24, 40, -40), T(29, -34, -30), T(24, -62, 4)], belly(15, h), 0.8);
    this.muscles.hamstrings[1].set([V(-17, 121, -34), V(-25, 40, -40), T(-36, -30, -28), T(-35, -44, -20)], belly(13, h), 0.8);
    const g = size("gastrocnemius"), calf = k => t => 4 + 11 * k * Math.sin(Math.min(1, t * 1.15) * 1.9);
    this.muscles.gastrocnemius[0].set([V(23, 20, -24), T(19, -24, -36), T(16, -80, -34), T(10, -133, -26)], calf(g), 0.75);
    this.muscles.gastrocnemius[1].set([V(-23, 20, -24), T(-19, -24, -36), T(-16, -80, -34), T(-10, -133, -26)], calf(g), 0.75);

    const { grid: [down, around], reach } = this.a.capsule, cp = this.capsule.geometry.attributes.position;
    for (let k = 0; k < down * around; k++) {
      const polar = Math.floor(k / around) / (down - 1) * Math.PI, turned = (k % around) / around * 2 * Math.PI;
      const r = reach[i][k] * (1 - f) + reach[i + 1][k] * f + this.swell * Math.sin(polar);
      cp.setXYZ(k, r * Math.sin(polar) * Math.cos(turned), r * Math.cos(polar), r * Math.sin(polar) * Math.sin(turned));
    }
    cp.needsUpdate = true;
    this.capsule.geometry.computeVertexNormals();
  }

  // --- Display -----------------------------------------------------------------

  setShown(tissue, value) { this.shown[tissue] = value; this.applyShown(); this.draw(); }

  applyShown() {
    for (const [tissue, meshes] of Object.entries(this.meshes)) {
      const level = this.shown[tissue], ghost = level < 1;
      for (const mesh of meshes) {
        const m = mesh.material, see = tissue === "synovium" ? (this.capsuleOpacity ?? 0.15) * (ghost ? 0.7 : 1.6) : ghost ? 0.22 : 1;
        mesh.visible = level > 0 && !mesh.userData.empty;
        if (m.transparent !== see < 1) { m.transparent = see < 1; m.needsUpdate = true; }
        m.opacity = Math.min(see, 1);
        m.depthWrite = see >= 1;
      }
    }
  }

  setColourBy(mode) {
    this.colourBy = mode;
    for (const { mesh, compartment } of this.cartilages) this.paintCartilage(mesh, compartment);
    this.draw();
  }

  view(name) {
    const d = this.distance ?? 350;
    const [x, z] = { front: [0.32, 1], medial: [1, 0.06], lateral: [-1, 0.06], back: [-0.2, -1] }[name];
    this.controls.target.set(0, -8, 0);
    this.camera.position.set(x, 0.12, z).normalize().multiplyScalar(d).add(this.controls.target);
    this.controls.update();
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.renderer.domElement.parentElement;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    const wanted = w / h < 0.8 ? 350 * 0.8 / (w / h) : 350;
    if (this.distance !== wanted) {
      const offset = this.camera.position.clone().sub(this.controls.target).multiplyScalar(wanted / (this.distance ?? 350));
      this.camera.position.copy(this.controls.target).add(offset);
      this.distance = wanted;
    }
    this.camera.updateProjectionMatrix();
    this.draw();
  }

  draw() {
    if (this.queued) return;
    this.queued = requestAnimationFrame(() => { this.queued = 0; this.renderer.render(this.scene, this.camera); });
  }

  listen(canvas, onPick, onHover) {
    const ray = new THREE.Raycaster(), m = new THREE.Vector2();
    const hit = e => {
      const box = canvas.getBoundingClientRect();
      m.set((e.clientX - box.left) / box.width * 2 - 1, 1 - (e.clientY - box.top) / box.height * 2);
      ray.setFromCamera(m, this.camera);
      const solid = Object.values(this.meshes).flat().filter(x => x.visible && x.material.opacity === 1);
      const first = ray.intersectObjects(solid, false)[0];
      if (first) return first;
      return ray.intersectObjects(Object.values(this.meshes).flat().filter(x => x.visible), false)[0];
    };
    const name = h => {
      if (!h) return null;
      const { tissue, key } = h.object.userData;
      if (key === "tendon") return { tissue: "ligaments", key };
      if (key?.startsWith("cartilage")) return { tissue: "cartilage", key };
      if (tissue === "patella") return { tissue: "bone", key: "bone_patellofemoral" };
      if (tissue === "bone") return { tissue, key: h.point.x > 0 ? "bone_medial" : "bone_lateral" };
      return { tissue, key: key ?? tissue };
    };
    let down;
    canvas.addEventListener("pointerdown", e => { down = [e.clientX, e.clientY]; });
    canvas.addEventListener("pointerup", e => {
      if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) onPick(name(hit(e)));
      down = null;
    });
    canvas.addEventListener("pointermove", e => {
      if (e.buttons || e.pointerType === "touch" || this.busy) return;
      this.busy = true;
      requestAnimationFrame(() => { this.busy = false; onHover(name(hit(e)), e); });
    });
    canvas.addEventListener("pointerleave", () => onHover(null));
  }
}
