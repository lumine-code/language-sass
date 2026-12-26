const { describe, beforeEach, it } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");

const fixture = (name) => path.join(__dirname, "../../spec/fixtures", "grammar", name);

describe("Sass family Tree-sitter grammars", () => {
  beforeEach(async () => {
    await lumine.packages.activatePackage("language-sass");
  });

  it("selects only the Sass and SCSS Wasm roots", () => {
    const sass = lumine.grammars.grammarForScopeName("source.sass");
    const scss = lumine.grammars.grammarForScopeName("source.css.scss");
    const sassdoc = lumine.grammars.grammarForScopeName("source.sassdoc");

    assert.equal(sass.constructor.name, "TreeSitterGrammar");
    assert.equal(scss.constructor.name, "TreeSitterGrammar");
    assert.equal(sassdoc.constructor.name, "TreeSitterGrammar");
    assert.deepEqual(sass.fileTypes, ["sass"]);
    assert.deepEqual(scss.fileTypes, ["scss"]);
    assert.deepEqual(sassdoc.fileTypes, []);
  });

  it("passes annotated Sass and SCSS query checks", async () => {
    await runGrammarTests(fixture("test.sass"), /\/\//);
    await runGrammarTests(fixture("test.scss"), /\/\//);
  });

  it("folds and indents an indented Sass rule", async () => {
    const editor = await lumine.workspace.open();
    editor.setGrammar(lumine.grammars.grammarForScopeName("source.sass"));
    editor.setText(".card\n  color: red\n");
    await editor.languageMode.ready;

    assert.equal(editor.isFoldableAtBufferRow(0), true);
    assert.equal(editor.suggestedIndentForBufferRow(1), 1);
  });

  it("injects SassDoc into SCSS and its example language into SassDoc", async () => {
    const editor = await lumine.workspace.open();
    const text = `/// @param {String} $name - See https://example.com
/// @example scss - Demo
///   .demo { color: red; }
///   .next { width: 0; }
@mixin demo($name) { color: red; }`;
    editor.setGrammar(lumine.grammars.grammarForScopeName("source.css.scss"));
    editor.setText(text);
    await editor.languageMode.ready;

    const scopesAt = (needle, offset = 0) => {
      const index = text.indexOf(needle) + offset;
      const point = editor.getBuffer().positionForCharacterIndex(index);
      return editor.scopeDescriptorForBufferPosition(point).getScopesArray();
    };

    assert.ok(scopesAt("param").includes("storage.type.class.sassdoc"));
    assert.ok(scopesAt("String").includes("entity.name.type.sassdoc"));
    assert.ok(scopesAt(".demo", 1).includes("entity.other.attribute-name.class.scss"));
    assert.ok(scopesAt(".next", 1).includes("entity.other.attribute-name.class.scss"));
    const examples = editor.languageMode
      .getAllInjectionLayers()
      .filter((layer) => layer.grammar.scopeName === "source.css.scss");
    assert.equal(examples.length, 1);
    assert.equal(examples[0].tree.rootNode.hasError, false);
  });

  it("combines only SassDoc comments in indented Sass", async () => {
    const editor = await lumine.workspace.open();
    const text = `// ordinary comment
/// @param {Color} $accent - Theme color
/// @return {Color} - Theme color
=theme($accent)
  color: $accent`;
    editor.setGrammar(lumine.grammars.grammarForScopeName("source.sass"));
    editor.setText(text);
    await editor.languageMode.ready;

    const index = text.indexOf("param");
    const point = editor.getBuffer().positionForCharacterIndex(index);
    assert.ok(
      editor
        .scopeDescriptorForBufferPosition(point)
        .getScopesArray()
        .includes("storage.type.class.sassdoc"),
    );
    const layers = editor.languageMode
      .getAllInjectionLayers()
      .filter((layer) => layer.grammar.scopeName === "source.sassdoc");
    assert.equal(layers.length, 1);
    const ranges = layers[0].getCurrentRanges().map((range) => editor.getTextInBufferRange(range));
    assert.equal(
      ranges.some((text) => text.includes("ordinary comment")),
      false,
    );
    assert.ok(ranges.join("").includes("@param"));
    assert.ok(ranges.join("").includes("@return"));
  });
});

describe("Sass injection boundaries", () => {
  beforeEach(async () => {
    await lumine.packages.activatePackage("language-sass");
  });

  it("keeps indented host comments and SassDoc text in disjoint static layers", async () => {
    const fs = require("fs");
    for (const name of ["language-hyperlink", "language-todo"]) {
      const sibling = path.resolve(__dirname, "../../..", name);
      await lumine.packages.activatePackage(fs.existsSync(sibling) ? sibling : name);
    }
    const editor = await lumine.workspace.open();
    editor.setGrammar(lumine.grammars.grammarForScopeName("source.sass"));
    editor.setText(
      "// TODO https://example.com/plain\n" +
        "/// @param {String} $name - TODO https://example.com/docs\n" +
        ".card\n  color: red\n",
    );
    await editor.languageMode.ready;
    await editor.languageMode.atGrammarSettlement();
    const annotations = editor.languageMode
      .getAllInjectionLayers()
      .filter((layer) => ["text.todo", "text.hyperlink"].includes(layer.grammar.scopeName));
    const host = annotations.filter((layer) => layer.depth === 1);
    assert.equal(host.length, 2);
    assert.equal(
      host.every((layer) => layer.getCurrentRanges()[0].start.row === 0),
      true,
    );
    const documentation = annotations.filter((layer) => layer.depth === 2);
    assert.equal(documentation.length, 2);
    assert.equal(
      documentation.every((layer) => layer.getCurrentRanges()[0].start.row === 1),
      true,
    );
    editor.destroy();
  });
});
