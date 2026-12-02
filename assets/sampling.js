// Entropy demo: draw real phrases from a language's corpus, one at a time, and watch the uncertainty about its
// seven word-order patterns fall. Same model as pipeline/common.py; the data come from part1_grammar.sampling_data():
// leave-one-language-out Betas and priors, and the A/B counts in the language's Universal Dependencies treebank.
// Two collectors run side by side on the same language: one asks about the pattern with the largest expected
// information gain, the other about a pattern chosen at random. Each draws without replacement from the corpus.
import { posterior, infoGain, entropy } from "./model.js?v=29";
import { PATTERNS } from "./text.js?v=29";

let D, ORDERS, S, timer = null;
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const PRIOR_NAMES = { world: "Grambank, world-wide", family: "Grambank, same family", uniform: "uniform (1/3 each)" };
const RUNS = [["eig", "Largest expected information gain"], ["random", "Random pattern"]];

export function initSampling(data, model) {
  D = data;
  ORDERS = Object.fromEntries(model.properties.map(p => [p.key, [p.A, p.B]]));
  const el = $("#sampling-tool");
  el.addEventListener("click", e => { const b = e.target.closest("[data-do]"); if (b) act(b.dataset.do); });
  el.addEventListener("change", e => { if (e.target.id === "smLang" || e.target.id === "smPrior") reset(); });
  el.innerHTML = `<div class="sm-controls">
      <label>Language <select id="smLang">${D.langs.map((l, i) => `<option value="${i}" ${l.name === "English" ? "selected" : ""}>${esc(l.name)}</option>`).join("")}</select></label>
      <label>Prior <select id="smPrior">${Object.entries(PRIOR_NAMES).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label>
    </div>
    <p class="sm-buttons"><button class="btn" data-do="one">Draw 1 example</button> <button class="btn quiet" data-do="ten">Draw 10</button> <button class="btn quiet" data-do="play">Play</button> <button class="link" data-do="reset">Reset</button></p>
    <div id="smOut"></div>`;
  reset();
}

function reset() {
  stop();
  const L = D.langs[+$("#smLang").value], kind = $("#smPrior").value;
  const keys = Object.keys(L.props);
  const fresh = () => ({ counts: Object.fromEntries(keys.map(k => [k, [0, 0]])), left: Object.fromEntries(keys.map(k => [k, L.props[k].n.slice()])), log: [], hist: [] });
  S = { L, kind, keys, runs: { eig: fresh(), random: fresh() } };
  for (const r of Object.values(S.runs)) r.hist.push(total(r));
  draw();
}

const prior = k => S.L.props[k].prior[S.kind];
const post = (r, k) => posterior(prior(k), S.L.betas, ...r.counts[k]);
const total = r => S.keys.reduce((s, k) => s + entropy(post(r, k)), 0);
const correct = r => S.keys.filter(k => { const p = post(r, k); return p.indexOf(Math.max(...p)) === S.L.props[k].ref; }).length;

// one step: choose a pattern, then draw one of its remaining corpus phrases (A with probability remaining A / remaining)
function step(name) {
  const r = S.runs[name];
  const open = S.keys.filter(k => r.left[k][0] + r.left[k][1] > 0);
  if (!open.length) return;
  let k, gain = null;
  if (name === "eig") {
    const g = open.map(k => infoGain(prior(k), S.L.betas, ...r.counts[k]).gain);
    const best = Math.max(...g);
    const ties = open.filter((_, i) => g[i] >= best - 1e-12);
    k = ties[Math.floor(Math.random() * ties.length)]; gain = best;
  } else k = open[Math.floor(Math.random() * open.length)];
  const [a, b] = r.left[k];
  const x = Math.random() < a / (a + b) ? 0 : 1; // 0 = order A, 1 = order B
  r.left[k][x]--; r.counts[k][x]++;
  r.log.push({ k, x, gain });
  r.hist.push(total(r));
}

function act(what) {
  if (what === "one") { stop(); for (const [n] of RUNS) step(n); }
  if (what === "ten") { stop(); for (let i = 0; i < 10; i++) for (const [n] of RUNS) step(n); }
  if (what === "play") { if (timer) return stop(), draw(); timer = setInterval(() => { for (const [n] of RUNS) step(n); draw(); if (S.runs.eig.hist.length > 200) stop(), draw(); }, 120); }
  if (what === "reset") return reset();
  draw();
}
function stop() { clearInterval(timer); timer = null; }

