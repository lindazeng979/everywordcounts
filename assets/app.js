import { Model, CL, H, credit, tokenize, mulberry32, betaQ, alignPair } from "./engine.js";
import { lineChart, barChart, sparkline } from "./charts.js";

const REPO_URL = "https://github.com/lindazeng979/linguapreserve";
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const pct = v => Math.round(v * 100) + "%";
const C = { ig: "#c4501c", random: "#2f6fbf", conv: "#d1a01f", listen: "#2a8a62" };

// ---------- question content ----------
const NAME = { adj_noun: "Adjective–noun", num_noun: "Numeral–noun", dem_noun: "Demonstrative–noun", poss_noun: "Possessor–noun", subj_verb: "Subject–verb", obj_verb: "Object–verb", adposition: "Adpositions" };
const Q = {
  adj_noun: { dep: "adjective", head: "noun", qs: ["How would you say “the big house”?", "How would you say “a red cloth”?", "How would you say “the old man”?"], vis: ["🏠 ⬆️", "🧣 🔴", "👴"] },
  num_noun: { dep: "number", head: "noun", qs: ["How would you say “three goats”?", "How would you say “two children”?", "How would you say “ten days”?"], vis: ["🐐🐐🐐", "🧒🧒", "📅 ×10"] },
  dem_noun: { dep: "“this/that”", head: "noun", qs: ["How would you say “this tree”?", "How would you say “that dog” (far away)?", "How would you say “these houses”?"], vis: ["👉🌳", "🐕 ……👉", "👉🏠🏠"] },
  poss_noun: { dep: "owner", head: "owned thing", qs: ["How would you say “the farmer’s field”?", "How would you say “the child’s mother”?", "How would you say “the chief’s house”?"], vis: ["👨‍🌾 ➜ 🌾", "🧒 ➜ 👩", "👑 ➜ 🏠"] },
  subj_verb: { dep: "subject", head: "verb", qs: ["How would you say “the rain fell”?", "How would you say “the child slept”?", "How would you say “the dog ran away”?"], vis: ["🌧️⬇️", "🧒💤", "🐕💨"] },
  obj_verb: { dep: "object", head: "verb", qs: ["How would you say “the woman cooked rice”?", "How would you say “he built a boat”?", "How would you say “the boy saw the dog”?"], vis: ["👩‍🍳🍚", "👨🔨⛵", "👦👀🐕"] },
  adposition: { dep: "“in/under/with” word", head: "noun", qs: ["How would you say “in the house”?", "How would you say “under the tree”?", "How would you say “with my friend”?"], vis: ["🏠 ⬅️ 🧍", "🌳 ⬇️ 🐈", "🧍🤝🧍"] },
};
// minimal pairs: [base, dependent changed, head changed]; g = [dep in base, head in base, new dep, new head]
const PAIRS = {
  num_noun: [{ p: [["three goats", "🐐🐐🐐"], ["two goats", "🐐🐐"], ["three children", "🧒🧒🧒"]], g: ["three", "goats", "two", "children"] }, { p: [["two houses", "🏠🏠"], ["five houses", "🏠🏠🏠🏠🏠"], ["two dogs", "🐕🐕"]], g: ["two", "houses", "five", "dogs"] }],
  adj_noun: [{ p: [["a big house", "🏠⬆️"], ["a small house", "🏠⬇️"], ["a big dog", "🐕⬆️"]], g: ["big", "house", "small", "dog"] }, { p: [["a red cloth", "🧣🔴"], ["a white cloth", "🧣⚪"], ["a red fish", "🐟🔴"]], g: ["red", "cloth", "white", "fish"] }],
  dem_noun: [{ p: [["this tree (near you)", "👉🌳"], ["that tree (far away)", "🌳 ……👉"], ["this dog (near you)", "👉🐕"]], g: ["this", "tree", "that", "dog"] }, { p: [["this house", "👉🏠"], ["that house", "🏠 ……👉"], ["this child", "👉🧒"]], g: ["this", "house", "that", "child"] }],
  poss_noun: [{ p: [["the farmer’s field", "👨‍🌾 ➜ 🌾"], ["the child’s field", "🧒 ➜ 🌾"], ["the farmer’s house", "👨‍🌾 ➜ 🏠"]], g: ["farmer’s", "field", "child’s", "house"] }, { p: [["the chief’s dog", "👑 ➜ 🐕"], ["the woman’s dog", "👩 ➜ 🐕"], ["the chief’s house", "👑 ➜ 🏠"]], g: ["chief’s", "dog", "woman’s", "house"] }],
  subj_verb: [{ p: [["the dog slept", "🐕💤"], ["the child slept", "🧒💤"], ["the dog ran", "🐕💨"]], g: ["dog", "slept", "child", "ran"] }, { p: [["the rain fell", "🌧️⬇️"], ["the fruit fell", "🥭⬇️"], ["the rain stopped", "🌧️✋"]], g: ["rain", "fell", "fruit", "stopped"] }],
  obj_verb: [{ p: [["the woman cooked rice", "👩‍🍳🍚"], ["the woman cooked fish", "👩‍🍳🐟"], ["the woman ate rice", "👩🍽️🍚"]], g: ["rice", "cooked", "fish", "ate"] }, { p: [["the boy saw the dog", "👦👀🐕"], ["the boy saw the bird", "👦👀🐦"], ["the boy fed the dog", "👦🍖🐕"]], g: ["dog", "saw", "bird", "fed"] }],
  adposition: [{ p: [["in the house", "🏠 ⬅️ 🧍"], ["under the house", "🏠 ⬇️ 🧍"], ["in the boat", "⛵ ⬅️ 🧍"]], g: ["in", "house", "under", "boat"] }, { p: [["with my friend", "🧍🤝🧍"], ["without my friend", "🧍🚫🧍"], ["with my mother", "🧍🤝👩"]], g: ["with", "friend", "without", "mother"] }],
};
const orderText = (key, outcome) => outcome === 1 ? `${Q[key].dep} before ${Q[key].head}` : `${Q[key].head} before ${Q[key].dep}`;
const MYST = { Wolof: 1, Finnish: 2, Spanish: 3, Basque: 4, English: 5, Turkish: 6 };
const FAMILY = { English: "Indo-European, Germanic", Spanish: "Indo-European, Romance", Finnish: "Uralic", Turkish: "Turkic", Basque: "isolate", Wolof: "Atlantic–Congo" };
const PRIORS = [["global", "Typical of the world’s languages (Grambank)"], ["joint", "Typical, with correlated patterns (Grambank)"], ["uniform", "Nothing (every answer equally likely)"]];
const LABELS_DEMO = [["gold", "Perfect labels", 0, 0], ["n20a", "20% wrong · model allows for it", .2, .2], ["n20n", "20% wrong · model ignores it", .2, 0], ["n30a", "30% wrong · model allows for it", .3, .3], ["n30n", "30% wrong · model ignores it", .3, 0]];
const LABELS_LIVE = [["l0", "My answers are always right", 0, 0], ["l10", "Allow for 10% of my answers being wrong", 0, .1]];

