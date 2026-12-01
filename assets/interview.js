// Document a language: the interviewer. One screen at a time (choose → mode → question/story → update → …),
// with a persistent panel of what has been learned. All numbers shown come from the live model state.
import { Model, CL, H, credit, tokenize, mulberry32, alignPair } from "./engine.js?v=20261201c";
import { $, esc, pct, DATA, NAME, HYP, Q, PAIRS, EXAMPLE, exampleOf, orderText, hypName, hypShort, tex, f2, f3 } from "./common.js?v=20261201c";

const MYSTERY_POOL = ["Wolof", "Finnish", "Spanish", "Basque", "English", "Turkish"];
const PRIOR_TEXT = { family: "Typical of its language family (Grambank)", global: "Typical of the world’s languages (Grambank)", joint: "Typical of the world’s languages, with correlated patterns (Grambank)", uniform: "Nothing: every hypothesis equally likely" };
const LABELS_DEMO = [["gold", "None: labels are always right", 0, 0], ["n20a", "20% of labels wrong; the model allows for it", .2, .2], ["n20n", "20% of labels wrong; the model ignores it", .2, 0], ["n30a", "30% of labels wrong; the model allows for it", .3, .3], ["n30n", "30% of labels wrong; the model ignores it", .3, 0]];
const LABELS_LIVE = [["l0", "Assume my labels are right", 0, 0], ["l10", "Allow for 10% of my labels being wrong", 0, .1]];
const STORY_PROMPTS = ["Tell me about a childhood memory.", "Describe a traditional celebration.", "Tell me about a typical day.", "Describe a place that is important to you."];

let S = null;
const D = () => DATA.D;
const L = () => S.kind === "live" ? null : D().languages.find(l => l.name === S.lang);

// ---------------- session ----------------
export function startSession(opts = {}) {
  const kind = opts.kind || S?.kind || "choose";
  if (kind === "choose") { S = null; renderChoose(); return; }
  const lang = kind === "live" ? null : kind === "mystery" ? (opts.lang || MYSTERY_POOL[Math.floor(Math.random() * MYSTERY_POOL.length)]) : opts.lang;
  const Ld = lang ? D().languages.find(l => l.name === lang) : null;
  const priorKinds = kind === "live" ? ["global", "joint", "uniform"] : kind === "mystery" ? ["global", "joint", "uniform"] : [...(Ld.priors.family ? ["family"] : []), "global", "joint", "uniform"];
  const priorKind = priorKinds.includes(opts.priorKind) ? opts.priorKind : priorKinds[0];
  const labOpts = kind === "live" ? LABELS_LIVE : LABELS_DEMO;
  const lab = labOpts.find(o => o[0] === opts.labels) || labOpts[0];
  const base = Ld || D().live;
  const model = new Model(D().properties, base.betas, base.priors[priorKind === "joint" ? "global" : priorKind], priorKind === "joint" ? base.joint : null, lab[3]);
  S = { kind, lang, priorKind, priorKinds, labels: lab[0], labOpts, epsTrue: lab[2], epsModel: lab[3], model, rng: mulberry32(20261130),
    vocab: new Map(), tokens: 0, used: new Set(), poolPtr: 0, qVariant: {}, phraseUsed: {}, skip: new Set(), qn: 0, history: [], lexicon: [],
    hist: [model.totalH()], lastKey: null, revealed: false, story: { idx: 0, pos: 0, obs: 0 }, mode: opts.mode || null, view: null };
  if (kind !== "live") {
    const ref = new Model(D().properties, Ld.betas, Ld.priors[priorKind === "joint" ? "global" : priorKind], null, 0);
    S.own = Object.fromEntries(D().properties.map(p => { const [a, b] = Ld.full_counts[p.key]; if (!(a + b)) return [p.key, -1]; const po = ref.posterior(ref.priors[p.key], a, b); return [p.key, po.indexOf(Math.max(...po))]; }));
  }
  fillSettings();
  if (S.mode === "guided") nextQuestion(); else if (S.mode === "story") S.view = { type: "story", phase: "write" }; else S.view = { type: "mode" };
  render();
}
export function hasSession() { return !!S; }

function fillSettings() {
  $("#prior").innerHTML = S.priorKinds.map(k => `<option value="${k}" ${k === S.priorKind ? "selected" : ""}>${PRIOR_TEXT[k]}</option>`).join("");
  $("#labels").innerHTML = S.labOpts.map(o => `<option value="${o[0]}" ${o[0] === S.labels ? "selected" : ""}>${o[1]}</option>`).join("");
}
function sessionName() { return S.kind === "live" ? "Your language" : S.kind === "mystery" && !S.revealed ? "Mystery language" : S.lang; }
function addText(t) { const toks = tokenize(t); let fresh = 0; for (const w of toks) { if (!S.vocab.has(w)) fresh++; S.vocab.set(w, (S.vocab.get(w) || 0) + 1); } S.tokens += toks.length; return { toks, fresh }; }
function label(o) { if (!S.epsTrue) return [o, false]; const f = S.rng() < S.epsTrue; return [f ? 1 - o : o, f]; }
// demo languages answer from machine-translated contrastive phrases first (2 sets per pattern), then from corpus examples
const phrasesFor = () => S.kind !== "live" && DATA.PH[S.lang] || null;
const phraseLeft = key => { const ph = phrasesFor(); return ph ? (S.phraseUsed[key] || 0) < ph[key].length : false; };
function answerable(key) { if (S.kind === "live") return true; if (phraseLeft(key)) return true; const Ld = L(); return Ld.pool.some((it, i) => !S.used.has(i) && it.obs.some(o => o[0] === key)); }

// expected-information-gain details for one pattern
function look(key) {
  const M = S.model, prior = M.pr(key), [k, m] = M.counts(key);
  const post = M.posterior(prior, k, m), pa = M.predA(k, m), pA = post.reduce((s, p, i) => s + p * pa[i], 0);
  const postA = M.posterior(prior, k + 1, m), postB = M.posterior(prior, k, m + 1);
  const h = H(post), hA = H(postA), hB = H(postB), eh = pA * hA + (1 - pA) * hB;
  return { key, post, pA, postA, postB, h, hA, hB, eh, eig: h - eh, ok: answerable(key) && !S.skip.has(key) };
}
function candidates() { return D().properties.map(p => look(p.key)).sort((a, b) => (b.ok - a.ok) || (b.eig - a.eig)); }

