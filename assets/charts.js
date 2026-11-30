// Small SVG charts: line (with CI bands, direct end labels, crosshair tooltip) and horizontal grouped bars (with
// interval whiskers and per-bar tooltip). Text uses ink colours; colour marks carry series identity.
const NS = "http://www.w3.org/2000/svg";
const el = (tag, attrs = {}, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.appendChild(n); return n; };
const fmtPct = v => (v * 100).toFixed(0) + "%";

function legendHTML(series) {
  return `<div class="legend">${series.map(s => `<span><i style="background:${s.color}${s.dash ? ";background:repeating-linear-gradient(90deg," + s.color + " 0 4px,transparent 4px 7px)" : ""}"></i>${s.name}</span>`).join("")}</div>`;
}

export function lineChart(host, o) {
  const W = o.width || 640, Hh = o.height || 300, m = { l: 48, r: o.endLabels === false ? 16 : 118, t: 12, b: 42 };
  host.classList.add("chart");
  host.innerHTML = (o.series.length > 1 ? legendHTML(o.series) : "") + `<div class="tip"></div>`;
  const svg = el("svg", { viewBox: `0 0 ${W} ${Hh}`, role: "img", "aria-label": o.aria || "" }, host);
  const tip = host.querySelector(".tip");
  const xs = o.series.flatMap(s => s.pts.map(p => p[0]));
  const x0 = o.xMin ?? Math.min(...xs), x1 = o.xMax ?? Math.max(...xs);
  const y0 = o.yMin ?? 0, y1 = o.yMax ?? 1;
  const tx = o.xLog ? v => m.l + (Math.log(v) - Math.log(x0)) / (Math.log(x1) - Math.log(x0)) * (W - m.l - m.r)
                    : v => m.l + (v - x0) / (x1 - x0) * (W - m.l - m.r);
  const ty = v => Hh - m.b - (v - y0) / (y1 - y0) * (Hh - m.t - m.b);
  const yf = o.yFmt || fmtPct;
  // grid + axes (recessive)
  for (const v of o.yTicks || [y0, (y0 + y1) / 2, y1]) {
    el("line", { x1: m.l, x2: W - m.r, y1: ty(v), y2: ty(v), stroke: "#e3e8ee", "stroke-width": 1 }, svg);
    el("text", { x: m.l - 8, y: ty(v) + 4, "text-anchor": "end", "font-size": 12, fill: "#5b6573" }, svg).textContent = yf(v);
  }
  for (const v of o.xTicks || [x0, x1]) {
    el("text", { x: tx(v), y: Hh - m.b + 18, "text-anchor": "middle", "font-size": 12, fill: "#5b6573" }, svg).textContent = (o.xFmt || (x => x))(v);
  }
  el("line", { x1: m.l, x2: W - m.r, y1: Hh - m.b, y2: Hh - m.b, stroke: "#cdd5de" }, svg);
  if (o.xLabel) el("text", { x: (m.l + W - m.r) / 2, y: Hh - 6, "text-anchor": "middle", "font-size": 12, fill: "#2c3644" }, svg).textContent = o.xLabel;
  if (o.diagonal) el("line", { x1: tx(x0), y1: ty(x0), x2: tx(Math.min(x1, y1)), y2: ty(Math.min(x1, y1)), stroke: "#8a939f", "stroke-dasharray": "4 4" }, svg);
  // bands, then lines
  for (const s of o.series) {
    if (s.pts[0].length > 3 && s.pts[0][2] != null && !s.noBand) {
      const up = s.pts.map(p => `${tx(p[0])},${ty(p[3])}`), dn = s.pts.slice().reverse().map(p => `${tx(p[0])},${ty(p[2])}`);
      el("polygon", { points: up.concat(dn).join(" "), fill: s.color, opacity: .13 }, svg);
    }
  }
  const ends = [];
  for (const s of o.series) {
    if (s.scatter) {
      for (const p of s.pts) el("circle", { cx: tx(p[0]), cy: ty(p[1]), r: 4.5, fill: s.color, stroke: "#ffffff", "stroke-width": 2 }, svg);
      continue;
    }
    el("polyline", { points: s.pts.map(p => `${tx(p[0])},${ty(p[1])}`).join(" "), fill: "none", stroke: s.color, "stroke-width": s.width || 2.25, "stroke-linejoin": "round", "stroke-linecap": "round", ...(s.dash ? { "stroke-dasharray": "5 4" } : {}) }, svg);
    const last = s.pts[s.pts.length - 1];
    ends.push({ s, y: ty(last[1]), x: tx(last[0]) });
  }
  if (o.endLabels !== false) { // direct labels at line ends, nudged apart
    ends.sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 15) ends[i].y = ends[i - 1].y + 15;
    for (const e of ends) {
      el("circle", { cx: e.x, cy: ty(e.s.pts[e.s.pts.length - 1][1]), r: 3.5, fill: e.s.color }, svg);
      el("text", { x: e.x + 8, y: e.y + 4, "font-size": 12.5, fill: "#0b1320", "font-weight": 500 }, svg).textContent = e.s.short || e.s.name;
    }
  }
  // crosshair tooltip
  const ux = [...new Set(xs)].sort((a, b) => a - b);
  const vline = el("line", { y1: m.t, y2: Hh - m.b, stroke: "#0b1320", "stroke-width": 1, opacity: 0 }, svg);
  const dots = o.series.map(s => el("circle", { r: 4.5, fill: s.color, stroke: "#ffffff", "stroke-width": 2, opacity: 0 }, svg));
  const hit = el("rect", { x: m.l, y: m.t, width: W - m.l - m.r, height: Hh - m.t - m.b, fill: "transparent" }, svg);
  const move = ev => {
    const r = svg.getBoundingClientRect(), px = (ev.clientX - r.left) / r.width * W;
    let best = ux[0]; for (const v of ux) if (Math.abs(tx(v) - px) < Math.abs(tx(best) - px)) best = v;
    vline.setAttribute("x1", tx(best)); vline.setAttribute("x2", tx(best)); vline.setAttribute("opacity", .25);
    const rows = [];
    o.series.forEach((s, i) => {
      const p = s.pts.find(q => q[0] === best);
      if (!p) { dots[i].setAttribute("opacity", 0); return; }
      dots[i].setAttribute("cx", tx(p[0])); dots[i].setAttribute("cy", ty(p[1])); dots[i].setAttribute("opacity", 1);
      rows.push(`<span style="color:${s.color}">●</span> ${s.short || s.name}: <b>${yf(p[1])}</b>${p[2] != null && p.length > 3 ? ` <span style="opacity:.7">[${yf(p[2])}, ${yf(p[3])}]</span>` : ""}`);
    });
    tip.innerHTML = `<div style="opacity:.75">${o.tipX ? o.tipX(best) : best}</div>${rows.join("<br>")}`;
    tip.style.left = (tx(best) / W * r.width) + "px"; tip.style.top = (m.t / Hh * r.height + 8) + "px"; tip.style.opacity = 1;
  };
  hit.addEventListener("pointermove", move);
  hit.addEventListener("pointerleave", () => { tip.style.opacity = 0; vline.setAttribute("opacity", 0); dots.forEach(d => d.setAttribute("opacity", 0)); });
}

