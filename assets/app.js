// Three pages (#document, #puzzle, #how), one shown at a time.
import { initTool } from "./tool.js?v=22";
import { initPuzzle } from "./naclo.js?v=22";

const PAGES = ["document", "puzzle", "how"];

function show() {
  const page = PAGES.includes(location.hash.slice(1)) ? location.hash.slice(1) : "document";
  for (const p of PAGES) document.getElementById(p).hidden = p !== page;
  document.getElementById("dataCredit").hidden = page === "puzzle"; // the puzzle uses no outside data
  document.querySelectorAll("header nav a").forEach(a => a.classList.toggle("on", a.getAttribute("href") === "#" + page));
}

const [model, grambank, land] = await Promise.all(["model", "grambank", "land"].map(n => fetch(`data/${n}.json?v=22`).then(r => r.json())));
initTool(model, grambank, land);
initPuzzle();
window.addEventListener("hashchange", () => { show(); window.scrollTo(0, 0); });
show();
window.scrollTo(0, 0); // the #page anchors are pages, not places to scroll to
