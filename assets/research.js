// Research: Study 1 and Study 2 headline findings, the two relocated demos, supplementary results, figure appendix.
import { Model, CL, credit, mulberry32, betaQ, tokenize } from "./engine.js?v=20261201c";
import { lineChart, barChart } from "./charts.js?v=20261201c";
import { $, esc, pct, DATA, NAME, COL, hypShort, f2 } from "./common.js?v=20261201c";

const LANGS = ["English", "Spanish", "Finnish", "Turkish", "Basque", "Wolof"];
const langSel = (id, cur = "Finnish") => `<select id="${id}">${LANGS.map(l => `<option ${l === cur ? "selected" : ""}>${l}</option>`).join("")}</select>`;
const finding = (o, i) => `<article class="finding"><div><h3 class="h3">${o.title}</h3><p class="stat num">${o.stat}</p><p class="stat-l">${o.statL}</p>${o.text.map(t => `<p>${t}</p>`).join("")}<p class="src">${o.src}</p></div><div id="${o.id}"></div></article>`;
const mini = o => `<div class="mini"><div><h3 class="h3">${o.title}</h3>${o.text.map(t => `<p>${t}</p>`).join("")}<p class="src">${o.src}</p></div><div id="${o.id}"></div></div>`;

function ownClasses(L, M) { return Object.fromEntries(DATA.D.properties.map(p => { const [a, b] = L.full_counts[p.key]; if (!(a + b)) return [p.key, -1]; const po = M.posterior(M.priors[p.key], a, b); return [p.key, po.indexOf(Math.max(...po))]; })); }
const mk = L => new Model(DATA.D.properties, L.betas, L.priors.global, null, 0);

