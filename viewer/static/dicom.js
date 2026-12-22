// Reads a folder of MRI files (DICOM) chosen by the user. Nothing leaves the computer.
// Handles uncompressed grey-level images, which is what most research archives export.
const LONG = new Set(["OB", "OW", "OF", "SQ", "UT", "UN", "OD", "OL", "UC", "UR", "OV", "SV", "UV"]);
const PLAIN = { "1.2.840.10008.1.2": false, "1.2.840.10008.1.2.1": true }; // transfer syntax -> value types written out

export function parse(buffer) {
  const view = new DataView(buffer), bytes = new Uint8Array(buffer), text = (o, n) => String.fromCharCode(...bytes.subarray(o, o + n)).replace(/[\0 ]+$/, "").trim();
  if (buffer.byteLength < 140 || text(128, 4) !== "DICM") return null;
  const tags = {};
  let at = 132, explicit = true, syntax = "1.2.840.10008.1.2.1", header = true;
  // Steps over a sequence whose length is not given.
  const skip = o => {
    while (o + 8 <= buffer.byteLength) {
      const id = view.getUint16(o, true) * 65536 + view.getUint16(o + 2, true), n = view.getUint32(o + 4, true);
      o += 8;
      if (id === 0xfffee0dd) return o;
      if (n !== 0xffffffff) { o += n; continue; }
      while (o + 8 <= buffer.byteLength) { // an item without a length: walk through its elements
        if (view.getUint16(o, true) === 0xfffe) { o += 8; break; }
        const e = element(o);
        o = e.length === 0xffffffff ? skip(e.start) : e.start + e.length;
      }
    }
    return o;
  };
  const element = o => {
    const group = view.getUint16(o, true), id = (group * 65536 + view.getUint16(o + 2, true)).toString(16).padStart(8, "0");
    if (!explicit) return { group, id, length: view.getUint32(o + 4, true), start: o + 8 };
    const vr = text(o + 4, 2);
    return LONG.has(vr) ? { group, id, length: view.getUint32(o + 8, true), start: o + 12 } : { group, id, length: view.getUint16(o + 6, true), start: o + 8 };
  };
  while (at + 8 <= buffer.byteLength) {
    if (header && view.getUint16(at, true) !== 2) {
      header = false; syntax = tags["00020010"] ?? syntax;
      if (!(syntax in PLAIN)) throw new Error("These files are compressed. Export them uncompressed and try again.");
      explicit = PLAIN[syntax];
    }
    const e = element(at);
    if (e.id === "7fe00010") { tags.pixels = [e.start, Math.min(e.length, buffer.byteLength - e.start)]; break; }
    if (e.length === 0xffffffff) { at = skip(e.start); continue; }
    if (e.length <= 256) tags[e.id] = ["00280010", "00280011", "00280100", "00280103", "00280002"].includes(e.id) ? view.getUint16(e.start, true) : text(e.start, e.length);
    at = e.start + e.length;
  }
  if (!tags.pixels) return null;
  const numbers = id => tags[id]?.split("\\").map(Number), rows = tags["00280010"], columns = tags["00280011"], bits = tags["00280100"];
  if ((tags["00280002"] ?? 1) !== 1 || ![8, 16].includes(bits)) return null;
  const [start, length] = tags.pixels, count = rows * columns;
  if (length < count * bits / 8) return null;
  const raw = buffer.slice(start, start + count * bits / 8), values = bits === 8 ? new Uint8Array(raw) : tags["00280103"] ? new Int16Array(raw) : new Uint16Array(raw);
  const direction = numbers("00200037") ?? [1, 0, 0, 0, 1, 0], position = numbers("00200032"), [a, b, c, d, e, f] = direction, normal = [b * f - c * e, c * d - a * f, a * e - b * d];
  return {
    rows, columns, values, spacing: numbers("00280030") ?? [1, 1], normal, direction, position,
    along: position ? position.reduce((s, v, i) => s + v * normal[i], 0) : Number(tags["00200013"] ?? 0),
    series: tags["0020000e"] ?? "one", name: tags["0008103e"] || `Series ${tags["00200011"] ?? ""}`,
  };
}

// Groups files into series, each sorted from one side to the other.
export async function open(files) {
  const series = new Map();
  let trouble = null;
  for (const file of files) {
    try {
      const image = parse(await file.arrayBuffer());
      if (!image) continue;
      if (!series.has(image.series)) series.set(image.series, { name: image.name, slices: [] });
      series.get(image.series).slices.push(image);
    } catch (e) { trouble = e; }
  }
  const out = [...series.values()];
  if (!out.length) throw trouble ?? new Error("No MRI images were found in those files.");
  for (const s of out) {
    s.slices.sort((a, b) => a.along - b.along);
    const sample = s.slices.flatMap(i => Array.from({ length: 400 }, (_, k) => i.values[Math.floor((k + 0.5) / 400 * i.values.length)])).sort((a, b) => a - b);
    s.window = [sample[Math.floor(sample.length * 0.02)], sample[Math.floor(sample.length * 0.992)]];
  }
  return out.sort((a, b) => b.slices.length - a.slices.length);
}

export function paint(canvas, { slices, window: [lo, hi] }, index, bright = 1) {
  const { rows, columns, values, spacing } = slices[index], image = new ImageData(columns, rows), span = Math.max(1, hi - lo) / bright;
  for (let i = 0; i < values.length; i++) { const v = (values[i] - lo) / span * 255, o = i * 4; image.data[o] = image.data[o + 1] = image.data[o + 2] = v; image.data[o + 3] = 255; }
  canvas.width = columns; canvas.height = rows;
  canvas.style.aspectRatio = `${columns * spacing[1]} / ${rows * spacing[0]}`;
  canvas.getContext("2d", { willReadFrequently: true }).putImageData(image, 0, 0);
}
