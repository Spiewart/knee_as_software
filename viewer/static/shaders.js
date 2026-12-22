// Shared shader code: one block of 3D noise, and the surface patterns built from it.
//
// How much damage there is comes from the model, one number per compartment. Where it
// sits and what it looks like (cracks, blisters, defects) is an illustration: worn first
// in the load-bearing zone, and arranged so that the average thickness stays the model's.
import * as THREE from "three";

const SIZE = 64, CELLS = 5; // 64 voxels across a block that repeats every 24 mm
let noise;

function hash(x, y, z, k) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647) ^ Math.imul(k, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const wrap = (v, n) => ((v % n) + n) % n;

// Red: distance to the nearest crack line (0 on the line). Green: soft cloudy noise.
export function noiseVolume() {
  if (noise) return noise;
  const data = new Uint8Array(SIZE ** 3 * 2), seeds = [];
  for (let i = 0; i < CELLS ** 3; i++) seeds.push([0, 1, 2].map(k => hash(i, 7, 13, k)));
  const lattice = (n, k) => { const g = new Float32Array(n ** 3); for (let i = 0; i < g.length; i++) g[i] = hash(i, n, 3, k); return g; };
  const octaves = [[4, 0.4], [9, 0.32], [21, 0.28]].map(([n, a], k) => ({ n, a, g: lattice(n, k) }));
  const s = t => t * t * (3 - 2 * t);
  let o = 0;
  for (let z = 0; z < SIZE; z++) for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const p = [x, y, z].map(v => v / SIZE * CELLS), c = p.map(Math.floor);
    let near = 9, next = 9;
    for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
      const q = seeds[wrap(c[0] + i, CELLS) + CELLS * (wrap(c[1] + j, CELLS) + CELLS * wrap(c[2] + k, CELLS))];
      const dx = c[0] + i + q[0] - p[0], dy = c[1] + j + q[1] - p[1], dz = c[2] + k + q[2] - p[2], d = dx * dx + dy * dy + dz * dz;
      if (d < near) { next = near; near = d; } else if (d < next) next = d;
    }
    let cloud = 0;
    for (const { n, a, g } of octaves) {
      const fx = x / SIZE * n, fy = y / SIZE * n, fz = z / SIZE * n, i = Math.floor(fx), j = Math.floor(fy), k = Math.floor(fz);
      const u = s(fx - i), v = s(fy - j), w = s(fz - k), at = (a1, b1, c1) => g[(i + a1) % n + n * ((j + b1) % n + n * ((k + c1) % n))];
      const mix = (l, r, t) => l + (r - l) * t;
      cloud += a * mix(mix(mix(at(0, 0, 0), at(1, 0, 0), u), mix(at(0, 1, 0), at(1, 1, 0), u), v), mix(mix(at(0, 0, 1), at(1, 0, 1), u), mix(at(0, 1, 1), at(1, 1, 1), u), v), w);
    }
    data[o++] = Math.min(255, (Math.sqrt(next) - Math.sqrt(near)) * 400);
    data[o++] = Math.min(255, Math.max(0, (cloud - 0.5) * 2 + 0.5) * 255);
  }
  noise = new THREE.Data3DTexture(data, SIZE, SIZE, SIZE);
  Object.assign(noise, { format: THREE.RGFormat, type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, unpackAlignment: 1, needsUpdate: true });
  return noise;
}

// Same formula as GLSL's wear() without cracks: share of thickness left at wear rank r.
export function remaining(fraction, rank) {
  const f = Math.min(Math.max(fraction, 0.001), 1), a = f > 2 / 3 ? 3 * (1 - f) : 1 / (2.25 * f * f);
  return 1 - Math.min(1, a * rank * rank);
}

export const NOISE = /* glsl */`
precision highp sampler3D;
uniform sampler3D uNoise;
vec2 tissue(vec3 mm) { return texture(uNoise, mm / 24.0).rg; }
float crackLine(float d, float width) { return 1.0 - smoothstep(0.0, width, d); }
`;

