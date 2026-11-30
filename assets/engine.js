// Probability engine, ported from the project's Python (src/linguapreserve) via interviewer v2, where it was checked
// against Python to 5 decimals. CS109: Bayes (§1.7), Beta (§4.1), law of total probability (§1.6), entropy and
// expected information gain (§4.7).
//
// For one word-order property: class G ∈ {A-dominant, B-dominant, both} with prior P(G);
// θ | G=g ~ Beta(α_g, β_g) is the language's rate of order A; each recorded construction is Bern(θ).
// With k A's and m B's,  P(D | G=g) = B(α+k, β+m) / B(α, β)  (Beta–Binomial marginal), and Bayes gives P(G | D).
// If each label is wrong with probability ε, P(recorded A | θ) = θ(1−ε) + (1−θ)ε, and the marginal is summed on a grid.

export const CL = ["A", "B", "both"];
export function lgamma(x) {
  const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
  x -= 1; let a = c[0]; const t = x + g + 0.5; for (let i = 1; i < 9; i++) a += c[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}
export const lbeta = (a, b) => lgamma(a) + lgamma(b) - lgamma(a + b);
export const H = p => -p.reduce((s, x) => x > 0 ? s + x * Math.log2(x) : s, 0);

// ---- grid marginal for noisy labels (exact Beta cell probabilities on a cosine grid) ----
const NG = 1000, EDGES = Array.from({ length: NG + 1 }, (_, i) => .5 * (1 - Math.cos(Math.PI * i / NG))), GRID = EDGES.slice(1).map((x, i) => (x + EDGES[i]) / 2);
function betacf(a, b, x) {
  const FP = 1e-300, qab = a + b, qap = a + 1, qam = a - 1; let c = 1, d = 1 - qab * x / qap; if (Math.abs(d) < FP) d = FP; d = 1 / d; let h = d;
  for (let m = 1; m <= 500; m++) {
    const m2 = 2 * m; let aa = m * (b - m) * x / ((qam + m2) * (a + m2)); d = 1 + aa * d; if (Math.abs(d) < FP) d = FP; c = 1 + aa / c; if (Math.abs(c) < FP) c = FP; d = 1 / d; h *= d * c;
    aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2)); d = 1 + aa * d; if (Math.abs(d) < FP) d = FP; c = 1 + aa / c; if (Math.abs(c) < FP) c = FP; d = 1 / d; const del = d * c; h *= del; if (Math.abs(del - 1) < 3e-16) break;
  }
  return h;
}
export function ibeta(x, a, b) {
  if (x <= 0) return 0; if (x >= 1) return 1;
  const lbt = a * Math.log(x) + b * Math.log(1 - x) - lbeta(a, b);
  return x < (a + 1) / (a + b + 2) ? Math.exp(lbt) * betacf(a, b, x) / a : 1 - Math.exp(lbt) * betacf(b, a, 1 - x) / b;
}
function cellProbs(a, b) {
  const w = new Float64Array(NG);
  for (let i = 0; i < NG; i++) { const lo = EDGES[i], hi = EDGES[i + 1], cl = ibeta(lo, a, b); w[i] = Math.max(cl < .5 ? ibeta(hi, a, b) - cl : ibeta(1 - lo, b, a) - ibeta(1 - hi, b, a), 1e-300); }
  const z = w.reduce((s, x) => s + x, 0); return w.map(x => x / z);
}