// groups: [{label, bars:[{name,color,v,lo,hi}]}]
export function barChart(host, o) {
  const names = [...new Map(o.groups.flatMap(g => g.bars.map(b => [b.name, b]))).values()];
  const bh = o.barH || 12, gap = 2, gpad = o.groupGap || 14, m = { l: o.left || 110, r: 54, t: 6, b: 30 };
  const W = o.width || 560;
  const Hh = m.t + m.b + o.groups.reduce((s, g) => s + g.bars.length * (bh + gap) + gpad, 0);
  host.classList.add("chart");
  host.innerHTML = (names.length > 1 ? legendHTML(names) : "") + `<div class="tip"></div>`;
  const svg = el("svg", { viewBox: `0 0 ${W} ${Hh}`, role: "img", "aria-label": o.aria || "" }, host);
  const tip = host.querySelector(".tip");
  const x0 = o.xMin ?? 0, x1 = o.xMax ?? 1, f = o.fmt || fmtPct;
  const tx = v => m.l + (v - x0) / (x1 - x0) * (W - m.l - m.r);
  for (const v of o.xTicks || [x0, (x0 + x1) / 2, x1]) {
    el("line", { x1: tx(v), x2: tx(v), y1: m.t, y2: Hh - m.b, stroke: "#e3e8ee" }, svg);
    el("text", { x: tx(v), y: Hh - m.b + 16, "text-anchor": "middle", "font-size": 12, fill: "#5b6573" }, svg).textContent = f(v);
  }
  if (o.ref != null) el("line", { x1: tx(o.ref), x2: tx(o.ref), y1: m.t, y2: Hh - m.b, stroke: "#0b1320", "stroke-dasharray": "3 3", opacity: .5 }, svg);
  let y = m.t + gpad / 2;
  for (const g of o.groups) {
    const gh = g.bars.length * (bh + gap) - gap;
    el("text", { x: m.l - 10, y: y + gh / 2 + 4, "text-anchor": "end", "font-size": 12.5, fill: "#0b1320" }, svg).textContent = g.label;
    for (const b of g.bars) {
      const w = Math.max(tx(Math.max(b.v, x0)) - tx(x0), 1);
      const r = el("path", { d: `M${tx(x0)},${y}h${w - 4}a4,4 0 0 1 4,4v${bh - 8}a4,4 0 0 1 -4,4h${-(w - 4)}z`, fill: b.color }, svg);
      if (b.lo != null) el("line", { x1: tx(b.lo), x2: tx(b.hi), y1: y + bh / 2, y2: y + bh / 2, stroke: "#0b1320", "stroke-width": 1.25, opacity: .6 }, svg);
      if (o.valueLabels !== false) el("text", { x: tx(Math.max(b.v, b.hi ?? b.v)) + 6, y: y + bh - 2, "font-size": 11.5, fill: "#2c3644" }, svg).textContent = f(b.v);
      const hit = el("rect", { x: m.l, y: y - 1, width: W - m.l, height: bh + 2, fill: "transparent" }, svg);
      hit.addEventListener("pointermove", ev => {
        const rr = svg.getBoundingClientRect();
        tip.innerHTML = `${g.label} · <span style="color:${b.color}">●</span> ${b.name}: <b>${f(b.v)}</b>${b.lo != null ? ` <span style="opacity:.7">[${f(b.lo)}, ${f(b.hi)}]</span>` : ""}`;
        tip.style.left = (ev.clientX - rr.left) + "px"; tip.style.top = ((y) / Hh * rr.height) + "px"; tip.style.opacity = 1; r.setAttribute("opacity", .8);
      });
      hit.addEventListener("pointerleave", () => { tip.style.opacity = 0; r.setAttribute("opacity", 1); });
      y += bh + gap;
    }
    y += gpad - gap;
  }
}

export function sparkline(host, vals) {
  const W = 300, Hh = 46, mx = Math.max(...vals, 1e-9);
  const pts = vals.map((v, i) => `${vals.length < 2 ? W : i / (vals.length - 1) * W},${4 + (1 - v / mx) * (Hh - 8)}`);
  host.innerHTML = `<svg class="spark" viewBox="0 0 ${W} ${Hh}" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts.join(" ")}" fill="none" stroke="#e4572e" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
}