let D, R, S;

// ---------- session ----------
function langData() { return S.live ? null : D.languages.find(l => l.name === S.lang); }
function buildModel(priorKind, eps, forLang) {
  const src = forLang || (S.live ? null : langData());
  const base = src || D.live;
  const pk = priorKind === "joint" ? "global" : priorKind;
  return new Model(D.properties, base.betas, base.priors[pk], priorKind === "joint" ? base.joint : null, eps);
}
function newSession() {
  const v = $("#lang").value, live = v === "live";
  const lang = live ? null : Object.keys(MYST).find(n => "m" + MYST[n] === v);
  const labOpts = live ? LABELS_LIVE : LABELS_DEMO;
  if (!labOpts.some(o => o[0] === $("#labels").value)) $("#labels").innerHTML = labOpts.map(o => `<option value="${o[0]}">${o[1]}</option>`).join("");
  const lab = labOpts.find(o => o[0] === $("#labels").value);
  const method = S ? S.method : "questions";
  S = { live, lang, method, priorKind: $("#prior").value, epsTrue: lab[2], epsModel: lab[3], rng: mulberry32(20261130),
    vocab: new Map(), tokens: 0, used: new Set(), poolPtr: 0, qVariant: {}, skip: new Set(), cur: null,
    story: { idx: 0, pos: 0 }, lv: null, lexicon: [], revealed: false, hist: [], liveStory: null,
    ai: { lang: S?.ai?.lang || "Spanish", idx: 0, judged: [] } };
  S.model = buildModel(S.priorKind, S.epsModel);
  if (!live) {
    const L = langData(), ref = buildModel(S.priorKind === "joint" ? "global" : S.priorKind, 0);
    S.own = Object.fromEntries(D.properties.map(p => { const [a, b] = L.full_counts[p.key]; return [p.key, a + b ? ref.posterior(ref.priors[p.key], a, b).indexOf(Math.max(...ref.posterior(ref.priors[p.key], a, b))) : -1]; }));
    const ex = S.model.extra; for (const it of L.synthetic.items) for (const o of it.obs) ex[o[0]][o[1] === 1 ? 0 : 1]++;
  }
  $("#aiToggle").checked = false; $("#aiOut").innerHTML = ""; $("#revealOut").innerHTML = "";
  S.hist.push(S.model.totalH());
  $("#langNote").innerHTML = live ? "You are the speaker. Nothing you type leaves this browser." : "Name, family and word meanings are hidden from the model and from you.";
  $("#settingsNote").textContent = `${PRIORS.find(p => p[0] === S.priorKind)[1].split(" (")[0]} · ${lab[1].toLowerCase()}`;
  render();
}
function addText(t) { const toks = tokenize(t); let fresh = 0; for (const w of toks) { if (!S.vocab.has(w)) fresh++; S.vocab.set(w, (S.vocab.get(w) || 0) + 1); } S.tokens += toks.length; return { toks, fresh }; }
function label(outcome) { if (!S.epsTrue) return [outcome, false]; const f = S.rng() < S.epsTrue; return [f ? 1 - outcome : outcome, f]; }
function answerable(key) { if (S.live) return true; const L = langData(); return L.pool.some((it, i) => !S.used.has(i) && it.obs.some(o => o[0] === key)); }
function topQuestion() { let r = S.model.ranking(k => answerable(k) && !S.skip.has(k))[0]; if (!r.ok && S.skip.size) { S.skip.clear(); r = S.model.ranking(answerable)[0]; } return r; }
function after(eff) { S.hist.push(S.model.totalH()); return eff; }
function highlight(text, obs) {
  let t = esc(text); const re = w => new RegExp(`(^|[^\\p{L}])(${esc(w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})(?=[^\\p{L}]|$)`, "u");
  for (const o of obs) { t = t.replace(re(o[2]), `$1<mark>$2</mark>`); t = t.replace(re(o[3]), `$1<mark class="h">$2</mark>`); }
  return t;
}

// ---------- speaker card ----------
function card(top, body, foot = "You can skip any question or stop at any time.") {
  $("#speaker").innerHTML = `<div class="top"><span>${top}</span><span class="lang">${esc(langLabel())}</span></div><div class="body">${body}</div><div class="foot"><span>${foot}</span><span>Nothing leaves your browser.</span></div>`;
}
const langLabel = () => S.method === "ai" ? `Judging ${S.ai.lang}` : S.live ? "Your language" : S.revealed ? S.lang : `Mystery language ${MYST[S.lang]}`;
const nQ = () => S.model.nObs() + 1;

function renderQuestionsDemo() {
  if (!S.cur) {
    const r = topQuestion();
    if (!r || !r.ok) { card("Session 01 · grammar exploration", `<p class="q-text">No more held-out sentences to ask about.</p><div class="actions"><button class="btn" data-act="reset">Start over</button></div>`); return; }
    const key = r.p.key, v = (S.qVariant[key] || 0) % 3;
    S.cur = { key, v, eig: r.eig };
  }
  const { key, v, eig, item, ob, flip, eff } = S.cur;
  let html = `<div class="q-kicker">Question ${item ? S.model.nObs() : nQ()} · chosen by information gain (${eig.toFixed(2)} bits expected)</div>
    <p class="q-text">${Q[key].qs[v]}</p><div class="q-vis" aria-hidden="true">${Q[key].vis[v]}</div>`;
  if (!item) {
    html += `<p class="q-hint">Speak in your own language.</p>
      ${S.model.nObs() === 0 ? `<div class="callout"><b>The speaker here is simulated.</b> They answer with a held-out corpus sentence that contains this kind of phrase. We do not have recordings of these exact prompts.</div>` : ""}
      <div class="actions"><button class="btn primary" data-act="ask">Ask the speaker <span class="kbd">↵</span></button><button class="btn ghost" data-act="skip">Skip this question</button></div>`;
  } else {
    html += `<div class="answer"><div class="who">Speaker (simulated · held-out sentence)</div><div class="said">${highlight(item.text, [ob])}</div>
      <div class="recorded"><span class="chip">Recorded: ${orderText(key, ob[1])}</span>${flip ? `<span class="chip warn">⚠ label is wrong (simulated error)</span>` : ""}<span class="muted">uncertainty ${eff.dH >= 0 ? "−" : "+"}${Math.abs(eff.dH).toFixed(2)} bits</span></div></div>
      <div class="actions"><button class="btn primary" data-act="next">Next question <span class="kbd">↵</span></button></div>`;
  }
  card("Session 01 · grammar exploration", html);
}
function askDemo() {
  const L = langData(), { key } = S.cur; let found = -1;
  for (let j = 0; j < L.pool.length; j++) { const i = (S.poolPtr + j) % L.pool.length; if (!S.used.has(i) && L.pool[i].obs.some(o => o[0] === key)) { found = i; break; } }
  if (found < 0) { S.cur = null; S.skip.add(key); return; }
  S.used.add(found); S.poolPtr = found + 1; const item = L.pool[found]; addText(item.text);
  const o = item.obs.find(x => x[0] === key), [y, flip] = label(o[1]);
  const eff = after(S.model.add(key, y));
  Object.assign(S.cur, { item, ob: [o[0], y, o[2], o[3]], flip, eff });
  S.qVariant[key] = (S.qVariant[key] || 0) + 1; S.skip.clear();
}

