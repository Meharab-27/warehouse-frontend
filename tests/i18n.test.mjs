import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import { bn } from "../.next/test/bn.js";
import { count, setWords, t } from "../.next/test/i18n.js";

/** Every fixed text the source passes to t() and count(), with its file. */
function used() {
  const found = new Map();
  const visible = (text) => /[A-Za-z]{2}/.test(text);
  const files = ["components", "lib"].flatMap((folder) =>
    readdirSync(`src/${folder}`)
      .filter((f) => /\.tsx?$/.test(f) && f !== "bn.ts")
      .map((f) => `src/${folder}/${f}`),
  );
  for (const file of files) {
    const source = ts.createSourceFile(
      file,
      readFileSync(file, "utf8"),
      ts.ScriptTarget.Latest,
      true,
      file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
    );
    const keep = (node) => {
      if (!node) return;
      if (ts.isStringLiteralLike(node)) {
        if (visible(node.text)) found.set(node.text, file);
      } else if (ts.isConditionalExpression(node)) {
        keep(node.whenTrue);
        keep(node.whenFalse);
      } else if (ts.isParenthesizedExpression(node)) keep(node.expression);
    };
    const visit = (node) => {
      if (ts.isCallExpression(node)) {
        const name = node.expression.getText();
        if (name === "t") keep(node.arguments[0]);
        if (name === "count") node.arguments.slice(1, 3).forEach(keep);
        // Validation messages and success notes are translated when shown.
        if (["fail", "notify", "step"].includes(name)) keep(node.arguments[0]);
      }
      if (
        ts.isPropertyAssignment(node) &&
        ["label", "hint", "note"].includes(node.name.getText()) &&
        ts.isStringLiteralLike(node.initializer) &&
        /^[A-Z]/.test(node.initializer.text)
      )
        keep(node.initializer);
      // Text placed straight in a tag never reaches the dictionary.
      if (
        ts.isJsxText(node) &&
        visible(node.text) &&
        !["StockFlow", "SKU", "3D", "PDF"].includes(node.text.trim())
      )
        assert.fail(`${file}: wrap "${node.text.trim()}" in t()`);
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return found;
}

test("every text on screen has a Bangla translation", () => {
  const missing = [...used()].filter(([text]) => !bn[text]);
  assert.deepEqual(missing, []);
});

test("translations keep their placeholders", () => {
  const names = (text) => (text.match(/\{\w+\}/g) ?? []).sort();
  for (const [english, bangla] of Object.entries(bn))
    assert.deepEqual(names(bangla), names(english), english);
});

test("English shows when a text or a language is missing", () => {
  assert.equal(t("Next bin: {code}", { code: "A-1" }), "Next bin: A-1");
  setWords(bn);
  assert.equal(t("Next bin: {code}", { code: "A-1" }), "পরের বিন: A-1");
  assert.equal(t("Message from the API"), "Message from the API");
  assert.equal(count(1, "1 bin found", "{n} bins found"), "1টি বিন পাওয়া গেছে");
  assert.equal(count(3, "1 bin found", "{n} bins found"), "3টি বিন পাওয়া গেছে");
  setWords();
});
