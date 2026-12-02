// The documentation tool: tell a story, see what has been documented, answer the next most useful question.
// Everything is kept in this browser (localStorage) and can be downloaded as a file.
import { posterior, infoGain, tokenize, goodTuring, compareAnswers, entropy } from "./model.js?v=30";
import { PATTERNS, KEYS, hypothesis, QUESTIONS, STORY_PROMPTS } from "./text.js?v=30";

const STORE = "linguapreserve";
let MODEL, GB, LAND, P;
let ui = { tab: "story", q: null, skipped: [], label: null, saved: null, home: false };

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const pct = x => Math.round(100 * x) + "%";

const empty = () => ({ language: "", glottocode: null, family: null, familyId: null, stories: [], answers: [], labels: [] });
function save() { localStorage.setItem(STORE, JSON.stringify(P)); }

// ---------- what the record implies ----------
function counts() {
  const c = Object.fromEntries(KEYS.map(k => [k, [0, 0]]));
  for (const x of [...P.answers, ...P.labels]) if (x.order === 0 || x.order === 1) c[x.key][x.order ? 0 : 1]++;
  return c;
}
function vocabulary() {
  const v = new Map();
  const texts = [...P.stories.map(s => s.text), ...P.answers.flatMap(a => a.answers)];
  for (const t of texts) for (const w of tokenize(t)) v.set(w, (v.get(w) || 0) + 1);
  return v;
}
function meanings() {
  const m = new Map();
  for (const a of P.answers) if (a.order !== null) { m.set(a.depWord, a.meaning[0]); m.set(a.headWord, a.meaning[1]); }
  return m;
}
// P(G) from Grambank, leaving the language itself out: world-wide counts (+1 each), or the family's counts
// plus 2 x the world-wide proportions when the family is known (as in pipeline/common.py)
function priors() {
  const others = GB.langs.filter(l => l[1] !== P.glottocode);
  const out = {};
  GB.keys.forEach((key, j) => {
    const world = [1, 1, 1], fam = [0, 0, 0];
    for (const l of others) {
      const i = "ABb".indexOf(l[5][j]);
      if (i < 0) continue;
      world[i]++;
      if (l[3] === P.familyId) fam[i]++;
    }
    const zw = world[0] + world[1] + world[2];
    const p = P.familyId ? fam.map((x, i) => x + 2 * world[i] / zw) : world;
    const z = p[0] + p[1] + p[2];
    out[key] = p.map(x => x / z);
  });
  return out;
}
const familySize = () => GB.langs.filter(l => l[3] === P.familyId && l[1] !== P.glottocode).length;

function beliefs() {
  const pr = priors(), c = counts();
  return Object.fromEntries(KEYS.map(k => [k, { prior: pr[k], k: c[k][0], m: c[k][1], ...infoGain(pr[k], MODEL.betas, ...c[k]) }]));
}

// total uncertainty (sum of the seven entropies) after each recorded example, in the order they were recorded
function uncertaintyHistory() {
  const pr = priors(), c = Object.fromEntries(KEYS.map(k => [k, [0, 0]]));
  const total = () => KEYS.reduce((s, k) => s + entropy(posterior(pr[k], MODEL.betas, ...c[k])), 0);
  const examples = [...P.answers, ...P.labels].filter(x => x.order === 0 || x.order === 1).sort((a, b) => a.at.localeCompare(b.at));
  const h = [total()];
  for (const x of examples) { c[x.key][x.order ? 0 : 1]++; h.push(total()); }
  return h;
}

