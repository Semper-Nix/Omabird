"use strict";

const box = document.getElementById("colorMail");
browser.storage.local.get("colorMail").then(({ colorMail }) => {
  box.checked = colorMail !== false;
});
box.addEventListener("change", () => browser.storage.local.set({ colorMail: box.checked }));
