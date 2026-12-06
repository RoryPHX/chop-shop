/* Chop Shop. Copyright 2026 Phoenix Motorworx. Licensed under the Apache License, Version 2.0 (see LICENSE).
   SPDX-License-Identifier: Apache-2.0 */
/* Chop Shop — shared helpers (loaded before chop.js and set.js). */
(function (root) {
  "use strict";

  var noticeEl = null;
  var noticeText = null;

  function pad2(n) {
    return (n < 10 ? "0" : "") + n;
  }

  /* Segmented control = ARIA radiogroup: one tab stop, arrow keys move the choice. */
  function bindSeg(group, onChange) {
    var buttons = group.querySelectorAll("button");

    function sync(active) {
      for (var i = 0; i < buttons.length; i++) {
        var on = buttons[i] === active;
        buttons[i].setAttribute("aria-checked", on ? "true" : "false");
        buttons[i].tabIndex = on ? 0 : -1;
      }
    }

    function pick(btn) {
      sync(btn);
      onChange(btn.getAttribute("data-value"));
    }

    var initial = group.querySelector('button[aria-checked="true"]') || buttons[0];
    sync(initial);

    group.addEventListener("click", function (e) {
      var btn = e.target.closest("button");
      if (btn && group.contains(btn)) pick(btn);
    });

    group.addEventListener("keydown", function (e) {
      var step = 0;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") step = 1;
      else if (e.key === "ArrowLeft" || e.key === "ArrowUp") step = -1;
      else return;
      var current = document.activeElement;
      var idx = Array.prototype.indexOf.call(buttons, current);
      if (idx < 0) return;
      e.preventDefault();
      e.stopPropagation();
      var next = buttons[(idx + step + buttons.length) % buttons.length];
      next.focus();
      pick(next);
    });
  }

  /* One shared, dismissable message box for errors and notes (replaces alert()). */
  function notify(message) {
    if (!noticeEl) {
      noticeEl = document.getElementById("cs-notice");
      noticeText = document.getElementById("cs-notice-text");
      var close = document.getElementById("cs-notice-close");
      if (close) close.addEventListener("click", function () { notify(""); });
    }
    if (!noticeEl) return;
    noticeText.textContent = message || "";
    noticeEl.hidden = !message;
  }

  function isFileDrag(e) {
    var types = e.dataTransfer && e.dataTransfer.types;
    if (!types) return false;
    for (var i = 0; i < types.length; i++) {
      if (types[i] === "Files") return true;
    }
    return false;
  }

  /* A picture dropped anywhere else would make the browser open it and wipe the page. */
  window.addEventListener("dragover", function (e) {
    if (isFileDrag(e)) e.preventDefault();
  });
  window.addEventListener("drop", function (e) {
    if (isFileDrag(e)) e.preventDefault();
  });

  /* Safe file-name stem for the zip name. */
  function safeStem(name) {
    var s = String(name || "image").replace(/\.[^.]+$/, "").replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "");
    return (s || "image").slice(0, 60);
  }

  /* Browsers cap canvas size (about 16384 px a side, 268 million px in all). */
  var MAX_CANVAS_SIDE = 16384;
  var MAX_CANVAS_AREA = 268435456;
  function canvasFits(w, h) {
    return w <= MAX_CANVAS_SIDE && h <= MAX_CANVAS_SIDE && w * h <= MAX_CANVAS_AREA;
  }

  function saveBlob(blob, filename) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }

  root.ChopShop = {
    pad2: pad2,
    bindSeg: bindSeg,
    notify: notify,
    safeStem: safeStem,
    canvasFits: canvasFits,
    saveBlob: saveBlob
  };
})(window);
