// The user's own scan as a block that can be turned and cut at any angle. Its axes match
// the model's (x to the patient's left, y up, z forward), so the two can turn together.
import * as THREE from "three";
import { OrbitControls } from "./vendor/OrbitControls.js";
import { TISSUES, meshes } from "./tissues.js";

export const CUTS = { sagittal: ["Sagittal", [1, 0, 0]], coronal: ["Coronal", [0, 0, 1]], axial: ["Axial", [0, 1, 0]], here: ["Facing you", null] };
export const LOOKS = { knee: "MRI knee", tissues: "Surfaces", solid: "Block", glow: "See-through" };
const MODE = { solid: 0, glow: 1, tissues: 2, knee: 3 };
const V = (...a) => new THREE.Vector3(...a);
const world = ([l, p, s]) => V(l, s, -p); // DICOM's left, back, up

// Can these slices be stacked into a block? They must share a size and direction.
export function stackable({ slices }) {
  const [a] = slices, last = slices.at(-1);
  return slices.length > 7 && Math.abs(last.along - a.along) > 1
    && slices.every(s => s.rows === a.rows && s.columns === a.columns && s.normal.every((n, i) => Math.abs(n - a.normal[i]) < 0.02));
}

const fragment = /* glsl */`
precision highp sampler3D;
uniform sampler3D uMap, uShown, uLabel;
uniform vec3 uTint[10];
uniform float uAround, uTinted, uQuick;
uniform mat4 uToBox, uView;
uniform vec3 uSize, uUp, uEye, uCutNormal, uTexel;
uniform float uCutAt, uCutting, uAir, uBright, uGlow;
varying vec3 vWorld;
float at(vec3 p) { return textureLod(uMap, p, 0.0).r; }
float soft(vec3 p) { return textureLod(uMap, p, 1.0).r; }
float shown(vec3 p) { return textureLod(uShown, p, 1.0).r; }
// The knee built from the scan's own voxels: light passes through each one according to how bright it is,
// so the outer few millimetres of every tissue shape what is seen.
vec4 knee(vec3 from, vec3 step1, vec3 ray, float t0, float t1, bool onCut) {
  vec3 sum = vec3(0.0); float clear = 1.0, light = 1.0, t = t0, was = 0.0, dt = 0.45 + 0.55 * uQuick;
  t += dt * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453); // hides the steps
  bool face = onCut, met = false;
  for (int i = 0; i < 560; i++) {
    if (t > t1 || clear < 0.02) break;
    vec3 p = from + step1 * t;
    if (uAround < 0.01 && !face && textureLod(uShown, p, 3.0).r < 0.004) { t += 2.5; continue; }
    float in1 = smoothstep(0.38, 0.62, shown(p)), v = min(1.0, at(p) * uBright);
    if (in1 > 0.01) {
      if (!met && in1 > 0.4) {
        met = true;
        if (!face) {
          vec3 e = uTexel * 1.6, g = vec3(shown(p + vec3(e.x, 0, 0)) - shown(p - vec3(e.x, 0, 0)), shown(p + vec3(0, e.y, 0)) - shown(p - vec3(0, e.y, 0)), shown(p + vec3(0, 0, e.z)) - shown(p - vec3(0, 0, e.z)));
          vec3 n = -normalize(transpose(mat3(uToBox)) * g + 1e-6), lamp = normalize(-ray + 0.55 * uUp);
          light = 0.34 + 0.86 * max(0.0, dot(n, lamp)) + 0.22 * pow(max(0.0, dot(reflect(ray, n), lamp)), 24.0);
        }
      }
      float grey = pow(v, 0.6), a = 1.0 - exp(-dt * in1 * (face ? 40.0 : 0.1 + 2.1 * v));
      vec3 c = vec3(face ? v : grey * 0.95) * light;
      if (uTinted > 0.5) c *= uTint[int(textureLod(uLabel, p, 0.0).r * 255.0 + 0.5)];
      sum += clear * a * c; clear *= 1.0 - a;
      if (!met && clear < 0.5) met = true;
    } else {
      met = false;
      if (uAround > 0.0 && v > uAir) {
        float a = 1.0 - exp(-dt * (1.0 - in1) * uAround * uAround * (face ? 40.0 : 1.4) * v);
        sum += clear * a * vec3(v); clear *= 1.0 - a;
      }
    }
    face = false; t += dt;
  }
  return vec4(sum, 1.0 - clear);
}
void main() {
  gl_FragDepth = gl_FragCoord.z;
  vec3 ray = normalize(vWorld - uEye);
  vec3 from = (uToBox * vec4(uEye, 1.0)).xyz, step1 = (uToBox * vec4(ray, 0.0)).xyz; // box coordinates per mm
  vec3 a = -from / step1, b = (1.0 - from) / step1, near = min(a, b), far = max(a, b);
  float t0 = max(0.0, max(near.x, max(near.y, near.z))), t1 = min(far.x, min(far.y, far.z));
  if (uGlow > 1.5 && uGlow < 2.5) { // one slice of the scan, standing among the tissue surfaces
    if (uCutting < 0.5) discard;
    float t = (uCutAt - dot(uEye, uCutNormal)) / dot(ray, uCutNormal);
    vec3 p = from + step1 * t;
    if (t < t0 || t > t1 || soft(p) < uAir * 0.6) discard;
    vec4 seen = uView * vec4(uEye + ray * t, 1.0);
    gl_FragDepth = 0.5 * seen.z / seen.w + 0.5;
    gl_FragColor = vec4(vec3(min(1.0, at(p) * uBright)), 1.0); return;
  }
  float onCut = 0.0;
  if (uCutting > 0.5) { // drop everything on the near side of the plane
    float down = dot(ray, uCutNormal), t = (uCutAt - dot(uEye, uCutNormal)) / down, inside = dot(uEye + ray * t0, uCutNormal) - uCutAt;
    if (down < 0.0) { if (inside > 0.0) { t0 = t; onCut = 1.0; } }
    else { if (inside > 0.0) discard; t1 = min(t1, t); }
  }
  if (t0 >= t1) discard;
  if (uGlow > 2.5) { vec4 c = knee(from, step1, ray, t0, t1, onCut > 0.5); if (c.a < 0.01) discard; gl_FragColor = vec4(c.rgb, 1.0); return; }
  vec3 start = from + step1 * (t0 + 0.01);
  if (uGlow > 0.5) {
    float best = 0.0, dt = (t1 - t0) / 220.0;
    for (int i = 0; i < 220; i++) { float s = float(i) + 0.5; best = max(best, at(from + step1 * (t0 + s * dt)) * exp(-s * dt * 0.006)); }
    gl_FragColor = vec4(vec3(pow(min(1.0, best * uBright), 1.5)), 1.0); return;
  }
  // The cut face, and the ends where the scan stops inside the leg, show the picture itself.
  if (onCut > 0.5 || textureLod(uMap, start, 4.0).r > uAir * 1.3) { gl_FragColor = vec4(vec3(min(1.0, at(start) * uBright)), 1.0); return; }
  float dt = max(0.5, (t1 - t0) / 380.0), t = t0;
  for (int i = 0; i < 380; i++) {
    t += dt;
    if (t > t1) discard;
    if (soft(from + step1 * t) > uAir) {
      float lo = t - dt, hi = t;
      for (int k = 0; k < 5; k++) { float m = 0.5 * (lo + hi); if (soft(from + step1 * m) > uAir) hi = m; else lo = m; }
      vec3 p = from + step1 * hi, e = uTexel * 2.0;
      vec3 g = vec3(soft(p + vec3(e.x, 0, 0)) - soft(p - vec3(e.x, 0, 0)), soft(p + vec3(0, e.y, 0)) - soft(p - vec3(0, e.y, 0)), soft(p + vec3(0, 0, e.z)) - soft(p - vec3(0, 0, e.z)));
      vec3 n = -normalize(transpose(mat3(uToBox)) * g + 1e-6);
      float light = 0.2 + 0.75 * max(0.0, dot(n, normalize(-ray + vec3(0.2, 0.5, 0.1))));
      gl_FragColor = vec4(vec3(0.62, 0.6, 0.57) * light, 1.0); return;
    }
  }
  discard;
}`;

