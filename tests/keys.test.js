"use strict";
// Run with: node --test tests/
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../addon/keys.js"), "utf8");
const context = vm.createContext({ ExtensionCommon: { ExtensionAPI: class {} } });
const { arrowAction, paneAction } = vm.runInContext(`${source}; ({ arrowAction, paneAction })`, context);

const base = { iconsVisible: true, atTop: false, foldersVisible: true, isAccount: false, collapsed: false,
  threadClosed: false, inThread: false, messageVisible: true };
const check = (key, state, expected) =>
  assert.equal(arrowAction(`Arrow${key}`, { ...base, ...state }), expected);

test("Right goes from folders to emails to the open email", () => {
  check("Right", { place: "folders" }, "mails");
  check("Right", { place: "mails" }, "message");
  check("Right", { place: "message" }, "native");
});

test("Left goes back", () => {
  check("Left", { place: "message" }, "mails");
  check("Left", { place: "mails" }, "folders");
  check("Left", { place: "folders" }, "native");
  check("Left", { place: "account" }, "folders");
});

test("opening and closing accounts, folders and threads still works", () => {
  check("Right", { place: "folders", isAccount: true }, "native");
  check("Right", { place: "folders", collapsed: true }, "native");
  check("Right", { place: "mails", threadClosed: true }, "native");
  check("Left", { place: "mails", inThread: true }, "native");
});

test("Up and Down are only used when nothing has the focus", () => {
  for (const key of ["Up", "Down"]) {
    for (const place of ["folders", "mails", "message", "account", "other"]) {
      check(key, { place }, "native");
    }
    check(key, { place: "nowhere" }, "folders");
  }
});

test("hidden panes are skipped", () => {
  check("Left", { place: "mails", foldersVisible: false }, "native");
  check("Down", { place: "nowhere", foldersVisible: false }, "mails");
  check("Right", { place: "mails", messageVisible: false }, "native");
});

test("search boxes and toolbars keep their arrow keys", () => {
  for (const key of ["Left", "Right", "Up", "Down"]) check(key, { place: "other" }, "native");
});

test("Left at the top of the folder list goes to the icon bar", () => {
  check("Left", { place: "folders", atTop: true }, "icons");
  check("Left", { place: "folders", atTop: true, iconsVisible: false }, "native");
});

test("other tabs: moving between their lists", () => {
  const panes = here => [0, 1, 2].map(i => ({ focused: i === here, leftFree: true, rightFree: true }));
  assert.equal(paneAction("ArrowRight", panes(0), false, true), 1);
  assert.equal(paneAction("ArrowRight", panes(2), false, true), "native");
  assert.equal(paneAction("ArrowLeft", panes(2), false, true), 1);
  assert.equal(paneAction("ArrowLeft", panes(0), false, true), "icons");
  assert.equal(paneAction("ArrowLeft", panes(0), false, false), "native");
  for (const key of ["ArrowUp", "ArrowDown"]) assert.equal(paneAction(key, panes(1), false, true), "native");
});

test("other tabs: a list that uses the key itself keeps it", () => {
  const panes = [{ focused: false }, { focused: true, leftFree: false, rightFree: false }, {}];
  assert.equal(paneAction("ArrowLeft", panes, false, true), "native");
  assert.equal(paneAction("ArrowRight", panes, false, true), "native");
});

test("other tabs: without focus, any arrow goes to the first list", () => {
  assert.equal(paneAction("ArrowDown", [{}, {}], true, true), 0);
  assert.equal(paneAction("ArrowDown", [], true, true), "native");
  assert.equal(paneAction("ArrowDown", [{}, {}], false, true), "native");
});

test("every shortcut in the manifest is handled", () => {
  const { commands } = JSON.parse(fs.readFileSync(path.join(__dirname, "../addon/manifest.json")));
  for (const name of Object.keys(commands)) assert.ok(source.includes(`command === "${name}"`), name);
});
