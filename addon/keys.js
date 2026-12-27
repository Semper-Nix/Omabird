"use strict";
/* global ExtensionCommon, Services, Ci, ChromeUtils */

// Runs inside Thunderbird itself, because normal add-on features cannot see
// plain arrow keys or move the focus. It only reads which list is focused,
// never the text of an email.

const MAIN_WINDOW = "chrome://messenger/content/messenger.xhtml";
const KEYSET = "ext-keyset-id-omabird_omarchy_local";

/**
 * Decides what an arrow key does. "native" leaves the key to Thunderbird.
 * `place` is where the focus is: folders, mails, message, account (the account
 * page), nowhere, or other. "icons" is the bar with Mail, Address Book and so on.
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
    if (place === "folders" && state.atTop && state.iconsVisible) return "icons";
    if (place === "message") return "mails";
    if (place === "account" && state.foldersVisible) return "folders";
    if (place === "mails" && !state.inThread && state.foldersVisible) return "folders";
  }
  return "native";
}

/**
 * The same for the other tabs, where `panes` are the lists from left to right.
 * leftFree and rightFree say that the list has no use for that key itself.
 * Returns the number of the pane to focus, "icons" or "native".
 */
function paneAction(key, panes, nowhere, iconsVisible) {
  if (nowhere) return panes.length ? 0 : "native";
  const here = panes.findIndex(pane => pane.focused);
  if (here < 0) return "native";
  if (key === "ArrowRight" && panes[here].rightFree && here + 1 < panes.length) return here + 1;
  if (key === "ArrowLeft" && panes[here].leftFree) {
    if (here > 0) return here - 1;
    if (iconsVisible) return "icons";
  }
  return "native";
}

/** The tab in front, or null while a dialog covers the window. */
function currentTab(win) {
  const tabmail = win.document.getElementById("tabmail");
  return tabmail && !tabmail.globalOverlay ? tabmail.currentTabInfo : null;
}

/** The mail tab in front, or null if another kind of tab or a dialog is. */
function currentPane(win) {
  const tab = currentTab(win);
  if (tab?.mode?.name !== "mail3PaneTab") return null;
  const pane = tab.chromeBrowser?.contentWindow;
  return pane?.folderTree && pane.threadTree?.table?.body ? pane : null;
}

const nothingFocused = doc =>
  !doc.activeElement || [doc.body, doc.documentElement].includes(doc.activeElement);

const iconsVisible = win => !!win.gSpacesToolbar && !win.gSpacesToolbar.isHidden;

/** Whether Left has nothing left to close or go up to in a folder-like list. */
function rowAtTop(row) {
  return !row || (!row.parentNode.closest(".children:not(.unselectable)") &&
    (!row.classList.contains("children") || row.classList.contains("collapsed")));
}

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
  const index = isMarking(pane) ? threadTree.currentIndex : threadTree.selectedIndex;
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
    atTop: rowAtTop(row),
    iconsVisible: iconsVisible(win),
    foldersVisible: pane.paneLayout.folderPaneVisible,
    isAccount: !row || !!pane.gFolder?.isServer,
    collapsed: !!row?.matches(".children.collapsed"),
    threadClosed: isThread && !threadOpen,
    inThread: threadOpen || (!!view && index >= 0 && index < view.rowCount && view.getLevel(index) > 0),
    messageVisible: !!body && threadTree.selectedIndices.length === 1,
  };
}

/** Identifies the selected emails, even when new mail moves them down. */
function selectionId({ threadTree, gDBView: view }) {
  return view ? threadTree.selectedIndices.map(index => view.getKeyAt(index)).sort().join() : "";
}

/**
 * Marking starts with X. It ends by itself when the selection changes in any
 * other way, such as a click, deleting, or opening another folder.
 */
function isMarking(pane) {
  return !!pane.omabirdMarks && pane.omabirdMarks === selectionId(pane);
}

