// Four pages (#document, #entropy, #puzzle, #how), one shown at a time.
import { initTool, showStart } from "./tool.js?v=31";
import { initPuzzle } from "./naclo.js?v=31";
import { initSampling } from "./sampling.js?v=31";

const PAGES = ["document", "entropy", "puzzle", "how"];

function show() {
  const page = PAGES.includes(location.hash.slice(1)) ? location.hash.slice(1) : "document";
  for (const p of PAGES) document.getElementById(p).hidden = p !== page;
  document.getElementById("dataCredit").hidden = page === "puzzle"; // the puzzle uses no outside data
  document.querySelectorAll("header nav a").forEach(a => a.classList.toggle("on", a.getAttribute("href") === "#" + page));
}

const [model, grambank, land, sampling, examples] = await Promise.all(["model", "grambank", "land", "sampling", "sampling_examples"].map(n => fetch(`data/${n}.json?v=31`).then(r => r.json())));
initTool(model, grambank, land);
initPuzzle();
initSampling(sampling, examples, model);
document.querySelector(".mark").addEventListener("click", () => { showStart(); setTimeout(() => window.scrollTo(0, 0)); });
window.addEventListener("hashchange", () => { show(); window.scrollTo(0, 0); });
show();
window.scrollTo(0, 0); // the #page anchors are pages, not places to scroll to