function uncertaintyChart() {
  const h = uncertaintyHistory(), n = h.length - 1;
  const W = 560, H = 200, left = 44, right = 12, top = 12, bottom = 40;
  const ymax = Math.ceil(Math.max(...h));
  const x = i => left + (n ? i / n : 0) * (W - left - right);
  const y = v => top + (1 - v / ymax) * (H - top - bottom);
  const ticks = [0, ymax / 2, ymax];
  return `<figure class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Total uncertainty went from ${h[0].toFixed(2)} to ${h[n].toFixed(2)} bits over ${n} examples">
    ${ticks.map(t => `<line x1="${left}" x2="${W - right}" y1="${y(t)}" y2="${y(t)}" stroke="#e4e0d8"/><text x="${left - 6}" y="${y(t) + 4}" text-anchor="end">${t.toFixed(1)}</text>`).join("")}
    <polyline points="${h.map((v, i) => `${x(i)},${y(v)}`).join(" ")}" fill="none" stroke="#1f4e79" stroke-width="2"/>
    ${h.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="3.5" fill="#1f4e79"><title>after ${i} example${i === 1 ? "" : "s"}: ${v.toFixed(2)} bits</title></circle>`).join("")}
    ${(n <= 12 ? h.map((_, i) => i) : [0, Math.round(n / 2), n]).map(i => `<text x="${x(i)}" y="${H - bottom + 14}" text-anchor="middle">${i}</text>`).join("")}
    <text x="${(left + W - right) / 2}" y="${H - 6}" text-anchor="middle">examples recorded (answers and marked phrases)</text>
    <text x="12" y="${(top + H - bottom) / 2}" text-anchor="middle" transform="rotate(-90 12 ${(top + H - bottom) / 2})">bits</text>
  </svg>
  <figcaption class="small">Total uncertainty about the seven patterns, the sum of their entropies: ${h[0].toFixed(2)} bits at the start, ${h[n].toFixed(2)} now${n ? ` after ${n} example${n === 1 ? "" : "s"}` : ""}. A surprising answer can make it go up for a while.</figcaption></figure>`;
}

// ---------- rendering ----------
export function initTool(model, grambank, land) {
  MODEL = model; GB = grambank; LAND = land;
  P = JSON.parse(localStorage.getItem(STORE) || "null") || empty();
  $("#langList").innerHTML = GB.langs.map(l => `<option value="${esc(l[0])}">${esc(l[2])}, ${esc(l[4])}</option>`).join("");
  $("#tool").addEventListener("click", e => {
    const dot = e.target.closest("#map circle");
    if (dot) { $("#langName").value = GB.langs[dot.dataset.i][0]; return markOnMap(); }
    const b = e.target.closest("[data-do]"); if (b) act(b.dataset.do, b);
  });
  $("#tool").addEventListener("input", e => { if (e.target.id === "langName") markOnMap(); });
  $("#tool").addEventListener("keydown", e => { if (e.key === "Enter" && e.target.id === "answer") { e.preventDefault(); act("next-phrase"); } });
  $("#tool").addEventListener("change", e => { if (e.target.id === "openFile") openFile(e.target.files[0]); if (e.target.id === "labelKey") { ui.label.key = e.target.value; ui.label.pick = []; render(); } });
  render();
}

let lastView = null; // focus the text box only when the screen changes, not on every tap within it
function render() {
  if (!P.language || ui.home) return renderStart();
  const y = window.scrollY;
  const tabs = [["story", "1. Tell a story"], ["documented", "2. What’s documented"], ["discover", "3. Discover more"]];
  $("#tool").innerHTML = `
    <div class="project">
      <div><b>${esc(P.language)}</b> <span class="muted">${P.familyId ? `· ${esc(P.family)} family (Grambank)` : "· not in Grambank"}</span></div>
      <div class="project-actions">
        <span class="muted">Saved in this browser</span>
        <button class="link" data-do="download">Download data</button>
        <label class="link">Open a file<input type="file" id="openFile" accept=".json" hidden></label>
        <button class="link" data-do="restart">Start a new language</button>
      </div>
    </div>
    <nav class="tabs">${tabs.map(([id, name]) => `<button data-do="tab" data-tab="${id}" class="${ui.tab === id ? "on" : ""}">${name}</button>`).join("")}</nav>
    <div class="tab-body">${{ story: storyTab, documented: documentedTab, discover: discoverTab }[ui.tab]()}</div>`;
  const view = ui.tab + (ui.q ? ":" + ui.q.key + ":" + ui.q.step : "");
  const f = $("#tool [autofocus]");
  if (f && view !== lastView) f.focus({ preventScroll: true });
  lastView = view;
  window.scrollTo(0, y); // redrawing the tool should not move the page
}

// the "Every Word Counts" logo goes back to the first screen; the saved record is kept and can be continued
export function showStart() { if (P && P.language) { ui.home = true; render(); } }

// a world map with a dot for every Grambank language that has coordinates (columns 6, 7 of grambank.json)
function mapSvg() {
  const dots = GB.langs.map((l, i) => l[6] == null ? "" : `<circle cx="${l[6]}" cy="${l[7]}" r="3.4" data-i="${i}"><title>${esc(l[0])}</title></circle>`).join("");
  return `<svg viewBox="${LAND.viewBox}" role="img" aria-label="World map of the languages in Grambank"><path class="land" d="${LAND.land}"/>${dots}</svg>`;
}
function markOnMap() {
  const name = $("#langName").value.trim().toLowerCase();
  const i = GB.langs.findIndex(l => l[0].toLowerCase() === name);
  document.querySelectorAll("#map circle.on").forEach(c => { c.classList.remove("on"); c.setAttribute("r", 3.4); });
  const dot = i >= 0 && $(`#map circle[data-i="${i}"]`);
  if (dot) { dot.classList.add("on"); dot.setAttribute("r", 10); dot.parentNode.appendChild(dot); }
  const l = GB.langs[i];
  $("#mapNote").innerHTML = l ? `<b>${esc(l[0])}</b> · ${l[2] === "Isolate" ? "a language isolate" : esc(l[2]) + " family"}${l[4] ? " · " + esc(l[4]) : ""}` : `Each dot is a language in <a href="https://grambank.clld.org/" target="_blank" rel="noopener">Grambank</a>. Click one to choose it.`;
}