/** X marks emails one by one. Returns whether the key was used. */
function markWithKey(event, pane) {
  const { threadTree, gDBView: view } = pane;
  if (!view || pane.document.activeElement !== threadTree.table.body) return false;
  const index = threadTree.currentIndex;
  const marking = isMarking(pane);
  if (event.key.toLowerCase() === "x") {
    if (index < 0 || index >= view.rowCount) return false;
    // The first X keeps the email you are on, which is already selected.
    if (marking || !threadTree.selectedIndices.includes(index)) {
      threadTree.toggleSelectionAtIndex(index);
    }
    pane.omabirdMarks = selectionId(pane);
    return true;
  }
  if (!marking) return false;
  if (event.key === "Escape") {
    pane.omabirdMarks = "";
    threadTree.selectedIndex = index;
    return true;
  }
  if (event.key === "ArrowLeft" && view.getLevel(index) > 0) {
    // Thunderbird would select the first email of the conversation instead.
    threadTree.currentIndex = view.getParentIndex(index);
    return true;
  }
  if (["ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"].includes(event.key)) {
    // Thunderbird moves without selecting while Ctrl is held.
    threadTree.handleEvent({ type: "keydown", key: event.key, ctrlKey: true,
      target: threadTree.table.body, preventDefault() {} });
    return true;
  }
  return false;
}

