# Every Word Counts (website)

A static site, no build step.

- **Document a language:** tell a story, see what has been documented (vocabulary, Good–Turing, word-order beliefs and whether they come from the speaker or only from the Grambank prior), and answer the next question chosen by expected information gain. The record is kept in the browser and can be downloaded as JSON.
- **Picture puzzle:** one NACLO-style example of finding a number marker from pictures. Its likelihoods are assumptions set at the top of `assets/naclo.js`.
- **How it works:** the three research questions, their figures and limitations.

`data/model.json` and `data/grambank.json` (including each language's map position) are written by `pipeline/part1_grammar.py`; `data/land.json` is the Natural Earth 1:110m land outline (public domain) in the same Equal Earth projection; `figures/` are copied from `results/`.

Preview: `python3 -m http.server 8000` here, then open http://localhost:8000. When you change a script, bump the `?v=` number in `index.html` and in the `import` lines so browsers fetch the new file.
