// The same model as pipeline/common.py.
// For one pattern: class G in {A, B, both}; theta | G=g ~ Beta(a_g, b_g); each observation ~ Bern(theta).
// After k A's and m B's:  P(G=g | D) is proportional to P(G=g) * B(a_g + k, b_g + m) / B(a_g, b_g).

export const CLASSES = ["A", "B", "both"];

function lgamma(x) { // Lanczos approximation of log Gamma(x)
  const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
    12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
  x -= 1;
  let a = c[0];
  const t = x + 7.5;
  for (let i = 1; i < 9; i++) a += c[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}
const lbeta = (a, b) => lgamma(a) + lgamma(b) - lgamma(a + b);

export function posterior(prior, betas, k, m) {
  const logp = CLASSES.map((c, i) => {
    const [a, b] = betas[c];
    return Math.log(prior[i]) + lbeta(a + k, b + m) - lbeta(a, b);
  });
  const top = Math.max(...logp);
  const p = logp.map(x => Math.exp(x - top));
  const z = p.reduce((s, x) => s + x, 0);
  return p.map(x => x / z);
}

// law of total probability: P(next is A | D) = sum_g P(g | D) E[theta | g, D]
export function pNextA(post, betas, k, m) {
  return CLASSES.reduce((s, c, i) => s + post[i] * (betas[c][0] + k) / (betas[c][0] + betas[c][1] + k + m), 0);
}

export const entropy = p => -p.reduce((s, x) => (x > 0 ? s + x * Math.log2(x) : s), 0);

// expected information gain of one more observation, with the pieces shown on the page
export function infoGain(prior, betas, k, m) {
  const post = posterior(prior, betas, k, m);
  const pA = pNextA(post, betas, k, m);
  const hA = entropy(posterior(prior, betas, k + 1, m));
  const hB = entropy(posterior(prior, betas, k, m + 1));
  const h = entropy(post);
  return { post, pA, h, hA, hB, gain: h - (pA * hA + (1 - pA) * hB) };
}

// words: runs of letters, lower-cased (the same rule as the Python experiments)
export function tokenize(text) {
  const s = text.normalize("NFC").toLowerCase().replace(/’/g, "'");
  return s.match(/(?:\p{L}\p{M}*)+(?:['\-](?:\p{L}\p{M}*)+)*/gu) || [];
}

// Good-Turing: P(next word is new) is about N1 / N
export function goodTuring(counts) {
  const n = [...counts.values()].reduce((s, x) => s + x, 0);
  const n1 = [...counts.values()].filter(x => x === 1).length;
  return { n, n1, p: n ? n1 / n : 1 };
}

// Three answers that differ in one meaning each: [base, first word changed, second word changed].
// The word that changes between base and the second answer carries the first meaning, and so on.
function sameWord(x, y) {
  if (x === y) return true;
  if (x.length < 4 || y.length < 4) return false;
  let i = 0;
  while (i < x.length && i < y.length && x[i] === y[i]) i++;
  return i >= Math.max(3, Math.ceil(0.6 * Math.min(x.length, y.length))); // same stem, different ending
}
export function compareAnswers(answers) {
  const [base, d, h] = answers.map(tokenize);
  const changed = other => base.map((w, i) => (other.some(u => sameWord(w, u)) ? -1 : i)).filter(i => i >= 0);
  const dc = changed(d), hc = changed(h);
  const dOnly = dc.filter(i => !hc.includes(i)), hOnly = hc.filter(i => !dc.includes(i));
  if (!dOnly.length || !hOnly.length) return { ok: false, words: base, oneWord: dc.length > 0 && hc.length > 0 };
  const longest = ix => ix.reduce((best, i) => (base[i].length > base[best].length ? i : best), ix[0]);
  const dep = longest(dOnly), head = longest(hOnly);
  return { ok: true, words: base, dep, head, order: dep < head ? 1 : 0 };
}
