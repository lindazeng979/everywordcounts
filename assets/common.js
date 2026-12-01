// Shared data, text and helpers.
export const $ = s => document.querySelector(s);
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
export const pct = (v, d = 0) => (v * 100).toFixed(d) + "%";
export const COL = { ig: "#e4572e", random: "#2f63b8", listen: "#109c92", conv: "#b98a00" };
export const DATA = {};
export async function loadData() {
  const [demo, results, map, phrases] = await Promise.all(["demo", "results", "map", "phrases"].map(n => fetch(`data/${n}.json`).then(r => { if (!r.ok) throw new Error(`data/${n}.json: ${r.status}`); return r.json(); })));
  Object.assign(DATA, { D: demo, R: results, MAP: map, PH: phrases });
}

export const NAME = { adj_noun: "Adjective–noun", num_noun: "Numeral–noun", dem_noun: "Demonstrative–noun", poss_noun: "Possessor–noun", subj_verb: "Subject–verb", obj_verb: "Object–verb", adposition: "Adposition–noun" };
// hypotheses for each pattern, written out: A = dependent first, B = dependent second
export const HYP = {
  adj_noun: ["adjectives mostly come before nouns", "adjectives mostly come after nouns"],
  num_noun: ["numerals mostly come before nouns", "numerals mostly come after nouns"],
  dem_noun: ["“this/that” mostly comes before the noun", "“this/that” mostly comes after the noun"],
  poss_noun: ["the owner mostly comes before the thing owned", "the owner mostly comes after the thing owned"],
  subj_verb: ["subjects mostly come before verbs", "subjects mostly come after verbs"],
  obj_verb: ["objects mostly come before verbs", "objects mostly come after verbs"],
  adposition: ["the language uses prepositions (before the noun)", "the language uses postpositions (after the noun)"],
};
export const SHORT = { adj_noun: ["Adj–N", "N–Adj"], num_noun: ["Num–N", "N–Num"], dem_noun: ["Dem–N", "N–Dem"], poss_noun: ["Owner–N", "N–Owner"], subj_verb: ["S–V", "V–S"], obj_verb: ["O–V", "V–O"], adposition: ["Prep", "Postp"] };
export const hypName = (key, i) => i === 2 ? "both orders are common" : HYP[key][i];
export const hypShort = (key, i) => i === 2 ? "Mixed" : SHORT[key][i];

