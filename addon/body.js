"use strict";
// Only reports what kind of document this is. It must never add elements or
// attributes: anything added to a compose document would be sent in the email.
(() => {
  const compose = document.designMode === "on";
  const plain = !!document.querySelector(".moz-text-plain, .moz-text-flowed");
  const designed = !compose && !plain && !!document.querySelector(
    "style, [bgcolor], [background], font[color], [style*='background'], [style*='color']");
  browser.runtime.sendMessage({ type: "body-ready", designed });
})();