function renderStart() {
  $("#tool").innerHTML = `<div class="start"><div>
    <h2>Which language are you documenting?</h2>
    <input id="langName" list="langList" class="wide" placeholder="Language name">
    <p class="muted small">If it is one of the ${GB.langs.length.toLocaleString()} languages in <a href="https://grambank.clld.org/" target="_blank" rel="noopener">Grambank</a>, the model starts from what is typical of its language family. Otherwise it starts from what is typical of the world’s languages.</p>
    <p><button class="btn" data-do="start">Start</button></p>
    <p class="muted small">Only document what the speaker has consented to share. All collected data stays in your browser and can be downloaded at any time.</p>
    ${P.language ? `<p class="muted small">Your ${esc(P.language)} record is still saved in this browser. <button class="link" data-do="continue">Continue documenting ${esc(P.language)}</button></p>` : ""}
  </div><div>
    <figure class="map" id="map">${mapSvg()}</figure>
    <p class="map-note" id="mapNote">Each dot is a language in <a href="https://grambank.clld.org/" target="_blank" rel="noopener">Grambank</a>. Click one to choose it.</p>
  </div></div>`;
}

function storyTab() {
  const n = P.stories.length;
  return `
    <p class="kicker">Step 1 · Collect</p>
    <h2>Tell a story</h2>
    <p>Write a story in ${esc(P.language)} the way you would tell it. Spelling does not need to be standard. A translation is optional: words are counted without one.</p>
    <p class="muted small">Ideas: ${STORY_PROMPTS.join(" · ")}</p>
    <label for="storyText">Story in ${esc(P.language)}</label>
    <textarea id="storyText" rows="7" autofocus></textarea>
    <label for="storyTr">Translation (optional)</label>
    <textarea id="storyTr" rows="3"></textarea>
    <p><button class="btn" data-do="save-story">Save story</button></p>
    ${ui.saved ? `<p class="note">Saved: ${ui.saved.words} words, including ${ui.saved.fresh} different words not recorded before.</p>` : ""}
    ${n ? `<h3>Saved stories (${n})</h3>${P.stories.map((s, i) => storyItem(s, i)).join("")}` : ""}`;
}

function storyItem(s, i) {
  const words = tokenize(s.text), L = ui.label && ui.label.story === i ? ui.label : null;
  let labelTool = `<button class="link" data-do="label-start" data-i="${i}">Mark a phrase in this story</button>`;
  if (L) {
    const p = PATTERNS[L.key], want = L.pick.length ? p.second : p.first;
    labelTool = `<div class="labeller">
      <p>Only you know which words are which, so the tool never guesses. Choose a kind of phrase, then tap its two words.</p>
      <select id="labelKey">${KEYS.map(k => `<option value="${k}" ${k === L.key ? "selected" : ""}>${PATTERNS[k].name} (like “${PATTERNS[k].example}”)</option>`).join("")}</select>
      <p>Tap <b>${want}</b>:</p>
      <div class="chips">${words.map((w, j) => `<button data-do="label-pick" data-j="${j}" class="${L.pick.includes(j) ? "on" : ""}">${esc(w)}</button>`).join("")}</div>
      ${L.done ? `<p class="note">${L.done}</p>` : ""}
      <button class="link" data-do="label-stop">Done</button></div>`;
  }
  return `<details class="story" ${L ? "open" : ""}><summary>Story ${i + 1} · ${words.length} words${s.translation ? " · translated" : ""}</summary>
    <p class="original">${esc(s.text)}</p>${s.translation ? `<p class="translation">${esc(s.translation)}</p>` : ""}${labelTool}</details>`;
}

