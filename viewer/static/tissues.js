// Surfaces made from the user's own scan by tools/outline_mri.py: bone, cartilage and menisci.
import * as THREE from "three";

export const TISSUES = {
  femur: ["Femur", "#d9ccb0"], tibia: ["Tibia", "#cdbd9d"], patella: ["Patella", "#e3d8bf"],
  femoral_cartilage: ["Femoral cartilage", "#6fb7e0"], medial_tibial_cartilage: ["Medial tibial cartilage", "#4fc7a5"], lateral_tibial_cartilage: ["Lateral tibial cartilage", "#9ad36a"], patellar_cartilage: ["Patellar cartilage", "#b79cf0"],
  medial_meniscus: ["Medial meniscus", "#f08a6c"], lateral_meniscus: ["Lateral meniscus", "#f2bb55"],
};
export const THICK = 4; // mm at the dark end of the thickness colours
const thin = new THREE.Color("#f3e3a0"), thick = new THREE.Color("#14507a");

async function unpack(text, Type) {
  const stream = new Blob([Uint8Array.from(atob(text), c => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Type(await new Response(stream).arrayBuffer());
}

// Reads outlines.json and prepares it for the series it belongs to, or returns null if it belongs to none.
export async function read(file, series) {
  const o = JSON.parse(await file.text());
  if (o.format !== "knee_as_software.outlines/1") return null;
  const [n, rows, columns] = o.shape;
  const home = series.find(({ slices: s }) => s.length === n && s[0].rows === rows && s[0].columns === columns && s[0].position?.every((v, i) => Math.abs(v - o.first[i]) < 0.5));
  if (!home) return null;
  const middle = [0, 1, 2].map(i => o.axes[0][i] * (n - 1) / 2 + o.axes[1][i] * (rows - 1) / 2 + o.axes[2][i] * (columns - 1) / 2);
  const parts = {};
  for (const [name, t] of Object.entries(o.tissues)) {
    if (!TISSUES[name]) continue;
    const raw = await unpack(t.points, Int16Array), at = new Float32Array(raw.length);
    for (let i = 0; i < raw.length; i += 3) { at[i] = raw[i] / 100 - middle[0]; at[i + 1] = raw[i + 2] / 100 - middle[2]; at[i + 2] = middle[1] - raw[i + 1] / 100; }
    parts[name] = { label: t.label, at, triangles: await unpack(t.triangles, Uint32Array), thickness: t.thickness && await unpack(t.thickness, Uint16Array), volume: t.volume_ml, mean: t.mean_thickness_mm };
  }
  home.outlines = { parts, labels: await unpack(o.labels, Uint8Array), warnings: o.warnings ?? [], shown: new Set(Object.keys(parts)) };
  return home;
}

// Draws the edge of each shown tissue over a slice.
export function trace(canvas, { labels, parts, shown }, index) {
  const { width: w, height: h } = canvas, size = w * h, from = index * size, g = canvas.getContext("2d"), image = g.getImageData(0, 0, w, h), colour = [];
  for (const name of shown) { const c = new THREE.Color(TISSUES[name][1]).getHex(); colour[parts[name].label] = [c >> 16, c >> 8 & 255, c & 255]; }
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, k = labels[from + i];
    if (colour[k] && (labels[from + i - 1] !== k || labels[from + i + 1] !== k || labels[from + i - w] !== k || labels[from + i + w] !== k)) image.data.set(colour[k], i * 4);
  }
  g.putImageData(image, 0, 0);
}

export function meshes({ parts, shown }, byThickness) {
  const group = new THREE.Group();
  for (const [name, p] of Object.entries(parts)) {
    const g = new THREE.BufferGeometry(), painted = byThickness && p.thickness;
    g.setAttribute("position", new THREE.BufferAttribute(p.at, 3)); g.setIndex(new THREE.BufferAttribute(p.triangles, 1)); g.computeVertexNormals();
    if (painted) {
      const c = new Float32Array(p.at.length), mix = new THREE.Color();
      p.thickness.forEach((t, i) => mix.copy(thin).lerp(thick, Math.min(1, t / 100 / THICK)).toArray(c, i * 3));
      g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    }
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: painted ? "#fff" : TISSUES[name][1], vertexColors: !!painted, roughness: /cartilage|menis/.test(name) ? 0.4 : 0.75, side: THREE.DoubleSide }));
    mesh.name = name; mesh.visible = shown.has(name); group.add(mesh);
  }
  return group;
}
