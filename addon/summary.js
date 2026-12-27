"use strict";

// Colors the summary Thunderbird shows when several emails are selected, or a
// closed conversation. Thunderbird gives its theme to the pages around it but
// not to this one, so this connects it to Thunderbird's own theme updates.
// It does not read the emails listed there.

const SUMMARY_PAGE = "chrome://messenger/content/multimessageview.xhtml";
const PAGE_CREATED = ["chrome-document-global-created", "content-document-global-created"];

function followTheme(win) {
  if (win.document?.documentURI !== SUMMARY_PAGE || win.omabirdFollowsTheme) return;
  win.omabirdFollowsTheme = true;
  const { LightweightThemeConsumer } = ChromeUtils.importESModule(
    "resource://gre/modules/LightweightThemeConsumer.sys.mjs");
  new LightweightThemeConsumer(win.document);
}

this.omabirdSummary = class extends ExtensionCommon.ExtensionAPI {
  onStartup() {
    for (const topic of PAGE_CREATED) Services.obs.addObserver(this, topic);
    // Summaries in windows and tabs that were open before the add-on started.
    for (const win of Services.wm.getEnumerator("mail:3pane")) {
      for (const tab of win.document.getElementById("tabmail")?.tabInfo ?? []) {
        const page = tab.chromeBrowser?.contentWindow?.multiMessageBrowser?.contentWindow;
        if (page?.document.readyState === "loading") this.observe(page);
        else if (page) followTheme(page);
      }
    }
  }

  observe(win) {
    win.addEventListener("DOMContentLoaded", () => followTheme(win), { once: true });
  }

  onShutdown(isAppShutdown) {
    if (isAppShutdown) return;
    // Open summaries go back to normal by themselves when the theme goes away.
    for (const topic of PAGE_CREATED) Services.obs.removeObserver(this, topic);
    Services.obs.notifyObservers(null, "startupcache-invalidate");
  }

  getAPI() {
    return { omabirdSummary: {} };
  }
};
