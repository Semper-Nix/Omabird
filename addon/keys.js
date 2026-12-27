"use strict";
/* global ExtensionCommon, Services, Ci, ChromeUtils */

// Runs inside Thunderbird itself, because normal add-on features cannot see
// plain arrow keys or move the focus. It only reads which list is focused,
// never the text of an email.

const MAIN_WINDOW = "chrome://messenger/content/messenger.xhtml";

/**
 * Decides what an arrow key does. "native" leaves the key to Thunderbird.
 * `place` is where the focus is: folders, mails, message, account (the account
 * page), nowhere, or other.
 */
function arrowAction(key, state) {
  const { place } = state;
  const start = state.foldersVisible ? "folders" : "mails";
  if (place === "nowhere") return start;
  if (key === "ArrowRight") {
    if (place === "folders" && !state.isAccount && !state.collapsed) return "mails";
    if (place === "mails" && !state.threadClosed && state.messageVisible) return "message";
  }
  if (key === "ArrowLeft") {
    if (place === "message") return "mails";
    if (place === "account" && state.foldersVisible) return "folders";
    if (place === "mails" && !state.inThread && state.foldersVisible) return "folders";
  }
  return "native";
}

/** The mail tab in front, or null if another kind of tab or a dialog is. */
function currentPane(win) {
  const tabmail = win.document.getElementById("tabmail");
  if (!tabmail || tabmail.globalOverlay) return null;
  const tab = tabmail.currentTabInfo;
  if (tab?.mode?.name !== "mail3PaneTab") return null;
  const pane = tab.chromeBrowser?.contentWindow;
  return pane?.folderTree && pane.threadTree?.table?.body ? pane : null;
}

const nothingFocused = doc =>
  !doc.activeElement || [doc.body, doc.documentElement].includes(doc.activeElement);

function messageBody(pane) {
  if (!pane.paneLayout.messagePaneVisible || !pane.messageBrowser || pane.messageBrowser.hidden) {
    return null;
  }
  return pane.messageBrowser.contentWindow?.getMessagePaneBrowser?.() ?? null;
}

function readState(win, pane) {
  const body = messageBody(pane);
  const row = pane.folderTree.selectedRow;
  const { threadTree, gDBView: view } = pane;
  const index = threadTree.selectedIndex;
  const isThread = !!view && index >= 0 && index < view.rowCount && view.isContainer(index);
  const threadOpen = isThread && view.isContainerOpen(index);

  let place = "other";
  const focused = pane.document.activeElement;
  if (nothingFocused(win.document)) place = "nowhere";
  else if (win.document.activeElement === pane.browsingContext.embedderElement) {
    if (nothingFocused(pane.document)) place = "nowhere";
    else if (focused === pane.folderTree) place = "folders";
    else if (focused === threadTree.table.body) place = "mails";
    else if (focused === pane.accountCentralBrowser) place = "account";
    else if (body && focused === pane.messageBrowser &&
      pane.messageBrowser.contentDocument.activeElement === body &&
      // Leave the arrows alone while they move a text cursor.
      !Services.prefs.getBoolPref("accessibility.browsewithcaret", false) &&
      !body.contentDocument?.activeElement?.matches("input, textarea, select")) {
      place = "message";
    }
  }
  return {
    place,
    foldersVisible: pane.paneLayout.folderPaneVisible,
    isAccount: !row || !!pane.gFolder?.isServer,
    collapsed: !!row?.matches(".children.collapsed"),
    threadClosed: isThread && !threadOpen,
    inThread: threadOpen || (!!view && index >= 0 && index < view.rowCount && view.getLevel(index) > 0),
    messageVisible: !!body && threadTree.selectedIndices.length === 1,
  };
}

/** An open menu must keep its own arrow keys. */
function menuOpen(...docs) {
  return docs.some(doc => doc && [...doc.querySelectorAll("menupopup, panel")]
    .some(popup => ["open", "showing"].includes(popup.state)));
}

