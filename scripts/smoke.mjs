import assert from "node:assert/strict";
import {
  VysualDocument,
  getCompletions,
  getLanguage,
  javascript,
  normalizeLineEndings,
  registerCompletionProvider,
  registerLanguage,
  tokenizeLine
} from "../src/index.js";

assert.equal(normalizeLineEndings("a\r\nb\rc"), "a\nb\nc");

const document = new VysualDocument("one");
let observed = null;
document.onDidChange((event) => {
  observed = event;
});
document.setValue("one\ntwo", "test");
assert.equal(document.version, 2);
assert.equal(document.lines.length, 2);
assert.equal(observed.source, "test");

registerLanguage(javascript());
const language = getLanguage("javascript");
const tokens = tokenizeLine("const total = add(1, 2); // ok", language);
assert(tokens.some((token) => token.className === "vys-token-keyword"));
assert(tokens.some((token) => token.className === "vys-token-function"));
assert(tokens.some((token) => token.className === "vys-token-comment"));

const disposable = registerCompletionProvider("javascript", {
  provideCompletionItems({ word }) {
    return [{ label: `${word}Result` }];
  }
});
const completions = await getCompletions("javascript", {
  value: "con",
  position: { lineNumber: 1, column: 4, offset: 3 },
  word: "con"
});
assert.equal(completions[0].label, "conResult");
disposable.dispose();

console.log("Vysual smoke tests passed.");