const LABELLED = ["patellar_cartilage", "femoral_cartilage", "medial_tibial_cartilage", "lateral_tibial_cartilage", "medial_meniscus", "lateral_meniscus", "femur", "tibia", "patella"]; // labels 1 to 9

export class Volume {
  // onTurn is told when the user turns the block.
  constructor(canvas, onTurn) {
    this.canvas = canvas; this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true });
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(30, 1, 1, 3000);
    this.controls = new OrbitControls(this.camera, canvas);
    Object.assign(this.controls, { enableDamping: false, minDistance: 60, maxDistance: 900 });
    this.controls.addEventListener("change", () => { this.moving = true; clearTimeout(this.rest); this.rest = setTimeout(() => { this.moving = false; this.draw(); }, 180); this.draw(); if (!this.led) onTurn?.(this); });
    this.material = new THREE.ShaderMaterial({ side: THREE.BackSide, fragmentShader: fragment,
      vertexShader: "varying vec3 vWorld; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
      uniforms: { uMap: { value: null }, uToBox: { value: new THREE.Matrix4() }, uView: { value: new THREE.Matrix4() }, uEye: { value: V() }, uSize: { value: V() }, uTexel: { value: V() }, uCutNormal: { value: V(1, 0, 0) },
        uCutAt: { value: 0 }, uCutting: { value: 1 }, uAir: { value: 0.12 }, uBright: { value: 1 }, uGlow: { value: 0 }, uUp: { value: V(0, 1, 0) }, uAround: { value: 0 }, uTinted: { value: 0 }, uQuick: { value: 0 }, uShown: { value: null }, uLabel: { value: null },
        uTint: { value: [V(1, 1, 1), ...LABELLED.map(k => { const c = new THREE.Color(TISSUES[k][1]), m = Math.max(c.r, c.g, c.b); return V(c.r / m, c.g / m, c.b / m); })] } } });
    this.box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0.5, 0.5, 0.5), this.material); this.box.matrixAutoUpdate = false; this.box.frustumCulled = false;
    this.scene.add(this.box);
    this.lamp = new THREE.DirectionalLight("#fff", 2.2); this.scene.add(this.lamp, new THREE.HemisphereLight("#fff", "#555b60", 1.3));
    this.cut = "sagittal"; this.depth = 0.5;
    this.watch = new ResizeObserver(() => this.draw()); this.watch.observe(canvas.parentElement);
  }

  load({ slices, window: [lo, hi] }) {
    const [first] = slices, { rows, columns, spacing, direction } = first, n = slices.length, size = rows * columns, data = new Uint8Array(size * n), scale = 215 / Math.max(1, hi - lo);
    slices.forEach((s, k) => { const v = s.values; for (let i = 0, o = k * size; i < size; i++, o++) data[o] = Math.max(0, Math.min(255, (v[i] - lo) * scale)); });
    this.map?.dispose();
    const map = this.map = new THREE.Data3DTexture(data, columns, rows, n);
    Object.assign(map, { format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, unpackAlignment: 1, needsUpdate: true });
    // From box coordinates (0 to 1 along columns, rows and slices) to millimetres around the centre.
    const right = world(direction.slice(0, 3)).multiplyScalar(columns * spacing[1]), down = world(direction.slice(3)).multiplyScalar(rows * spacing[0]);
    const gap = (slices.at(-1).along - first.along) / (n - 1), through = world(first.normal).multiplyScalar(gap * n);
    const centre = right.clone().add(down).add(through).multiplyScalar(-0.5);
    this.box.matrix.makeBasis(right, down, through).setPosition(centre); this.box.matrixWorldNeedsUpdate = true;
    const u = this.material.uniforms;
    u.uMap.value = map; u.uToBox.value.copy(this.box.matrix).invert(); u.uTexel.value.set(1 / columns, 1 / rows, 1 / n);
    this.reach = Math.hypot(right.length(), down.length(), through.length()) / 2;
    this.axes = [right, down, through];
    if (!this.placed) { this.placed = true; this.face(V(0.75, 0.25, 0.8)); }
    this.set({});
  }

  // How far the box extends along a direction, from its centre.
  extent(n) { return this.axes.reduce((s, a) => s + Math.abs(a.dot(n)) / 2, 0); }
  set(change) {
    if (change.cut === "here") this.normal = this.camera.position.clone().sub(this.controls.target).normalize();
    const { look, ...rest } = change; Object.assign(this, rest);
    const u = this.material.uniforms, axis = CUTS[this.cut]?.[1], n = axis ? V(...axis) : this.normal;
    u.uCutting.value = this.cut === "none" ? 0 : 1;
    // Cut away the half that faces the viewer when the cut is chosen.
    if (change.cut && n) this.sign = Math.sign(n.dot(this.camera.position)) || 1;
    if (n) { const s = this.sign ?? 1; u.uCutNormal.value.copy(n).multiplyScalar(s); u.uCutAt.value = (2 * this.depth - 1) * this.extent(n) * s; }
    if (change.look) { u.uGlow.value = MODE[change.look]; if (this.group) this.group.visible = change.look === "tissues"; }
    if (change.bright) u.uBright.value = change.bright;
    this.draw();
  }
  get look() { return Object.keys(MODE)[this.material.uniforms.uGlow.value]; }
  // Which outlined tissues the knee is built from. Needs the outlines' label for every voxel.
  build(outlines) {
    const u = this.material.uniforms, { image: { width, height, depth } } = this.map, texture = (data, smooth) => Object.assign(new THREE.Data3DTexture(data, width, height, depth), { format: THREE.RedFormat, type: THREE.UnsignedByteType,
      minFilter: smooth ? THREE.LinearMipmapLinearFilter : THREE.NearestFilter, magFilter: smooth ? THREE.LinearFilter : THREE.NearestFilter, generateMipmaps: smooth, unpackAlignment: 1, needsUpdate: true });
    const on = new Uint8Array(256); if (outlines) for (const k of outlines.shown) on[outlines.parts[k].label] = 255;
    const labels = outlines?.labels ?? new Uint8Array(width * height * depth);
    if (this.labelled !== labels) { this.labelled = labels; u.uLabel.value?.dispose(); u.uLabel.value = texture(labels, false); }
    u.uShown.value?.dispose(); u.uShown.value = texture(labels.map(k => on[k]), true);
    this.draw();
  }
  tissues(outlines, byThickness) { // surfaces made from this scan, or null to clear them
    this.group?.traverse(m => { m.geometry?.dispose(); m.material?.dispose(); }); this.group?.removeFromParent();
    this.group = outlines && meshes(outlines, byThickness);
    if (this.group) { this.group.visible = this.look === "tissues"; this.scene.add(this.group); }
    this.draw();
  }
  probe(x, y) { // the tissue surface at a point on screen (-1 to 1 each way)
    if (!["tissues", "knee"].includes(this.look) || !this.group) return null;
    this.ray ??= new THREE.Raycaster(); this.ray.setFromCamera(new THREE.Vector2(x, y), this.camera);
    const u = this.material.uniforms, cut = this.look === "knee" && u.uCutting.value > 0.5;
    const hit = this.ray.intersectObjects(this.group.children.filter(m => m.visible), false).find(h => !cut || h.point.dot(u.uCutNormal.value) < u.uCutAt.value);
    return hit && { name: hit.object.name, vertex: hit.face.a };
  }
  get millimetres() { const axis = CUTS[this.cut]?.[1], n = axis ? V(...axis) : this.normal; return n ? (2 * this.depth - 1) * this.extent(n) : 0; }

  face(direction, up = V(0, 1, 0)) { // turn without telling the other view
    this.led = true;
    const far = this.turned ? this.camera.position.length() : 2.8 * this.reach;
    this.camera.position.copy(direction).setLength(far); this.camera.up.copy(up); this.turned = true;
    this.controls.target.set(0, 0, 0); this.controls.update(); this.led = false; this.draw();
  }
  draw() { if (!this.queued) this.queued = requestAnimationFrame(() => { this.queued = 0; this.render(); }); }
  render() {
    const { clientWidth: w, clientHeight: h } = this.canvas.parentElement;
    if (!w || !h || !this.map) return;
    const ratio = this.moving ? 0.8 : Math.min(devicePixelRatio, 1.5);
    this.renderer.setPixelRatio(ratio); this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.fov = w < h ? 2 * Math.atan(Math.tan(Math.PI / 12) * h / w) * 180 / Math.PI : 30; this.camera.updateProjectionMatrix();
    this.material.uniforms.uEye.value.copy(this.camera.position);
    this.camera.updateMatrixWorld(); this.material.uniforms.uView.value.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this.lamp.position.copy(this.camera.position).add(this.camera.up.clone().multiplyScalar(120));
    this.material.uniforms.uUp.value.copy(this.camera.up); this.material.uniforms.uQuick.value = this.moving ? 1 : 0;
    this.renderer.render(this.scene, this.camera);
    this.onDraw?.();
  }
  // Where to write A, P, S, I, L and R, in pixels, and whether they would sit on top of the block.
  letters() {
    const { clientWidth: w, clientHeight: h } = this.canvas.parentElement, eye = this.camera.position.clone().normalize();
    return Object.entries({ L: [1, 0, 0], R: [-1, 0, 0], S: [0, 1, 0], I: [0, -1, 0], A: [0, 0, 1], P: [0, 0, -1] }).map(([k, d]) => {
      const p = V(...d).multiplyScalar(this.extent(V(...d)) + 8).project(this.camera);
      return [k, (p.x + 1) / 2 * w, (1 - p.y) / 2 * h, Math.abs(V(...d).dot(eye)) > 0.72];
    });
  }
  dispose() { cancelAnimationFrame(this.queued); clearTimeout(this.rest); this.watch.disconnect(); this.controls.dispose(); this.tissues(null); cancelAnimationFrame(this.queued); this.map?.dispose(); for (const k of ["uShown", "uLabel"]) this.material.uniforms[k].value?.dispose(); this.material.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss(); this.map = null; }
}
