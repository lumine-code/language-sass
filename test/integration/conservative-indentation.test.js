const { describe, beforeEach, afterEach, it } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

describe("language-sass conservative indentation", () => {
  let editor;

  beforeEach(async () => {
    const pack = await lumine.packages.activatePackage(path.resolve(__dirname, "../.."));
    for (const grammar of pack.grammars) {
      if (grammar.queryPaths?.indentsQuery) await grammar.getQuery("indentsQuery");
    }
    editor = await lumine.workspace.open();
    editor.setGrammar(lumine.grammars.grammarForScopeName("source.sass"));
    editor.update({ tabLength: 2, softTabs: true });
  });

  afterEach(() => editor?.destroy());

  async function setText(source) {
    editor.setText(source);
    assert.equal(await editor.whenGrammarSettled(), true);
  }

  async function enter(source, expected, row = 0) {
    await setText(source);
    editor.setCursorBufferPosition([row, Infinity]);
    editor.insertText("\n", { autoIndent: true, autoIndentNewline: true });
    await editor.whenGrammarSettled();
    assert.equal(editor.lineTextForBufferRow(row + 1), " ".repeat(expected), source);
    assert.equal(editor.getCursorBufferPosition().column, expected, source);
  }

  it("does not guess a block after mixin calls or unknown directives", async () => {
    for (const source of [
      "@include reset",
      "@include reset()",
      "+reset",
      "@extend .base",
      "@use 'base'",
      "@layer reset, base",
      "@custom value",
    ])
      await enter(source, 0);
  });

  it("still indents selectors and definite control-flow headers", async () => {
    for (const source of [".card", "@if $ready", "@mixin reset", "@function size($value)"])
      await enter(source, 2);
  });

  it("preserves existing Sass block boundaries during explicit reindent", async () => {
    const source = ".card\n  color: red\n.other\n  color: blue\n  @include reset\n  margin: 0\n";
    await setText(source);
    await editor.autoIndentBufferRows(0, editor.getLastBufferRow());
    assert.equal(editor.getText(), source);
  });

  it("keeps indented one-line mixin operations at the current level", async () => {
    await enter(".card\n  @include reset", 2, 1);
  });

  it("continues to indent SCSS delimiters and preserves its comment content", async () => {
    editor.setGrammar(lumine.grammars.grammarForScopeName("source.css.scss"));
    await enter(".card {", 2);
    await enter(".card { color: red; }", 0);
    await setText(".card {\n  /* head\n       aligned\n  */\n}");
    await editor.autoIndentBufferRows(0, 4);
    assert.equal(editor.lineTextForBufferRow(2), "       aligned");
  });

  it("does not treat unfinished SCSS property strings as nested blocks", async () => {
    editor.setGrammar(lumine.grammars.grammarForScopeName("source.css.scss"));
    for (const source of [
      '.card {\n  content: "{',
      ".card {\n  content: 'text {",
      ".card {\n  content: \"it's {",
      '.card {\n  content: "escaped \\" {',
      '.card {\n  content: "{ trailing',
      '.card {\n  $value: "{',
      '.card {\n  content: var(--label, "{',
      '.card {\n  content: attr(data-label, "{',
      '.card {\n  content: fn("first", "{',
      '.card {\n  background: url("{',
    ])
      await enter(source, 2, 1);
    await enter('.card {\n  &[data-name="card"] {', 4, 1);
  });
});