function chart() {
  const W = 620, H = 230, left = 44, right = 150, top = 14, bottom = 40;
  const n = S.runs.eig.hist.length - 1, xmax = Math.max(20, n);
  const ymax = Math.max(1, Math.ceil(Math.max(...S.runs.eig.hist, ...S.runs.random.hist)));
  const x = i => left + (i / xmax) * (W - left - right), y = v => top + (1 - v / ymax) * (H - top - bottom);
  const line = (r, cls) => `<polyline class="${cls}" points="${r.hist.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")}"/>`;
  const yt = [0, ymax / 2, ymax], xt = [0, Math.round(xmax / 2), xmax];
  // end labels; when the two lines end close together, push the labels apart so they do not overlap
  const [ve, vr] = [S.runs.eig.hist[n], S.runs.random.hist[n]];
  let [le, lr] = [y(ve), y(vr)];
  if (Math.abs(le - lr) < 15) { const mid = (le + lr) / 2, up = ve >= vr ? -1 : 1; le = mid + up * 7.5; lr = mid - up * 7.5; }
  return `<figure class="chart sm-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Total entropy after ${n} examples: ${ve.toFixed(2)} bits choosing by information gain, ${vr.toFixed(2)} bits choosing at random">
    ${yt.map(t => `<line x1="${left}" x2="${W - right}" y1="${y(t)}" y2="${y(t)}" stroke="#e4e0d8"/><text x="${left - 6}" y="${y(t) + 4}" text-anchor="end">${t.toFixed(1)}</text>`).join("")}
    ${xt.map(i => `<text x="${x(i)}" y="${H - bottom + 16}" text-anchor="middle">${i}</text>`).join("")}
    <text x="${(left + W - right) / 2}" y="${H - 6}" text-anchor="middle">examples drawn from the corpus</text>
    <text x="12" y="${(top + H - bottom) / 2}" text-anchor="middle" transform="rotate(-90 12 ${(top + H - bottom) / 2})">bits</text>
    ${line(S.runs.random, "rnd")}${line(S.runs.eig, "eig")}
    <circle class="rnd" cx="${x(n)}" cy="${y(vr)}" r="4"/><circle class="eig" cx="${x(n)}" cy="${y(ve)}" r="4"/>
    <text class="end" x="${x(n) + 8}" y="${le + 4}">information gain ${ve.toFixed(2)}</text>
    <text class="end" x="${x(n) + 8}" y="${lr + 4}">random ${vr.toFixed(2)}</text>
  </svg></figure>`;
}

function draw() {
  const r = S.runs.eig, rr = S.runs.random, n = r.log.length, last = r.log[n - 1];
  const name = k => PATTERNS[k].name;
  const order = (k, x) => ORDERS[k][x];
  $("#smOut").innerHTML = `
    <p class="sm-status">${n ? `${n} example${n === 1 ? "" : "s"} drawn. Last one (information-gain collector): <b>${esc(name(last.k))}</b>, order <b>${order(last.k, last.x)}</b>, chosen because asking about it was expected to remove ${last.gain < 0.005 ? "less than 0.01" : last.gain.toFixed(2)} bits.` : `${esc(S.L.name)} (${esc(S.L.family)}), ${S.keys.length} patterns with enough examples in <i>${esc(S.L.treebank.replace("UD_", "").replace(/_/g, " "))}</i>. Before any example, the uncertainty comes from the prior alone.`}</p>
    ${chart()}
    <p class="small muted">Total entropy is the sum of H(G | D) over the patterns: how many yes/no questions’ worth of uncertainty is left about which order each pattern prefers. Leading guess matches the whole corpus: <b>${correct(r)}/${S.keys.length}</b> with information gain, <b>${correct(rr)}/${S.keys.length}</b> at random. A surprising example can push the entropy up for a while.</p>
    <table class="sm-table"><thead><tr><th>Pattern</th><th>Seen</th><th>Belief (information-gain collector)</th><th>H, bits</th><th>Corpus says</th></tr></thead><tbody>
    ${S.keys.map(k => { const p = post(r, k), [a, b] = r.counts[k], ref = S.L.props[k].ref, top = p.indexOf(Math.max(...p));
      return `<tr class="${last && last.k === k ? "on" : ""}"><td>${esc(name(k))}</td><td>${order(k, 0)} ${a} · ${order(k, 1)} ${b}</td>
        <td><div class="bar" title="${order(k, 0)} ${Math.round(100 * p[0])}%, ${order(k, 1)} ${Math.round(100 * p[1])}%, both ${Math.round(100 * p[2])}%"><i class="c0" style="width:${100 * p[0]}%"></i><i class="c1" style="width:${100 * p[1]}%"></i><i class="c2" style="width:${100 * p[2]}%"></i></div>
        <span class="small muted">${[order(k, 0), order(k, 1), "both"][top]} ${Math.round(100 * p[top])}%</span></td>
        <td>${entropy(p).toFixed(2)}</td><td>${[order(k, 0), order(k, 1), "both"][ref]}${top === ref ? "" : " <span class=\"prior-only\">✗</span>"}</td></tr>`; }).join("")}
    </tbody></table>
    <p class="small muted">Bars: <span class="key c0"></span> first order dominant, <span class="key c1"></span> second order dominant, <span class="key c2"></span> both common. “Corpus says” is the class favoured by every example in the treebank under the same prior. Examples are drawn at random, without replacement, from the treebank’s real counts, so the order you see depends on luck; press Reset to draw again.</p>`;
  $("[data-do=play]").textContent = timer ? "Pause" : "Play";
}