function renderQuestionsLive() {
  if (!S.lv) {
    const r = topQuestion(), key = r.p.key, sets = PAIRS[key], set = sets[(S.qVariant[key] || 0) % sets.length];
    S.lv = { key, set, step: 0, answers: ["", "", ""], eig: r.eig };
  }
  const { key, set, step, eig } = S.lv;
  const prog = `<div class="progress">${[0, 1, 2].map(i => `<i class="${i <= Math.min(step, 2) ? "on" : ""}"></i>`).join("")}</div>`;
  if (step < 3) {
    const [phrase, vis] = set.p[step];
    const hint = step === 0 ? "Type it as you would say it. Spelling does not matter." : step === 1 ? `Only one thing changed: <b>${set.g[0]} → ${set.g[2]}</b>.` : `Only one thing changed: <b>${set.g[1]} → ${set.g[3]}</b>.`;
    card("Session 01 · minimal pairs", `${prog}<div class="q-kicker">Phrase ${step + 1} of 3 · targets ${NAME[key].toLowerCase()} order · ${eig.toFixed(2)} bits expected</div>
      <p class="q-text">How would you say “${esc(phrase)}”?</p><div class="q-vis" aria-hidden="true">${vis}</div><p class="q-hint">${hint}</p>
      <label class="sr" for="lvIn">Your answer</label><input type="text" id="lvIn" autocomplete="off" value="${esc(S.lv.answers[step])}" placeholder="Type your answer">
      <div class="actions"><button class="btn primary" data-act="lvnext">${step < 2 ? "Next" : "Compare my answers"} <span class="kbd">↵</span></button><button class="btn ghost" data-act="lvskip">Skip this question</button></div>
      ${S.model.nObs() === 0 && step === 0 ? `<p class="note">Why three phrases? The model does not know what any word means. Comparing answers that differ in one meaning shows which word carries it.</p>` : ""}`);
    setTimeout(() => $("#lvIn")?.focus(), 0);
    return;
  }
  const a = S.lv.align, b = a.b || [];
  if (S.lv.done) {
    card("Session 01 · minimal pairs", `${prog}<div class="answer"><div class="who">You said</div><div class="said">${esc(S.lv.answers[0])}</div>
      <div class="recorded"><span class="chip">Recorded: ${orderText(key, S.lv.done.outcome)}</span><span class="muted">uncertainty −${S.lv.done.dH.toFixed(2)} bits</span></div></div>
      ${lexHTML()}<div class="actions"><button class="btn primary" data-act="lvnew">Next question <span class="kbd">↵</span></button></div>`);
    return;
  }
  if (a.ok && !S.lv.manual) {
    const words = b.map((w, i) => i === a.dep ? `<mark>${esc(w)}</mark>` : i === a.head ? `<mark class="h">${esc(w)}</mark>` : esc(w)).join(" ");
    card("Session 01 · minimal pairs", `${prog}<div class="q-kicker">What the comparison shows</div>
      <div class="answer"><div class="said">${words}</div>
      <p style="margin:10px 0 0">“${esc(b[a.dep])}” changed when <b>${set.g[0]}</b> became <b>${set.g[2]}</b>, so it means “${set.g[0]}”. “${esc(b[a.head])}” changed when <b>${set.g[1]}</b> became <b>${set.g[3]}</b>, so it means “${set.g[1]}”.</p>
      <p style="margin:8px 0 0">So “${set.g[0]}” comes <b>${a.order ? "before" : "after"}</b> “${set.g[1]}”.</p></div>
      <p class="q-text" style="font-size:22px">Is that right?</p>
      <div class="actions"><button class="btn primary" data-act="lvyes">Yes, record it <span class="kbd">↵</span></button><button class="btn" data-act="lvmanual">No, I’ll pick the words</button></div>`);
    return;
  }
  const why = { empty: "One of the answers is empty, so they cannot be compared.", nochange: "No word changed when one meaning changed, so the answers cannot be lined up.", interleaved: "The changed words are interleaved, so the order is unclear.", oneword: `The same word${a.word ? ` (“${esc(a.word)}”)` : ""} changed both times. Your language may put both meanings into one word, like a case ending. That shows no <i>word</i> order.` }[a.reason] || "";
  const pick = S.lv.pick || [];
  const want = pick.length === 0 ? set.g[0] : set.g[1];
  card("Session 01 · minimal pairs", `${prog}${why ? `<div class="callout">${why}</div>` : ""}
    <p class="q-text" style="font-size:24px">Tap the word for “${esc(want)}”</p>
    <div class="words">${b.map((w, i) => `<button data-act="tap" data-i="${i}" class="${pick.includes(i) ? "sel" : ""}">${esc(w)}</button>`).join("")}</div>
    <div class="actions"><button class="btn ghost" data-act="lvskip">It’s one word, or skip</button></div>`);
}
function lexHTML() { return S.lexicon.length ? `<p class="note">Words learned by comparison: ${S.lexicon.slice(-8).map(([w, g]) => `<b>${esc(w)}</b> = ${esc(g)}`).join(" · ")}</p>` : ""; }
function recordLive(outcome, depW, headW) {
  const { key, set } = S.lv; const [y] = [outcome];
  for (const t of S.lv.answers) addText(t);
  const eff = after(S.model.add(key, y));
  if (depW) S.lexicon.push([depW, set.g[0]]); if (headW) S.lexicon.push([headW, set.g[1]]);
  S.lv.done = { outcome: y, dH: eff.dH }; S.qVariant[key] = (S.qVariant[key] || 0) + 1;
}