export class Model {
  // props: [{key,...}], betas: {A:[α,β],B:..,both:..}, priors: {key:[pA,pB,pboth]}, joint: log-prior table over 3^7 or null
  constructor(props, betas, priors, joint, epsModel = 0) {
    Object.assign(this, { props, betas, priors, joint, eps: epsModel });
    this.cnt = Object.fromEntries(props.map(p => [p.key, [0, 0]]));
    this.extra = Object.fromEntries(props.map(p => [p.key, [0, 0]]));
    this.useExtra = false; this.ver = 0; this.cache = new Map(); this.gw = null; this.eff = null;
  }
  counts(key) { const c = this.cnt[key]; if (!this.useExtra) return c; const e = this.extra[key]; return [c[0] + e[0], c[1] + e[1]]; }
  grid(c, k, m) {
    const key = c + "|" + k + "|" + m; let r = this.cache.get(key); if (r) return r;
    if (!this.gw) { this.gw = {}; for (const cc of CL) this.gw[cc] = cellProbs(...this.betas[cc]); }
    const w = this.gw[c], e = this.eps, lj = new Float64Array(NG); let mx = -Infinity;
    for (let i = 0; i < NG; i++) { const ph = e + (1 - 2 * e) * GRID[i]; lj[i] = Math.log(w[i]) + k * Math.log(ph) + m * Math.log(1 - ph); if (lj[i] > mx) mx = lj[i]; }
    let z = 0, zp = 0; for (let i = 0; i < NG; i++) { const v = Math.exp(lj[i] - mx); z += v; zp += v * (e + (1 - 2 * e) * GRID[i]); }
    r = { lm: mx + Math.log(z), pa: zp / z }; this.cache.set(key, r); return r;
  }
  lmarg(c, k, m) { if (!this.eps) { const [a, b] = this.betas[c]; return lbeta(a + k, b + m) - lbeta(a, b); } return this.grid(c, k, m).lm; }
  posterior(prior, k, m) {
    const lp = CL.map((c, i) => Math.log(prior[i]) + this.lmarg(c, k, m)); const mx = Math.max(...lp);
    const e = lp.map(x => Math.exp(x - mx)); const z = e.reduce((s, x) => s + x, 0); return e.map(x => x / z);
  }
  predA(k, m) { return CL.map(c => { if (this.eps) return this.grid(c, k, m).pa; const [a, b] = this.betas[c]; return (a + k) / (a + b + k + m); }); }
  // P(g_j | data on the other properties): exact sum over all 3^7 joint configurations (chain-rule prior)
  pr(key) {
    if (!this.joint) return this.priors[key];
    const v = this.ver + (this.useExtra ? .5 : 0);
    if (!this.eff || this.eff.v !== v) {
      const K = this.props.length, NC = this.joint.length;
      const ll = this.props.map(p => { const [k, m] = this.counts(p.key); return CL.map(c => this.lmarg(c, k, m)); });
      const tot = new Float64Array(NC), cls = new Uint8Array(NC * K);
      for (let i = 0; i < NC; i++) { let s0 = this.joint[i], r = i; for (let j = K - 1; j >= 0; j--) { const g = r % 3; r = (r - g) / 3; cls[i * K + j] = g; s0 += ll[j][g]; } tot[i] = s0; }
      const e = {};
      this.props.forEach((p, j) => {
        let mx = -Infinity; for (let i = 0; i < NC; i++) { const x = tot[i] - ll[j][cls[i * K + j]]; if (x > mx) mx = x; }
        const acc = [0, 0, 0]; for (let i = 0; i < NC; i++) { const g = cls[i * K + j]; acc[g] += Math.exp(tot[i] - ll[j][g] - mx); }
        const z = acc[0] + acc[1] + acc[2]; e[p.key] = acc.map(x => Math.max(x / z, 1e-12));
      });
      this.eff = { v, e };
    }
    return this.eff.e[key];
  }
  post(key) { return this.posterior(this.pr(key), ...this.counts(key)); }
  lookahead(key) {
    const prior = this.pr(key), [k, m] = this.counts(key);
    const post = this.posterior(prior, k, m), pa = this.predA(k, m), pA = post.reduce((s, p, i) => s + p * pa[i], 0);
    const postA = this.posterior(prior, k + 1, m), postB = this.posterior(prior, k, m + 1);
    return { post, pA, eig: H(post) - (pA * H(postA) + (1 - pA) * H(postB)) };
  }
  // properties sorted by expected information gain; ok(key) says whether a question about it can be answered
  ranking(ok = () => true) {
    const r = this.props.map(p => ({ p, ok: ok(p.key), ...this.lookahead(p.key) })).sort((a, b) => b.eig - a.eig);
    return r.filter(x => x.ok).concat(r.filter(x => !x.ok));
  }
  add(key, outcome) { // outcome 1 = order A (dependent first)
    const before = this.post(key); this.cnt[key][outcome === 1 ? 0 : 1]++; this.ver++;
    const after = this.post(key); return { key, outcome, before, after, dH: H(before) - H(after) };
  }
  totalH() { return this.props.reduce((s, p) => s + H(this.post(p.key)), 0); }
  meanConf() { return this.props.reduce((s, p) => s + Math.max(...this.post(p.key)), 0) / this.props.length; }
  nObs() { return this.props.reduce((s, p) => s + this.cnt[p.key][0] + this.cnt[p.key][1], 0); }
}

