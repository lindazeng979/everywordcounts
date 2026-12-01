// Methodology: the workflow in order, with equations and worked examples computed from the site's own data and engine.
import { Model, CL, H, tokenize } from "./engine.js?v=20261201c";
import { $, esc, pct, DATA, NAME, SHORT, tex, f2, f3 } from "./common.js?v=20261201c";

const step = (n, title, body) => `<section class="step"><p class="n">Step ${n}</p><h2>${title}</h2>${body}</section>`;
const eq = s => `<div class="eq">${tex(s, true)}</div>`;
const worked = (t, b) => `<div class="worked"><div class="t">${t}</div>${b}</div>`;

export function initMethod() {
  const D = DATA.D, R = DATA.R, live = D.live, b = live.betas;
  const M = new Model(D.properties, live.betas, live.priors.global, null, 0);
  const pr = live.priors.global.adj_noun;
  // worked Bayes example: three adjective-first observations
  const seq = [[0, 0], [1, 0], [2, 0], [3, 0]].map(([k, m]) => M.posterior(pr, k, m));
  const lik1 = CL.map(c => (b[c][0]) / (b[c][0] + b[c][1]));
  const start = D.properties.map(p => { M.cnt = Object.fromEntries(D.properties.map(q => [q.key, [0, 0]])); const r = M.lookahead(p.key); return { key: p.key, h: H(r.post), pA: r.pA, eig: r.eig }; }).sort((x, y) => y.eig - x.eig);
  // Good–Turing on the first ~300 words of the English held-out pool
  const E = D.languages.find(l => l.name === "English"); const toks = [];
  for (const it of E.pool) { toks.push(...tokenize(it.text)); if (toks.length >= 300) break; }
  const cnt = new Map(); for (const t of toks) cnt.set(t, (cnt.get(t) || 0) + 1);
  const n1 = [...cnt.values()].filter(c => c === 1).length;
  const etaEn = R.eta.tok_cov.English[0];

  $("#methodBody").innerHTML = [
    step(1, "Define the unknown linguistic properties", `<p>The interviewer tracks seven word-order patterns. For each pattern j there are two quantities we cannot see directly:</p>
      <dl class="vars"><dt>${tex("G_j")}</dt><dd>the pattern’s type: A-dominant, B-dominant, or both orders common (“mixed”).</dd><dt>${tex("\\theta_j")}</dt><dd>the share of the language’s constructions that use order A, a number between 0 and 1.</dd></dl>
      <table class="tbl"><thead><tr><th>Pattern</th><th>Order A</th><th>Order B</th></tr></thead><tbody>${D.properties.map(p => `<tr><td>${NAME[p.key]}</td><td>${SHORT[p.key][0]}</td><td>${SHORT[p.key][1]}</td></tr>`).join("")}</tbody></table>
      <p class="fine">These seven are a small, measurable part of a grammar, chosen because Universal Dependencies annotates them and Grambank codes them. They are not the whole language.</p>`),
    step(2, "Build prior beliefs from typology", `<p>Before any answers, ${tex("P(G_j = g)")} is the share of Grambank languages of type g. Within each type, θ follows a Beta distribution fitted (by method of moments) to the rates measured in other languages’ treebanks:</p>
      ${eq(`\\theta_j \\mid G_j = g \\sim \\mathrm{Beta}(\\alpha_g, \\beta_g)`)}
      ${worked("Worked example: adjective–noun, world-wide prior", `<p>${CL.map((c, i) => `P(${i === 2 ? "mixed" : SHORT.adj_noun[i]}) = ${f3(pr[i])}`).join(", ")}. Class Betas: ${CL.map((c, i) => `${i === 2 ? "mixed" : c} Beta(${f2(b[c][0])}, ${f2(b[c][1])})`).join(", ")}, with means ${CL.map(c => f2(b[c][0] / (b[c][0] + b[c][1]))).join(", ")}.</p>`)}
      <p>For the demo languages the target language is left out of its own prior; the “language family” prior uses other languages of the same family, and is offered only when the family is known. An optional prior links the seven patterns with the chain rule, ${tex("P(g_1,\\dots,g_7) = \\prod_j P(g_j \\mid g_1,\\dots,g_{j-1})")}, using decision trees fitted on Grambank with the target’s family held out. Evidence about one pattern then shifts beliefs about the others.</p>`),
    step(3, "Observe and label constructions", `<p>Each observation is a single construction in which we know which word is which. Order A is recorded as ${tex("Y_i = 1")}, order B as ${tex("Y_i = 0")}, with ${tex("Y_i \\mid \\theta_j \\sim \\mathrm{Bern}(\\theta_j)")}. The hard part is the label: knowing which word is the numeral.</p>
      <p>In the demo languages there is no real speaker. For five of them the simulated speaker answers the same three contrastive phrases you would be asked, using <b>machine translations</b> (written by an AI and cross-checked against a second, local model; not checked by native speakers). The model compares them exactly as it compares your answers. When those phrases are used up, or for Wolof, where no reliable machine translation was available, the held-out corpus supplies a real sentence that contains the construction instead. That sentence is not a translation of the prompt; only the order of its two labelled words is used, which is also how Study 1 simulated questions.</p>
      <table class="tbl"><thead><tr><th>Where the label comes from</th><th>Used in</th></tr></thead><tbody>
        <tr><td>Inferred by comparing three contrastive answers, then <b>confirmed by the speaker</b></td><td>Guided interview, a language you speak</td></tr>
        <tr><td><b>Chosen by the speaker</b> (tapping the words)</td><td>When the comparison is unclear; labelling a phrase from a story</td></tr>
        <tr><td>Inferred by comparing three <b>machine-translated</b> answers (<i>simulated</i>; no speaker confirmation)</td><td>Demo languages, first two questions per pattern</td></tr>
        <tr><td><b>Treebank annotation</b>, standing in for a trained documenter (<i>simulated</i> observations)</td><td>Demo languages after that; Study 1</td></tr>
        <tr><td><b>Automatic parser</b> (UDPipe), never human-checked</td><td>AI-generated sentences; Study 2</td></tr></tbody></table>
      <p>Labels can be wrong. If each is flipped with probability ε, the law of total probability gives the chance of recording order A:</p>
      ${eq(`P(Y_i = 1 \\mid \\theta) = \\theta(1-\\varepsilon) + (1-\\theta)\\varepsilon = \\varphi(\\theta)`)}
      <p>The model can allow for ε (Advanced settings). Then n noisy labels carry roughly the information of ${tex("n(1-2\\varepsilon)^2")} correct ones: 0.36n at ε = 0.2.</p>`),
    step(4, "Update beliefs with Bayes’ theorem", `<p>After k observations of order A and m of order B, the evidence for each type integrates over θ (the Beta–Binomial marginal), and Bayes’ theorem combines it with the prior:</p>
      ${eq(`P(D \\mid G=g) = \\frac{B(\\alpha_g + k,\\ \\beta_g + m)}{B(\\alpha_g, \\beta_g)}`)}${eq(`P(G=g \\mid D) = \\frac{P(D\\mid G=g)\\,P(G=g)}{\\sum_{g'} P(D\\mid G=g')\\,P(G=g')}`)}
      ${worked("Worked example: three adjective-before-noun answers", `<p>The first answer has likelihood ${tex(`\\alpha_g/(\\alpha_g+\\beta_g)`)} = ${CL.map((c, i) => `${f3(lik1[i])} (${i === 2 ? "mixed" : SHORT.adj_noun[i]})`).join(", ")}.</p>
        <table class="tbl"><thead><tr><th>Answers so far</th>${CL.map((c, i) => `<th class="r">P(${i === 2 ? "mixed" : SHORT.adj_noun[i]})</th>`).join("")}<th class="r">Entropy (bits)</th></tr></thead><tbody>
        ${seq.map((p, n) => `<tr><td>${n} × Adj–N</td>${p.map(x => `<td class="r">${f3(x)}</td>`).join("")}<td class="r">${f3(H(p))}</td></tr>`).join("")}</tbody></table>
        <p class="fine">Computed by the same code that runs the interviewer, with the world-wide prior.</p>`)}`),
    step(5, "Measure uncertainty with entropy", `${eq(`H(G_j \\mid D) = -\\sum_{g} P(g \\mid D)\\,\\log_2 P(g \\mid D)`)}
      <p>Entropy is 0 bits when the model is certain and at most ${tex("\\log_2 3 \\approx 1.585")} bits when the three types are equally likely. The panel beside the interview shows the sum over the seven patterns, at most about 11.1 bits. It measures uncertainty about these seven patterns only.</p>`),
    step(6, "Choose the next question by expected information gain", `<p>For each pattern, the model predicts the chance the next answer shows order A, imagines both outcomes, and computes how much uncertainty would remain:</p>
      ${eq(`P(A \\mid D) = \\sum_g P(g\\mid D)\\,\\frac{\\alpha_g + k}{\\alpha_g + \\beta_g + k + m}`)}${eq(`\\mathrm{EIG}_j = H(G_j\\mid D) - \\big[P(A\\mid D)\\,H(G_j\\mid D, A) + P(B\\mid D)\\,H(G_j\\mid D, B)\\big]`)}
      <p>It asks about the pattern with the largest EIG. Expected gain is a forecast made before the answer; the actual gain, ${tex("H(G\\mid D) - H(G\\mid D, y)")}, is known only afterwards and can be larger, smaller or even negative.</p>
      ${worked("Worked example: the first question, world-wide prior, no data", `<table class="tbl"><thead><tr><th>Pattern</th><th class="r">Uncertainty (bits)</th><th class="r">P(order A)</th><th class="r">EIG (bits)</th></tr></thead><tbody>${start.map((r, i) => `<tr class="${i === 0 ? "pick" : ""}"><td>${NAME[r.key]}</td><td class="r">${f3(r.h)}</td><td class="r">${pct(r.pA)}</td><td class="r">${f3(r.eig)}</td></tr>`).join("")}</tbody></table>`)}`),
    step(7, "Estimate the vocabulary not yet seen", `<p>If word w has probability ${tex("p_w")}, it is seen at least once in n tokens with probability ${tex("1-(1-p_w)^n")}. By linearity of expectation the expected number of distinct words is ${tex("E[V_n] = \\sum_w \\big[1 - (1-p_w)^n\\big]")}, whether or not the indicators are independent. Good–Turing estimates the chance that the next word is new from the words seen exactly once:</p>
      ${eq(`P(\\text{next word is unseen}) \\approx \\frac{N_1}{N}`)}
      ${worked("Worked example: the first " + toks.length + " words of the English demo text", `<p>${cnt.size} distinct words, of which N₁ = ${n1} appear once: ${n1}/${toks.length} = <b>${pct(n1 / toks.length)}</b> estimated chance that the next word is new.</p>`)}
      <p>Real text comes in documents, which breaks the independence assumption; Good–Turing then underestimates the missing vocabulary by 0.10–0.20 (Figure 4). Covering vocabulary is not the same as documenting a language.</p>`),
    step(8, "Evaluate against held-out authentic data", `<p>The model never sees the evaluation data while choosing questions. We compare its leading hypothesis with two references:</p>
      <ul><li><b>The full treebank:</b> the type favoured by all of the language’s annotated data (thousands of observations).</li><li><b>Grambank:</b> an independent expert description. It disagrees with corpus counts for some patterns, so we report both.</li></ul>
      <p>Study 1 holds each of 47 languages out of its own prior (leave-one-language-out), repeats with 10 orderings of the text, and reports 95% bootstrap intervals over languages. Posterior probability is the model’s belief; agreement with the reference is its accuracy. Figure 6b checks whether the two line up (calibration).</p>`),
    step(9, "Estimate what synthetic data is worth", `<p>Let ${tex("U_r(n)")} be a measure of usefulness (for example held-out vocabulary coverage) after adding n real words to the seed, and ${tex("U_s(m)")} after adding m AI-generated words. The authentic-data equivalent and the efficiency are</p>
      ${eq(`n_{\\mathrm{eq}} = U_r^{-1}\\big(U_s(m)\\big) \\qquad\\qquad \\eta = \\frac{n_{\\mathrm{eq}}}{m}`)}
      <p>We invert a monotone (isotonic) fit of the real-data curve and never extrapolate beyond it.</p>
      ${worked("Worked example: English vocabulary coverage", `<p>η = ${f2(etaEn)}, so 5,000 AI words gave the coverage of about ${Math.round(etaEn * 5000).toLocaleString()} real words. For predicting part-of-speech sequences η was ${f2(R.eta.pos_xent.English[0])}.</p>`)}`),
  ].join("") + `<section class="step"><h2>Distinctions we keep</h2><div class="distinct">
      <div><b>Actual vs simulated observations</b>Your typed answers are actual. Demo answers are machine translations or held-out treebank sentences standing in for a speaker.</div>
      <div><b>Human-confirmed vs parser labels</b>Interview labels are confirmed by a person; AI-text labels come from a parser and include its errors.</div>
      <div><b>Posterior confidence vs accuracy</b>A probability of 90% is a belief. Accuracy is measured against held-out data, and the two can diverge.</div>
      <div><b>Vocabulary coverage vs documentation</b>Covering frequent words is not documenting a language, which also means meanings, culture, and its speakers’ own priorities.</div>
      <div><b>Authentic vs synthetic evidence</b>Your typed answers and corpus sentences are authentic. The demo’s translated phrases are machine-made and labelled so. Study 2’s AI-generated text is never counted as evidence in the interviewer.</div>
      <div><b>Expected vs actual information gain</b>The first chooses the question; the second is what the answer turned out to teach.</div></div></section>
    <section class="step"><h2>Data and licences</h2><ul>
      <li>Universal Dependencies 2.19: English-GUM (CC BY 4.0) and English-EWT (CC BY-SA 4.0), Spanish-AnCora (CC BY 4.0), Finnish-TDT, Turkish-BOUN and Wolof-WTB (CC BY-SA 4.0), Basque-BDT (CC BY-NC-SA 3.0), and 43 more treebanks for the typology study.</li>
      <li>Grambank (CC BY 4.0): ${DATA.MAP.n_grambank.toLocaleString()} languages; coordinates, regions and families from Glottolog. Spanish’s point is from Glottolog directly (stan1288).</li>
      <li>Map: Natural Earth (public domain), Equal Earth projection.</li>
      <li>AI sentences: Gemma, run locally through Ollama in Study 2; parsed with UDPipe 2. Nothing is generated on this site.</li></ul></section>
    <section class="step"><h2>Limitations</h2><ul>
      <li>Simulated scarcity on well-resourced treebanks is not the same as documenting an endangered language.</li>
      <li>Sentences in a corpus are not independent; text comes in documents and registers.</li>
      <li>Labelling errors are modelled as symmetric and independent; real errors can be systematic. ε is assumed known.</li>
      <li>The contrastive-phrase comparison is a heuristic. A speaker may rephrase, use a synonym or change several words, so a person always confirms.</li>
      <li>A pretrained LLM may have seen these languages, and even the test text, before.</li>
      <li>Corpus frequency is not cultural importance. Communities decide what matters to document.</li></ul></section>`;
}