/** An open menu must keep its own arrow keys. */
function menuOpen(...docs) {
  return docs.some(doc => doc && (doc.querySelector("menubar > menu[_moz-menuactive]") ||
    [...doc.querySelectorAll("menupopup, panel")]
      .some(popup => ["open", "showing"].includes(popup.state))));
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

/** The lists of the other kinds of tabs, from left to right. */
function tabPanes(win, tab) {
  const doc = win.document;
  const contains = element => element.contains(doc.activeElement);
  switch (tab.mode?.name) {
    case "addressBookTab": {
      const { booksList, cardsPane, detailsPane, document: inner } = tab.browser?.contentWindow ?? {};
      if (!booksList || !cardsPane?.cardsList?.table?.body || detailsPane.isEditing) return [];
      const { cardsList } = cardsPane;
      const inFront = doc.activeElement === tab.browser;
      const panes = [{
        focused: inFront && inner.activeElement === booksList,
        leftFree: rowAtTop(booksList.selectedRow),
        rightFree: !booksList.selectedRow?.matches(".children.collapsed"),
        focus: () => booksList.focus(),
      }, {
        focused: inFront && inner.activeElement === cardsList.table.body,
        leftFree: true,
        rightFree: true,
        focus: () => {
          if (cardsList.selectedIndex < 0 && cardsList.view?.rowCount) cardsList.selectedIndex = 0;
          cardsList.table.body.focus();
        },
      }];
      if (!detailsPane.node.hidden && !detailsPane.editButton.hidden) {
        panes.push({
          focused: inFront && detailsPane.node.contains(inner.activeElement),
          leftFree: true,
          focus: () => detailsPane.editButton.focus(),
        });
      }
      return panes;
    }
    case "tasks": {
      const filters = doc.getElementById("task-tree-filtergroup");
      const tree = doc.getElementById("calendar-task-tree");
      const { view, currentIndex: index } = tree;
      const onRow = !!view && index >= 0 && index < view.rowCount;
      return [{
        focused: contains(filters),
        leftFree: true,
        rightFree: true,
        focus: () => filters.focus(),
      }, {
        focused: contains(tree),
        leftFree: !onRow || (view.getLevel(index) === 0 &&
          !(view.isContainer(index) && view.isContainerOpen(index))),
        focus: () => {
          if (!onRow && view?.rowCount) view.selection.select(0);
          tree.focus();
        },
      }];
    }
    case "chat": {
      const list = doc.getElementById("contactlistbox");
      const conversation = list.selectedItem?.convView;
      return [{
        focused: contains(list),
        // Left and Right open and close the groups in this list.
        leftFree: !list.selectedItem || !!conversation,
        rightFree: !!conversation,
        focus: () => list.focus(),
      }, ...(conversation ? [{ focus: () => conversation.focus() }] : [])];
    }
    case "mailMessageTab": {
      const content = tab.chromeBrowser?.contentWindow?.getMessagePaneBrowser?.();
      return content ? [{
        focused: doc.activeElement === tab.chromeBrowser &&
          tab.chromeBrowser.contentDocument.activeElement === content,
        leftFree: !Services.prefs.getBoolPref("accessibility.browsewithcaret", false) &&
          !content.contentDocument?.activeElement?.matches("input, textarea, select"),
        focus: () => content.focus(),
      }] : [];
    }
    default:
      return [];
  }
}

/**
 * The address book opens with the focus in its search box. Down goes from there
 * to the contacts, and Left to the address books if there is no text to move in.
 */
function leaveContactSearch(key, win, tab) {
  const search = tab.mode?.name === "addressBookTab" && tab.browser?.contentWindow?.cardsPane?.searchInput;
  if (!search || win.document.activeElement !== tab.browser ||
    tab.browser.contentDocument.activeElement !== search) return null;
  if (key === "ArrowDown") return 1;
  return key === "ArrowLeft" && !search.value ? 0 : null;
}

/** Moves the selected day of the calendar, or scrolls the hours of a day. */
function moveInCalendar(win, key) {
  const view = win.currentView();
  const upDown = { ArrowUp: -1, ArrowDown: 1 }[key];
  const grid = view.querySelector(".multiday-grid");
  if (grid && upDown) {
    grid.scrollBy({ top: upDown * 60 * (view.pixelsPerMinute || 1) });
    return;
  }
  const day = (view.selectedDay ?? win.cal.dtz.now()).clone();
  day.day += upDown ? upDown * 7 : (key === "ArrowRight" ? 1 : -1);
  win.goToDate(day);
}

function focusCalendar(win) {
  const view = win.currentView();
  // Without this the view cannot be focused.
  if (!view.hasAttribute("tabindex")) view.setAttribute("tabindex", "-1");
  view.focus();
}

/** Whether no list, box or button that could use the keys has the focus. */
function nowhere(win, tab) {
  if (nothingFocused(win.document)) return true;
  const browser = tab.chromeBrowser ?? tab.browser;
  return !!browser?.contentDocument && win.document.activeElement === browser &&
    nothingFocused(browser.contentDocument);
}

/**
 * Menus claim Alt with a letter first, such as Alt+T for Tools, and the email
 * list claims Alt with an arrow. Returns the shortcut of ours that these keys
 * belong to, so that it can go before them.
 */
function ownShortcut(event) {
  const wanted = [event.altKey && "alt", event.shiftKey && "shift", event.ctrlKey && "accel",
    event.metaKey && "meta"].filter(Boolean).join();
  const name = event.key.toUpperCase();
  return [...event.currentTarget.document.querySelectorAll(`#${KEYSET} > key`)].find(key =>
    (key.getAttribute("key")?.toUpperCase() === name ||
      key.getAttribute("keycode") === name.replace("ARROW", "VK_")) &&
    key.getAttribute("modifiers").split(/[ ,]+/).sort().join() === wanted.split(",").sort().join());
}

function inMailList(win) {
  const pane = currentPane(win);
  return !!pane && win.document.activeElement === currentTab(win).chromeBrowser &&
    pane.document.activeElement === pane.threadTree?.table.body;
}

function onKeyDown(event) {
  if (event.altKey && (event.key.length === 1 ||
    (event.key.startsWith("Arrow") && inMailList(event.currentTarget)))) {
    const shortcut = ownShortcut(event);
    if (!shortcut) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!event.repeat) shortcut.doCommand();
    return;
  }
  const isArrow = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key);
  if (!isArrow && !["x", "X", "Escape", "Home", "End", "PageUp", "PageDown"].includes(event.key)) return;
  if (event.ctrlKey || event.altKey || event.shiftKey || event.metaKey || event.isComposing) return;
  const win = event.currentTarget;
  const tab = currentTab(win);
  if (!tab) return;
  const inner = (tab.chromeBrowser ?? tab.browser)?.contentDocument;
  const pane = currentPane(win);
  if (menuOpen(win.document, inner, pane?.messageBrowser?.contentDocument)) return;

  if (pane && win.document.activeElement === tab.chromeBrowser && markWithKey(event, pane)) {
    event.preventDefault();
    event.stopImmediatePropagation();
    return;
  }
  if (!isArrow) return;

  if (iconsVisible(win) && win.gSpacesToolbar.element?.contains(win.document.activeElement)) {
    if (event.key !== "ArrowRight" || !enterTab(win)) return;
  } else if (pane) {
    const action = arrowAction(event.key, readState(win, pane));
    if (action === "native") return;
    if (action === "icons") win.gSpacesToolbar.focusButton.focus();
    else if (action === "folders") pane.folderTree.focus();
    else if (action === "mails") focusMails(pane);
    else messageBody(pane).focus();
  } else if (tab.mode?.name === "calendar") {
    if (!nowhere(win, tab) && !win.currentView()?.contains(win.document.activeElement)) return;
    moveInCalendar(win, event.key);
  } else {
    const panes = tabPanes(win, tab);
    const action = leaveContactSearch(event.key, win, tab) ??
      paneAction(event.key, panes, nowhere(win, tab), iconsVisible(win));
    if (action === "native") return;
    if (action === "icons") win.gSpacesToolbar.focusButton.focus();
    else panes[action].focus();
  }
  event.preventDefault();
  event.stopImmediatePropagation();
}

