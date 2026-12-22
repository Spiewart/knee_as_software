// Simulated MRI: cuts the same shapes the 3D view shows and gives each tissue a grey level.
//
// Pass 1 finds what lies on the slice. Looking along the slice's normal from the slice
// itself, a pixel is inside a closed shape when it sees one more back face than front face.
// Pass 2 turns those masks into a picture. The grey levels are
// set to look like real scans. They are not a physical simulation of the signal, and
// nothing should be measured from them.
import * as THREE from "three";
import { NOISE, TEAR, WEAR, noiseVolume } from "./shaders.js";

const N = 512, FOV = 150; // pixels and mm
export const PLANES = {
  sagittal: { label: "Sagittal", axis: 0, lo: -46, hi: 46, start: 22, right: [0, 0, -1], up: [0, 1, 0], centre: [0, -10, -4], sides: ["A", "P", "S", "I"], step: 0.7 },
  coronal: { label: "Coronal", axis: 2, lo: -52, hi: 48, start: -4, right: [1, 0, 0], up: [0, 1, 0], centre: [0, -10, 0], sides: ["L", "M", "S", "I"], step: 1.5 },
  axial: { label: "Axial", axis: 1, lo: -95, hi: 90, start: 8, right: [1, 0, 0], up: [0, 0, 1], centre: [0, 0, -6], sides: ["L", "M", "A", "P"], step: 1.5 },
};
// In the fat-suppressed and DESS looks, fat, marrow, cortex, cartilage, meniscus, muscle and grain follow
// tools/measure_mri.py on five OAI knees, one per grade (docs/viewer.md). The rest is drawn by eye.
// Grey levels: fat, marrow, cortex, cartilage | fluid, meniscus, ligament, muscle | marrow lesion, lining, skin, damaged cartilage
export const SEQUENCES = {
  iwfs: { label: "Intermediate-weighted, fat-suppressed", short: "IW TSE FS", grain: .075, levels: [.27, .15, .06, .60, 1, .125, .11, .44, .82, .36, .40, .82] },
  iw: { label: "Intermediate-weighted", short: "IW TSE", levels: [.84, .70, .03, .50, .92, .06, .07, .30, .50, .55, .55, .68] },
  dess: { label: "DESS, water excitation", short: "DESS WE", grain: .09, levels: [.21, .185, .08, .80, 1, .40, .25, .45, .30, .42, .40, .86] },
  t1: { label: "T1-weighted", short: "T1", levels: [.95, .78, .04, .40, .17, .07, .07, .33, .30, .42, .5, .36] },
};
const CHANNEL = { // which of three masks, and which colour channel
  bone: [0, 0], cartilage: [0, 1], meniscus: [0, 2], ligament: [0, 3], muscle: [1, 0], lining: [1, 2], capsule: [1, 3], skin: [2, 0],
};

const counter = (kind, uniforms) => new THREE.ShaderMaterial({
  uniforms: { uNoise: { value: noiseVolume() }, uMask: { value: new THREE.Vector4() }, uFlat: { value: 0 }, ...uniforms },
  defines: { [kind]: 1 }, side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true,
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
  vertexShader: `${NOISE}
    uniform float uFlat; varying float vMeat;
    #ifdef CARTILAGE
      ${WEAR} attribute vec2 aCover;
    #endif
    #ifdef MENISCUS
      attribute vec4 aRim; varying vec4 vRim;
    #endif
    #ifdef CORD
      attribute vec4 aCord;
    #endif
    void main() {
      vec3 p = position; vMeat = 0.0;
      #ifdef CARTILAGE
        if (uFlat < 0.5) p += normal * uWear.w * aCover.x * wear(position, aCover.y).left;
      #endif
      #ifdef MENISCUS
        vRim = aRim;
      #endif
      #ifdef CORD
        vMeat = smoothstep(0.15, 0.65, aCord.z);
      #endif
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }`,
  fragmentShader: `${NOISE}
    uniform vec4 uMask; uniform float uFlat; varying float vMeat;
    #ifdef MENISCUS
      ${TEAR}
    #endif
    void main() {
      #ifdef MENISCUS
        if (missing(vRim)) discard;
      #endif
      vec4 mask = uMask;
      #ifdef CORD
        mask.g *= vMeat;
      #endif
      gl_FragColor = mask * (gl_FrontFacing ? -1.0 : 1.0) * (uFlat > 0.5 ? -1.0 : 1.0);
    }`,
});