function documentedTab() {
  const v = vocabulary(), gt = goodTuring(v), mean = meanings(), b = beliefs();
  const words = [...v.entries()].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]));
  return `
    <p class="kicker">Step 2 · What have we learned, and what are we missing?</p>
    <h2>What has been documented</h2>
    <h3>Vocabulary</h3>
    <div class="stats">
      <div><b>${gt.n}</b>words recorded</div><div><b>${v.size}</b>different words</div>
      <div><b>${gt.n1}</b>heard only once</div><div><b>${gt.n ? pct(gt.p) : "–"}</b>chance the next word is new</div>
    </div>
    <p class="small">The last number is the Good–Turing estimate: words heard once ÷ words recorded = ${gt.n1} ÷ ${gt.n}. It is the chance that the <i>next</i> word a speaker says has not been recorded yet. It is not the share of the language’s vocabulary that is still missing, which is far larger. It assumes words arrive independently; in real stories words cluster, so the true chance is usually higher.</p>
    ${words.length ? `<table class="vocab"><thead><tr><th>Word</th><th>Times</th><th>Meaning, if an answer showed it</th></tr></thead><tbody>
      ${words.slice(0, 300).map(([w, c]) => `<tr><td>${esc(w)}</td><td>${c}</td><td>${esc(mean.get(w) || "")}</td></tr>`).join("")}</tbody></table>
      ${words.length > 300 ? `<p class="muted small">and ${words.length - 300} more (all are in the downloaded file)</p>` : ""}` : `<p class="muted">No words yet. Tell a story or answer a question.</p>`}
    <h3>Word order</h3>
    <p class="small">For each pattern, the model weighs three possibilities. Bars show how likely each one is now (blue: before, orange: after, grey: both common). “Uncertainty” is the entropy in bits; 1.58 means no idea at all, 0 means certain.</p>
    ${uncertaintyChart()}
    ${KEYS.map(k => grammarRow(k, b[k])).join("")}`;
}

function grammarRow(key, x) {
  const top = x.post.indexOf(Math.max(...x.post)), n = x.k + x.m;
  const source = n ? `Based on ${n} example${n > 1 ? "s" : ""} you gave (${x.k} before, ${x.m} after) and the starting belief.`
    : `<span class="prior-only">Starting belief only</span>: no answers yet. This comes from Grambank (${P.familyId ? `${familySize()} other ${esc(P.family)} languages` : "the world’s languages"}), not from ${esc(P.language)}.`;
  return `<div class="pattern">
    <div class="pattern-head"><b>${PATTERNS[key].name}</b> <span class="muted">like “${PATTERNS[key].example}”</span></div>
    <div>Most likely: ${hypothesis(key, top)} (${pct(x.post[top])}) · uncertainty ${x.h.toFixed(2)} bits</div>
    <div class="bar">${x.post.map((p, i) => `<i class="c${i}" style="width:${100 * p}%"></i>`).join("")}</div>
    <div class="muted small">${source}</div></div>`;
}