// uWear: x thickness fraction, y collagen, z proteoglycan, w full half-thickness in mm.
// Rank runs from 0 (last to wear) to 1 (first), evenly over the compartment's area, so
// that loss = A r^2, cut off at bare bone, averages to exactly the model's loss.
export const WEAR = /* glsl */`
uniform vec4 uWear;
struct Wear { float left; float crack; float soft; };
Wear wear(vec3 p, float rank) {
  float f = clamp(uWear.x, 0.001, 1.0);
  float a = f > 0.6667 ? 3.0 * (1.0 - f) : 1.0 / (2.25 * f * f);
  Wear w;
  w.left = 1.0 - min(1.0, a * rank * rank);
  vec2 n = tissue(p * 1.35), m = tissue(p * 3.1 + 7.0);
  float hurt = clamp((1.0 - uWear.y) * 1.15, 0.0, 1.0);
  float zone = smoothstep(1.0 - 1.25 * hurt, 1.45 - 1.0 * hurt, rank + 0.4 * (n.g - 0.5));
  // Fissures open and close along their length, so they stay separate lines, not a mosaic.
  float open = smoothstep(0.62 - 0.18 * hurt, 0.8 - 0.14 * hurt, tissue(p * 0.7 + 3.0).g + 0.25 * (m.g - 0.5));
  float deep = crackLine(n.r, 0.13 + 0.07 * hurt) * open, fine = crackLine(m.r, 0.22) * 0.35;
  w.crack = zone * max(deep, fine * smoothstep(0.25, 0.7, hurt)) * step(0.001, hurt);
  w.soft = clamp((1.0 - uWear.z) * 1.4, 0.0, 1.0) * smoothstep(0.0, 1.0, rank + 0.35 * (n.g - 0.5));
  w.left *= 1.0 - zone * deep * step(0.001, hurt) * (0.22 + 0.78 * hurt);
  w.left += w.soft * w.left * 0.16 * (m.g - 0.5) * (1.0 - hurt * 0.5);
  w.left = clamp(w.left, 0.0, 1.1);
  return w;
}
`;

// Tilt the shading normal by a height given in mm.
export const BUMP = /* glsl */`
vec3 tilt(vec3 at, vec3 n, float height, float face) {
  vec3 dx = dFdx(at), dy = dFdy(at), r1 = cross(dy, n), r2 = cross(n, dx);
  float det = dot(dx, r1) * face;
  vec3 g = sign(det) * (dFdx(height) * r1 + dFdy(height) * r2);
  float spread = max(length(dx), length(dy)); // slivers seen edge-on cover too much per pixel
  return normalize(mix(normalize(abs(det) * n - g), n, smoothstep(0.6, 1.2, spread)));
}
`;

