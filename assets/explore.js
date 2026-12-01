// Explore languages: map (Equal Earth; Natural Earth land; Grambank/Glottolog coordinates) + searchable list.
import { $, esc, DATA } from "./common.js?v=20261201c";

let sel = null, onDocument = () => {};
const MODES = "Guided interview and storytelling, with a simulated speaker drawn from held-out treebank text";

function card(l) {
  const c = $("#langCard");
  if (!l) {
    c.innerHTML = `<h2>Six languages you can try</h2><p class="status">Select a point on the map or search below.</p>
      <p>The six orange points are interactive demos. The ${DATA.MAP.languages.filter(x => !x.interactive).length} navy rings are research datasets only: they trained and tested the model, but the interviewer does not run on them.</p>
      <p class="fine">The grey dots are the ${DATA.MAP.n_grambank.toLocaleString()} languages coded in Grambank, whose features give the model its starting beliefs. A dot is not a dataset.</p>`;
    return;
  }
  const ds = l.datasets.map(d => `${esc(d.treebank.replace(/_/g, " "))}: ${d.sentences.toLocaleString()} sentences, ${esc(d.genre)} (${esc(d.license)})`).join("<br>");
  c.innerHTML = `<h2>${esc(l.name)}</h2><p class="status ${l.interactive ? "on" : ""}">${l.interactive ? "Interactive demo" : "Research dataset only"}</p>
    <dl><div><dt>Region</dt><dd>${esc(l.region)}</dd></div><div><dt>Language family</dt><dd>${esc(l.family)}</dd></div>
    <div><dt>Data in this project</dt><dd>${ds}</dd></div>
    <div><dt>Interview modes</dt><dd>${l.interactive ? MODES : "None: used to fit and test the grammar model" + (l.study1 ? " (one of the 47 languages in Study 1)" : " (used only to build typological priors)")}</dd></div></dl>
    ${l.interactive ? `<button class="btn accent" data-doc="${esc(l.name)}">Document ${esc(l.name)}</button><p class="fine" style="margin-top:10px">Because you know the language’s name here, the demo is not blind. For a blind test, use a mystery language.</p>` : ""}
    <p class="fine" style="margin-top:14px">Coordinates, region and family: Glottolog via Grambank (${esc(l.glottocode)}). We do not show speaker numbers or endangerment status.</p>`;
}

function select(name, focusCard) {
  sel = DATA.MAP.languages.find(l => l.name === name) || null;
  document.querySelectorAll(".map g.pt").forEach(g => g.classList.toggle("sel", g.dataset.name === name));
  card(sel);
  if (focusCard) $("#langCard h2")?.focus?.();
}

function drawMap() {
  const M = DATA.MAP;
  const pts = M.languages.slice().sort((a, b) => a.interactive - b.interactive);
  const labelDx = { English: [-9, -7, "end"], Spanish: [-9, 9, "end"], Basque: [-10, -2, "end"], Finnish: [9, 4, "start"], Turkish: [9, 4, "start"], Wolof: [-9, 4, "end"] };
  $("#map").innerHTML = `<svg viewBox="${M.viewBox}" role="group" aria-label="World map: ${M.languages.length} languages in this project">
    <path class="land" d="${M.land}"/><path class="gb" d="${M.grambank}" aria-hidden="true"/>
    ${pts.map(l => `<g class="pt" data-name="${esc(l.name)}" tabindex="0" role="button" aria-label="${esc(l.name)}, ${l.interactive ? "interactive demo" : "research dataset only"}">
      <circle class="${l.interactive ? "int" : "res"}" cx="${l.x}" cy="${l.y}" r="${l.interactive ? 6 : 4}"/>
      ${l.interactive ? `<text class="lbl" x="${l.x + labelDx[l.name][0]}" y="${l.y + labelDx[l.name][1]}" text-anchor="${labelDx[l.name][2]}">${esc(l.name)}</text>` : ""}<title>${esc(l.name)}</title></g>`).join("")}</svg>`;
  $("#map").addEventListener("click", e => { const g = e.target.closest("g.pt"); if (g) select(g.dataset.name); });
  $("#map").addEventListener("keydown", e => { const g = e.target.closest("g.pt"); if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); select(g.dataset.name); } });
  $("#gbCount").textContent = M.n_grambank.toLocaleString();
}

function search() {
  const inp = $("#langSearch"), list = $("#langList"); let items = [], idx = -1;
  const show = () => {
    const q = inp.value.trim().toLowerCase();
    items = DATA.MAP.languages.filter(l => !q || [l.name, l.family, l.region].some(s => s.toLowerCase().includes(q))).sort((a, b) => (b.interactive - a.interactive) || a.name.localeCompare(b.name)).slice(0, 60);
    list.innerHTML = items.map((l, i) => `<li role="option" id="opt${i}" data-name="${esc(l.name)}" aria-selected="${i === idx}">${esc(l.name)}<small>${l.interactive ? "interactive" : "research only"} · ${esc(l.family)}</small></li>`).join("") || `<li aria-disabled="true">No match</li>`;
    list.hidden = false; inp.setAttribute("aria-expanded", "true");
    inp.setAttribute("aria-activedescendant", idx >= 0 ? `opt${idx}` : "");
  };
  const choose = name => { select(name, true); inp.value = name; list.hidden = true; inp.setAttribute("aria-expanded", "false"); };
  inp.addEventListener("input", () => { idx = -1; show(); });
  inp.addEventListener("focus", show);
  inp.addEventListener("keydown", e => {
    if (e.key === "ArrowDown") { idx = Math.min(idx + 1, items.length - 1); show(); e.preventDefault(); }
    else if (e.key === "ArrowUp") { idx = Math.max(idx - 1, 0); show(); e.preventDefault(); }
    else if (e.key === "Enter" && items[Math.max(idx, 0)]) { choose(items[Math.max(idx, 0)].name); e.preventDefault(); }
    else if (e.key === "Escape") { list.hidden = true; inp.setAttribute("aria-expanded", "false"); }
  });
  list.addEventListener("mousedown", e => { const li = e.target.closest("li[data-name]"); if (li) { e.preventDefault(); choose(li.dataset.name); } });
  inp.addEventListener("blur", () => setTimeout(() => { list.hidden = true; inp.setAttribute("aria-expanded", "false"); }, 120));
}

export function initExplore(goDocument) {
  onDocument = goDocument;
  drawMap(); card(null); search();
  $("#langCard").setAttribute("tabindex", "-1");
  $("#langCard").addEventListener("click", e => { const b = e.target.closest("[data-doc]"); if (b) onDocument({ kind: "named", lang: b.dataset.doc }); });
  document.querySelectorAll("[data-start]").forEach(b => b.onclick = () => onDocument({ kind: b.dataset.start }));
}
