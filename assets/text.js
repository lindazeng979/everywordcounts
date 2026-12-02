// Plain-language wording for the seven patterns. A = the first word listed comes first.

export const PATTERNS = {
  adj_noun: { name: "Describing words", example: "a big house", first: "the describing word", second: "the thing" },
  num_noun: { name: "Numbers", example: "three goats", first: "the number", second: "the thing counted" },
  dem_noun: { name: "“This” and “that”", example: "this tree", first: "“this/that”", second: "the thing" },
  poss_noun: { name: "Owners", example: "the farmer’s field", first: "the owner", second: "the thing owned" },
  subj_verb: { name: "Who did it", example: "the dog slept", first: "the one doing it", second: "the action" },
  obj_verb: { name: "What it was done to", example: "cooked rice", first: "the thing acted on", second: "the action" },
  adposition: { name: "Words like “in” and “with”", example: "in the house", first: "the word like “in”", second: "the thing" },
};
export const KEYS = Object.keys(PATTERNS);

export function hypothesis(key, i) {
  const p = PATTERNS[key];
  return [`${p.first} usually comes before ${p.second}`, `${p.first} usually comes after ${p.second}`, "both orders are common"][i];
}

// Three phrases per question: the base, then one with the first word changed, then one with the second changed.
// meaning = [first word, second word, its replacement in phrase 2, its replacement in phrase 3]
export const QUESTIONS = {
  num_noun: [{ phrases: ["three goats", "two goats", "three children"], pics: ["🐐🐐🐐", "🐐🐐", "🧒🧒🧒"], meaning: ["three", "goats"] },
    { phrases: ["two houses", "five houses", "two dogs"], pics: ["🏠🏠", "🏠🏠🏠🏠🏠", "🐕🐕"], meaning: ["two", "houses"] }],
  adj_noun: [{ phrases: ["a big house", "a small house", "a big dog"], pics: ["🏠⬆️", "🏠⬇️", "🐕⬆️"], meaning: ["big", "house"] },
    { phrases: ["a red cloth", "a white cloth", "a red fish"], pics: ["🧣🔴", "🧣⚪", "🐟🔴"], meaning: ["red", "cloth"] }],
  dem_noun: [{ phrases: ["this tree (near you)", "that tree (far away)", "this dog (near you)"], pics: ["👉🌳", "🌳 ……👉", "👉🐕"], meaning: ["this", "tree"] },
    { phrases: ["this house", "that house", "this child"], pics: ["👉🏠", "🏠 ……👉", "👉🧒"], meaning: ["this", "house"] }],
  poss_noun: [{ phrases: ["the farmer’s field", "the child’s field", "the farmer’s house"], pics: ["👨‍🌾 ➜ 🌾", "🧒 ➜ 🌾", "👨‍🌾 ➜ 🏠"], meaning: ["farmer’s", "field"] },
    { phrases: ["the chief’s dog", "the woman’s dog", "the chief’s house"], pics: ["👑 ➜ 🐕", "👩 ➜ 🐕", "👑 ➜ 🏠"], meaning: ["chief’s", "dog"] }],
  subj_verb: [{ phrases: ["the dog slept", "the child slept", "the dog ran"], pics: ["🐕💤", "🧒💤", "🐕💨"], meaning: ["dog", "slept"] },
    { phrases: ["the rain fell", "the fruit fell", "the rain stopped"], pics: ["🌧️⬇️", "🥭⬇️", "🌧️✋"], meaning: ["rain", "fell"] }],
  obj_verb: [{ phrases: ["the woman cooked rice", "the woman cooked fish", "the woman ate rice"], pics: ["👩‍🍳🍚", "👩‍🍳🐟", "👩🍽️🍚"], meaning: ["rice", "cooked"] },
    { phrases: ["the boy saw the dog", "the boy saw the bird", "the boy fed the dog"], pics: ["👦👀🐕", "👦👀🐦", "👦🍖🐕"], meaning: ["dog", "saw"] }],
  adposition: [{ phrases: ["in the house", "under the house", "in the boat"], pics: ["🧍 in 🏠", "🧍 under 🏠", "🧍 in ⛵"], meaning: ["in", "house"] },
    { phrases: ["with my friend", "without my friend", "with my mother"], pics: ["🧍🤝🧍", "🧍 🚫 🧍", "🧍🤝👩"], meaning: ["with", "friend"] }],
};

export const STORY_PROMPTS = ["A childhood memory", "How a meal is prepared", "A typical day", "A place that matters to you", "A story your elders told"];