// ---------------- snapshots (Back) ----------------
function snap() {
  const M = S.model;
  return { cnt: JSON.parse(JSON.stringify(M.cnt)), vocab: new Map(S.vocab), tokens: S.tokens, used: new Set(S.used), poolPtr: S.poolPtr,
    qVariant: { ...S.qVariant }, phraseUsed: { ...S.phraseUsed }, lexicon: S.lexicon.slice(), hist: S.hist.slice(), qn: S.qn, lastKey: S.lastKey, rng: S.rngState, view: JSON.parse(JSON.stringify(S.view)) };
}
function restore(sn) {
  const M = S.model; M.cnt = JSON.parse(JSON.stringify(sn.cnt)); M.ver += 1000; M.eff = null;
  Object.assign(S, { vocab: new Map(sn.vocab), tokens: sn.tokens, used: new Set(sn.used), poolPtr: sn.poolPtr, qVariant: { ...sn.qVariant }, phraseUsed: { ...sn.phraseUsed }, lexicon: sn.lexicon.slice(), hist: sn.hist.slice(), qn: sn.qn, lastKey: sn.lastKey });
  S.view = JSON.parse(JSON.stringify(sn.view)); S.skip.clear();
}

// ---------------- guided interview ----------------
function nextQuestion() {
  const c = candidates(); let top = c[0];
  if (!top.ok && S.skip.size) { S.skip.clear(); top = candidates()[0]; }
  if (!top.ok) { S.view = { type: "end", reason: "No held-out sentences are left for any pattern." }; return; }
  S.qn++;
  const key = top.key;
  if (S.kind === "live") { const sets = PAIRS[key]; S.view = { type: "q", key, eig: top.eig, setIdx: (S.qVariant[key] || 0) % sets.length, step: 0, answers: ["", "", ""], phase: "ask", qn: S.qn }; }
  else if (phraseLeft(key)) S.view = { type: "q", key, eig: top.eig, src: "phrases", setIdx: S.phraseUsed[key] || 0, phase: "ask", qn: S.qn };
  else S.view = { type: "q", key, eig: top.eig, src: "corpus", v: (S.qVariant[key] || 0) % 3, phase: "ask", qn: S.qn };
  S.history.push(snap());
}
function record(key, outcome, meta) {
  const M = S.model, before = M.post(key), [k, m] = M.counts(key), prior = M.pr(key), la = look(key);
  const others = Object.fromEntries(D().properties.filter(p => p.key !== key).map(p => [p.key, M.post(p.key)]));
  const lik = CL.map(c => Math.exp(M.lmarg(c, k + (outcome === 1), m + (outcome !== 1)) - M.lmarg(c, k, m)));
  M.add(key, outcome); S.hist.push(M.totalH()); S.lastKey = key; S.skip.clear();
  const after = M.post(key);
  const moved = Object.entries(others).map(([kk, b]) => ({ key: kk, b, a: M.post(kk) })).filter(x => x.b.reduce((s, v, i) => s + Math.abs(v - x.a[i]), 0) / 2 > .02);
  const next = candidates()[0];
  return { key, outcome, before, after, prior, k, m, lik, eigExp: la.eig, pOutcome: outcome === 1 ? la.pA : 1 - la.pA, hBefore: H(before), hAfter: H(after), moved, next, eps: S.epsModel, ...meta };
}
function askPhrases() {
  const v = S.view, tr = phrasesFor()[v.key][v.setIdx], set = PAIRS[v.key][v.setIdx];
  S.phraseUsed[v.key] = (S.phraseUsed[v.key] || 0) + 1;
  for (const t of tr) addText(t);
  const a = alignPair(tr);
  v.tr = tr; v.align = a; v.phase = "answered";
  if (!a.ok) { v.upd = null; return; }
  const [y, flip] = label(a.order);
  S.lexicon.push([a.b[a.dep], set.g[0]], [a.b[a.head], set.g[1]]);
  v.flip = flip; v.upd = record(v.key, y, { source: "phrases", flip });
}
function askDemo() {
  if (S.view.src === "phrases") return askPhrases();
  const v = S.view, Ld = L(); let found = -1;
  for (let j = 0; j < Ld.pool.length; j++) { const i = (S.poolPtr + j) % Ld.pool.length; if (!S.used.has(i) && Ld.pool[i].obs.some(o => o[0] === v.key)) { found = i; break; } }
  if (found < 0) { S.skip.add(v.key); nextQuestion(); return; }
  S.used.add(found); S.poolPtr = found + 1; const item = Ld.pool[found]; addText(item.text);
  const o = item.obs.find(x => x[0] === v.key), [y, flip] = label(o[1]);
  S.qVariant[v.key] = (S.qVariant[v.key] || 0) + 1;
  Object.assign(v, { phase: "answered", text: item.text, ob: [o[0], y, o[2], o[3]], flip, upd: record(v.key, y, { source: "treebank", flip }) });
}
function finishLive(outcome, depW, headW, how) {
  const v = S.view, set = PAIRS[v.key][v.setIdx];
  for (const t of v.answers) addText(t);
  if (depW) S.lexicon.push([depW, set.g[0]]); if (headW) S.lexicon.push([headW, set.g[1]]);
  S.qVariant[v.key] = (S.qVariant[v.key] || 0) + 1;
  Object.assign(v, { phase: "answered", depW, headW, how, upd: record(v.key, outcome, { source: how }) });
}

// ---------------- rendering ----------------
const stage = () => $("#stage");
function navRow(extra = "") {
  const back = S && (S.view.type === "q" || S.view.type === "story" || S.history.length > 0);
  return `<div class="nav-row">${back ? `<button class="link" data-a="back">← Back</button>` : ""}${extra}<button class="link" data-a="end">End session</button></div>`;
}
function render() {
  if (!S) return;
  $("#sessLang").textContent = sessionName() + (S.mode ? ` · ${S.mode === "guided" ? "Guided interview" : "Storytelling"}` : "");
  const v = S.view;
  if (v.type === "mode") renderMode();
  else if (v.type === "q") (S.kind === "live" ? renderLiveQ : renderDemoQ)();
  else if (v.type === "story") (S.kind === "live" ? renderLiveStory : renderDemoStory)();
  else if (v.type === "end") renderEnd();
  renderPanel();
  const f = stage().querySelector("[data-focus]"); if (f) setTimeout(() => f.focus({ preventScroll: true }), 30);
}