function renderStoryDemo() {
  const L = langData(), st = L.stories[S.story.idx], sents = st.sentences, pos = S.story.pos;
  const told = sents.slice(0, pos);
  const fu = S.model.ranking(answerable).slice(0, 2);
  let html = `<div class="q-kicker">${st.fiction ? "Story" : "Document"} ${S.story.idx + 1} of ${L.stories.length} · ${sents.length} sentences · held-out text${st.fiction ? "" : " (this corpus has no fiction, so a non-fiction document stands in)"}</div>`;
  if (!pos) html += `<p class="q-text">Tell me about something that happened to you.</p><p class="q-hint">The simulated speaker tells a held-out story from the corpus, one sentence at a time. Marked words are the pairs whose order the model records.</p>`;
  else html += `<div class="story" id="storyBox">${told.map((s, i) => `<p class="${i < pos - 3 ? "dim" : ""}">${highlight(s.text, s.obs)}</p>`).join("")}</div>`;
  html += `<div class="actions"><button class="btn primary" data-act="sent" ${pos >= sents.length ? "disabled" : ""}>Next sentence <span class="kbd">↵</span></button><button class="btn" data-act="rest" ${pos >= sents.length ? "disabled" : ""}>Tell the rest</button>${L.stories.length > 1 ? `<button class="btn ghost" data-act="nextstory">Another story</button>` : ""}</div>`;
  if (pos >= Math.min(8, sents.length)) html += `<div class="callout" style="margin-top:14px"><b>What the story has not settled:</b> ${fu.map(r => `${NAME[r.p.key].toLowerCase()} (${r.eig.toFixed(2)} bits)`).join(", ")}. Stories rarely contain numbers or possessives. <button class="btn" data-act="toq" style="margin-top:8px">Ask follow-up questions</button></div>`;
  card("Session 01 · storytelling", html);
  const box = $("#storyBox"); if (box) box.scrollTop = box.scrollHeight;
}
function tellSentence() {
  const L = langData(), s = L.stories[S.story.idx].sentences[S.story.pos++]; addText(s.text);
  for (const o of s.obs) { const [y] = label(o[1]); S.model.add(o[0], y); }
  S.hist.push(S.model.totalH());
}
function renderStoryLive() {
  const ls = S.liveStory;
  const fu = S.model.ranking().slice(0, 2);
  let html = `<p class="q-text">Tell a story about your life or your community.</p><p class="q-hint">Type it in your language. Every word counts toward the vocabulary straight away. Word order needs labelled word pairs, which the follow-up questions collect.</p>
    <label class="sr" for="storyIn">Your story</label><textarea id="storyIn" placeholder="Once, when I was small…"></textarea>
    <div class="actions"><button class="btn primary" data-act="addstory">Add story</button></div>`;
  if (ls) {
    const n1 = [...S.vocab.values()].filter(c => c === 1).length;
    html += `<div class="answer"><div class="who">What the story added</div><div>${ls.toks} words, ${ls.fresh} new. Vocabulary so far: ${S.vocab.size} different words in ${S.tokens}.</div>
      <div class="recorded"><span class="chip">Chance the next word is new ≈ N₁/N = ${n1}/${S.tokens} = ${pct(n1 / Math.max(S.tokens, 1))}</span></div></div>
      <div class="callout"><b>Follow-up questions:</b> ${fu.map(r => `${NAME[r.p.key].toLowerCase()} (${r.eig.toFixed(2)} bits)`).join(", ")}. <button class="btn" data-act="toq" style="margin-top:8px">Ask them</button></div>`;
  }
  card("Session 01 · storytelling", html);
}