function discoverTab() {
  const b = beliefs();
  if (!ui.q) {
    const ranked = KEYS.filter(k => !ui.skipped.includes(k)).sort((x, y) => b[y].gain - b[x].gain);
    const key = ranked[0] || KEYS[0];
    const set = P.answers.filter(a => a.key === key).length % QUESTIONS[key].length;
    ui.q = { key, set, step: 0, answers: ["", "", ""], phase: "ask" };
  }
  const q = ui.q, Q = QUESTIONS[q.key][q.set], p = PATTERNS[q.key], x = b[q.key];
  let html = `<p class="kicker">Step 3 · What should we collect next?</p><h2>Discover more</h2>`;
  if (ui.last) html += updateNote(ui.last) + uncertaintyChart();
  html += `<p>Suggested next: <b>${p.name}</b>. Of the seven patterns, an answer here is expected to remove the most uncertainty (${x.gain.toFixed(2)} bits).</p>
    ${whyTable(b, q.key)}`;
  if (q.phase === "ask") {
    html += `<div class="question"><div class="pic">${Q.pics[q.step]}</div>
      <label for="answer">How do you say <b>“${esc(Q.phrases[q.step])}”</b> in ${esc(P.language)}? <span class="muted">(${q.step + 1} of 3)</span></label>
      <input id="answer" class="wide" value="${esc(q.answers[q.step])}" autocomplete="off" autofocus>
      <p class="muted small">${q.step === 0 ? "Three short phrases, each changing one thing. Comparing them shows which word means what." : `Same as the first phrase, with one thing changed.`}</p>
      <p><button class="btn" data-do="next-phrase">${q.step < 2 ? "Next" : "Compare my answers"}</button>
      <button class="link" data-do="skip">Skip this question</button></p></div>`;
  } else if (q.phase === "confirm") {
    const c = q.cmp, w = c.words;
    html += `<div class="question"><p class="said">${w.map((t, i) => (i === c.dep || i === c.head ? `<mark>${esc(t)}</mark>` : esc(t))).join(" ")}</p>
      <p>It looks like “${esc(w[c.dep])}” means <i>${Q.meaning[0]}</i> and “${esc(w[c.head])}” means <i>${Q.meaning[1]}</i>.
      So ${p.first} comes <b>${c.order ? "before" : "after"}</b> ${p.second}. Is that right?</p>
      <p><button class="btn" data-do="confirm">Yes, record it</button> <button class="btn quiet" data-do="choose">No, I’ll choose the words</button></p></div>`;
  } else if (q.phase === "choose") {
    const w = tokenize(q.answers[0]);
    html += `<div class="question"><p>Your answer to “${esc(Q.phrases[0])}”: tap the word for <b>${q.pick.length ? Q.meaning[1] : Q.meaning[0]}</b>.</p>
      <div class="chips">${w.map((t, j) => `<button data-do="pick" data-j="${j}" class="${q.pick.includes(j) ? "on" : ""}">${esc(t)}</button>`).join("")}</div>
      <p><button class="link" data-do="one-word">Both meanings are in one word</button> <button class="link" data-do="skip">Skip this question</button></p></div>`;
  }
  return html;
}

function whyTable(b, chosen) {
  return `<details class="why"><summary>How was this chosen?</summary>
    <p class="small">For each pattern: H is the uncertainty now. P(before) is the chance the next answer puts ${"the first word"} first, from the law of total probability. The expected uncertainty afterwards averages the two possible outcomes. The expected gain is the difference: H − [P(before)·H(if before) + P(after)·H(if after)].</p>
    <table><thead><tr><th>Pattern</th><th>H now</th><th>P(before)</th><th>Expected H after</th><th>Expected gain</th></tr></thead><tbody>
    ${KEYS.map(k => { const x = b[k]; return `<tr class="${k === chosen ? "on" : ""}"><td>${PATTERNS[k].name}</td><td>${x.h.toFixed(3)}</td><td>${x.pA.toFixed(2)}</td><td>${(x.pA * x.hA + (1 - x.pA) * x.hB).toFixed(3)}</td><td>${x.gain.toFixed(3)}</td></tr>`; }).join("")}
    </tbody></table></details>`;
}

function updateNote(u) {
  if (u.order === null) return `<p class="note">Recorded that “${esc(u.phrase)}” is said as one word, so there is no word order to count. The answer is still saved.</p>`;
  const top = u.after.indexOf(Math.max(...u.after));
  return `<p class="note">Recorded: ${PATTERNS[u.key].first} ${u.order ? "before" : "after"} ${PATTERNS[u.key].second}.
    The chance that ${hypothesis(u.key, top)} went from ${pct(u.before[top])} to ${pct(u.after[top])};
    uncertainty went from ${entropy(u.before).toFixed(2)} to ${entropy(u.after).toFixed(2)} bits (expected drop ${u.expected.toFixed(2)}).</p>`;
}

