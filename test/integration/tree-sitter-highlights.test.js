const { describe, beforeEach, afterEach, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { Point } = require("lumine");

const HIGHLIGHTS_PATH = path.join(__dirname, "../..", "grammars", "scss-highlights.scm");

describe("SCSS Tree-sitter highlights", () => {
  let editor;

  beforeEach(async () => {
    await lumine.packages.activatePackage("language-sass");
  });

  afterEach(() => editor?.destroy());

  async function setUp(text) {
    editor = await lumine.workspace.open("highlights.scss");
    editor.setText(text);
    await editor.getBuffer().languageMode.ready;
  }

  async function rawCaptures(startRow, endRow) {
    const query = await editor.getGrammar().getQuery("highlightsQuery");
    const root = editor.getSyntaxNodeAtBufferPosition([0, 0], (node) => !node.parent);
    const raw = query.captures(root, {
      startPosition: new Point(startRow, 0),
      endPosition: new Point(endRow, 0),
    });
    // Check bounded query work before resolving predicates across the document.
    assert.ok(raw.length <= 24);
    const nodes = new Set(raw.map(({ node }) => node.id));
    const groups = await editor.getGrammarQueryCaptureGroups("highlightsQuery");
    return groups
      .find(({ grammar }) => grammar === editor.getGrammar())
      .captures.filter(({ node }) => nodes.has(node.id));
  }

  it("preserves argument, variable, URL, and mixin-parameter scopes", async () => {
    const source = `@mixin generated($first, $second) {}
a {
  color: var(--accent, red);
  background: url(asset.png);
}`;
    await setUp(source);

    const scopesAt = (needle, occurrence = 0, offset = 0) => {
      let index = -1;
      for (let count = 0; count <= occurrence; count++) {
        index = source.indexOf(needle, index + 1);
      }
      const point = editor.getBuffer().positionForCharacterIndex(index + offset);
      return editor.scopeDescriptorForBufferPosition(point).getScopesArray();
    };

    assert.ok(
      scopesAt("generated(", 0, "generated".length).includes(
        "punctuation.definition.parameters.begin.brace.round.scss",
      ),
    );
    assert.ok(scopesAt(") {}").includes("punctuation.definition.parameters.end.brace.round.scss"));
    assert.ok(scopesAt("var").includes("support.function.var.css.scss"));
    assert.ok(scopesAt("--accent").includes("variable.css.scss"));
    assert.ok(scopesAt("red").includes("variable.css.scss"));
    assert.ok(scopesAt("asset.png").includes("string.unquoted.scss"));
    assert.ok(
      scopesAt("var(", 0, 3).includes("punctuation.definition.arguments.begin.bracket.round.scss"),
    );
    assert.ok(
      scopesAt("red)", 0, 3).includes("punctuation.definition.arguments.end.bracket.round.scss"),
    );
  });

  it("keeps large argument and parameter parents leaf-rooted with local tile captures", async () => {
    const argumentsSource = ["a {", "  color: fn("];
    for (let index = 0; index < 6000; index++) {
      argumentsSource.push(`    value${index}${index < 5999 ? "," : ""}`);
    }
    argumentsSource.push("  );", "}");
    await setUp(argumentsSource.join("\r\n"));

    let captures = await rawCaptures(3000, 3006);
    let localCaptures = captures.filter((capture) => capture.node.startPosition.row >= 3000);
    assert.ok(captures.length <= 24);
    assert.equal(localCaptures.length, 6);
    assert.equal(
      localCaptures.every((capture) => capture.node.startPosition.row < 3006),
      true,
    );

    const parametersSource = ["@mixin generated("];
    for (let index = 0; index < 6000; index++) {
      parametersSource.push(`  $value${index}${index < 5999 ? "," : ""}`);
    }
    parametersSource.push(") {}");
    editor.setText(parametersSource.join("\r\n"));
    await editor.getBuffer().languageMode.atTransactionEnd();

    captures = await rawCaptures(3000, 3006);
    assert.ok(captures.length <= 16);
    assert.equal(
      captures.every(
        (capture) =>
          capture.node.startPosition.row >= 3000 && capture.node.startPosition.row < 3006,
      ),
      true,
    );

    const query = fs.readFileSync(HIGHLIGHTS_PATH, "utf8");
    assert.ok(query.includes("(#is? test.childOfType arguments)"));
    assert.ok(query.includes('(#is? test.textAt "parent.previousNamedSibling var")'));
    assert.ok(query.includes('(#is? test.textAt "parent.previousNamedSibling url")'));
    assert.ok(query.includes("(#is? test.childOfType parameters)"));
    assert.doesNotMatch(query, /\(arguments\s+"\("/);
    assert.doesNotMatch(query, /\(parameters\s+"\("/);
  });
});