function aiLang() { return D.languages.find(l => l.name === S.ai.lang); }
function renderAI() {
  const L = aiLang(), items = L.synthetic.items, i = S.ai.idx, prev = S.ai.judged[S.ai.judged.length - 1];
  const sel = `<div class="field" style="margin:0 0 14px"><label for="aiLang">Language you will judge (you need to speak it)</label><select id="aiLang">${D.languages.map(l => `<option ${l.name === S.ai.lang ? "selected" : ""}>${l.name}</option>`).join("")}</select></div>`;
  let html = sel;
  if (i < items.length) {
    html += `<div class="q-kicker">Sentence ${i + 1} of ${items.length} · written by Gemma from 1,000 real words</div><p class="q-text" style="font-size:24px">${esc(items[i].text)}</p><p class="q-hint">Would a speaker say this?</p>
      <div class="ai-verdicts"><button class="btn green" data-act="judge" data-v="nat">Natural<small style="color:#e3ece4">key 1</small></button><button class="btn" data-act="judge" data-v="odd">Odd but possible<small>key 2</small></button><button class="btn" data-act="judge" data-v="bad">Wrong<small>key 3</small></button></div>`;
  } else html += `<p class="q-text">All ${items.length} sentences judged. Thank you.</p>`;
  if (prev) {
    const it = items[prev.i], un = new Set(it.unattested);
    const shown = esc(it.text).replace(/(?:\p{L}\p{M}*)+(?:['\-](?:\p{L}\p{M}*)+)*/gu, w => un.has(w.toLowerCase()) ? `<u class="unatt">${w}</u>` : w);
    html += `<div class="answer"><div class="who">Previous sentence · you said “${{ nat: "natural", odd: "odd but possible", bad: "wrong" }[prev.v]}”</div><div class="said" style="font-size:16px">${shown}</div>
      ${un.size ? `<p class="note">Underlined: not found anywhere in the real corpus. That alone does not prove a word is wrong.</p>` : ""}</div>`;
  }
  const a = S.ai.judged.filter(j => j.v !== "bad").length, r = S.ai.judged.length - a;
  if (S.ai.judged.length) {
    const lo = betaQ(1 + a, 1 + r, .025), hi = betaQ(1 + a, 1 + r, .975), mean = (1 + a) / (2 + a + r);
    html += `<div class="recorded" style="margin-top:4px"><span class="chip">Acceptable: ${a} of ${a + r}</span><span>P(acceptable) | data ~ Beta(${1 + a}, ${1 + r}): mean <b>${pct(mean)}</b>, 95% interval ${pct(lo)}–${pct(hi)}</span></div>`;
    const acc = S.ai.judged.filter(j => j.v !== "bad").map(j => items[j.i]);
    const rows = D.properties.map(p => { let k = 0, m = 0; for (const it of acc) for (const o of it.obs) if (o[0] === p.key) o[1] === 1 ? k++ : m++; const [fa, fb] = L.full_counts[p.key]; return { p, k, m, n: k + m, real: fa / Math.max(fa + fb, 1) }; }).filter(x => x.n >= 3).sort((x, y) => Math.abs(y.k / y.n - y.real) - Math.abs(x.k / x.n - x.real)).slice(0, 2);
    if (rows.length) html += `<p class="note"><b>Acceptable is not the same as typical.</b> ${rows.map(x => `${x.p.A}: ${pct(x.k / x.n)} of accepted AI phrases (${x.k}/${x.n}) vs ${pct(x.real)} in real ${L.name} text`).join(" · ")}.</p>`;
  }
  card("Research pilot · check AI sentences", html, "Accepted AI sentences do not change the grammar model; see the research toggle.");
}

function render() {
  for (const [id, m] of [["#m-questions", "questions"], ["#m-story", "story"], ["#m-ai", "ai"]]) $(id).setAttribute("aria-pressed", S.method === m);
  if (S.method === "questions") S.live ? renderQuestionsLive() : renderQuestionsDemo();
  else if (S.method === "story") S.live ? renderStoryLive() : renderStoryDemo();
  else renderAI();
  renderDash();
}

// ---------- dashboard ----------
function renderDash() {
  const M = S.model;
  $("#sObs").textContent = M.nObs(); $("#sWords").textContent = S.tokens; $("#sTypes").textContent = `${S.vocab.size} different`;
  $("#sConf").textContent = pct(M.meanConf());
  const showRef = S.revealed && !S.live;
  $("#patterns").innerHTML = D.properties.map(p => {
    const post = M.post(p.key), i = post.indexOf(Math.max(...post)), lead = i === 2 ? "mixed" : p[CL[i]];
    const mark = showRef && S.own[p.key] >= 0 ? (credit(post, S.own[p.key]) > 0 ? `<span class="ok" title="matches this language's own data">✓</span>` : `<span class="bad" title="does not match this language's own data">✗</span>`) : "";
    return `<div class="pat"><div class="nm">${NAME[p.key]}<small>${lead} ${mark}</small></div><div class="bar ${i === 2 ? "mixed" : ""}" role="img" aria-label="${NAME[p.key]}: ${lead}, ${pct(post[i])}"><i style="width:${post[i] * 100}%"></i></div><div class="pc">${pct(post[i])}</div></div>`;
  }).join("");
  const r = S.model.ranking(k => answerable(k))[0];
  const key = r.p.key;
  const qtext = S.live && S.method === "questions" ? `How would you say “${PAIRS[key][(S.qVariant[key] || 0) % 2].p[0][0]}”?` : Q[key].qs[(S.qVariant[key] || 0) % 3];
  $("#next").innerHTML = `<div class="k">Recommended next question</div><div class="q">${qtext}</div><div class="why">Targets ${NAME[key].toLowerCase()} order · expected information gain <b>${r.eig.toFixed(2)} bits</b>, the highest of the seven patterns right now.</div>`;
  sparkline($("#spark"), S.hist);
  $("#hNote").textContent = `${S.hist[0].toFixed(1)} → ${S.hist[S.hist.length - 1].toFixed(1)} bits over ${S.hist.length - 1} updates`;
  $("#reveal").hidden = S.live || S.revealed;
  $("#aiToggle").disabled = S.live;
}
function revealHTML() {
  const L = langData(), M = S.model, props = D.properties;
  let own = 0, nOwn = 0, gb = 0, nGb = 0;
  for (const p of props) {
    const post = M.post(p.key);
    if (S.own[p.key] >= 0) { own += credit(post, S.own[p.key]); nOwn++; }
    const g = L.grambank[p.key]; if (g) { gb += credit(post, CL.indexOf(g)); nGb++; }
  }
  return `<div class="answer"><div class="who">Mystery language ${MYST[L.name]} was</div><div class="said">${L.name} <span class="muted" style="font-size:14px">· ${FAMILY[L.name]} · ${L.treebank.replace("_", " ").replace("-", " ")}</span></div>
    <div class="recorded"><span class="chip">Right vs its own corpus: ${own.toFixed(own % 1 ? 1 : 0)} of ${nOwn}</span>${nGb ? `<span class="chip">Right vs Grambank: ${gb.toFixed(gb % 1 ? 1 : 0)} of ${nGb}</span>` : `<span class="muted">Grambank has no entry for this language.</span>`}</div>
    <p class="note">The model reached this from ${M.nObs()} observations without being told the language. “Its own corpus” means the answer that all of its treebank data favours.</p></div>`;
}

// ---------- race ----------
function race() {
  const L = langData(), props = D.properties.map(p => p.key).filter(k => S.own[k] >= 0);
  const pk = S.priorKind === "joint" ? "global" : S.priorKind;
  const T = [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40], reps = 12;
  const acc = { listen: T.map(() => 0), random: T.map(() => 0), ig: T.map(() => 0) };
  const score = M => props.reduce((s, k) => s + credit(M.post(k), S.own[k]), 0) / props.length;
  for (let rep = 0; rep < reps; rep++) {
    const rng = mulberry32(1000 + rep), perm = L.pool.map((_, i) => i);
    for (let i = perm.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
    for (const strat of ["listen", "random", "ig"]) {
      const M = buildModel(pk, 0, L); let n = 0, ti = 0;
      const mark = () => { while (ti < T.length && T[ti] <= n) { acc[strat][ti] += score(M) / reps; ti++; } };
      mark();
      if (strat === "listen") {
        for (const i of perm) { for (const o of L.pool[i].obs) { if (!props.includes(o[0])) continue; M.add(o[0], o[1]); n++; } mark(); if (ti >= T.length) break; }
      } else {
        const q = Object.fromEntries(props.map(k => [k, perm.filter(i => L.pool[i].obs.some(o => o[0] === k))]));
        const prng = mulberry32(2000 + rep);
        while (ti < T.length) {
          const ok = props.filter(k => q[k].length); if (!ok.length) break;
          const k = strat === "random" ? ok[Math.floor(prng() * ok.length)] : M.ranking(x => q[x] && q[x].length > 0)[0].p.key;
          const i = q[k].shift(); M.add(k, L.pool[i].obs.find(o => o[0] === k)[1]); n++; mark();
        }
      }
      while (ti < T.length) { acc[strat][ti] += score(M) / reps; ti++; }
    }
  }
  lineChart($("#raceChart"), {
    series: [{ name: "Information-gain questions", short: "Info-gain", color: C.ig, pts: T.map((t, i) => [t, acc.ig[i]]) },
             { name: "Random questions", short: "Random", color: C.random, pts: T.map((t, i) => [t, acc.random[i]]) },
             { name: "Listening (natural text)", short: "Listening", color: C.listen, pts: T.map((t, i) => [t, acc.listen[i]]) }],
    xLabel: "word-order observations collected", xTicks: [0, 10, 20, 30, 40], yTicks: [0, .25, .5, .75, 1], height: 280,
    tipX: x => `${x} observations`, aria: "Race: share of patterns right against observations for three strategies",
  });
  const at = t => T.indexOf(t);
  $("#raceNote").innerHTML = `On this language, after 10 observations: information gain <b>${pct(acc.ig[at(10)])}</b>, random <b>${pct(acc.random[at(10)])}</b>, listening <b>${pct(acc.listen[at(10)])}</b> of patterns right. Across 47 languages (Figure 6) the same comparison gave 93%, 84% and 72%.`;
}

// ---------- results tab ----------
function renderResults() {
  const P = R.policies, F = [];
  F.push({ eye: "Study 1 · grammar", title: "Ask, don’t just listen", big: "+21 <small>points after 10 observations</small>", text: "Choosing the next question by expected information gain reached 93% agreement after 10 observations, against 72% for passively reading text [difference 0.19–0.24]. The advantage disappears by about 50 observations, when every strategy has enough data.", ref: "Figure 6 · 47 languages · world-wide prior", draw: h => lineChart(h, {
    series: [{ name: "Information-gain questions", short: "Info-gain", color: C.ig, pts: P.info_gain }, { name: "Random questions", short: "Random", color: C.random, pts: P.random }, { name: "Listening (natural text)", short: "Listening", color: C.listen, pts: P.natural }],
    xLog: true, xTicks: [1, 3, 10, 30, 100], yMin: .4, yTicks: [.4, .6, .8, 1], xLabel: "observations (log scale)", tipX: x => `${x} observations`, aria: "Grammar recovery by policy" }) });
  const st = R.stories.English;
  F.push({ eye: "Study 1 · storytelling vs interviewing", title: "Stories are cheap, but they leave gaps", big: "86% <small>vs 96% with questions</small>", text: "Per word heard, English stories teach grammar almost as fast as questions at first, then stall at 86% of patterns: they rarely contain numerals or possessives, and they follow the storytelling style (in Finnish, object-before-verb is 11% in stories but 28% overall). Conversation, full of short clauses, did best per word. A few targeted follow-up questions fill the gaps that stories leave.", ref: "Figure 16 · English GUM · uniform prior", draw: h => lineChart(h, {
    series: [{ name: "Questions (information gain)", short: "Questions", color: C.ig, pts: st.elicit_ig }, { name: "Stories", color: C.listen, pts: st.story }, { name: "Conversation", color: C.conv, pts: st.conversation }, { name: "Other writing", short: "Writing", color: C.random, pts: st.written }],
    xLog: true, xTicks: [100, 1000, 10000], xFmt: x => x.toLocaleString(), yMin: .5, yTicks: [.5, .75, 1], xLabel: "words heard or read (log scale)", tipX: x => `${x.toLocaleString()} words`, aria: "Storytelling vs elicitation" }) });
  const nb = R.noisy_bars;
  F.push({ eye: "Extension · when the language is unknown", title: "Wrong labels cost data, unless the model expects them", big: "97.5% <small>vs 85% with 30% of labels wrong</small>", text: "Without a dictionary, a documenter will sometimes mistake which word is which. If the model allows for that (law of total probability), it still reaches 97.5% after 300 questions with 30% wrong labels. If it ignores it, it stalls at 85% and calls consistent orders “mixed”. Each wrong-label rate ε costs about (1−2ε)⁻² times more data: 6× at 30%.", ref: "Figure 19 · 47 languages · 300 questions · dashed line = perfect labels", draw: h => barChart(h, {
    groups: [["10% wrong", "0.1"], ["20% wrong", "0.2"], ["30% wrong", "0.3"]].map(([l, e]) => ({ label: l, bars: [{ name: "Model ignores errors", color: C.random, v: nb[e + "|naive"] }, { name: "Model allows for errors", color: C.ig, v: nb[e + "|aware"] }] })),
    xMin: 0, xMax: 1, barH: 16, groupGap: 18, ref: nb["0|naive"], xTicks: [0, .5, 1], aria: "Accuracy with noisy labels" }) });
  const mm = R.missing, gt = [], gd = [];
  for (const lang in mm) for (const [n, a, b, t] of mm[lang]) { gt.push([t, a]); gd.push([t, b]); }
  F.push({ eye: "Study 1 · vocabulary", title: "Undiscovered words are underestimated", big: "0.10–0.20 <small>of the missing mass, unseen</small>", text: "Good–Turing’s N₁/N estimates the chance that the next word is new. Real text comes in documents, which breaks its independence assumption, so it falls 0.10–0.20 short for English, Spanish, Finnish and Wolof. Treating the document as the sampling unit removes most of the gap once about 20 documents are in.", ref: "Figure 4 · 6 languages · points below the diagonal underestimate", draw: h => lineChart(h, {
    series: [{ name: "Classic Good–Turing", short: "Classic", color: C.ig, scatter: true, pts: gt.sort((a, b) => a[0] - b[0]) }, { name: "Document-level version", short: "By document", color: C.listen, scatter: true, pts: gd.sort((a, b) => a[0] - b[0]) }],
    diagonal: true, endLabels: false, xMin: 0, xMax: 1, yMin: 0, yMax: 1, xTicks: [0, .5, 1], yTicks: [0, .5, 1], xFmt: pct, xLabel: "actual share of held-out words never seen", tipX: x => `actual ${pct(x)}`, aria: "Good-Turing missing mass vs actual" }) });
  $("#findings").innerHTML = F.map((f, i) => `<article class="finding"><div><div class="eyebrow">${f.eye}</div><h2>${f.title}</h2><div class="big">${f.big}</div><p>${f.text}</p><div class="figref">${f.ref}</div></div><div class="block"><span class="bl">${f.ref.split(" · ")[0]}</span><div id="fc${i}"></div></div></article>`).join("");
  F.forEach((f, i) => f.draw($("#fc" + i)));

  const eta = R.eta, langs = ["English", "Spanish", "Finnish", "Turkish", "Basque", "Wolof"];
  const sv = R.distort.filter(x => x[0] === "Spanish" && x[2] === "subj_verb"), svv = c => sv.find(x => x[1] === c);
  const il = R.illusion;
  const cards = [
    { t: "Worth something for words, almost nothing for grammar", p: "One AI word was worth 0.2–0.6 real words for covering held-out vocabulary, but at most 0.04 for predicting real part-of-speech sequences. It was worth least for Wolof and Basque.", d: h => barChart(h, { groups: langs.map(l => ({ label: l, bars: [{ name: "Vocabulary", color: C.listen, v: eta.tok_cov[l][0], lo: eta.tok_cov[l][1], hi: eta.tok_cov[l][2] }, { name: "Grammar", color: C.ig, v: eta.pos_xent[l][0], lo: eta.pos_xent[l][1], hi: eta.pos_xent[l][2] }] })), xMax: 1, width: 340, left: 62, barH: 8, groupGap: 9, fmt: v => v.toFixed(2), xTicks: [0, .5, 1], aria: "Synthetic efficiency" }), ref: "Figures 13–14 · real words per AI word (η)" },
    { t: "Prompting for grammar distorts it", p: "Asked to produce subject–verb sentences, the model put the subject first 99% of the time. Real Spanish does so 61% of the time.", d: h => barChart(h, { groups: [{ label: "Real text", bars: [{ name: "Subject first", color: C.listen, v: svv("authentic")[4] }] }, { label: "AI text", bars: [{ name: "Subject first", color: C.random, v: svv("llm")[3] }] }, { label: "AI, targeted", bars: [{ name: "Subject first", color: C.ig, v: svv("llm_targeted")[3] }] }], xMax: 1, width: 340, left: 86, barH: 18, groupGap: 16, xTicks: [0, .5, 1], aria: "Spanish subject-first rate" }), ref: "Figure 9 · Spanish · subject before verb" },
    { t: "An illusion of coverage", p: "With 5,000 AI words added, Good–Turing reports less missing vocabulary (22%) than with 5,000 real words (33%), yet more is actually missing (50% vs 41%).", d: h => barChart(h, { groups: [["Real words", "authentic"], ["AI words", "llm"], ["Repeated seed", "repetition"]].map(([l, k]) => ({ label: l, bars: [{ name: "Looks missing", color: C.random, v: il[k][0] }, { name: "Actually missing", color: C.ig, v: il[k][1] }] })), xMax: 1, width: 340, left: 96, barH: 12, xTicks: [0, .5, 1], aria: "Apparent vs actual missing mass" }), ref: "Figure 15 · after adding 5,000 words" },
  ];
  $("#pilot").innerHTML = cards.map((c, i) => `<div class="block"><span class="bl">${c.ref}</span><h3>${c.t}</h3><p>${c.p}</p><div id="pc${i}"></div></div>`).join("");
  cards.forEach((c, i) => c.d($("#pc" + i)));

  $("#gallery").innerHTML = R.figures.map((f, i) => `<button data-fig="${i}"><img loading="lazy" src="figures/${f.file}" alt="${esc(f.title)}"><span>${esc(f.title)}</span></button>`).join("");
  $("#gallery").onclick = e => { const b = e.target.closest("[data-fig]"); if (!b) return; const f = R.figures[+b.dataset.fig], d = $("#lightbox"); d.querySelector("img").src = "figures/" + f.file; d.querySelector("img").alt = f.title; d.querySelector("h3").textContent = f.title; d.querySelector("p").textContent = f.lead; d.showModal(); };
  $("#lbClose").onclick = () => $("#lightbox").close();
  $("#lightbox").onclick = e => { if (e.target.id === "lightbox") e.target.close(); };
}

function renderAbout() {
  const rows = [
    ["This site", "Document a language (questions, stories, AI-sentence check, race) and the headline results. Combines everything below in one simpler place.", REPO_URL ? "Public" : "This page"],
    ["Interviewer v2", "Mystery languages, labelling errors, minimal pairs, the AI-sentence check. The extensions after v1.", "Private Claude artifact"],
    ["Adaptive interviewer (v1)", "Information-gain questions, storytelling, a live mode, the correlated-pattern prior and an evidence ledger.", "Private Claude artifact (archived)"],
    ["Documentation simulator (v1)", "Vocabulary discovery curves, documentation budgets, and whether synthetic words are attested.", "Private Claude artifact (archived)"],
    ["Results overview (v1)", "Every figure with its caption and the headline numbers.", "Private Claude artifact (archived)"],
    ["Noisy-labeller experiment", "What wrong labels cost and how to correct for them (Figure 19).", "Code and report in the repository"],
  ];
  $("#catalog").innerHTML = rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td><td class="muted">${r[2]}</td></tr>`).join("");
}

// ---------- events ----------
function onAction(act, btn) {
  if (act === "ask") askDemo();
  else if (act === "next") S.cur = null;
  else if (act === "skip") { S.skip.add(S.cur.key); S.cur = null; }
  else if (act === "lvnext") { const v = $("#lvIn").value.trim(); if (!v) { $("#lvIn").focus(); return; } S.lv.answers[S.lv.step++] = v; if (S.lv.step === 3) S.lv.align = alignPair(S.lv.answers); }
  else if (act === "lvskip") { S.skip.add(S.lv.key); S.qVariant[S.lv.key] = (S.qVariant[S.lv.key] || 0) + 1; S.lv = null; }
  else if (act === "lvyes") { const a = S.lv.align; recordLive(a.order, a.b[a.dep], a.b[a.head]); }
  else if (act === "lvmanual") { S.lv.manual = true; S.lv.pick = []; }
  else if (act === "tap") { S.lv.manual = true; S.lv.pick = S.lv.pick || []; S.lv.pick.push(+btn.dataset.i); if (S.lv.pick.length === 2) { const [d, h] = S.lv.pick; if (d === h) S.lv.pick = []; else { const b = S.lv.align.b; recordLive(d < h ? 1 : 0, b[d], b[h]); } } }
  else if (act === "lvnew") { S.skip.clear(); S.lv = null; }
  else if (act === "sent") tellSentence();
  else if (act === "rest") { const n = langData().stories[S.story.idx].sentences.length; while (S.story.pos < n) tellSentence(); }
  else if (act === "nextstory") { S.story = { idx: (S.story.idx + 1) % langData().stories.length, pos: 0 }; }
  else if (act === "toq") S.method = "questions";
  else if (act === "addstory") { const t = $("#storyIn").value.trim(); if (!t) return; const { toks, fresh } = addText(t); S.liveStory = { toks: toks.length, fresh }; }
  else if (act === "judge") { S.ai.judged.push({ i: S.ai.idx, v: btn.dataset.v }); S.ai.idx++; }
  else if (act === "reset") return newSession();
  render();
}
function setTab(id) {
  for (const t of ["document", "results", "about"]) { $("#t-" + t).setAttribute("aria-selected", t === id); $("#" + t).hidden = t !== id; }
  if (id === "results" && !$("#findings").innerHTML) renderResults();
}

async function init() {
  [D, R] = await Promise.all([fetch("data/demo.json").then(r => r.json()), fetch("data/results.json").then(r => r.json())]);
  $("#lang").innerHTML = `<optgroup label="Unknown to the model">${Object.entries(MYST).sort((a, b) => a[1] - b[1]).map(([, n]) => `<option value="m${n}">Mystery language ${n}</option>`).join("")}</optgroup><optgroup label="You are the speaker"><option value="live">A language I speak</option></optgroup>`;
  $("#lang").value = "m3";
  $("#prior").innerHTML = PRIORS.map(([k, t]) => `<option value="${k}">${t}</option>`).join("");
  $("#labels").innerHTML = LABELS_DEMO.map(o => `<option value="${o[0]}">${o[1]}</option>`).join("");
  if (REPO_URL) { $("#repoLink").href = REPO_URL; $("#repoLink").hidden = false; }
  for (const id of ["#lang", "#prior", "#labels"]) $(id).onchange = () => { $("#raceChart").innerHTML = `<p class="muted">Press <b>Run the race</b>.</p>`; newSession(); };
  $("#reset").onclick = newSession;
  for (const [id, m] of [["#m-questions", "questions"], ["#m-story", "story"], ["#m-ai", "ai"]]) $(id).onclick = () => { S.method = m; render(); };
  $("#speaker").addEventListener("click", e => { const b = e.target.closest("[data-act]"); if (b && !b.disabled) onAction(b.dataset.act, b); });
  $("#speaker").addEventListener("change", e => { if (e.target.id === "aiLang") { S.ai = { lang: e.target.value, idx: 0, judged: [] }; render(); } });
  document.addEventListener("keydown", e => {
    if ($("#document").hidden || e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = e.target.tagName;
    if (S.method === "ai" && ["1", "2", "3"].includes(e.key) && tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "SELECT") { const b = document.querySelectorAll('[data-act="judge"]')[+e.key - 1]; if (b) b.click(); return; }
    if (e.key === "Enter" && tag !== "TEXTAREA" && tag !== "SELECT" && tag !== "BUTTON" && !e.target.closest("summary")) { const b = $("#speaker .btn.primary:not([disabled])"); if (b) { e.preventDefault(); b.click(); } }
  });
  $("#reveal").onclick = () => { S.revealed = true; $("#revealOut").innerHTML = revealHTML(); render(); };
  $("#aiToggle").onchange = e => {
    const M = S.model, L = langData();
    const right = () => D.properties.reduce((s, p) => s + (S.own[p.key] >= 0 ? credit(M.post(p.key), S.own[p.key]) : 0), 0);
    const n = D.properties.filter(p => S.own[p.key] >= 0).length;
    M.useExtra = false; const c0 = M.meanConf(), r0 = right();
    M.useExtra = true; const c1 = M.meanConf(), r1 = right();
    const wrongAI = D.properties.filter(p => S.own[p.key] >= 0 && credit(M.post(p.key), S.own[p.key]) === 0).map(p => NAME[p.key].toLowerCase());
    M.useExtra = e.target.checked;
    const nAI = D.properties.reduce((s, p) => s + M.extra[p.key][0] + M.extra[p.key][1], 0);
    const f = x => x.toFixed(x % 1 ? 1 : 0);
    $("#aiOut").innerHTML = e.target.checked ? `<div class="answer" style="margin-top:10px"><div>${L.synthetic.items.length} AI sentences added ${nAI} word-order observations.</div>
      <div class="recorded"><span class="chip ${c1 > c0 + .02 ? "warn" : ""}">Confidence ${pct(c0)} → ${pct(c1)}</span><span class="chip ${r1 < r0 ? "warn" : ""}">Patterns right ${f(r0)} → ${f(r1)} of ${n}</span></div>
      <p class="note">${r1 > r0 ? "Here the AI text helped: Gemma knows this language’s basic word orders. It still gets how often each order is used wrong (see Research results → synthetic pilot), and it helps least for lower-resource languages such as Wolof." : r1 < r0 ? "Confidence went up while accuracy went down: the AI text uses a different word order from the real language." : "Confidence went up but accuracy did not: more certainty, no new knowledge."}${wrongAI.length ? ` Still wrong with AI evidence: ${wrongAI.join(", ")}.` : ""} Judged against this language’s own corpus.</p></div>` : "";
    render();
  };
  $("#raceBtn").onclick = () => { if (S.live) { $("#raceChart").innerHTML = `<p class="muted">The race needs held-out text, so it runs on the mystery languages only.</p>`; return; } $("#raceChart").innerHTML = `<p class="muted">Running…</p>`; setTimeout(race, 20); };
  $("#examples").innerHTML = [
    ["Mystery language 3", "Answer questions", "Perfect labels", { lang: "m3", method: "questions", labels: "gold" }],
    ["Mystery language 2", "Tell a story", "Perfect labels", { lang: "m2", method: "story", labels: "gold" }],
    ["Mystery language 6", "Answer questions", "30% of labels wrong, model ignores it", { lang: "m6", method: "questions", labels: "n30n" }],
    ["A language I speak", "Answer questions", "Minimal pairs: three phrases per question", { lang: "live", method: "questions" }],
    ["Spanish", "Check AI sentences", "Judge 50 real Gemma sentences", { method: "ai", ai: "Spanish" }],
  ].map((r, i) => `<tr data-ex="${i}"><td><b>${r[0]}</b></td><td>${r[1]}</td><td class="muted">${r[2]}</td></tr>`).join("");
  const EX = [{ lang: "m3", method: "questions", labels: "gold" }, { lang: "m2", method: "story", labels: "gold" }, { lang: "m6", method: "questions", labels: "n30n" }, { lang: "live", method: "questions" }, { method: "ai", ai: "Spanish" }];
  $("#examples").onclick = e => { const tr = e.target.closest("[data-ex]"); if (!tr) return; const x = EX[+tr.dataset.ex];
    if (x.lang) $("#lang").value = x.lang; if (x.labels) { $("#labels").innerHTML = LABELS_DEMO.map(o => `<option value="${o[0]}">${o[1]}</option>`).join(""); $("#labels").value = x.labels; }
    S.method = x.method; newSession(); if (x.ai) { S.ai = { lang: x.ai, idx: 0, judged: [] }; render(); }
    $("#speaker").scrollIntoView({ behavior: "smooth", block: "center" }); };
  document.querySelectorAll('[role="tab"]').forEach(b => b.onclick = () => { history.replaceState(null, "", "#" + b.getAttribute("aria-controls")); setTab(b.getAttribute("aria-controls")); });
  renderAbout();
  newSession();
  const h = location.hash.slice(1); if (["results", "about"].includes(h)) setTab(h);
}
init().catch(err => { $("#speaker").innerHTML = `<div class="body"><p class="q-text">The demo data did not load.</p><p class="note">${esc(err.message)}. Open this page through a web server (for example <span class="mono">python -m http.server</span>), not as a file.</p></div>`; console.error(err); });