const picture = /* glsl */`
${NOISE}
uniform sampler2D uA, uB, uC; uniform mat4 uUntibia, uUnpatella; uniform vec3 uOrigin, uRight, uUp, uLesion, uDense; uniform float uL[12], uGrain, uSlice, uFat, uHot;
varying vec2 vUv;
float rand(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec4 soft(sampler2D t, vec2 at) { // the blur of a voxel
  vec2 e = vec2(0.62 / 512.0);
  return 0.25 * (texture2D(t, at + e) + texture2D(t, at - e) + texture2D(t, at + vec2(e.x, -e.y)) + texture2D(t, at + vec2(-e.x, e.y)));
}
float blob(vec3 p, vec3 c, float r) { return 1.0 - smoothstep(0.45, 1.15, length(p - c) / r + 0.55 * (tissue(p * 1.2).g - 0.5)); }
void main() {
  vec4 a = clamp(soft(uA, vUv), 0.0, 1.0), b = clamp(soft(uB, vUv), 0.0, 1.0), c = soft(uC, vUv);
  vec3 p = uOrigin + (vUv.x - 0.5) * ${FOV}.0 * uRight + (vUv.y - 0.5) * ${FOV}.0 * uUp;
  vec3 shin = (uUntibia * vec4(p, 1.0)).xyz, cap = (uUnpatella * vec4(p, 1.0)).xyz;
  float inner = 1.0, deep = 1.0, joint = 0.0, cortex = 0.9 + 3.2 * smoothstep(45.0, 105.0, length(p)); // the shafts have thicker walls
  for (int i = 0; i < 12; i++) {
    float an = float(i) * 0.5236; vec2 d = vec2(cos(an), sin(an)) / ${FOV}.0;
    inner = min(inner, texture2D(uA, vUv + d * cortex).r); deep = min(deep, texture2D(uA, vUv + d * 3.2).r);
    joint = max(joint, texture2D(uA, vUv + d * 1.4).g);
  }
  vec2 coarse = tissue(p * 0.9), fine = tissue(p * 3.0);

  float fat = uL[0] * (0.88 + 0.2 * coarse.g) * (1.0 - 0.16 * crackLine(tissue(p * vec3(0.55, 0.3, 0.55)).r, 0.09));
  // Inside the capsule: fat pad and lining, then fluid where it is swollen or between the surfaces.
  float v = mix(fat, mix(uL[0], uL[9], 0.55 + 0.4 * uHot) * (0.85 + 0.3 * coarse.g), b.b);
  float fluid = max(clamp(b.a - b.b, 0.0, 1.0), joint * max(b.b, b.a) * 0.85);
  float villi = uHot * smoothstep(0.5, 0.75, fine.g) * clamp(b.a - b.b, 0.0, 1.0);
  v = mix(v, uL[4], fluid); v = mix(v, uL[9], villi * 0.7);

  vec2 fascicle = tissue(p * vec3(1.6, 0.35, 1.6));
  float meat = b.r > 0.02 ? clamp(b.g / max(b.r, 0.02), 0.0, 1.0) : 0.0;
  float muscle = uL[7] * (0.82 + 0.35 * fascicle.g); muscle = mix(muscle, uL[0], 0.45 * crackLine(fascicle.r, 0.13) + 0.8 * uFat * smoothstep(0.62, 0.85, fascicle.g));
  v = mix(v, mix(uL[6] * (0.8 + 0.8 * fine.g), muscle, meat), b.r);
  v = mix(v, uL[6] * (0.7 + 0.9 * fine.g), a.a);

  float marrow = uL[1] * (0.86 + 0.22 * coarse.g + 0.10 * fine.g);
  float medial = max(blob(p, vec3(24.0, -9.0, 2.0), 13.0), blob(shin, vec3(24.0, -37.0, -1.0), 12.0)), lateral = max(blob(p, vec3(-24.0, -9.0, 0.0), 13.0), blob(shin, vec3(-24.0, -37.0, -3.0), 12.0));
  float front = max(blob(p, vec3(-4.0, 10.0, 25.0), 11.0), blob(cap, vec3(-5.0, 0.0, -2.0), 11.0));
  float sore = clamp(dot(vec3(medial, lateral, front), uLesion) * 1.25, 0.0, 1.0);
  marrow = mix(marrow, uL[8], sore);
  float dense = clamp(dot(vec3(medial, lateral, front), uDense) * 1.6, 0.0, 1.0) * (1.0 - smoothstep(0.2, 0.9, deep));
  marrow = mix(marrow, uL[2] + 0.06, dense * 0.8);
  v = mix(v, mix(uL[2], marrow, smoothstep(0.1, 0.9, inner)), a.r);

  float worn = a.g > 0.02 ? clamp(c.g / max(a.g, 0.02), 0.0, 1.0) : 0.0;
  v = mix(v, mix(uL[3], uL[11], clamp(worn * (0.35 + 1.1 * smoothstep(0.35, 0.75, fine.g)), 0.0, 1.0)) * (0.93 + 0.14 * fine.g), a.g * (1.0 - a.r));
  // Meniscus: bright signal inside it, first as a cloud, then as a line through its middle, then reaching the surface.
  float bad = a.b > 0.02 ? clamp(c.b / max(a.b, 0.02), 0.0, 1.0) : 0.0, signal = 0.0;
  if (bad > 0.05) {
    float over = 0.0, under = 0.0; vec2 e = vec2(0.0, 0.4 / ${FOV}.0);
    for (int i = 1; i < 11; i++) { float k = float(i); over += texture2D(uA, vUv + k * e).b; under += texture2D(uA, vUv - k * e).b; }
    float inside = smoothstep(1.0, 3.5, min(over, under)), line = 1.0 - smoothstep(0.6, 2.2, abs(over - under + 3.0 * (coarse.g - 0.5)));
    float cloud = smoothstep(0.35, 0.7, 0.6 * coarse.g + 0.4 * fine.g + 0.25 * bad);
    signal = clamp(0.55 * smoothstep(0.08, 0.4, bad) * inside * cloud + smoothstep(0.35, 0.65, bad) * line * smoothstep(0.35, 0.55, coarse.g + 0.35 * bad) + 0.5 * smoothstep(0.6, 1.0, bad) * cloud, 0.0, 1.0);
  }
  v = mix(v, mix(uL[5], uL[4] * 0.7, signal), a.b * (1.0 - a.r));

  float body = clamp(c.r, 0.0, 1.0), edge = 1.0;
  for (int i = 0; i < 6; i++) { float an = float(i) * 1.0472; edge = min(edge, texture2D(uC, vUv + vec2(cos(an), sin(an)) * 1.8 / ${FOV}.0).r); }
  v = mix(v, uL[10], (1.0 - smoothstep(0.1, 0.9, edge)) * body);
  float coil = 1.12 - 0.5 * dot(vUv - 0.5, vUv - 0.5) * 2.0;
  v = v * body * coil;
  vec2 cell = floor(vUv * 384.0) + uSlice * 17.0;
  v += uGrain * (rand(cell) + rand(cell + 3.1) + rand(cell + 7.7) - 1.5) * (0.4 + 0.6 * body) + 0.012;
  gl_FragColor = vec4(vec3(clamp(v, 0.0, 1.0)), smoothstep(0.35, 0.65, body));
}`;

