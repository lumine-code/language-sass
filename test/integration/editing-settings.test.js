const { describe, beforeEach, afterEach, it } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

describe("Sass editing pairs", () => {
  let editor;

  beforeEach(async () => {
    const pack = await lumine.packages.activatePackage(path.resolve(__dirname, "../.."));
    await pack.resourceLoadPromise;
    await lumine.packages.activatePackage("bracket-matcher");
    editor = await lumine.workspace.open();
    editor.update({ autoIndent: false });
  });

  afterEach(() => editor?.destroy());

  it("pairs stylesheet syntax without adding backticks or prose smart quotes", async () => {
    for (const scope of ["source.sass", "source.css.scss"]) {
      editor.setGrammar(lumine.grammars.grammarForScopeName(scope));
      for (const [typed, expected] of [
        ["(", "()"],
        ["[", "[]"],
        ["{", "{}"],
        ['"', '""'],
        ["'", "''"],
        ["`", "`"],
        ["“", "“"],
      ]) {
        editor.setText("");
        assert.equal(await editor.whenGrammarSettled(), true);
        editor.setCursorBufferPosition([0, 0]);
        await editor.insertText(typed);
        await editor.whenGrammarSettled();
        assert.equal(editor.getText(), expected, scope + typed);
      }
    }
  });
});
