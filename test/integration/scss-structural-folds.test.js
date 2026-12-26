const { describe, beforeEach, afterEach, it } = require("node:test");
const assert = require("node:assert/strict");
describe("SCSS structural folds", () => {
  let editor;
  beforeEach(async () => {
    await lumine.packages.activatePackage("language-sass");
    editor = await lumine.workspace.open("folds.scss");
  });
  afterEach(() => editor.destroy());

  for (const source of [
    "@mixin panel {\ncolor: red;\nwidth: 1px;\n}",
    "$options: (\ncolor: red,\nwidth: 1px\n);",
    "/* multi-line\ncomment body\nlast line */",
  ]) {
    it(`folds an unindented ${source.split("\n")[0]}`, async () => {
      editor.setText(source);
      assert.equal(await editor.whenGrammarSettled(), true);
      assert.equal(editor.languageMode.tree.rootNode.hasError, false);
      assert.equal(editor.isFoldableAtBufferRow(0), true);
    });
  }
});