function renderChoose() {
  $("#sessLang").textContent = "No language chosen";
  stage().innerHTML = `<p class="q-num">Start</p><h1 class="q">Which language would you like to document?</h1>
    <p class="q-sub">You can document a language you speak, or try a demonstration in which a held-out text corpus plays the speaker.</p>
    <div class="options">
      <button class="option" data-a="start-live"><b>A language I speak</b><span>Type your answers. Nothing leaves your browser.</span></button>
      <button class="option" data-a="start-mystery"><b>A mystery language</b><span>One of six demo languages, picked at random. Its name and family stay hidden until you end the session.</span></button>
    </div>
    <p class="fine" style="margin-top:22px">Or <a href="#explore">pick a named demo language on the map</a>.</p>`;
  renderPanel();
}

function renderMode() {
  const who = S.kind === "live" ? "your language" : S.kind === "mystery" ? "this language" : S.lang;
  stage().innerHTML = `<p class="q-num">Choose how to begin</p><h1 class="q">How would you like to share ${esc(who)}?</h1>
    <p class="q-sub">${S.kind === "live" ? "Either way, you type. You can switch at any time." : "In this demonstration a held-out text from the corpus answers for the speaker."}</p>
    <div class="options">
      <button class="option" data-a="mode-guided" data-focus><b>Guided interview</b><span>Short questions, one at a time, each chosen to teach the model the most.</span><kbd>Press G</kbd></button>
      <button class="option" data-a="mode-story"><b>Storytelling</b><span>Write freely about a memory, a day or a place. Follow-up questions come afterwards, not during.</span><kbd>Press S</kbd></button>
    </div>${navRow()}`;
}

function whyBlock(v) {
  const c = candidates(), sel = c.find(x => x.key === v.key) || look(v.key);
  const max = Math.max(...c.map(x => x.eig), 1e-9);
  return `<details class="why"><summary><b>Why this question?</b><span>It investigates ${NAME[v.key].toLowerCase()} order, the pattern with the highest expected information gain: ${f2(v.eig)} bits.</span></summary><div class="body">
    <p>Before you answer, the model asks of every pattern: how uncertain am I now, how likely is each possible answer, and how uncertain will I be after it? The expected information gain is the difference.</p>
    <table class="tbl"><thead><tr><th>Pattern</th><th class="r">Uncertainty now (bits)</th><th class="r">P(${"dependent first"})</th><th class="r">Expected uncertainty after</th><th class="r">Expected gain</th><th></th></tr></thead><tbody>
    ${c.map(x => `<tr class="${x.key === v.key ? "pick" : x.ok ? "" : "na"}"><td>${NAME[x.key]}${x.ok ? "" : " <small>(no examples left)</small>"}</td><td class="r">${f3(x.h)}</td><td class="r">${pct(x.pA)}</td><td class="r">${f3(x.eh)}</td><td class="r">${f3(x.eig)}</td><td><span class="eig-bar" style="width:${Math.max(2, x.eig / max * 80)}px"></span></td></tr>`).join("")}</tbody></table>
    <p>For ${NAME[v.key].toLowerCase()}: if the answer shows ${esc(Q[v.key].dep)} first (probability ${pct(sel.pA)}), uncertainty would fall to ${f3(sel.hA)} bits; if it shows it second (${pct(1 - sel.pA)}), to ${f3(sel.hB)} bits.</p>
    <div class="eq">${tex(`\\mathrm{EIG} = H(G\\mid D) - \\big[P(A)\\,H(G\\mid D,A) + P(B)\\,H(G\\mid D,B)\\big] = ${f3(sel.h)} - \\big[${f3(sel.pA)}\\times${f3(sel.hA)} + ${f3(1 - sel.pA)}\\times${f3(sel.hB)}\\big] = ${f3(sel.eig)}\\text{ bits}`, true)}</div>
    <p class="fine">This is the gain expected <i>before</i> the answer. After you answer, the actual gain can be larger or smaller; the update below shows both.</p></div></details>`;
}