// MAP class with ties split fractionally: returns share of credit for class index r
export function credit(post, r) { const mx = Math.max(...post); const top = post.map((p, i) => Math.abs(p - mx) < 1e-12 ? i : -1).filter(i => i >= 0); return top.includes(r) ? 1 / top.length : 0; }

export function tokenize(t) { // same rule as the experiments: letter runs (with combining marks) joined by ' or -
  const s = t.normalize("NFC").toLowerCase().replace(/i̇/g, "i").replace(/’/g, "'").normalize("NFC");
  return s.match(/(?:\p{L}\p{M}*)+(?:['\-](?:\p{L}\p{M}*)+)*/gu) || [];
}
export function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// Beta quantile by numerical inversion of the CDF on a fine grid (for the AI-acceptance interval)
export function betaQ(a, b, q) { const n = 2000; let c = 0; for (let i = 0; i < n; i++) { const x = (i + .5) / n; c += Math.exp((a - 1) * Math.log(x) + (b - 1) * Math.log(1 - x) - lbeta(a, b)) / n; if (c >= q) return x; } return 1; }

// ---- minimal pairs: [base, dependent changed, head changed]; comparing answers shows which word means what ----
export function sameWord(x, y) { if (x === y) return true; if (x.length < 4 || y.length < 4) return false; let i = 0; while (i < x.length && i < y.length && x[i] === y[i]) i++; return i >= Math.max(3, Math.ceil(.6 * Math.min(x.length, y.length))); }
export function alignPair(texts) {
  const [b, d, h] = texts.map(tokenize);
  if (!b.length || !d.length || !h.length) return { ok: false, b, reason: "empty" };
  const changed = (x, y) => x.map((t, i) => y.some(u => sameWord(t, u)) ? -1 : i).filter(i => i >= 0);
  const Dset = changed(b, d), Hset = changed(b, h);
  const Dx = Dset.filter(i => !Hset.includes(i)), Hx = Hset.filter(i => !Dset.includes(i));
  if (!Dset.length || !Hset.length) return { ok: false, b, reason: "nochange" };
  if (!Dx.length || !Hx.length) return { ok: false, b, reason: "oneword", word: Dset.map(i => b[i]).join(" ") };
  const order = Math.max(...Dx) < Math.min(...Hx) ? 1 : Math.min(...Dx) > Math.max(...Hx) ? 0 : null;
  // pre-select the word that carries each meaning: when several words changed (e.g. an article that agrees with the
  // noun), prefer the longest (content words are usually longer than articles), then the closest pair
  const pickLong = ix => { const L = Math.max(...ix.map(i => b[i].length)); return ix.filter(i => b[i].length === L); };
  const Dl = pickLong(Dx), Hl = pickLong(Hx);
  let best = [Dl[0], Hl[0]]; for (const i of Dl) for (const j of Hl) if (Math.abs(i - j) < Math.abs(best[0] - best[1])) best = [i, j];
  return { ok: order !== null, b, dep: best[0], head: best[1], Dx, Hx, order, reason: order === null ? "interleaved" : "" };
}
