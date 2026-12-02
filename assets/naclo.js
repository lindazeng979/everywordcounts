// Picture puzzle, in the style of NACLO problems: compare answers to pictures to find a marker,
// then choose the next picture that best separates two hypotheses about what the marker means.
import { tokenize, entropy } from "./model.js?v=29";

// ---- Assumptions. These are chosen by hand, not measured. Edit them here. ----
const SLIP = 0.1; // chance an answer goes against what a hypothesis predicts (a slip, a synonym, another way to say it)
const HYPOTHESES = [
  { name: "means “two”", predicts: n => n === 2 },
  { name: "marks plural (more than one)", predicts: n => n > 1 },
];
const PRIOR = [0.5, 0.5];
// Each answer is a Bernoulli observation X = 1 if the marker appears.
// P(X = 1 | hypothesis h, n things in the picture) = 1 - SLIP if h predicts the marker, otherwise SLIP.
const likelihood = (h, n, x) => { const p = HYPOTHESES[h].predicts(n) ? 1 - SLIP : SLIP; return x ? p : 1 - p; };

const THINGS = { fish: "🐟", bird: "🐦" };
const FIRST = [[1, "fish"], [2, "fish"], [1, "bird"], [2, "bird"]];
const LATER = [3, 4, 5].flatMap(n => [[n, "fish"], [n, "bird"]]);
const EXAMPLE = ["kala", "kala mi", "sira", "sira mi"]; // a made-up example
// In the made-up example language, "mi" marks plural, so the example answers to later pictures follow that rule.
const exampleAnswer = (n, thing) => (thing === "fish" ? "kala" : "sira") + (n > 1 ? " mi" : "");
const usingExample = () => S.answers.join("|") === EXAMPLE.join("|");

let S;
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const pic = (n, thing) => `<span class="pic">${THINGS[thing].repeat(n)}</span>`;
const label = (n, thing) => `${n} ${thing}${n > 1 && thing === "bird" ? "s" : ""}`;

function update(post, n, x) {
  const p = post.map((q, h) => q * likelihood(h, n, x));
  const z = p[0] + p[1];
  return p.map(q => q / z);
}
// expected information gain of showing n things: H(now) - [P(X=1) H(after 1) + P(X=0) H(after 0)]
function gain(post, n) {
  const p1 = post.reduce((s, q, h) => s + q * likelihood(h, n, 1), 0);
  return entropy(post) - (p1 * entropy(update(post, n, 1)) + (1 - p1) * entropy(update(post, n, 0)));
}

// a word in the "two" answers but not the "one" answers, shared by both things; otherwise a shared added ending
function findMarker(a) {
  const extra = (one, two) => tokenize(two).filter(w => !tokenize(one).includes(w));
  const shared = extra(a[0], a[1]).filter(w => extra(a[2], a[3]).includes(w));
  if (shared.length === 1) return { marker: shared[0], kind: "word" };
  const ending = (one, two) => { const x = one.trim().toLowerCase(), y = two.trim().toLowerCase(); return y.startsWith(x) && y.length > x.length ? y.slice(x.length).trim() : null; };
  const e = ending(a[0], a[1]);
  if (e && e === ending(a[2], a[3])) return { marker: e, kind: "ending" };
  return null;
}
const hasMarker = text => tokenize(text).some(w => (S.kind === "word" ? w === S.marker : w.endsWith(S.marker)));

export function initPuzzle() {
  $("#puzzle-tool").addEventListener("click", e => { const b = e.target.closest("[data-do]"); if (b) act(b.dataset.do); });
  $("#puzzle-tool").addEventListener("keydown", e => { if (e.key === "Enter" && e.target.id === "pzAnswer") { e.preventDefault(); act("answer"); } });
  S = { phase: "first", answers: ["", "", "", ""] };
  render();
}