// ---------- Study 1 race ----------
function race(L) {
  const own = ownClasses(L, mk(L)), props = DATA.D.properties.map(p => p.key).filter(k => own[k] >= 0);
  const T = [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40], reps = 12;
  const acc = { listen: T.map(() => 0), random: T.map(() => 0), ig: T.map(() => 0) };
  const score = M => props.reduce((s, k) => s + credit(M.post(k), own[k]), 0) / props.length;
  for (let rep = 0; rep < reps; rep++) {
    const rng = mulberry32(1000 + rep), perm = L.pool.map((_, i) => i);
    for (let i = perm.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
    for (const strat of ["listen", "random", "ig"]) {
      const M = mk(L); let n = 0, ti = 0;
      const mark = () => { while (ti < T.length && T[ti] <= n) { acc[strat][ti] += score(M) / reps; ti++; } };
      mark();
      if (strat === "listen") { for (const i of perm) { for (const o of L.pool[i].obs) if (props.includes(o[0])) { M.add(o[0], o[1]); n++; } mark(); if (ti >= T.length) break; } }
      else {
        const q = Object.fromEntries(props.map(k => [k, perm.filter(i => L.pool[i].obs.some(o => o[0] === k))])), prng = mulberry32(2000 + rep);
        while (ti < T.length) {
          const ok = props.filter(k => q[k].length); if (!ok.length) break;
          const k = strat === "random" ? ok[Math.floor(prng() * ok.length)] : M.ranking(x => q[x] && q[x].length > 0)[0].p.key;
          const i = q[k].shift(); M.add(k, L.pool[i].obs.find(o => o[0] === k)[1]); n++; mark();
        }
      }
      while (ti < T.length) { acc[strat][ti] += score(M) / reps; ti++; }
    }
  }
  return { T, acc, n: props.length };
}
function raceDemo() {
  $("#raceDemo").innerHTML = `<h3 class="h3">Try it: race three ways of collecting data</h3>
    <div class="demo-grid"><div>
      <p>Each strategy gets the same budget of word-order observations (0 to 40), drawn from the same pool of held-out sentences:</p>
      <ul><li><b>Information-gain questions</b> ask about the pattern with the highest expected information gain.</li><li><b>Random questions</b> ask about a pattern chosen at random.</li><li><b>Listening</b> takes sentences as they come and records every pattern in them.</li></ul>
      <p><b>Evaluation:</b> the share of patterns whose leading hypothesis matches the one favoured by all of the language’s annotated data (thousands of observations), averaged over 12 random orderings of the pool. World-wide Grambank prior.</p>
      <div class="controls"><div class="field"><label for="raceLang">Language</label>${langSel("raceLang")}</div><div><button class="btn" id="raceRun">Run the race</button></div></div>
      <p class="fine" id="raceOut">Across all 47 languages (Figure 6), after 10 observations: information gain 93%, random questions 84%, listening 72%.</p>
    </div><div id="raceChart"></div></div>`;
  const run = () => {
    const L = DATA.D.languages.find(l => l.name === $("#raceLang").value), r = race(L), at = t => r.T.indexOf(t);
    lineChart($("#raceChart"), { series: [
      { name: "Information-gain questions", short: "Information gain", color: COL.ig, pts: r.T.map((t, i) => [t, r.acc.ig[i]]) },
      { name: "Random questions", short: "Random", color: COL.random, pts: r.T.map((t, i) => [t, r.acc.random[i]]) },
      { name: "Listening", color: COL.listen, pts: r.T.map((t, i) => [t, r.acc.listen[i]]) }],
      xLabel: "word-order observations collected", xTicks: [0, 10, 20, 30, 40], yTicks: [0, .5, 1], height: 290, tipX: x => `${x} observations`, aria: "Race results" });
    $("#raceOut").innerHTML = `${esc(L.name)}, after 10 observations: information gain <b>${pct(r.acc.ig[at(10)])}</b>, random <b>${pct(r.acc.random[at(10)])}</b>, listening <b>${pct(r.acc.listen[at(10)])}</b> of ${r.n} patterns right. Across all 47 languages (Figure 6): 93%, 84% and 72%.`;
  };
  $("#raceRun").onclick = () => { $("#raceChart").innerHTML = `<p class="fine">Running…</p>`; setTimeout(run, 20); };
  setTimeout(run, 50);
}

// ---------- Study 2 AI-evidence demo ----------
function aiDemo() {
  $("#aiDemo").innerHTML = `<h3 class="h3">Try it: what do 50 AI sentences do to the grammar model?</h3>
    <div class="demo-grid"><div>
      <p>Pick a language and how many real observations to collect first (chosen by information gain from held-out sentences). Then compare the model with and without 50 real Gemma sentences from Study 2, whose word orders were read by a parser.</p>
      <div class="controls"><div class="field"><label for="aiLang">Language</label>${langSel("aiLang", "Wolof")}</div>
      <div class="field"><label for="aiN">Real observations first</label><select id="aiN">${[0, 5, 10, 20].map(n => `<option ${n === 0 ? "selected" : ""}>${n}</option>`).join("")}</select></div></div>
      <p class="fine">“Posterior probability” is the model’s belief in its leading hypothesis, averaged over patterns. “Matches the full treebank” is accuracy. They are different things: the first can rise without the second.</p>
    </div><div id="aiOut"></div></div>`;
  const run = () => {
    const L = DATA.D.languages.find(l => l.name === $("#aiLang").value), n = +$("#aiN").value, M = mk(L), own = ownClasses(L, M);
    const used = new Set();
    for (let t = 0; t < n; t++) {
      const k = M.ranking(x => L.pool.some((it, i) => !used.has(i) && it.obs.some(o => o[0] === x)))[0].p.key;
      const i = L.pool.findIndex((it, j) => !used.has(j) && it.obs.some(o => o[0] === k)); used.add(i); M.add(k, L.pool[i].obs.find(o => o[0] === k)[1]);
    }
    let nAI = 0; for (const it of L.synthetic.items) for (const o of it.obs) { M.extra[o[0]][o[1] === 1 ? 0 : 1]++; nAI++; }
    const props = DATA.D.properties, nEval = props.filter(p => own[p.key] >= 0).length;
    const state = useAI => { M.useExtra = useAI; return props.map(p => { const post = M.post(p.key), i = post.indexOf(Math.max(...post)); return { key: p.key, i, p: post[i], ok: own[p.key] >= 0 ? credit(post, own[p.key]) : null }; }); };
    const a = state(false), b = state(true);
    const conf = s => s.reduce((x, r) => x + r.p, 0) / s.length, right = s => s.reduce((x, r) => x + (r.ok || 0), 0);
    const f = x => x.toFixed(x % 1 ? 1 : 0);
    const dc = conf(b) - conf(a), dr = right(b) - right(a);
    const msg = dr > 0 ? `Here the AI sentences also improved accuracy (+${f(dr)}): Gemma gets ${esc(L.name)}’s dominant word orders mostly right. They still distort how often each order is used (see below), and they help least for lower-resource languages such as Wolof.`
      : dr < 0 ? `Belief went up while accuracy went down: the AI text uses word orders that ${esc(L.name)} does not prefer.` : `Belief went ${dc > 0 ? "up" : "down"} by ${Math.round(Math.abs(dc) * 100)} points while accuracy did not change: more certainty, no new knowledge.`;
    $("#aiOut").innerHTML = `<div class="compare"><div><b class="num">${pct(conf(a))} → ${pct(conf(b))}</b><span>average posterior probability of the leading hypothesis</span></div><div><b class="num">${f(right(a))} → ${f(right(b))} of ${nEval}</b><span>patterns matching the full treebank</span></div></div>
      <p>${msg} The AI sentences added ${nAI} word-order observations.</p>
      <table class="tbl"><thead><tr><th>Pattern</th><th>Full treebank</th><th>Real data only</th><th>With AI sentences</th></tr></thead><tbody>
      ${props.map((p, j) => `<tr><td>${NAME[p.key]}</td><td>${own[p.key] >= 0 ? hypShort(p.key, own[p.key]) : "–"}</td><td>${hypShort(p.key, a[j].i)} ${pct(a[j].p)}${a[j].ok === 0 ? " ✗" : ""}</td><td>${hypShort(p.key, b[j].i)} ${pct(b[j].p)}${b[j].ok === 0 ? " ✗" : ""}</td></tr>`).join("")}</tbody></table>`;
  };
  $("#aiLang").onchange = run; $("#aiN").onchange = run; run();
}

// ---------- AI sentence judging (speaker check) ----------
function judgeDemo(host) {
  const st = { lang: "Spanish", idx: 0, j: [] };
  const draw = () => {
    const L = DATA.D.languages.find(l => l.name === st.lang), items = L.synthetic.items, it = items[st.idx];
    const a = st.j.filter(x => x.v !== "bad").length, r = st.j.length - a;
    let html = `<div class="field" style="max-width:280px"><label for="jLang">Language you will judge (you need to speak it)</label>${langSel("jLang", st.lang)}</div>`;
    html += it ? `<p class="fine" style="margin-top:16px">Sentence ${st.idx + 1} of ${items.length}</p><p class="said" style="font-size:22px">${esc(it.text)}</p>
      <div class="row" style="gap:10px"><button class="btn" data-j="nat">Natural</button><button class="btn quiet" data-j="odd">Odd but possible</button><button class="btn quiet" data-j="bad">Wrong</button></div>` : `<p>All ${items.length} sentences judged.</p>`;
    if (st.j.length) {
      const prev = items[st.j[st.j.length - 1].i], un = new Set(prev.unattested);
      html += `<p class="fine" style="margin-top:16px">Previous sentence, with words never seen in the real ${esc(L.name)} treebank underlined (absence alone does not prove a word is wrong):<br>${esc(prev.text).replace(/(?:\p{L}\p{M}*)+(?:['\-](?:\p{L}\p{M}*)+)*/gu, w => un.has(w.toLowerCase()) ? `<u>${w}</u>` : w)}</p>
        <p style="margin-top:12px">Acceptable so far: <b>${a} of ${a + r}</b>. With a uniform prior, P(acceptable) | data ~ Beta(${1 + a}, ${1 + r}): mean ${pct((1 + a) / (2 + a + r))}, 95% interval ${pct(betaQ(1 + a, 1 + r, .025))}–${pct(betaQ(1 + a, 1 + r, .975))}.</p>`;
      const acc = st.j.filter(x => x.v !== "bad").map(x => items[x.i]);
      const rows = DATA.D.properties.map(p => { let k = 0, m = 0; for (const s of acc) for (const o of s.obs) if (o[0] === p.key) o[1] === 1 ? k++ : m++; const [fa, fb] = L.full_counts[p.key]; return { p, k, n: k + m, real: fa / Math.max(fa + fb, 1) }; }).filter(x => x.n >= 3);
      if (rows.length) html += `<p class="fine">Acceptable is not the same as typical. In the sentences you accepted: ${rows.map(x => `${hypShort(x.p.key, 0)} ${pct(x.k / x.n)} (${x.k}/${x.n}) vs ${pct(x.real)} in real ${esc(L.name)} text`).join("; ")}.</p>`;
    }
    host.innerHTML = html;
  };
  host.addEventListener("click", e => { const b = e.target.closest("[data-j]"); if (!b) return; st.j.push({ i: st.idx, v: b.dataset.j }); st.idx++; draw(); });
  host.addEventListener("change", e => { if (e.target.id === "jLang") { Object.assign(st, { lang: e.target.value, idx: 0, j: [] }); draw(); } });
  draw();
}

export function initResearch() {
  const R = DATA.R, P = R.policies, st = R.stories.English, nb = R.noisy_bars, eta = R.eta, il = R.illusion;
  const s1 = [
    { id: "c-pol", title: "Asking beats listening, early on", stat: "+21 points", statL: "agreement after 10 observations: 93% vs 72% [difference 0.19–0.24]", text: ["Choosing each question by expected information gain recovers word-order patterns with about half the observations that passive reading needs. The advantage disappears by about 50 observations, when every strategy has enough data."], src: "Figure 6 · 47 languages, leave-one-language-out · world-wide Grambank prior" },
    { id: "c-story", title: "Stories are cheap, but they leave gaps", stat: "86% vs 96%", statL: "English, patterns right after 10,000 words: stories vs questions", text: ["Per word heard, stories teach grammar almost as fast as questions at first, then stall: they rarely contain numerals or possessives, and they follow the storytelling register (in Finnish, object-before-verb is 11% in stories but 28% overall).", "Conversation, full of short clauses, did best per word in English. A few targeted follow-up questions fill the gaps that stories leave."], src: "Figure 16 · English GUM · uniform prior" },
  ];
  $("#s1Findings").innerHTML = s1.map(finding).join("");
  lineChart($("#c-pol"), { series: [{ name: "Information-gain questions", short: "Information gain", color: COL.ig, pts: P.info_gain }, { name: "Random questions", short: "Random", color: COL.random, pts: P.random }, { name: "Listening (natural text)", short: "Listening", color: COL.listen, pts: P.natural }], xLog: true, xTicks: [1, 3, 10, 30, 100], yMin: .4, yTicks: [.4, .6, .8, 1], xLabel: "observations (log scale)", tipX: x => `${x} observations`, aria: "Grammar recovery by collection policy" });
  lineChart($("#c-story"), { series: [{ name: "Questions (information gain)", short: "Questions", color: COL.ig, pts: st.elicit_ig }, { name: "Stories", color: COL.listen, pts: st.story }, { name: "Conversation", color: COL.conv, pts: st.conversation }, { name: "Other writing", short: "Writing", color: COL.random, pts: st.written }], xLog: true, xTicks: [100, 1000, 10000], xFmt: x => x.toLocaleString(), yMin: .5, yTicks: [.5, .75, 1], xLabel: "words heard or read (log scale)", tipX: x => `${x.toLocaleString()} words`, aria: "Storytelling versus questions" });
  raceDemo();

  $("#s1More").innerHTML = [
    { id: "c-gt", title: "Undiscovered vocabulary is underestimated", text: ["Good–Turing’s N₁/N estimates the chance that the next word is new. Real text comes in documents, which breaks its independence assumption, so it falls 0.10–0.20 short for English, Spanish, Finnish and Wolof (points below the diagonal). Treating the document as the sampling unit removes most of the gap once about 20 documents are in."], src: "Figure 4 · 6 languages · each point is a collection size" },
    { id: "c-noise", title: "Wrong labels cost data, unless the model expects them", text: ["Without a dictionary, a documenter will sometimes mistake which word is which. If each label is wrong with probability ε and the model allows for it, it still reaches 97.5% after 300 questions with 30% wrong labels; ignoring the errors, it stalls at 85% and calls consistent orders “mixed”. Each error rate costs about (1−2ε)⁻² times more data: 6× at 30%."], src: "Figure 19 (extension) · 47 languages · 300 questions · dashed line: perfect labels" },
    { id: "c-corr", title: "Correlated patterns fill gaps", text: ["A chain-rule prior over all 3⁷ = 2,187 combinations of hypotheses lets evidence about one pattern move beliefs about the others. For a passive listener this added 0.09 accuracy at 50 words. Decision trees and forests added nothing over the maximum-likelihood table."], src: "Figure 17 · available in the interviewer as “correlated patterns” under Advanced settings" },
  ].map(mini).join("");
  const gt = [], gd = []; for (const lang in R.missing) for (const [, a, b, t] of R.missing[lang]) { gt.push([t, a]); gd.push([t, b]); }
  lineChart($("#c-gt"), { series: [{ name: "Classic Good–Turing", color: COL.ig, scatter: true, pts: gt.sort((x, y) => x[0] - y[0]) }, { name: "Document-level version", color: COL.listen, scatter: true, pts: gd.sort((x, y) => x[0] - y[0]) }], diagonal: true, endLabels: false, xMin: 0, xMax: 1, yMin: 0, yMax: 1, xTicks: [0, .5, 1], yTicks: [0, .5, 1], xFmt: pct, xLabel: "actual share of held-out words never seen (y: estimate)", tipX: x => `actual ${pct(x)}`, aria: "Good-Turing estimate versus actual" });
  barChart($("#c-noise"), { groups: [["10% wrong", "0.1"], ["20% wrong", "0.2"], ["30% wrong", "0.3"]].map(([l, e]) => ({ label: l, bars: [{ name: "Model ignores errors", color: COL.random, v: nb[e + "|naive"] }, { name: "Model allows for errors", color: COL.ig, v: nb[e + "|aware"] }] })), xMin: 0, xMax: 1, barH: 16, groupGap: 18, ref: nb["0|naive"], xTicks: [0, .5, 1], aria: "Accuracy with noisy labels" });
  $("#c-corr").innerHTML = `<p class="fine">See Figure 17 in the appendix.</p>`;

  const langs = LANGS;
  $("#s2Findings").innerHTML = [
    { id: "c-eta", title: "Synthetic text is worth something for words, almost nothing for grammar", stat: "0.2–0.6", statL: "real words per AI word, for covering held-out vocabulary (η)", text: ["We find how many real words give the same held-out coverage as 5,000 AI words, and divide: η = n_eq / 5,000. For vocabulary, η ranged from 0.21 (Wolof) to 0.58 (English), lowest for the lower-resource languages.", "For predicting real part-of-speech sequences, η was at most 0.04."], src: "Figures 13–14 · 6 languages · bars: 95% bootstrap intervals" },
    { id: "c-ill", title: "An illusion of coverage", stat: "22% vs 50%", statL: "vocabulary that looks missing vs is missing, after adding 5,000 AI words", text: ["Good–Turing, computed on a corpus padded with AI text, reports less missing vocabulary (22%) than with 5,000 real words (33%), yet more is actually missing (50% vs 41%). Repeating the seed makes it look complete (0%) while 65% is missing.", "Uncertainty shrinks faster than error. That is why the interviewer never counts Study 2’s AI-generated text as evidence."], src: "Figure 15 · mean over languages, seed sizes and replicates" },
  ].map(finding).join("");
  barChart($("#c-eta"), { groups: langs.map(l => ({ label: l, bars: [{ name: "Vocabulary coverage", color: COL.listen, v: eta.tok_cov[l][0], lo: eta.tok_cov[l][1], hi: eta.tok_cov[l][2] }, { name: "Part-of-speech prediction", color: COL.ig, v: eta.pos_xent[l][0], lo: eta.pos_xent[l][1], hi: eta.pos_xent[l][2] }] })), xMax: 1, left: 80, barH: 11, groupGap: 12, fmt: v => v.toFixed(2), xTicks: [0, .5, 1], aria: "Real words per AI word" });
  barChart($("#c-ill"), { groups: [["5,000 real words", "authentic"], ["5,000 AI words", "llm"], ["Seed repeated", "repetition"]].map(([l, k]) => ({ label: l, bars: [{ name: "Looks missing (Good–Turing)", color: COL.random, v: il[k][0] }, { name: "Actually missing (held out)", color: COL.ig, v: il[k][1] }] })), xMax: 1, left: 130, barH: 15, groupGap: 16, xTicks: [0, .5, 1], aria: "Apparent versus actual missing vocabulary" });
  aiDemo();

  const sv = R.distort.filter(x => x[0] === "Spanish" && x[2] === "subj_verb"), svv = c => sv.find(x => x[1] === c);
  $("#s2More").innerHTML = mini({ id: "c-sv", title: "Prompting for grammar distorts it", text: ["Asked to produce subject–verb sentences, Gemma put the subject first 99% of the time. Real Spanish does so 61% of the time. Untargeted AI text was closer (69%). The same parser read all three, so parser bias is shared."], src: "Figure 9 · Spanish · subject before verb" })
    + mini({ id: "c-judge", title: "Judge AI sentences yourself", text: ["A speaker can check whether AI sentences are acceptable. The acceptance rate gets a Beta posterior. But an acceptable sentence is not necessarily a typical one, so accepted AI text still should not count as grammar evidence."], src: "Real Gemma output from Study 2 (seed 1,000 words, temperature 1.0). Nothing is generated on this page." });
  barChart($("#c-sv"), { groups: [["Real text", svv("authentic")[4], COL.listen], ["AI text", svv("llm")[3], COL.random], ["AI, targeted", svv("llm_targeted")[3], COL.ig]].map(([l, v, c]) => ({ label: l, bars: [{ name: "Subject first", color: c, v }] })), xMax: 1, left: 96, barH: 18, groupGap: 16, xTicks: [0, .5, 1], aria: "Spanish subject-first rate" });
  judgeDemo($("#c-judge"));

  $("#figs").innerHTML = R.figures.map(f => `<details class="fig"><summary><span>${esc(f.title)}<small>${esc(f.lead)}</small></span></summary><img loading="lazy" src="figures/${f.file}" alt="${esc(f.title)}"></details>`).join("");
}