const pl = (sym, n) => n ? `${sym}+${n}` : sym;
function updateBlock(u) {
  const ch = u.after.map((a, i) => a - u.before[i]); const j = ch.indexOf(Math.max(...ch));
  const nxt = u.next;
  let html = `<div class="update" role="status"><p>${u.flip ? `<span class="flag">This label was flipped by the simulated labelling error.</span> ` : ""}${u.source === "story-label" ? "This label is" : "This answer is"} evidence that ${esc(hypName(u.key, j))}.</p>
    <p class="delta num">P(${esc(hypName(u.key, j))}) ${pct(u.before[j])}<span class="arrow">→</span>${pct(u.after[j])}</p>
    <p class="fine">Uncertainty about ${NAME[u.key].toLowerCase()} order: ${f2(u.hBefore)} → ${f2(u.hAfter)} bits (actual gain ${f2(u.hBefore - u.hAfter)}; expected ${f2(u.eigExp)}).${u.moved.length ? ` Because patterns are correlated in the prior, this also shifted ${u.moved.map(x => NAME[x.key].toLowerCase()).join(", ")}.` : ""}</p>
    ${nxt && nxt.ok ? `<p class="fine">Next: ${NAME[nxt.key].toLowerCase()} order, which now has the greatest expected information gain (${f2(nxt.eig)} bits).</p>` : ""}</div>`;
  const rows = CL.map((c, i) => [hypShort(u.key, i), u.before[i], u.lik[i], u.before[i] * u.lik[i]]);
  const z = rows.reduce((s, r) => s + r[3], 0);
  const Ld = S.kind === "live" ? D().live : L(); const bet = Ld.betas;
  const k1 = u.k + (u.outcome === 1), m1 = u.m + (u.outcome !== 1);
  html += `<details class="calc"><summary><b>How is this calculated?</b><span>Bayes’ theorem with this session’s numbers</span></summary><div class="body">
    <p><b>1. Before.</b> The model held three hypotheses about ${NAME[u.key].toLowerCase()} order, G ∈ {${hypShort(u.key, 0)}, ${hypShort(u.key, 1)}, mixed}, with the probabilities in the first column. It had seen ${u.k} examples with the ${esc(Q[u.key].dep)} first and ${u.m} with it second.</p>
    <p><b>2. Observation.</b> In this answer ${esc(orderText(u.key, u.outcome))}. The counts become ${k1} and ${m1}.</p>
    <p><b>3. Likelihood.</b> Under each hypothesis the rate θ of ${esc(Q[u.key].dep)}-first order is Beta(α, β): ${CL.map((c, i) => `${hypShort(u.key, i)} (${f2(bet[c][0])}, ${f2(bet[c][1])})`).join(", ")}. ${u.eps ? `Because the model allows a labelling error rate ε = ${u.eps}, each likelihood is integrated numerically over θ with P(recorded order | θ) = θ(1−ε) + (1−θ)ε.` : `The probability of this observation given the earlier ones is the Beta–Binomial predictive:`}</p>
    <div class="eq">${tex(u.eps ? `P(y\\mid G=g, D) = \\frac{\\int f(\\theta\\mid g)\\,\\varphi^{${k1}}(1-\\varphi)^{${m1}}\\,d\\theta}{\\int f(\\theta\\mid g)\\,\\varphi^{${u.k}}(1-\\varphi)^{${u.m}}\\,d\\theta},\\quad \\varphi=\\theta(1-\\varepsilon)+(1-\\theta)\\varepsilon` : `P(y\\mid G=g, D) = \\frac{B(${pl("\\alpha_g", k1)},\\,${pl("\\beta_g", m1)})}{B(${pl("\\alpha_g", u.k)},\\,${pl("\\beta_g", u.m)})} = \\frac{${u.outcome === 1 ? pl("\\alpha_g", u.k) : pl("\\beta_g", u.m)}}{${pl("\\alpha_g+\\beta_g", u.k + u.m)}}`, true)}</div>
    <p><b>4. After.</b> Bayes’ theorem multiplies and renormalises:</p>
    <div class="eq">${tex(`P(G=g\\mid D, y) = \\frac{P(y\\mid G=g, D)\\,P(G=g\\mid D)}{\\sum_{g'} P(y\\mid G=g', D)\\,P(G=g'\\mid D)}`, true)}</div>
    <table class="tbl"><thead><tr><th>Hypothesis</th><th class="r">Before</th><th class="r">Likelihood</th><th class="r">Before × likelihood</th><th class="r">After</th></tr></thead><tbody>
    ${rows.map((r, i) => `<tr><td>${r[0]}</td><td class="r">${f3(r[1])}</td><td class="r">${f3(r[2])}</td><td class="r">${r[3].toFixed(4)}</td><td class="r"><b>${f3(r[3] / z)}</b></td></tr>`).join("")}</tbody></table>
    <p><b>5. Uncertainty.</b> ${tex(`H(G) = -\\sum_g P(g)\\log_2 P(g)`)} fell from ${f3(u.hBefore)} to ${f3(u.hAfter)} bits. Before the answer, the model expected a gain of ${f3(u.eigExp)} bits and gave this outcome probability ${pct(u.pOutcome)}.</p>
    ${nxt && nxt.ok ? `<p><b>6. Next question.</b> Repeating the expected-gain calculation for all seven patterns, ${NAME[nxt.key].toLowerCase()} is highest:</p><div class="eq">${tex(`${f3(nxt.h)} - \\big[${f3(nxt.pA)}\\times${f3(nxt.hA)} + ${f3(1 - nxt.pA)}\\times${f3(nxt.hB)}\\big] = ${f3(nxt.eig)}\\text{ bits}`, true)}</div>` : ""}
    </div></details>`;
  return html;
}

function hl(text, ob) {
  let t = esc(text); const re = w => new RegExp(`(^|[^\\p{L}])(${esc(w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})(?=[^\\p{L}]|$)`, "u");
  t = t.replace(re(ob[2]), `$1<mark>$2</mark>`); t = t.replace(re(ob[3]), `$1<mark class="h">$2</mark>`); return t;
}

function renderPhraseQ() {
  const v = S.view, key = v.key, set = PAIRS[key][v.setIdx];
  let html = `<p class="q-num">Question ${String(v.qn).padStart(2, "0")} <span>· ${NAME[key]} order</span></p>
    <h1 class="q">How would you say “${esc(set.p[0][0])}”?</h1><p class="q-pic" aria-hidden="true">${set.p[0][1]}</p>`;
  if (v.phase === "ask") {
    html += `<p class="q-sub">Then two variations, each changing one word: “${esc(set.p[1][0])}” and “${esc(set.p[2][0])}”. The simulated speaker answers with a machine translation. Comparing the three answers shows which word means what, without the model knowing the language.</p>
      <div class="go row"><button class="btn" data-a="hear" data-focus>Hear the speaker’s answers <kbd>↵</kbd></button></div>${whyBlock(v)}${navRow(`<button class="link" data-a="skip">Skip this question</button>`)}`;
  } else {
    const a = v.align, b = a.b || [];
    html += `<p class="who">Speaker’s answers (machine translation, not checked by a speaker)</p>
      <table class="tbl pairs"><tbody>${set.p.map((p, i) => `<tr><td class="fine">${esc(p[0])}</td><td class="said-sm">${i === 0 && a.ok ? b.map((w, j) => j === a.dep ? `<mark>${esc(w)}</mark>` : j === a.head ? `<mark class="h">${esc(w)}</mark>` : esc(w)).join(" ") : esc(v.tr[i])}</td></tr>`).join("")}</tbody></table>`;
    if (a.ok) {
      html += `<p class="prov">Comparison: “${esc(b[a.dep])}” changed when ${set.g[0]} became ${set.g[2]}, so it means “${set.g[0]}”; “${esc(b[a.head])}” changed when ${set.g[1]} became ${set.g[3]}, so it means “${set.g[1]}”. ${v.flip ? `<span class="flag">The recorded order was then flipped by a simulated labelling error.</span>` : ""} In a real session the speaker would confirm this.</p>${updateBlock(v.upd)}`;
    } else {
      html += `<div class="update"><p>Nothing recorded for this question.</p><p class="fine">${a.reason === "oneword" || a.reason === "nochange" ? "The answers do not separate into a word for each meaning. The language may put both meanings into one word (for example with a case ending), or the translation used different words." : "The changed words could not be lined up, so the order is unclear."} A documenter would follow up with the speaker; here the model moves on.</p></div>`;
    }
    html += `<div class="go row"><button class="btn" data-a="continue" data-focus>Continue <kbd>↵</kbd></button></div>${navRow()}`;
  }
  stage().innerHTML = html;
}

function renderDemoQ() {
  if (S.view.src === "phrases") return renderPhraseQ();
  const v = S.view, key = v.key;
  let html = `<p class="q-num">Question ${String(v.qn).padStart(2, "0")} <span>· ${NAME[key]} order</span></p>
    <h1 class="q">Could you say a sentence with ${EXAMPLE[key]}?</h1><p class="q-sub" style="margin-bottom:14px">For example, “${esc(exampleOf(key, v.v))}”.</p><p class="q-pic" aria-hidden="true">${Q[key].pic[v.v]}</p>`;
  if (v.phase === "ask") {
    html += `<p class="q-sub">${phrasesFor() ? "The translated phrases for this pattern are used up, so the simulated speaker now answers" : S.lang === "Wolof" ? "No reliable machine translation exists for this language, so the simulated speaker answers" : "The simulated speaker answers"} with a real sentence from held-out text that contains this kind of phrase. It is not a translation of the example; only the order of its two marked words is recorded.</p>
      <div class="go row"><button class="btn" data-a="hear" data-focus>Hear the speaker’s answer <kbd>↵</kbd></button></div>${whyBlock(v)}${navRow(`<button class="link" data-a="skip">Skip this question</button>`)}`;
  } else {
    html += `<p class="who">Speaker’s example (a held-out sentence, not a translation)</p><p class="said">${hl(v.text, v.ob)}</p>
      <p class="prov">Recorded: only the order of the marked pair, “${esc(v.ob[2])}” and “${esc(v.ob[3])}”. Label: ${v.flip ? `<span class="flag">flipped by a simulated labelling error</span>` : `the treebank’s annotators marked “${esc(v.ob[2])}” as the ${esc(Q[key].dep)} and “${esc(v.ob[3])}” as the ${esc(Q[key].head)}`}. They stand in for a documenter who already knows the grammar.</p>
      ${updateBlock(v.upd)}<div class="go row"><button class="btn" data-a="continue" data-focus>Continue <kbd>↵</kbd></button></div>${navRow()}`;
  }
  stage().innerHTML = html;
}

function renderLiveQ() {
  const v = S.view, key = v.key, set = PAIRS[key][v.setIdx];
  const head = `<p class="q-num">Question ${String(v.qn).padStart(2, "0")} <span>· ${NAME[key]} order${v.phase === "ask" ? ` · phrase ${v.step + 1} of 3` : ""}</span></p>`;
  if (v.phase === "ask") {
    const [phrase, pic] = set.p[v.step];
    const sub = v.step === 0 ? "Type it the way you would say it. Spelling does not matter." : v.step === 1 ? `Same phrase, with one change: ${set.g[0]} → ${set.g[2]}.` : `Same phrase as the first, with one change: ${set.g[1]} → ${set.g[3]}.`;
    stage().innerHTML = `${head}<h1 class="q">How would you say “${esc(phrase)}” in your language?</h1><p class="q-pic" aria-hidden="true">${pic}</p><p class="q-sub">${sub}</p>
      <label class="sr" for="ans">Your answer</label><input id="ans" class="answer-in" autocomplete="off" spellcheck="false" value="${esc(v.answers[v.step])}" data-focus>
      <div class="go row"><button class="btn" data-a="live-next">${v.step < 2 ? "Continue" : "Compare my answers"} <kbd>↵</kbd></button></div>
      ${v.step === 0 && v.qn === 1 ? `<p class="fine" style="margin-top:18px">Why three phrases? The model does not know what any word in your language means. Comparing answers that differ in one meaning shows which word carries it.</p>` : ""}
      ${whyBlock(v)}${navRow(`<button class="link" data-a="skip">Skip this question</button>`)}`;
    return;
  }
  const a = v.align, b = a.b || [];
  if (v.phase === "confirm") {
    const words = b.map((w, i) => i === a.dep ? `<mark>${esc(w)}</mark>` : i === a.head ? `<mark class="h">${esc(w)}</mark>` : esc(w)).join(" ");
    stage().innerHTML = `${head}<p class="who">What the comparison suggests (not yet confirmed)</p><p class="said">${words}</p>
      <p class="q-sub" style="margin-top:12px">“${esc(b[a.dep])}” changed when ${set.g[0]} became ${set.g[2]}, so it seems to mean “${set.g[0]}”. “${esc(b[a.head])}” changed when ${set.g[1]} became ${set.g[3]}, so it seems to mean “${set.g[1]}”. That puts “${set.g[0]}” <b>${a.order ? "before" : "after"}</b> “${set.g[1]}”.</p>
      <h1 class="q" style="font-size:30px">Is that right?</h1>
      <div class="go row"><button class="btn" data-a="confirm-yes" data-focus>Yes, record it <kbd>↵</kbd></button><button class="btn quiet" data-a="confirm-no">No, I’ll choose the words</button></div>${navRow(`<button class="link" data-a="skip">Skip this question</button>`)}`;
    return;
  }
  if (v.phase === "pick") {
    const want = v.pick.length === 0 ? set.g[0] : set.g[1];
    const why = { empty: "One answer was empty, so the answers could not be compared.", nochange: "No word changed when one meaning changed, so the answers could not be lined up.", interleaved: "The changed words are interleaved, so the order is unclear.", oneword: `The same word${a.word ? ` (“${esc(a.word)}”)` : ""} changed both times. Your language may express both meanings in one word, for example with an ending. Then there is no word order to record: choose “It’s one word”.` }[a.reason] || "";
    stage().innerHTML = `${head}${why ? `<p class="q-sub">${why}</p>` : ""}<p class="who">Your first answer</p><p class="said">${esc(v.answers[0])}</p>
      <h1 class="q" style="font-size:32px">Which word means “${esc(want)}”?</h1>
      <div class="chips" role="group" aria-label="Words in your answer">${b.map((w, i) => `<button data-a="pick" data-i="${i}" class="${v.pick.includes(i) ? "sel" : ""}" ${v.pick.includes(i) ? "disabled" : ""}>${esc(w)}</button>`).join("")}</div>
      <div class="nav-row"><button class="link" data-a="oneword">It’s one word</button><button class="link" data-a="skip">Skip this question</button><button class="link" data-a="end">End session</button></div>`;
    return;
  }
  // answered
  stage().innerHTML = `${head}<p class="who">You said</p><p class="said">${esc(v.answers[0])}</p>
    <p class="prov">Label: ${v.how === "pairs" ? "inferred by comparing your three answers, then confirmed by you" : "chosen by you"} (“${esc(v.depW)}” = ${esc(set.g[0])}, “${esc(v.headW)}” = ${esc(set.g[1])}).</p>
    ${updateBlock(v.upd)}${S.lexicon.length ? `<p class="fine" style="margin-top:16px">Words learned so far: ${S.lexicon.slice(-10).map(([w, g]) => `<b>${esc(w)}</b> = ${esc(g)}`).join(" · ")}</p>` : ""}
    <div class="go row"><button class="btn" data-a="continue" data-focus>Continue <kbd>↵</kbd></button></div>${navRow()}`;
}

// ---------------- storytelling ----------------
function gapList() {
  const c = candidates().filter(x => x.ok).slice(0, 3);
  return `<ul class="gaps">${c.map(x => { const i = x.post.indexOf(Math.max(...x.post)); return `<li><span><b style="color:var(--ink)">${NAME[x.key]}</b> · leading hypothesis ${pct(x.post[i])}</span><span>expected gain ${f2(x.eig)} bits</span></li>`; }).join("")}</ul>`;
}
function renderDemoStory() {
  const Ld = L(), st = Ld.stories[S.story.idx], sents = st.sentences, pos = S.story.pos, v = S.view;
  if (v.phase === "evidence") {
    const per = {}; for (const s of sents.slice(0, pos)) for (const o of s.obs) per[o[0]] = (per[o[0]] || 0) + 1;
    const missing = D().properties.filter(p => !per[p.key]).map(p => NAME[p.key].toLowerCase());
    stage().innerHTML = `<p class="q-num">What the story gave us</p><h1 class="q">${pos} sentences, ${S.story.obs} labelled word pairs.</h1>
      <div class="evidence"><div><b class="num">${S.tokens}</b><span>words heard</span></div><div><b class="num">${S.vocab.size}</b><span>distinct words</span></div><div><b class="num">${S.story.obs}</b><span>word-order observations</span></div></div>
      <p class="q-sub">Observations by pattern: ${D().properties.map(p => `${NAME[p.key].toLowerCase()} ${per[p.key] || 0}`).join(", ")}.${missing.length ? ` The story never showed ${missing.join(" or ")}.` : ""}${missing.some(m => m.startsWith("numeral") || m.startsWith("possessor")) ? " Across our experiments, stories rarely contained numerals or possessives." : ""}</p>
      <h2 class="h3" style="margin-top:28px">What is still uncertain</h2><p class="fine">The patterns where one more question would teach the model the most.</p>${gapList()}
      <div class="go row"><button class="btn" data-a="mode-guided" data-focus>Ask follow-up questions</button>${Ld.stories.length > 1 ? `<button class="btn quiet" data-a="another-story">Hear another story</button>` : ""}</div>${navRow()}`;
    return;
  }
  stage().innerHTML = `<p class="q-num">Storytelling · ${st.fiction ? "story" : "document"} ${S.story.idx + 1} of ${Ld.stories.length}</p><h1 class="q">Tell me about something that happened to you.</h1>
    <p class="q-sub">The simulated speaker tells a held-out ${st.fiction ? "story" : "text (this corpus has no fiction, so a non-fiction document stands in)"} from the corpus. Marked word pairs were labelled by the treebank’s annotators; the panel updates as they come in.</p>
    ${pos ? `<div class="story" id="storyBox"></div>` : ""}
    <div class="go row"><button class="btn" data-a="sent" data-focus ${pos >= sents.length ? "disabled" : ""}>${pos ? "Continue the story" : "Begin"} <kbd>↵</kbd></button><button class="btn quiet" data-a="rest" ${pos >= sents.length ? "disabled" : ""}>Tell the rest</button>${pos ? `<button class="btn quiet" data-a="story-done">What did we learn?</button>` : ""}</div>${navRow()}`;
  const box = $("#storyBox"); if (box) { box.innerHTML = sents.slice(0, pos).map(s => `<p>${markAll(s)}</p>`).join(""); box.scrollTop = box.scrollHeight; }
}
function markAll(s) { let t = esc(s.text); const re = w => new RegExp(`(^|[^\\p{L}])(${esc(w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})(?=[^\\p{L}]|$)`, "u"); for (const o of s.obs) { t = t.replace(re(o[2]), `$1<mark title="${NAME[o[0]]}">$2</mark>`); t = t.replace(re(o[3]), `$1<mark class="h" title="${NAME[o[0]]}">$2</mark>`); } return t; }
function tellSentence() {
  const s = L().stories[S.story.idx].sentences[S.story.pos++]; addText(s.text);
  for (const o of s.obs) { const [y] = label(o[1]); S.model.add(o[0], y); S.story.obs++; S.lastKey = o[0]; }
  S.hist.push(S.model.totalH());
}

function renderLiveStory() {
  const v = S.view;
  if (v.phase === "write") {
    stage().innerHTML = `<p class="q-num">Storytelling</p><h1 class="q">Tell a story in your language.</h1>
      <p class="q-sub">Write as much as you like. Nothing interrupts you, and nothing leaves your browser. A prompt, if it helps:</p>
      <div class="prompts" role="group" aria-label="Prompts">${STORY_PROMPTS.map((p, i) => `<button data-a="prompt" data-i="${i}" class="${v.prompt === i ? "on" : ""}">${p}</button>`).join("")}</div>
      <label class="sr" for="storyIn">Your story</label><textarea id="storyIn" class="answer-in" data-focus placeholder="${v.prompt != null ? esc(STORY_PROMPTS[v.prompt]) : "Once, when I was small…"}">${esc(v.draft || "")}</textarea>
      <div class="go row"><button class="btn" data-a="story-submit">Add to the record <kbd>⌘↵</kbd></button></div>${navRow()}`;
    return;
  }
  const n1 = [...S.vocab.values()].filter(c => c === 1).length;
  const lt = v.lab || { key: "adj_noun", pick: [] };
  const words = v.toks;
  const want = lt.pick.length === 0 ? Q[lt.key].dep : Q[lt.key].head;
  stage().innerHTML = `<p class="q-num">What your story gave us</p><h1 class="q">${v.n} words, ${v.fresh} of them new.</h1>
    <div class="evidence"><div><b class="num">${S.tokens}</b><span>words recorded</span></div><div><b class="num">${S.vocab.size}</b><span>distinct words</span></div><div><b class="num">${pct(n1 / Math.max(S.tokens, 1))}</b><span>chance the next word is new (Good–Turing N₁/N = ${n1}/${S.tokens})</span></div></div>
    <p class="q-sub">The model can count words in any language. It cannot tell which word is an adjective or a noun in a language it does not know, so a story alone does not change its grammar beliefs. To learn word order from it, label a phrase yourself, or answer follow-up questions.</p>
    <div class="label-tool"><p><b>Optional: label a phrase from your story.</b> Pick a pattern, then tap the two words.</p>
      <div class="field" style="max-width:320px"><label for="labKey">Pattern</label><select id="labKey">${D().properties.map(p => `<option value="${p.key}" ${p.key === lt.key ? "selected" : ""}>${NAME[p.key]}</option>`).join("")}</select></div>
      <p style="margin-top:12px">Tap the <b>${esc(want)}</b>:</p>
      <div class="chips" role="group" aria-label="Words in your story">${words.slice(0, 120).map((w, i) => `<button data-a="lab-pick" data-i="${i}" class="${lt.pick.includes(i) ? "sel" : ""}" ${lt.pick.includes(i) ? "disabled" : ""}>${esc(w)}</button>`).join("")}</div>
      ${v.labUpd ? updateBlock(v.labUpd) : ""}</div>
    <h2 class="h3" style="margin-top:32px">Suggested follow-up questions</h2><p class="fine">Where one more answer would teach the model the most.</p>${gapList()}
    <div class="go row"><button class="btn" data-a="mode-guided" data-focus>Answer follow-up questions</button><button class="btn quiet" data-a="story-again">Tell another story</button></div>${navRow()}`;
}

// ---------------- end ----------------
function renderEnd() {
  const M = S.model, props = D().properties;
  let reveal = "";
  if (S.kind !== "live") {
    if (!S.revealed && S.kind === "mystery") reveal = `<div class="go row"><button class="btn accent" data-a="reveal" data-focus>Reveal the language</button></div>`;
    else {
      const Ld = L(); let own = 0, nOwn = 0, gb = 0, nGb = 0;
      for (const p of props) { const post = M.post(p.key); if (S.own[p.key] >= 0) { own += credit(post, S.own[p.key]); nOwn++; } const g = Ld.grambank[p.key]; if (g) { gb += credit(post, CL.indexOf(g)); nGb++; } }
      const f = x => x.toFixed(x % 1 ? 1 : 0);
      reveal = `<div class="update"><p class="fine">${S.kind === "mystery" ? "The mystery language was" : "Language"}</p><p class="delta">${esc(Ld.name)} <span class="fine">· ${esc(DATA.MAP.languages.find(l => l.name === Ld.name)?.family || "")} · ${esc(Ld.treebank.replace(/_/g, " "))}</span></p>
        <p>Leading hypothesis matches the language’s full treebank on <b>${f(own)} of ${nOwn}</b> patterns${nGb ? `, and Grambank on <b>${f(gb)} of ${nGb}</b>` : " (Grambank has no entry for this language)"}.</p>
        <p class="fine">“Full treebank” means the hypothesis favoured by all of its annotated data (thousands of observations). Posterior probability is the model’s belief; this comparison is its accuracy.</p></div>`;
    }
  }
  stage().innerHTML = `<p class="q-num">Session summary</p><h1 class="q">${M.nObs()} word-order observations, ${S.vocab.size} distinct words.</h1>
    ${S.view.reason ? `<p class="q-sub">${esc(S.view.reason)}</p>` : ""}
    <table class="tbl"><thead><tr><th>Pattern</th><th>Leading hypothesis</th><th class="r">Posterior probability</th><th class="r">Observations</th>${S.revealed || S.kind === "named" ? `<th class="r">Matches treebank</th>` : ""}</tr></thead><tbody>
    ${props.map(p => { const post = M.post(p.key), i = post.indexOf(Math.max(...post)), [a, b] = M.cnt[p.key]; return `<tr><td>${NAME[p.key]}</td><td>${esc(hypName(p.key, i))}</td><td class="r">${pct(post[i])}</td><td class="r">${a + b}</td>${S.revealed || S.kind === "named" ? `<td class="r">${S.own[p.key] < 0 ? "–" : credit(post, S.own[p.key]) ? "yes" : "no"}</td>` : ""}</tr>`; }).join("")}</tbody></table>
    ${reveal}<div class="go row"><button class="btn quiet" data-a="resume">Keep going</button><button class="btn quiet" data-a="new">Start a new session</button></div>`;
}

// ---------------- panel ----------------
function renderPanel() {
  const M = S?.model;
  $("#cObs").textContent = M ? M.nObs() : 0;
  $("#cTypes").textContent = S ? S.vocab.size : 0;
  $("#cTokens").textContent = `of ${S ? S.tokens : 0} words recorded`;
  if (!M) { $("#pats").innerHTML = `<li class="fine">Choose a language to begin.</li>`; $("#uChart").innerHTML = ""; return; }
  const showRef = S.kind === "named" || S.revealed, cur = S.view?.type === "q" ? S.view.key : null;
  $("#pats").innerHTML = D().properties.map(p => {
    const x = look(p.key), post = x.post, [a, b] = M.cnt[p.key];
    const mk = showRef && S.own[p.key] >= 0 ? (credit(post, S.own[p.key]) ? ` <span class="ok" title="leading hypothesis matches the full treebank">✓</span>` : ` <span class="no" title="leading hypothesis does not match the full treebank">✗</span>`) : "";
    const lab = [hypShort(p.key, 0), hypShort(p.key, 1), "mixed"];
    return `<li class="${p.key === cur ? "cur" : ""} ${p.key === S.lastKey ? "just" : ""}">
      <div class="pt-head"><span class="nm">${NAME[p.key]}${mk}</span><span class="hi num">H ${f2(x.h)} · IG <b>${x.eig.toFixed(3)}</b>${x.ok ? "" : " · no data left"}</span></div>
      <div class="cnt num">${lab[0]}: ${a} · ${lab[1]}: ${b}</div>
      <div class="stack" role="img" aria-label="${NAME[p.key]}: ${lab.map((l, i) => `${l} ${pct(post[i])}`).join(", ")}">${post.map((q, i) => `<i class="c${i}" style="width:${q * 100}%"></i>`).join("")}</div>
      <div class="stack-l num">${lab.map((l, i) => `<span>${l} ${post[i].toFixed(2)}</span>`).join("")}</div></li>`;
  }).join("");
  // total uncertainty over responses
  const hs = S.hist, W = 320, Hh = 110, m = { l: 30, r: 8, t: 8, b: 18 };
  const hmax = Math.max(...hs), hmin = Math.min(...hs, hmax - .5), n = Math.max(hs.length - 1, 1);
  const tx = i => m.l + i / n * (W - m.l - m.r), ty = v => m.t + (hmax - v) / Math.max(hmax - hmin, 1e-9) * (Hh - m.t - m.b);
  const ticks = [hmax, (hmax + hmin) / 2, hmin];
  $("#uChart").innerHTML = `<svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Total uncertainty fell from ${hs[0].toFixed(1)} to ${hs[hs.length - 1].toFixed(1)} bits over ${hs.length - 1} responses">
    ${ticks.map(v => `<line x1="${m.l}" x2="${W - m.r}" y1="${ty(v)}" y2="${ty(v)}" stroke="#e3e8ee"/><text x="${m.l - 4}" y="${ty(v) + 4}" text-anchor="end" font-size="10" fill="#5b6573">${v.toFixed(1)}</text>`).join("")}
    <polyline points="${hs.map((v, i) => `${tx(i)},${ty(v)}`).join(" ")}" fill="none" stroke="#0b6e73" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="${tx(hs.length - 1)}" cy="${ty(hs[hs.length - 1])}" r="3.5" fill="#0b6e73"/>
    <text x="${W - m.r}" y="${Hh - 3}" text-anchor="end" font-size="10" fill="#5b6573">responses: ${hs.length - 1}</text></svg>`;
  $("#uNow").textContent = hs[hs.length - 1].toFixed(1);
  $("#uWas").textContent = hs.length > 1 ? `(started at ${hs[0].toFixed(1)})` : "";
}

// ---------------- actions ----------------
function act(a, el) {
  const v = S?.view;
  switch (a) {
    case "start-live": return startSession({ kind: "live" });
    case "start-mystery": return startSession({ kind: "mystery" });
    case "mode-guided": S.mode = "guided"; nextQuestion(); break;
    case "mode-story": S.mode = "story"; S.view = { type: "story", phase: "write" }; break;
    case "hear": askDemo(); break;
    case "continue": nextQuestion(); break;
    case "skip": S.skip.add(v.key); S.history.pop(); S.qn--; nextQuestion(); break;
    case "back": {
      if (v.type === "q" && v.phase === "ask" && v.step > 0) { v.answers[v.step] = $("#ans")?.value || ""; v.step--; break; }
      if (v.type === "q" && (v.phase === "confirm" || v.phase === "pick")) { v.phase = "ask"; v.step = 2; break; }
      const top = S.history[S.history.length - 1];
      if (v.type === "q" && v.phase === "answered" && top) { const ans = v.answers; restore(top); if (ans) S.view.answers = ans.slice(); break; }  // undo this answer
      if (v.type === "q" && S.history.length > 1) { S.history.pop(); restore(S.history[S.history.length - 1]); break; }  // previous question
      S.view = { type: "mode" }; S.mode = null; S.history = []; S.qn = 0; break;
    }
    case "live-next": {
      const val = $("#ans").value.trim(); if (!val) { $("#ans").focus(); return; }
      v.answers[v.step] = val;
      if (v.step < 2) { v.step++; break; }
      v.align = alignPair(v.answers); v.pick = [];
      v.phase = v.align.ok ? "confirm" : "pick"; break;
    }
    case "confirm-yes": finishLive(v.align.order, v.align.b[v.align.dep], v.align.b[v.align.head], "pairs"); break;
    case "confirm-no": v.phase = "pick"; v.pick = []; break;
    case "pick": {
      v.pick.push(+el.dataset.i);
      if (v.pick.length === 2) { const [d, h] = v.pick, b = v.align.b; finishLive(d < h ? 1 : 0, b[d], b[h], "manual"); }
      break;
    }
    case "oneword": S.skip.add(v.key); S.qVariant[v.key] = (S.qVariant[v.key] || 0) + 1; S.history.pop(); S.qn--; nextQuestion(); break;
    case "sent": tellSentence(); break;
    case "rest": { const n = L().stories[S.story.idx].sentences.length; while (S.story.pos < n) tellSentence(); S.view = { type: "story", phase: "evidence" }; break; }
    case "story-done": S.view = { type: "story", phase: "evidence" }; break;
    case "another-story": S.story = { idx: (S.story.idx + 1) % L().stories.length, pos: 0, obs: 0 }; S.view = { type: "story", phase: "tell" }; break;
    case "prompt": v.prompt = +el.dataset.i; v.draft = $("#storyIn").value; break;
    case "story-submit": {
      const t = $("#storyIn").value.trim(); if (!t) { $("#storyIn").focus(); return; }
      const { toks, fresh } = addText(t); S.view = { type: "story", phase: "evidence", n: toks.length, fresh, toks, lab: { key: "adj_noun", pick: [] } }; break;
    }
    case "lab-pick": {
      v.lab.pick.push(+el.dataset.i);
      if (v.lab.pick.length === 2) { const [d, h] = v.lab.pick; v.labUpd = record(v.lab.key, d < h ? 1 : 0, { source: "story-label" }); v.lab = { key: v.lab.key, pick: [] }; }
      break;
    }
    case "story-again": S.view = { type: "story", phase: "write" }; break;
    case "end": S.prevView = v; S.view = { type: "end" }; break;
    case "resume": S.view = S.prevView && S.prevView.type !== "end" ? S.prevView : { type: "mode" }; break;
    case "reveal": S.revealed = true; break;
    case "new": return startSession({ kind: S.kind === "named" ? "named" : S.kind, lang: S.kind === "named" ? S.lang : undefined });
    default: return;
  }
  render();
}

export function initInterview() {
  $("#stage").addEventListener("click", e => { const b = e.target.closest("[data-a]"); if (b && !b.disabled) { e.preventDefault(); act(b.dataset.a, b); } });
  $("#stage").addEventListener("change", e => { if (e.target.id === "labKey" && S?.view?.lab) { S.view.lab = { key: e.target.value, pick: [] }; render(); } });
  $("#stage").addEventListener("keydown", e => {
    if (e.key === "Enter" && e.target.id === "ans") { e.preventDefault(); act("live-next"); }
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && e.target.id === "storyIn") { e.preventDefault(); act("story-submit"); }
  });
  document.addEventListener("keydown", e => {
    if ($("#document").hidden || !S || e.metaKey || e.ctrlKey || e.altKey) return;
    const t = e.target.tagName; if (["INPUT", "TEXTAREA", "SELECT"].includes(t)) return;
    if (S.view?.type === "mode" && (e.key === "g" || e.key === "s")) { act(e.key === "g" ? "mode-guided" : "mode-story"); return; }
    if (e.key === "Enter" && t !== "BUTTON" && t !== "SUMMARY" && t !== "A") { const b = $("#stage .btn:not(.quiet):not([disabled])"); if (b) { e.preventDefault(); b.click(); } }
  });
  $("#settingsBtn").onclick = () => { const s = $("#settings"); s.hidden = !s.hidden; $("#settingsBtn").setAttribute("aria-expanded", String(!s.hidden)); };
  const restart = () => { if (!S) return; startSession({ kind: S.kind, lang: S.lang, priorKind: $("#prior").value, labels: $("#labels").value, mode: S.mode }); };
  $("#prior").onchange = restart; $("#labels").onchange = restart;
  $("#endBtn").onclick = () => { if (S) act("end"); };
}
export function ensureSession() { if (!S) renderChoose(); }