// ---------- actions ----------
function record(order, depWord, headWord) {
  const q = ui.q, before = beliefs()[q.key];
  P.answers.push({ key: q.key, phrases: QUESTIONS[q.key][q.set].phrases, answers: q.answers.slice(), meaning: QUESTIONS[q.key][q.set].meaning,
    depWord, headWord, order, at: new Date().toISOString() });
  save();
  ui.last = { key: q.key, order, phrase: QUESTIONS[q.key][q.set].phrases[0], before: before.post, after: beliefs()[q.key].post, expected: before.gain };
  ui.q = null; ui.skipped = [];
}

function act(what, el) {
  const q = ui.q;
  switch (what) {
    case "start": {
      const name = $("#langName").value.trim(); if (!name) return;
      if (P.language && name.toLowerCase() === P.language.toLowerCase()) { ui.home = false; break; } // the same language: carry on
      if (P.language && (P.stories.length || P.answers.length || P.labels.length) &&
        !confirm(`Start documenting ${name}? The record for ${P.language} will be removed from this browser. Download it first if you want to keep it.`)) return;
      const g = GB.langs.find(l => l[0].toLowerCase() === name.toLowerCase());
      ui = { tab: "story", q: null, skipped: [], label: null, saved: null, home: false };
      P = { ...empty(), language: g ? g[0] : name, glottocode: g ? g[1] : null, family: g ? g[2] : null, familyId: g ? g[3] : null };
      save(); break;
    }
    case "continue": ui.home = false; break;
    case "tab": ui.tab = el.dataset.tab; ui.saved = null; break;
    case "save-story": {
      const text = $("#storyText").value.trim(); if (!text) return;
      const known = vocabulary(), words = tokenize(text);
      P.stories.push({ text, translation: $("#storyTr").value.trim(), at: new Date().toISOString() });
      save();
      ui.saved = { words: words.length, fresh: new Set(words.filter(w => !known.has(w))).size }; break;
    }
    case "label-start": ui.label = { story: +el.dataset.i, key: "adj_noun", pick: [] }; break;
    case "label-stop": ui.label = null; break;
    case "label-pick": {
      const L = ui.label; L.pick.push(+el.dataset.j);
      if (L.pick.length === 2) {
        const [a, b] = L.pick, w = tokenize(P.stories[L.story].text);
        P.labels.push({ story: L.story, key: L.key, depWord: w[a], headWord: w[b], order: a < b ? 1 : 0, at: new Date().toISOString() });
        save();
        L.done = `Recorded “${w[a]} … ${w[b]}”: ${PATTERNS[L.key].first} ${a < b ? "before" : "after"} ${PATTERNS[L.key].second}.`;
        L.pick = [];
      }
      break;
    }
    case "next-phrase": {
      const val = $("#answer").value.trim(); if (!val) return;
      q.answers[q.step] = val;
      if (q.step < 2) { q.step++; break; }
      q.cmp = compareAnswers(q.answers);
      q.phase = q.cmp.ok ? "confirm" : "choose"; q.pick = []; break;
    }
    case "confirm": record(q.cmp.order, q.cmp.words[q.cmp.dep], q.cmp.words[q.cmp.head]); break;
    case "choose": q.phase = "choose"; q.pick = []; break;
    case "pick": {
      q.pick.push(+el.dataset.j);
      if (q.pick.length === 2) { const w = tokenize(q.answers[0]); record(q.pick[0] < q.pick[1] ? 1 : 0, w[q.pick[0]], w[q.pick[1]]); }
      break;
    }
    case "one-word": record(null, null, null); break;
    case "skip": ui.skipped.push(q.key); ui.q = null; ui.last = null; break;
    case "download": {
      const blob = new Blob([JSON.stringify({ format: "linguapreserve", saved: new Date().toISOString(), ...P }, null, 1)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = `${P.language.replace(/\W+/g, "_")}_every_word_counts.json`; a.click();
      return;
    }
    case "restart":
      if (!confirm("Start a new language? The current record will be removed from this browser. Download it first if you want to keep it.")) return;
      P = empty(); ui = { tab: "story", q: null, skipped: [], label: null, saved: null }; save(); break;
    default: return;
  }
  render();
}

function openFile(file) {
  if (!file) return;
  if (!confirm("Replace the record in this browser with this file?")) return;
  file.text().then(t => {
    const d = JSON.parse(t);
    P = { ...empty(), ...d }; delete P.format; delete P.saved;
    ui = { tab: "documented", q: null, skipped: [], label: null, saved: null };
    save(); render();
  });
}
