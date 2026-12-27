"use strict";

// Both switches are on until turned off.
for (const box of document.querySelectorAll("input[type=checkbox]")) {
  browser.storage.local.get(box.id).then(stored => {
    box.checked = stored[box.id] !== false;
  });
  box.addEventListener("change", () => browser.storage.local.set({ [box.id]: box.checked }));
}
