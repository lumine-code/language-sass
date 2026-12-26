const { describe, beforeEach, afterEach, it } = require("node:test");
const assert = require("node:assert/strict");
describe("SCSS parenthesized indentation", () => {
  let editor;

  beforeEach(async () => {
    await lumine.packages.activatePackage("language-sass");
    editor = await lumine.workspace.open("parentheses.scss");
    editor.setTabLength(2);
  });

  afterEach(() => editor.destroy());

  for (const source of [
    "$options: (\ncolor: red,\nsize: large\n);",
    "$sizes: (\nsmall,\nlarge\n);",
    "@mixin demo(\n$first,\n$second\n) {}",
    ".card {\ncolor: mix(\nred,\nblue\n);\n}",
  ]) {
    it(`indents and closes the multiline group in ${source.split("\n")[0]}`, async () => {
      editor.setText(source);
      assert.equal(await editor.whenGrammarSettled(), true);
      assert.equal(editor.languageMode.tree.rootNode.hasError, false);
      const groupRow = source.startsWith(".card") ? 1 : 0;
      assert.equal(editor.suggestedIndentForBufferRow(groupRow + 1), 1);
      await editor.autoIndentBufferRows(0, editor.getLineCount() - 1);
      const depth = groupRow + 1;
      assert.equal(editor.indentationForBufferRow(groupRow + 1), depth);
      assert.equal(editor.indentationForBufferRow(groupRow + 2), depth);
      assert.equal(editor.indentationForBufferRow(groupRow + 3), groupRow);
    });
  }
});