// Build a standard material with extra code at fixed points.
export function patched(options, uniforms, { vertexHead = "", vertex = "", head = "", colour = "", height = "" }) {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0, side: THREE.DoubleSide, ...options });
  uniforms.uNoise = { value: noiseVolume() };
  material.userData.uniforms = uniforms;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>\n${NOISE}\nvarying vec3 vRest;\n${vertexHead}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nvRest = position;\n${vertex}`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\n${NOISE}\n${BUMP}\nvarying vec3 vRest;\n${head}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\nfloat heightMm = 0.0; float rough = 0.0;\n${colour}`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + rough, 0.05, 1.0);")
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n${height}\nheightMm *= smoothstep(0.02, 0.4, abs(dot(normal, normalize(vViewPosition)))); // calm at grazing angles
normal = tilt(-vViewPosition, normal, heightMm, faceDirection);`);
  };
  material.customProgramCacheKey = () => vertexHead + vertex + head + colour + height;
  return material;
}

// --- Looks ---------------------------------------------------------------------

export const boneMaterial = () => patched({ vertexColors: true, roughness: 0.72 }, {}, {
  colour: /* glsl */`
    vec2 a = tissue(vRest * 0.8), b = tissue(vRest * 3.4);
    diffuseColor.rgb *= 0.80 + 0.26 * a.g + 0.08 * b.g;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.52, 0.33, 0.2), 0.16 * smoothstep(0.55, 0.9, a.g * b.g * 2.0));`,
  height: "heightMm = 0.45 * a.g + 0.05 * b.g;",
});

export const cartilageMaterial = uniforms => patched({ roughness: 0.24 }, { uTint: { value: new THREE.Color() }, uMapped: { value: 0 }, ...uniforms }, {
  vertexHead: `${WEAR}\nattribute vec2 aCover; varying vec2 vCover;`,
  vertex: `vCover = aCover;\ntransformed += normal * (uWear.w * aCover.x * wear(position, aCover.y).left + 0.03);`,
  head: `${WEAR}\nuniform vec3 uTint; uniform float uMapped; varying vec2 vCover;`,
  colour: /* glsl */`
    Wear w = wear(vRest, vCover.y);
    if (vCover.x < 0.2 || w.left < 0.035) discard;
    float hurt = clamp(1.0 - uWear.y, 0.0, 1.0), thin = 1.0 - w.left;
    vec2 grain = tissue(vRest * vec3(5.0, 5.0, 1.6));
    vec3 healthy = vec3(0.60, 0.75, 0.80), tired = vec3(0.74, 0.62, 0.33), under = vec3(0.72, 0.50, 0.34);
    vec3 look = mix(healthy, tired, clamp(0.65 * w.soft + 0.45 * hurt * smoothstep(-0.5, 1.0, vCover.y + 0.5 * (grain.g - 0.5)), 0.0, 1.0));
    look = mix(look, under, smoothstep(0.45, 1.0, thin) * 0.75);
    look *= 1.0 + 0.10 * (grain.g - 0.5) * (0.4 + hurt);
    diffuseColor.rgb = mix(look, uTint, uMapped);
    diffuseColor.rgb *= 1.0 - 0.72 * w.crack;
    rough = 0.45 * clamp(w.soft + hurt * vCover.y, 0.0, 1.0);`,
  height: "heightMm = uWear.w * w.left * 1.4 + 0.07 * hurt * smoothstep(0.3, 0.9, vCover.y) * grain.g;",
});

// Cords: vCord = (distance around, distance along, 1 for muscle and 0 for tendon, 1 on a cut face).
const CORD = "varying vec4 vCord;";
export const cordMaterial = uniforms => patched({ roughness: 0.42 }, { uTendon: { value: new THREE.Color("#e9e2cd") }, uFat: { value: 0 }, ...uniforms }, {
  vertexHead: `attribute vec4 aCord; ${CORD}`, vertex: "vCord = aCord;",
  head: `${CORD}\nuniform vec3 uTendon; uniform float uFat;`,
  colour: /* glsl */`
    float meat = smoothstep(0.15, 0.65, vCord.z);
    vec2 q = vCord.xy;
    float wave = 0.18 * sin(q.y * 1.7 + 0.8 * sin(q.x)) * (1.0 - meat);
    vec2 bundle = tissue(vec3(q.x * 1.5 + wave, q.y * 0.07, 3.0)), fibre = tissue(vec3(q.x * 5.0 + wave * 3.0, q.y * 0.16, 11.0));
    vec2 fascicle = tissue(vec3(q.x * 1.25, q.y * 0.085, 17.0)), cut = tissue(vRest.xzy * 1.4);
    float seam = mix(crackLine(fascicle.r, 0.3), crackLine(cut.r, 0.28), vCord.w);
    float streak = smoothstep(0.78 - 0.42 * uFat, 0.92 - 0.3 * uFat, mix(tissue(vec3(q.x * 0.9, q.y * 0.12, 5.0)).g, cut.g, vCord.w)) * step(0.01, uFat);
    vec3 tendon = uTendon * (0.72 + 0.26 * bundle.g + 0.22 * fibre.g) * (1.0 - 0.22 * crackLine(bundle.r, 0.2));
    vec3 muscle = mix(vec3(0.27, 0.035, 0.03), vec3(0.42, 0.08, 0.065), fibre.g) * (0.8 + 0.35 * fascicle.g);
    muscle = mix(muscle, vec3(0.62, 0.34, 0.27), 0.45 * seam);
    muscle = mix(muscle, vec3(0.80, 0.62, 0.30), 0.75 * streak);
    diffuseColor.rgb = mix(tendon, muscle, meat);
    rough = 0.12 * meat;`,
  height: "heightMm = mix(0.22 * bundle.g + 0.10 * fibre.g, 0.55 * (1.0 - seam) * (1.0 - vCord.w) + 0.12 * fibre.g, meat);",
});

// vRim = (along the arc in mm, share across from inner to outer edge, share along the arc, share removed by surgery there)
export const TEAR = /* glsl */`
uniform vec4 uTear; // x quality 0-1, y arc length, z where the main tear is
varying vec4 vRim;
bool missing(vec4 rim) {
  float bad = clamp(1.0 - uTear.x, 0.0, 1.0);
  if (bad < 0.02) return false;
  float body = smoothstep(0.08, 0.16, min(rim.z, 1.0 - rim.z)), n = tissue(vec3(rim.x * 1.1, 2.0, 5.0)).g, m = tissue(vec3(rim.x * 3.0, rim.y * 6.0, 9.0)).g;
  if (rim.y < rim.w + body * bad * (0.55 * (n - 0.15) + 0.25 * (m - 0.4))) return true; // frayed inner edge
  float tuft = tissue(vec3(rim.x * 7.0, rim.y * 2.2, 13.0)).g; // threads hanging from the frayed edge
  if (rim.y < rim.w + body * (0.05 * smoothstep(0.02, 0.1, bad) + 0.42 * bad) * smoothstep(0.40, 0.72, tuft)) return true;
  float reach = rim.w + (1.0 - rim.w) * min(0.92, 1.5 * max(bad - 0.04, 0.0)), jag = 1.6 * (tissue(vec3(3.0, rim.y * 14.0, 1.0)).g - 0.5);
  float gap = (0.25 + 1.5 * bad) * (1.0 - 0.8 * rim.y / max(reach, 0.01));
  gap *= smoothstep(0.04, 0.2, bad); // tears start at the inner edge and grow
  if (rim.y < reach && abs(rim.x - uTear.z * uTear.y - jag - 5.0 * bad * rim.y * rim.y) < gap) return true;
  float later = smoothstep(0.35, 0.75, bad);
  return rim.y < rim.w + (reach - rim.w) * 0.85 * later && abs(rim.x - (uTear.z - 0.2) * uTear.y + jag) < gap * 0.7 * later;
}
`;
// uAged: x aging, y disease beside it, z degeneration of its matrix, all 0 to 1.
export const meniscusMaterial = uniforms => patched({ roughness: 0.34 }, uniforms, {
  vertexHead: "attribute vec4 aRim; varying vec4 vRim;", vertex: "vRim = aRim;", head: `${TEAR}\nuniform vec3 uAged;`,
  colour: /* glsl */`
    if (missing(vRim)) discard;
    float bad = clamp(1.0 - uTear.x, 0.0, 1.0), across = vRim.y * 9.0; // mm
    float calm = 1.0 - smoothstep(0.05, 0.22, fwidth(across)); // no relief finer than a pixel
    vec2 cloud = tissue(vRest * 0.8), blot = tissue(vRest * 1.3), grit = tissue(vRest * 5.0);
    float back = 0.5 + 0.5 * smoothstep(0.1, 0.45, vRim.z); // the front horn is spared longest
    float tired = clamp(uAged.z * back, 0.0, 1.0), ill = clamp(uAged.y * back, 0.0, 1.0);
    // Hoop bundles run with the rim and lose their order as the matrix degenerates. Tie fibers cross them.
    float astray = tired * 1.6 * (cloud.g - 0.5);
    vec2 bundle = tissue(vec3(vRim.x * 0.09, across * 2.3 + astray * 3.0, 4.0)), hoop = tissue(vec3(vRim.x * 0.22, across * 6.5 + astray * 5.0, 8.0)), tie = tissue(vec3(vRim.x * 1.9 + astray, across * 0.22, 15.0));
    float seam = crackLine(bundle.r, 0.2), order = 1.0 - 0.55 * tired;
    vec3 white = vec3(0.88, 0.84, 0.74), red = vec3(0.70, 0.33, 0.27), straw = vec3(0.80, 0.63, 0.33), brown = vec3(0.50, 0.33, 0.17);
    vec3 look = mix(white, straw, clamp(tired * (0.55 + 0.9 * (cloud.g - 0.3)), 0.0, 0.9));
    look = mix(look, brown, clamp(ill * smoothstep(0.42, 0.72, blot.g) * 0.85, 0.0, 0.8));
    look = mix(look, red, 0.72 * smoothstep(0.66, 1.0, vRim.y + 0.12 * (tie.g - 0.5)));
    look *= 0.70 + (0.26 * bundle.g + 0.26 * hoop.g) * order + 0.24 * (1.0 - order);
    look *= 1.0 - 0.34 * seam * order;
    look = mix(look, vec3(0.95, 0.92, 0.84), 0.22 * crackLine(tie.r, 0.12) * order * smoothstep(0.2, 0.6, vRim.y));
    // Splits along the bundles: first at the inner rim, then spreading outward.
    float reach = smoothstep(1.02 - 1.15 * ill, 1.35 - 1.0 * ill, 1.0 - vRim.y + 0.5 * (blot.g - 0.5)) * smoothstep(0.03, 0.2, ill);
    vec2 split = tissue(vec3(vRim.x * 0.5 + 3.0 * astray, across * 2.6, 21.0)), nick = tissue(vec3(vRim.x * 2.6, across * 0.9, 27.0));
    float cracked = reach * max(crackLine(split.r, 0.13 + 0.12 * ill), 0.8 * crackLine(nick.r, 0.10) * smoothstep(0.25, 0.6, ill));
    float pulp = reach * smoothstep(0.3, 0.75, ill) * grit.g; // shredded surface
    look = mix(look, vec3(0.90, 0.80, 0.60), 0.35 * pulp); look *= 1.0 - 0.7 * cracked;
    float chalk = smoothstep(0.70, 0.78, grit.g) * smoothstep(0.5, 0.65, cloud.g) * smoothstep(0.35, 0.8, ill); // calcium
    diffuseColor.rgb = mix(look, vec3(0.97), chalk);
    rough = 0.3 * tired + 0.35 * reach;`,
  height: "heightMm = calm * ((0.30 * bundle.g - 0.09 * seam + 0.07 * hoop.g) * order + 0.05 * crackLine(tie.r, 0.12) + 0.35 * tired * cloud.g - 0.24 * cracked + 0.22 * pulp + 0.10 * chalk);",
});

export const synoviumMaterial = uniforms => patched({ roughness: 0.28, transparent: true, depthWrite: false }, { uHot: { value: 0 }, ...uniforms }, {
  head: "uniform float uHot;",
  colour: /* glsl */`
    vec2 v = tissue(vRest * 0.55), w = tissue(vRest * 1.6), villi = tissue(vRest * 4.0);
    float vessel = max(crackLine(v.r, 0.10), 0.7 * crackLine(w.r, 0.12 + 0.1 * uHot) * smoothstep(0.05, 0.4, uHot + 0.15));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.02, 0.04), vessel * (0.35 + 0.6 * uHot));
    diffuseColor.a *= 1.0 + 1.1 * vessel + 0.8 * uHot * villi.g;
    rough = -0.1;`,
  height: "heightMm = 0.5 * w.g + 1.3 * uHot * villi.g;",
});