/** A tap on Alt would open or close the menu bar. Alt+T does that instead. */
function onKeyUp(event) {
  if (event.key === "Alt") event.preventDefault();
}

/** Puts the focus on the first list of the tab in front, if it has loaded. */
function enterTab(win) {
  const tab = currentTab(win);
  const pane = currentPane(win);
  if (pane) {
    if (pane.paneLayout.folderPaneVisible) pane.folderTree.focus();
    else focusMails(pane);
    return true;
  }
  if (tab?.mode?.name === "calendar" && win.currentView?.()) {
    focusCalendar(win);
    return true;
  }
  const [first] = tab ? tabPanes(win, tab) : [];
  first?.focus();
  return !!first;
}

/** After choosing a tab in the icon bar, the arrow keys should work in it. */
function onTabSelect(event) {
  const win = event.currentTarget;
  const enter = tries => {
    const tab = currentTab(win);
    if (win.closed || !win.omabirdKeysOn || !tab || !tries) return;
    const onIcon = iconsVisible(win) && win.gSpacesToolbar.element?.contains(win.document.activeElement);
    if ((onIcon || nowhere(win, tab)) && !enterTab(win)) win.setTimeout(enter, 100, tries - 1);
  };
  win.setTimeout(enter, 100, 30);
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

function moveAccount(win, step) {
  const pane = currentPane(win);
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

/** For the selected emails, or the one open in its own tab. */
function toggleRead(win) {
  const tab = currentTab(win);
  if (!["mail3PaneTab", "mailMessageTab"].includes(tab?.mode?.name)) return;
  const view = tab.chromeBrowser?.contentWindow?.gDBView;
  if (view?.numSelected) view.doCommand(Ci.nsMsgViewCommandType.toggleMessageRead);
}

/** Shows or hides the menu bar for good, like Thunderbird's own menu item. */
function toggleMenuBar(win) {
  const bar = win.document.getElementById("toolbar-menubar");
  if (bar.hasAttribute("autohide")) bar.removeAttribute("autohide");
  else bar.setAttribute("autohide", "true");
  Services.xulStore.persist(bar, "autohide");
}

function addTo(win) {
  if (win.omabirdKeysOn) return;
  win.omabirdKeysOn = true;
  win.addEventListener("keydown", onKeyDown, true);
  win.addEventListener("keyup", onKeyUp, true);
  win.addEventListener("TabSelect", onTabSelect, true);
  focusAtStart(win);
}

function removeFrom(win) {
  win.removeEventListener("keydown", onKeyDown, true);
  win.removeEventListener("keyup", onKeyUp, true);
  win.removeEventListener("TabSelect", onTabSelect, true);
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

  /** Runs one of the shortcuts listed in manifest.json. */
  run(command) {
    const win = Services.focus.activeWindow;
    if (!this.enabled || !win?.omabirdKeysOn) return;
    if (command === "next-account") moveAccount(win, 1);
    else if (command === "previous-account") moveAccount(win, -1);
    else if (command === "toggle-read") toggleRead(win);
    else if (command === "open-menu-bar") win.document.querySelector("#mail-menubar > menu").open = true;
    else if (command === "toggle-menu-bar") toggleMenuBar(win);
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
        run: async command => this.run(command),
      },
    };
  }
};
