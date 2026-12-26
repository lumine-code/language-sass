const { describe, beforeEach, afterEach, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

describe("Stylesheet structural snippets", () => {
  let editor, service, packagePath, lease;

  beforeEach(async (t) => {
    for (const method of ["openExternal", "openPath", "showItemInFolder", "openApplication"])
      t.mock.method(lumine.shell, method, async () => {});
    t.mock.method(lumine.application, "openWindow", async () => {});
    t.mock.method(lumine.clipboard, "read", async () => "");
    packagePath = (await lumine.packages.activatePackage("language-sass")).path;
    lease = lumine.packages.serviceHub.consume("snippets", "^1.0.0", (provider) => {
      service = provider;
    });
    const main = (await lumine.packages.activatePackage("snippets")).mainModule;
    await main.waitForSnippetsLoaded();
    editor = await lumine.workspace.open();
  });

  afterEach(() => {
    editor?.destroy();
    lease?.dispose();
    editor = service = packagePath = lease = null;
  });

  async function expand(file, scope, name) {
    editor.setText("");
    editor.setGrammar(lumine.grammars.grammarForScopeName(scope));
    await editor.languageMode.ready;
    const data = JSON.parse(fs.readFileSync(path.join(packagePath, "snippets", file), "utf8"));
    await service.insertSnippet(data[`.${scope}`][name].body, editor);
    await editor.languageMode.atTransactionEnd();
  }

  it("inserts an ordinary SCSS important suffix with no stray characters or placeholder text", async () => {
    await expand("scss.json", "source.css.scss", "!important");
    assert.equal(editor.getText(), "!important;");
  });

  it("declares a SCSS function when the function snippet is expanded", async () => {
    for (const file of ["scss.json", "language-sass.json"]) {
      await expand(file, "source.css.scss", "@function");
      assert.ok(editor.getText().includes("@function name"));
      assert.equal(
        editor.languageMode.tree.rootNode.descendantsOfType("function_statement").length,
        1,
      );
      assert.equal(editor.languageMode.tree.rootNode.hasError, false, file);
    }
  });

  it("uses indentation for Sass mixins and functions", async () => {
    for (const name of ["@mixin", "@function"]) {
      await expand("language-sass.json", "source.sass", name);
      if (name === "@mixin") {
        lumine.commands.dispatch(editor.getElement(), "snippets:next-tab-stop");
        editor.insertText("color: red\n");
        await editor.languageMode.atTransactionEnd();
      }
      assert.ok(!editor.getText().includes("{"));
      assert.ok(!editor.getText().includes("}"));
      assert.equal(
        editor.languageMode.tree.rootNode.hasError,
        false,
        `${name}: ${editor.getText()}`,
      );
    }
  });

  it("preserves an ordinary SCSS mixin scaffold", async () => {
    await expand("language-sass.json", "source.css.scss", "@mixin");
    assert.ok(editor.getText().includes("@mixin name {"));
    assert.equal(editor.languageMode.tree.rootNode.descendantsOfType("mixin_statement").length, 1);
    assert.equal(editor.languageMode.tree.rootNode.hasError, false);
  });
});
