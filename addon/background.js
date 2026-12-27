"use strict";

const HOST = "org.omarchy.omabird";
let painted = {}; // tabId -> CSS currently inserted in that tab
let palette = null;
let colorMail = true; // the switch on the options page
let retry = 1000;

// Everything that changes colors runs one at a time and in order. Otherwise a
// theme change and a newly opened email can overwrite each other's CSS.
let queue = Promise.resolve();
function enqueue(job) {
  queue = queue.then(job).catch(console.error);
  return queue;
}

// When an email is replaced while we are changing it, Thunderbird sometimes
// never answers. Stop waiting then, so the queue keeps moving.
function answered(promise) {
  return Promise.race([promise, new Promise(resolve => setTimeout(resolve, 1000))]);
}

// Kept in session storage because Thunderbird may suspend this script and run
// it again while tabs still contain our CSS.
function savePainted() {
  return browser.storage.session.set({ painted });
}

async function unpaint(tabId) {
  const css = painted[tabId];
  if (!css) return;
  delete painted[tabId];
  await answered(browser.scripting.removeCSS({ target: { tabId }, css, origin: "USER" }))
    .catch(() => {});
}

async function paint(tabId) {
  await unpaint(tabId);
  const css = bodyCss(palette);
  painted[tabId] = css;
  try {
    await answered(browser.scripting.insertCSS({ target: { tabId }, css, origin: "USER" }));
  } catch {
    delete painted[tabId]; // tab closed or showing something else
  }
}

async function apply(next) {
  if (!validPalette(next)) {
    console.error("Omabird: ignored an invalid palette");
    return;
  }
  palette = next;
  await browser.theme.update(toTheme(palette));
  for (const tabId of Object.keys(painted)) await paint(Number(tabId));
  await savePainted();
  await browser.storage.local.set({ palette });
}

// Ask emails and compose windows that are already open to report themselves.
async function scanOpenTabs() {
  for (const tab of await browser.tabs.query({})) {
    if (!["mail", "messageDisplay", "messageCompose"].includes(tab.type)) continue;
    await answered(browser.scripting
      .executeScript({ target: { tabId: tab.id }, files: ["body.js"] }))
      .catch(() => {}); // no email open in this tab
  }
}

function connect() {
  const port = browser.runtime.connectNative(HOST);
  port.onMessage.addListener(message => {
    retry = 1000;
    enqueue(() => apply(message.palette));
  });
  port.onDisconnect.addListener(() => {
    console.error("Omabird: helper disconnected", port.error?.message ?? "");
    setTimeout(connect, retry);
    retry = Math.min(retry * 2, 30000);
  });
}

browser.runtime.onMessage.addListener((message, sender) => {
  if (message.type !== "body-ready" || !sender.tab) return;
  enqueue(async () => {
    // A quick switch between emails can leave our CSS in a designed one, so
    // always take it out before deciding.
    if (palette && colorMail && !message.designed) await paint(sender.tab.id);
    else await unpaint(sender.tab.id);
    await savePainted();
  });
});

browser.tabs.onRemoved.addListener(tabId => enqueue(() => {
  delete painted[tabId];
  return savePainted();
}));

browser.commands.onCommand.addListener(command => {
  if (command === "next-account") browser.omabirdKeys.moveAccount(1);
  if (command === "previous-account") browser.omabirdKeys.moveAccount(-1);
});

// Separate from the color queue, so neither feature can hold up the other.
async function applyKeyboard() {
  const { keyboard } = await browser.storage.local.get("keyboard");
  await browser.omabirdKeys.setEnabled(keyboard !== false);
}

browser.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.keyboard) applyKeyboard().catch(console.error);
  if (area !== "local" || !changes.colorMail) return;
  enqueue(async () => {
    colorMail = changes.colorMail.newValue !== false;
    if (colorMail) return scanOpenTabs();
    for (const tabId of Object.keys(painted)) await unpaint(Number(tabId));
    await savePainted();
  });
});

async function start() {
  painted = (await browser.storage.session.get("painted")).painted ?? {};
  const stored = await browser.storage.local.get(["palette", "colorMail"]);
  colorMail = stored.colorMail !== false;
  if (stored.palette) await apply(stored.palette);
  for (const [id, api] of [
    ["omabird-message", browser.scripting.messageDisplay],
    ["omabird-compose", browser.scripting.compose],
  ]) {
    await api.unregisterScripts({ ids: [id] }).catch(() => {});
    await api.registerScripts([{ id, js: ["body.js"], runAt: "document_end" }]);
  }
  connect();
  await scanOpenTabs();
}
// Without this listener Thunderbird does not run this script after a restart.
browser.runtime.onStartup.addListener(() => {});
applyKeyboard().catch(console.error);
enqueue(start);
