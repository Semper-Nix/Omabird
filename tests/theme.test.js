"use strict";
// Run with: node --test tests/
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { execFileSync } = require("node:child_process");

const source = fs.readFileSync(path.join(__dirname, "../addon/theme.js"), "utf8");
const { REQUIRED, validPalette, contrast, toTheme, bodyCss } = vm.runInThisContext(
  `(() => { ${source}; return { REQUIRED, validPalette, contrast, toTheme, bodyCss }; })()`);

const good = {
  mode: "dark", background: "#1a1b26", dark_background: "#13141c", lighter_background: "#24283b",
  foreground: "#a9b1d6", dark_foreground: "#565f89", bright_foreground: "#c0caf5",
  muted: "#414868", selection: "#292e42", accent: "#7aa2f7",
};

test("accepts a complete palette and rejects broken ones", () => {
  assert.equal(validPalette(good), true);
  for (const bad of [null, undefined, {}, { ...good, mode: "blue" }, { ...good, accent: "" },
    { ...good, accent: "red" }, { ...good, accent: "#fff" }, { ...good, accent: "#7aa2f7; }" }]) {
    assert.equal(validPalette(bad), false, JSON.stringify(bad));
  }
  for (const key of REQUIRED) {
    const { [key]: _, ...missing } = good;
    assert.equal(validPalette(missing), false, key);
  }
});

test("every experiment color is declared in the manifest and used in the stylesheet", () => {
  const addon = path.join(__dirname, "../addon");
  const declared = JSON.parse(fs.readFileSync(`${addon}/manifest.json`)).theme_experiment.colors;
  const css = fs.readFileSync(`${addon}/experiment.css`, "utf8");
  const sent = Object.keys(toTheme(good).colors).filter(k => k.startsWith("omarchy_"));
  assert.deepEqual(sent.sort(), Object.keys(declared).sort());
  for (const name of new Set(css.match(/--omarchy-[a-z-]+/g))) {
    assert.ok(Object.values(declared).includes(name), name);
  }
});

const themes = [path.join(process.env.OMARCHY_PATH ?? "/usr/share/omarchy", "themes"),
  path.join(process.env.HOME, ".config/omarchy/themes")]
  .filter(dir => fs.existsSync(dir))
  .flatMap(dir => fs.readdirSync(dir).map(name => path.join(dir, name, "colors.toml")))
  .filter(file => fs.existsSync(file));

test("Omarchy themes were found", () => assert.ok(themes.length > 0));

for (const file of themes) {
  test(`readable text: ${path.basename(path.dirname(file))}`, () => {
    const out = execFileSync("omarchy-theme-color", ["--file", file, "--all"], { encoding: "utf8" });
    const p = Object.fromEntries(out.split("\n").filter(Boolean).map(line => line.split("\t")));
    assert.ok(validPalette(p));
    const c = toTheme(p).colors;
    for (const [bg, fg] of [
      ["frame", "tab_background_text"], ["toolbar", "toolbar_text"],
      ["toolbar_field", "toolbar_field_text"], ["popup", "popup_text"],
      ["popup_highlight", "popup_highlight_text"], ["sidebar", "sidebar_text"],
      ["omarchy_base", "omarchy_text"], ["omarchy_base", "omarchy_link"],
      ["omarchy_accent", "omarchy_accent_text"], ["omarchy_light", "omarchy_text"],
      ["omarchy_dark", "omarchy_text"], ["omarchy_selection", "omarchy_text"],
    ]) {
      const ratio = contrast(c[bg], c[fg]);
      assert.ok(ratio >= 4.5, `${fg} ${c[fg]} on ${bg} ${c[bg]}: ${ratio.toFixed(2)}`);
    }
    for (const [, fg] of bodyCss(p).matchAll(/[ {]color: (#\w{6})/g)) {
      assert.ok(contrast(p.background, fg) >= 4.5, `email color ${fg}`);
    }
  });
}