export const Q = {
  adj_noun: { dep: "adjective", head: "noun", qs: ["How would you say “the big house”?", "How would you say “a red cloth”?", "How would you say “the old man”?"], pic: ["🏠 ⬆️", "🧣 🔴", "👴"] },
  num_noun: { dep: "numeral", head: "noun", qs: ["How would you say “three goats”?", "How would you say “two children”?", "How would you say “ten days”?"], pic: ["🐐🐐🐐", "🧒🧒", "📅 ×10"] },
  dem_noun: { dep: "“this/that”", head: "noun", qs: ["How would you say “this tree”?", "How would you say “that dog” (far away)?", "How would you say “these houses”?"], pic: ["👉🌳", "🐕 ……👉", "👉🏠🏠"] },
  poss_noun: { dep: "owner", head: "thing owned", qs: ["How would you say “the farmer’s field”?", "How would you say “the child’s mother”?", "How would you say “the chief’s house”?"], pic: ["👨‍🌾 ➜ 🌾", "🧒 ➜ 👩", "👑 ➜ 🏠"] },
  subj_verb: { dep: "subject", head: "verb", qs: ["How would you say “the rain fell”?", "How would you say “the child slept”?", "How would you say “the dog ran away”?"], pic: ["🌧️⬇️", "🧒💤", "🐕💨"] },
  obj_verb: { dep: "object", head: "verb", qs: ["How would you say “the woman cooked rice”?", "How would you say “he built a boat”?", "How would you say “the boy saw the dog”?"], pic: ["👩‍🍳🍚", "👨🔨⛵", "👦👀🐕"] },
  adposition: { dep: "“in/under/with” word", head: "noun", qs: ["How would you say “in the house”?", "How would you say “under the tree”?", "How would you say “with my friend”?"], pic: ["🏠 ⬅️ 🧍", "🌳 ⬇️ 🐈", "🧍🤝🧍"] },
};
// Demo languages have no recordings of the prompts above, so a simulated speaker cannot translate them. Their questions ask
// for an EXAMPLE of a construction instead; the held-out corpus supplies a real sentence containing one (exactly what a
// "question" means in the Study 1 simulations). Only the order of the two marked words is recorded.
export const EXAMPLE = {
  adj_noun: "a describing word with a noun", num_noun: "a number with a noun", dem_noun: "“this” or “that” with a noun",
  poss_noun: "someone and something that belongs to them", subj_verb: "someone or something doing an action",
  obj_verb: "someone doing something to something", adposition: "a word like “in”, “under” or “with” and a noun",
};
export const exampleOf = (key, v) => (Q[key].qs[v].match(/“(.+?)”/) || [, ""])[1];
// contrastive phrases: [base, dependent changed, head changed]; g = [dependent, head, new dependent, new head]
export const PAIRS = {
  num_noun: [{ p: [["three goats", "🐐🐐🐐"], ["two goats", "🐐🐐"], ["three children", "🧒🧒🧒"]], g: ["three", "goats", "two", "children"] }, { p: [["two houses", "🏠🏠"], ["five houses", "🏠🏠🏠🏠🏠"], ["two dogs", "🐕🐕"]], g: ["two", "houses", "five", "dogs"] }],
  adj_noun: [{ p: [["a big house", "🏠⬆️"], ["a small house", "🏠⬇️"], ["a big dog", "🐕⬆️"]], g: ["big", "house", "small", "dog"] }, { p: [["a red cloth", "🧣🔴"], ["a white cloth", "🧣⚪"], ["a red fish", "🐟🔴"]], g: ["red", "cloth", "white", "fish"] }],
  dem_noun: [{ p: [["this tree (near you)", "👉🌳"], ["that tree (far away)", "🌳 ……👉"], ["this dog (near you)", "👉🐕"]], g: ["this", "tree", "that", "dog"] }, { p: [["this house", "👉🏠"], ["that house", "🏠 ……👉"], ["this child", "👉🧒"]], g: ["this", "house", "that", "child"] }],
  poss_noun: [{ p: [["the farmer’s field", "👨‍🌾 ➜ 🌾"], ["the child’s field", "🧒 ➜ 🌾"], ["the farmer’s house", "👨‍🌾 ➜ 🏠"]], g: ["farmer’s", "field", "child’s", "house"] }, { p: [["the chief’s dog", "👑 ➜ 🐕"], ["the woman’s dog", "👩 ➜ 🐕"], ["the chief’s house", "👑 ➜ 🏠"]], g: ["chief’s", "dog", "woman’s", "house"] }],
  subj_verb: [{ p: [["the dog slept", "🐕💤"], ["the child slept", "🧒💤"], ["the dog ran", "🐕💨"]], g: ["dog", "slept", "child", "ran"] }, { p: [["the rain fell", "🌧️⬇️"], ["the fruit fell", "🥭⬇️"], ["the rain stopped", "🌧️✋"]], g: ["rain", "fell", "fruit", "stopped"] }],
  obj_verb: [{ p: [["the woman cooked rice", "👩‍🍳🍚"], ["the woman cooked fish", "👩‍🍳🐟"], ["the woman ate rice", "👩🍽️🍚"]], g: ["rice", "cooked", "fish", "ate"] }, { p: [["the boy saw the dog", "👦👀🐕"], ["the boy saw the bird", "👦👀🐦"], ["the boy fed the dog", "👦🍖🐕"]], g: ["dog", "saw", "bird", "fed"] }],
  adposition: [{ p: [["in the house", "🏠 ⬅️ 🧍"], ["under the house", "🏠 ⬇️ 🧍"], ["in the boat", "⛵ ⬅️ 🧍"]], g: ["in", "house", "under", "boat"] }, { p: [["with my friend", "🧍🤝🧍"], ["without my friend", "🧍🚫🧍"], ["with my mother", "🧍🤝👩"]], g: ["with", "friend", "without", "mother"] }],
};
export const orderText = (key, outcome) => outcome === 1 ? `the ${Q[key].dep} came before the ${Q[key].head}` : `the ${Q[key].dep} came after the ${Q[key].head}`;
export const FAMILY_NOTE = { English: "Indo-European", Spanish: "Indo-European", Finnish: "Uralic", Turkish: "Turkic", Basque: "Isolate", Wolof: "Atlantic-Congo" };

// KaTeX if it loaded; readable TeX source otherwise
export function tex(s, display = false) {
  if (window.katex) { try { return window.katex.renderToString(s, { displayMode: display, throwOnError: false }); } catch (e) { /* fall through */ } }
  return `<span class="tex-fallback">${esc(s)}</span>`;
}
export const f2 = x => x.toFixed(2), f3 = x => x.toFixed(3);