function focusMails(pane) {
  const { threadTree, gDBView: view } = pane;
  if (threadTree.selectedIndex < 0 && view?.rowCount) {
    // Start at the newest email: the last row when sorted by date (18) or
    // order received (21) with the oldest first (1).
    const oldestFirst = view.sortOrder === 1 && [18, 21].includes(view.sortType);
    threadTree.selectedIndex = oldestFirst ? view.rowCount - 1 : 0;
  }
  threadTree.table.body.focus();
}

function onKeyDown(event) {
  if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
  if (event.ctrlKey || event.altKey || event.shiftKey || event.metaKey || event.isComposing) return;
  const win = event.currentTarget;
  const pane = currentPane(win);
  if (!pane || menuOpen(win.document, pane.document, pane.messageBrowser?.contentDocument)) return;
  const action = arrowAction(event.key, readState(win, pane));
  if (action === "native") return;
  event.preventDefault();
  event.stopImmediatePropagation();
  if (action === "folders") pane.folderTree.focus();
  else if (action === "mails") focusMails(pane);
  else if (action === "message") messageBody(pane).focus();
}

function inboxes() {
  const { MailServices } = ChromeUtils.importESModule("resource:///modules/MailServices.sys.mjs");
  return MailServices.accounts.accounts
    .map(account => account.incomingServer?.rootFolder
      ?.getFolderWithFlags(Ci.nsMsgFolderFlags.Inbox))
    .filter(Boolean);
}

/**
 * Thunderbird can open with no list focused, where every key does nothing.
 * It is still loading at this point and can drop the focus or go back to the
 * account page, so keep checking for a second after it is ready.
 */
function focusAtStart(win, tries = 100, checks = 10) {
  if (win.closed || !win.omabirdKeysOn || !tries || !checks) return;
  const pane = currentPane(win);
  const ready = !!pane?.gFolder;
  if (ready && ["nowhere", "folders"].includes(readState(win, pane).place)) {
    const [first] = inboxes();
    if (first && pane.gFolder.isServer) pane.displayFolder(first);
    if (pane.paneLayout.folderPaneVisible) pane.folderTree.focus();
  }
  win.setTimeout(focusAtStart, 100, win, tries - 1, ready ? checks - 1 : checks);
}

function addTo(win) {
  if (win.omabirdKeysOn) return;
  win.omabirdKeysOn = true;
  win.addEventListener("keydown", onKeyDown, true);
  focusAtStart(win);
}

function removeFrom(win) {
  win.removeEventListener("keydown", onKeyDown, true);
  delete win.omabirdKeysOn;
}

this.omabirdKeys = class extends ExtensionCommon.ExtensionAPI {
  enabled = false;

  setEnabled(enabled) {
    if (enabled === this.enabled) return;
    this.enabled = enabled;
    const { ExtensionSupport } = ChromeUtils.importESModule(
      "resource:///modules/ExtensionSupport.sys.mjs");
    const id = this.extension.id;
    if (enabled) {
      ExtensionSupport.registerWindowListener(id, { chromeURLs: [MAIN_WINDOW], onLoadWindow: addTo });
    } else {
      ExtensionSupport.unregisterWindowListener(id);
      for (const win of Services.wm.getEnumerator("mail:3pane")) removeFrom(win);
    }
  }

  moveAccount(step) {
    const win = Services.focus.activeWindow;
    const pane = this.enabled && win?.omabirdKeysOn && currentPane(win);
    const list = pane ? inboxes() : [];
    if (!list.length) return;
    // From a folder without an inbox of its own, start at the first or last account.
    const here = list.findIndex(inbox => inbox.server === pane.gFolder?.server);
    const next = here < 0 ? (step > 0 ? 0 : list.length - 1)
      : (here + step + list.length) % list.length;
    pane.displayFolder(list[next]);
    if (pane.paneLayout.folderPaneVisible) pane.folderTree.focus();
    else focusMails(pane);
  }

  onShutdown(isAppShutdown) {
    if (isAppShutdown) return;
    this.setEnabled(false);
    // Otherwise an updated add-on can keep running the old copy of this file.
    Services.obs.notifyObservers(null, "startupcache-invalidate");
  }

  getAPI() {
    return {
      omabirdKeys: {
        setEnabled: async enabled => this.setEnabled(enabled),
        moveAccount: async step => this.moveAccount(step),
      },
    };
  }
};
