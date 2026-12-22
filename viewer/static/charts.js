// Small line charts over age. lines: [{name, colour, dash, ages, values}] (first is on top).
const NS = "http://www.w3.org/2000/svg";
const el = (tag, attrs = {}, text) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text != null) e.textContent = text;
  return e;
};
export const nearest = (ages, age) => {
  let lo = 0, hi = ages.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (ages[m] <= age) lo = m; else hi = m; }
  return age - ages[lo] < ages[hi] - age ? lo : hi;
};
const niceStep = (span, parts = 4) => {
  const raw = span / parts, p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].find(m => m * p >= raw * 0.999) * p;
};

// band: {from, to, lo, hi, name} shades a reference range between two ages.
export function chart(figure, { title, lines, range, format, events, onAge, step, band, height = 190 }) {
  figure.replaceChildren();
  const caption = document.createElement("figcaption"), svg = el("svg", { role: "img", "aria-label": `${title} against age`, style: `height:${height}px` });
  const tip = Object.assign(document.createElement("div"), { className: "tip", hidden: true });
  caption.textContent = title;
  figure.append(caption, svg, tip);
  const W = figure.clientWidth, H = height, L = 42, R = 8, T = 8, B = 24;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const all = lines.flatMap(l => l.values);
  let [lo, hi] = range ?? [Math.min(...all), Math.max(...all)];
  if (!range && hi - lo < Math.abs(hi) * 0.02 + 1e-9) { const pad = Math.abs(hi) * 0.05 + 0.05; lo -= pad; hi += pad; }
  const tick = step ?? niceStep(hi - lo, height < 150 ? 2 : 4);
  lo = Math.floor(lo / tick + 1e-9) * tick; hi = Math.ceil(hi / tick - 1e-9) * tick;
  const x = a => L + (a - 20) / 60 * (W - L - R), y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  for (let v = lo; v <= hi + tick / 2; v += tick) {
    svg.append(el("line", { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: "var(--line)" }),
      el("text", { x: L - 6, y: y(v) + 4, "text-anchor": "end" }, format(v, true)));
  }
  for (let a = 20; a <= 80; a += W < 260 ? 20 : 10) svg.append(el("text", { x: x(a), y: H - 6, "text-anchor": a === 80 ? "end" : "middle" }, a));
  for (const e of events) svg.append(el("line", { x1: x(e.age), x2: x(e.age), y1: T, y2: H - B, stroke: "var(--bad)", "stroke-dasharray": "2 3" }));
  for (const l of [...lines].reverse()) {
    const d = l.values.map((v, i) => `${i ? "L" : "M"}${x(l.ages[i]).toFixed(1)} ${y(v).toFixed(1)}`).join("");
    svg.append(el("path", { d, fill: "none", stroke: l.colour, "stroke-width": 2, "stroke-dasharray": l.dash ?? "none", "stroke-linejoin": "round" }));
  }
  if (band) {
    const top = Math.max(T, y(band.hi)), low = Math.min(H - B, y(band.lo));
    const shade = el("rect", { x: x(band.from), width: x(band.to) - x(band.from), y: top, height: Math.max(0, low - top), fill: "var(--band)" });
    shade.append(el("title", {}, band.name)); svg.prepend(shade);
  }
  const cursor = el("line", { y1: T, y2: H - B, stroke: "var(--ink)", "stroke-width": 1.5 }), cross = el("line", { y1: T, y2: H - B, stroke: "var(--soft)" });
  cross.style.display = "none";
  svg.append(cursor, cross);
  const ageAt = e => Math.min(80, Math.max(20, 20 + (e.clientX - svg.getBoundingClientRect().left - L) / (W - L - R) * 60));
  svg.addEventListener("pointermove", e => {
    const age = ageAt(e);
    if (e.buttons) onAge(age);
    cross.style.display = ""; cross.setAttribute("x1", x(age)); cross.setAttribute("x2", x(age));
    tip.replaceChildren(`Age ${age.toFixed(0)}`, ...lines.map(l => {
      const row = document.createElement("div"), b = document.createElement("b");
      b.textContent = format(l.values[nearest(l.ages, age)]);
      row.append(b, ` ${l.name}`);
      return row;
    }));
    tip.hidden = false;
    tip.style.top = "26px";
    tip.style.left = `${Math.min(Math.max(0, x(age) + 10), W - tip.offsetWidth)}px`;
    if (x(age) + 10 + tip.offsetWidth > W) tip.style.left = `${Math.max(0, x(age) - tip.offsetWidth - 10)}px`;
  });
  svg.addEventListener("pointerleave", () => { tip.hidden = true; cross.style.display = "none"; });
  svg.addEventListener("pointerdown", e => onAge(ageAt(e)));
  return age => { cursor.setAttribute("x1", x(age)); cursor.setAttribute("x2", x(age)); };
}