function render() {
  const el = $("#puzzle-tool");
  if (S.phase === "first") {
    el.innerHTML = `<p>Say each picture in a language you know (or make one up). Write what you would say.</p>
      <div class="pz-grid">${FIRST.map(([n, t], i) => `<label>${pic(n, t)}<input id="pz${i}" value="${esc(S.answers[i])}" autocomplete="off" placeholder="${label(n, t)}"></label>`).join("")}</div>
      ${S.error ? `<p class="note">${S.error}</p>` : ""}
      <p><button class="btn" data-do="compare">Compare</button> <button class="link" data-do="example">Fill in an example from a made-up language (kala / sira)</button></p>`;
    return;
  }
  const options = LATER.filter(([n, t]) => !S.asked.some(a => a.n === n && a.thing === t)).map(([n, t]) => ({ n, t, g: gain(S.post, n) }));
  const best = options.reduce((b, o) => (o.g > (b ? b.g : -1) ? o : b), null);
  const done = !best || best.g < 0.01 || Math.max(...S.post) > 0.95;
  el.innerHTML = `
    <p>Comparing “${esc(S.answers[0])}” with “${esc(S.answers[1])}”, and “${esc(S.answers[2])}” with “${esc(S.answers[3])}”:
      the ${S.kind} <b>${esc(S.marker)}</b> appears with two things and not with one.</p>
    ${S.asked.length ? "" : `<p>These four pictures cannot tell us whether <b>${esc(S.marker)}</b> means “two” or marks “more than one”: both explanations predict exactly these answers.</p>`}
    <div class="hyps">${HYPOTHESES.map((h, i) => `<div><span>${esc(S.marker)} ${h.name}</span><div class="bar"><i class="c${i}" style="width:${100 * S.post[i]}%"></i></div><b>${Math.round(100 * S.post[i])}%</b></div>`).join("")}</div>
    ${S.asked.length ? `<ul class="pz-log">${S.asked.map(a => `<li>${pic(a.n, a.thing)} “${esc(a.text)}”: ${esc(S.marker)} ${a.x ? "present" : "absent"}</li>`).join("")}</ul>` : ""}
    ${done ? `<p class="note">${Math.max(...S.post) > 0.95 ? `Best guess: ${esc(S.marker)} ${HYPOTHESES[S.post.indexOf(Math.max(...S.post))].name}.` : "No remaining picture separates the two hypotheses."} A real documenter would still check this with the speaker.</p>`
      : `<div class="question"><p>Next picture, chosen because the two hypotheses predict different answers for it:</p>${pic(best.n, best.t)}
        <label for="pzAnswer">How do you say ${label(best.n, best.t)}?</label><input id="pzAnswer" class="wide" autocomplete="off" autofocus>
        <p><button class="btn" data-do="answer">Record</button>${usingExample() ? ` <button class="link" data-do="example-next">Fill in the example (${exampleAnswer(best.n, best.t)})</button>` : ""}</p></div>
        <details class="why"><summary>Why this picture?</summary>
        <p class="small">Expected information gain of each picture (bits). One or two things give 0: both hypotheses predict the same answer. Three or more separate them.</p>
        <table><tbody>${[[1, "fish"], [2, "fish"], ...options.map(o => [o.n, o.t])].map(([n, t]) => `<tr><td>${label(n, t)}</td><td>${Math.max(0, gain(S.post, n)).toFixed(3)}</td></tr>`).join("")}</tbody></table>
        <p class="small">Assumed likelihoods: the marker appears with probability ${1 - SLIP} when a hypothesis predicts it and ${SLIP} when it does not (set in <code>assets/naclo.js</code>).</p></details>`}
    <p><button class="link" data-do="reset">Start again</button></p>`;
  const f = $("#pzAnswer"); if (f) f.focus();
}

// the next picture: the one with the largest expected information gain among those not yet asked
function nextPicture() {
  const options = LATER.filter(([n, t]) => !S.asked.some(a => a.n === n && a.thing === t));
  return options.reduce((b, o) => (gain(S.post, o[0]) > gain(S.post, b[0]) ? o : b), options[0]);
}

function act(what) {
  if (what === "example-next") { $("#pzAnswer").value = exampleAnswer(...nextPicture()); return; }
  if (what === "example") { S.answers = EXAMPLE.slice(); S.error = null; }
  if (what === "compare") {
    S.answers = FIRST.map((_, i) => $("#pz" + i).value.trim());
    const m = S.answers.every(Boolean) && findMarker(S.answers);
    if (!m) S.error = "No word or ending is added in both “two” answers. Try a language that marks number with a separate word or ending.";
    else Object.assign(S, m, { phase: "test", post: PRIOR.slice(), asked: [] });
  }
  if (what === "answer") {
    const text = $("#pzAnswer").value.trim(); if (!text) return;
    const [n, thing] = nextPicture();
    const x = hasMarker(text) ? 1 : 0;
    S.asked.push({ n, thing, text, x });
    S.post = update(S.post, n, x);
  }
  if (what === "reset") S = { phase: "first", answers: ["", "", "", ""] };
  render();
}
