"use strict";
// Run with: node --test tests/
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../addon/keys.js"), "utf8");
const context = vm.createContext({ ExtensionCommon: { ExtensionAPI: class {} } });
const arrowAction = vm.runInContext(`${source}; arrowAction`, context);

const base = { foldersVisible: true, isAccount: false, collapsed: false,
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
