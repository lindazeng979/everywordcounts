// Router and start-up: four sections, one visible at a time (#explore, #document, #research, #methodology).
import { $, loadData } from "./common.js?v=20261201c";
import { initExplore } from "./explore.js?v=20261201c";
import { initInterview, startSession, ensureSession } from "./interview.js?v=20261201c";
import { initResearch } from "./research.js?v=20261201c";
import { initMethod } from "./method.js?v=20261201c";

const PAGES = ["explore", "document", "research", "methodology"];
const done = {};
function show() {
  const [page, sub] = (location.hash.slice(1) || "explore").split("/");
  const p = PAGES.includes(page) ? page : "explore";
  for (const id of PAGES) $("#" + id).hidden = id !== p;
  document.querySelectorAll("[data-nav]").forEach(a => { if (a.dataset.nav === p) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  if (p === "research" && !done.research) { initResearch(); done.research = true; }
  if (p === "methodology" && !done.method) { initMethod(); done.method = true; }
  if (p === "document") ensureSession();
  if (sub) requestAnimationFrame(() => document.getElementById(sub)?.scrollIntoView());
  else window.scrollTo(0, 0);
  document.title = { explore: "LinguaPreserve", document: "Document a language · LinguaPreserve", research: "Research · LinguaPreserve", methodology: "Methodology · LinguaPreserve" }[p];
}
async function init() {
  await loadData();
  initInterview();
  initExplore(opts => { startSession(opts); location.hash = "document"; });
  window.addEventListener("hashchange", show);
  show();
}
init().catch(err => { console.error(err); document.querySelector("main").insertAdjacentHTML("afterbegin", `<div class="wrap" style="padding-top:40px"><p><b>The site’s data did not load.</b> ${err.message}. Open it through a web server, not as a file.</p></div>`); });