export class Mri {
  constructor(knee) {
    this.knee = knee;
    this.plane = "sagittal"; this.sequence = "iwfs"; this.at = Object.fromEntries(Object.entries(PLANES).map(([k, p]) => [k, p.start]));
    this.cut = false; this.canvas = null; this.dirty = true;
    const target = type => new THREE.WebGLRenderTarget(N, N, { type, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.masks = [0, 1, 2].map(() => target(THREE.HalfFloatType));
    this.out = target(THREE.UnsignedByteType);
    this.pixels = new Uint8Array(N * N * 4);
    this.camera = new THREE.OrthographicCamera(-FOV / 2, FOV / 2, FOV / 2, -FOV / 2, 0, 400);
    this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false;
    this.items = [];
    const twin = (source, kind, uniforms = {}, flat = 0) => {
      const mesh = new THREE.Mesh(source.geometry, counter(kind, uniforms));
      mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.material.uniforms.uFlat.value = flat;
      this.scene.add(mesh); this.items.push({ mesh, source });
    };
    for (const m of [...knee.meshes, knee.lining]) {
      const own = m.material.userData.uniforms ?? {}, { mask } = m.userData;
      if (mask === "cartilage") { twin(m, "CARTILAGE", { uWear: own.uWear }); twin(m, "CARTILAGE", { uWear: own.uWear }, 1); }
      else if (mask === "meniscus") twin(m, "MENISCUS", { uTear: own.uTear });
      else twin(m, mask === "muscle" ? "CORD" : "PLAIN");
    }
    this.material = new THREE.ShaderMaterial({
      uniforms: { uNoise: { value: noiseVolume() }, ...Object.fromEntries(["uA", "uB", "uC"].map((k, i) => [k, { value: this.masks[i].texture }])), uUntibia: { value: new THREE.Matrix4() }, uUnpatella: { value: new THREE.Matrix4() },
        uOrigin: { value: new THREE.Vector3() }, uRight: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3() }, uLesion: { value: new THREE.Vector3() }, uDense: { value: new THREE.Vector3() },
        uL: { value: [] }, uGrain: { value: 0.045 }, uSlice: { value: 0 }, uFat: { value: 0 }, uHot: { value: 0 } },
      vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }", fragmentShader: picture, depthTest: false, depthWrite: false,
    });
    this.screen = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material); this.screen.frustumCulled = false;
    // The same picture, standing in the 3D view where the slice was taken.
    this.sheet = new THREE.Mesh(new THREE.PlaneGeometry(FOV, FOV), new THREE.ShaderMaterial({
      uniforms: { map: { value: this.out.texture } }, side: THREE.DoubleSide, vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform sampler2D map; varying vec2 vUv; void main() { vec4 c = texture2D(map, vUv); if (c.a < 0.5) discard; gl_FragColor = vec4(c.rgb, 1.0); }" }));
    this.sheet.matrixAutoUpdate = false; this.sheet.visible = false; knee.scene.add(this.sheet);
  }

  stale() { this.dirty = true; }
  set(change) { Object.assign(this, change); this.dirty = true; this.place(); this.knee.applyShown(); this.knee.draw(); }
  get active() { return this.cut || !!this.canvas; }

  // Where the slice is: a frame of right, up and towards-the-viewer.
  frame() {
    const p = PLANES[this.plane], right = new THREE.Vector3(...p.right), up = new THREE.Vector3(...p.up), toward = right.clone().cross(up), origin = new THREE.Vector3(...p.centre);
    origin.setComponent(p.axis, this.at[this.plane]);
    return { right, up, toward, origin };
  }
  place() {
    const { right, up, toward, origin } = this.frame(), m = new THREE.Matrix4().makeBasis(right, up, toward).setPosition(origin);
    this.camera.matrixAutoUpdate = false; this.camera.matrix.copy(m); this.camera.updateMatrixWorld(true);
    this.sheet.matrix.copy(m); this.sheet.matrixWorldNeedsUpdate = true; this.sheet.visible = this.cut;
    // Keep the half behind the slice, as seen by someone reading it.
    this.knee.clip.setFromNormalAndCoplanarPoint(toward.clone().negate(), origin);
  }

  update() {
    if (!this.dirty || !this.active) return;
    this.dirty = false; this.place();
    const { knee, material: { uniforms: u } } = this, { renderer, row } = knee, { right, up, origin } = this.frame(), get = k => row[k] ?? 0;
    for (const { mesh, source } of this.items) { source.updateWorldMatrix(true, false); mesh.matrixWorld.copy(source.matrixWorld); }
    const was = { target: renderer.getRenderTarget(), clear: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha() };
    renderer.setClearColor(0, 0);
    this.masks.forEach((target, pass) => {
      for (const { mesh, source } of this.items) {
        const d = source.userData, [which, channel] = CHANNEL[d.mask], mask = mesh.material.uniforms.uMask.value.set(0, 0, 0, 0);
        const gone = d.empty && d.mask !== "cartilage";
        let use = !gone && which === pass;
        if (use) mask.setComponent(channel, 1);
        if (use && d.mask === "muscle") mask.y = 1;
        if (pass === 2 && !gone && d.mask === "cartilage") { use = true; mask.y = Math.min(1, 0.6 * (1 - get(`${d.layer}.proteoglycan`)) + 0.8 * (1 - get(`${d.layer}.collagen`))); }
        if (pass === 2 && !gone && d.mask === "meniscus") { use = true; const { uTear, uAged } = source.material.userData.uniforms; mask.z = Math.min(1, Math.max(1 - uTear.value.x, uAged.value.z)); }
        mesh.visible = use;
      }
      renderer.setRenderTarget(target); renderer.clear(); renderer.render(this.scene, this.camera);
    });
    const per = k => ["medial", "lateral", "patellofemoral"].map(c => get(`bone_${c}.${k}`));
    u.uUntibia.value.copy(knee.tibiaGroup.matrix).invert(); u.uUnpatella.value.copy(knee.patellaGroup.matrix).invert();
    u.uOrigin.value.copy(origin); u.uRight.value.copy(right); u.uUp.value.copy(up);
    u.uLesion.value.set(...per("bone_marrow_lesion")); u.uDense.value.set(...per("density").map(d => Math.max(0, d - 1)));
    u.uL.value = SEQUENCES[this.sequence].levels; u.uGrain.value = SEQUENCES[this.sequence].grain ?? 0.045; u.uSlice.value = Math.round(this.at[this.plane] * 2);
    u.uFat.value = Math.max(0, Math.min(1, 1.3 * (1 - get("quadriceps.strength")))); u.uHot.value = Math.sqrt(Math.min(1, get("joint.inflammation")));
    renderer.setRenderTarget(this.out); renderer.clear(); renderer.render(this.screen, this.camera);
    if (this.canvas) {
      renderer.readRenderTargetPixels(this.out, 0, 0, N, N, this.pixels);
      const image = this.image ??= new ImageData(N, N);
      for (let y = 0; y < N; y++) image.data.set(this.pixels.subarray((N - 1 - y) * N * 4, (N - y) * N * 4), y * N * 4);
      for (let i = 3; i < image.data.length; i += 4) image.data[i] = 255;
      if (this.canvas.width !== N) this.canvas.width = this.canvas.height = N;
      this.canvas.getContext("2d").putImageData(image, 0, 0);
    }
    renderer.setRenderTarget(was.target); renderer.setClearColor(was.clear, was.alpha);
  }

  // x and y from 0 to 1 across the picture, from its top left.
  pointAt(x, y) { const { right, up, origin } = this.frame(); return origin.addScaledVector(right, (x - 0.5) * FOV).addScaledVector(up, (0.5 - y) * FOV); }
  locate(point) { const { right, up, origin } = this.frame(), d = point.clone().sub(origin); return [d.dot(right) / FOV + 0.5, 0.5 - d.dot(up) / FOV]; }

  away(point) { const { toward, origin } = this.frame(); return Math.abs(point.clone().sub(origin).dot(toward)); } // mm from the slice

  // Which tissue a point is inside: the first face met on the way out is seen from behind.
  tissueAt(point) { return this.knee.assembled(() => this.find(point)); }
  find(point) {
    const away = this.frame().toward.negate(), ray = this.ray ??= new THREE.Raycaster();
    ray.set(point, away);
    const order = ["cartilage", "meniscus", "bone", "ligament", "muscle", "capsule"];
    for (const mask of order) for (const mesh of this.knee.meshes) {
      if (mesh.userData.mask !== mask || mesh.userData.empty) continue;
      const target = mesh.userData.probe ?? mesh;
      const hit = ray.intersectObject(target, false)[0];
      if (hit && hit.face.normal.clone().transformDirection(target.matrixWorld).dot(away) > 0) return this.knee.describe({ object: mesh, point });
    }
    return null;
  }
}
