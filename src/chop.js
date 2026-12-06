/* Chop Shop. Copyright 2026 Phoenix Motorworx. Licensed under the Apache License, Version 2.0 (see LICENSE).
   SPDX-License-Identifier: Apache-2.0 */
  (function () {
    "use strict";
    var LONG_EDGE = 2048;
    var CS = window.ChopShop;
    var state = {
      image: null,
      filename: "image",
      count: 20,
      direction: "vertical",
      fill: "black",
      padding: 20,
      strips: [],
      swipeIndex: 0
    };

    var fileInput = document.getElementById("file-input");
    var drop = document.getElementById("drop");
    var thumb = document.getElementById("source-thumb");
    var countEl = document.getElementById("count");
    var countOut = document.getElementById("count-out");
    var padEl = document.getElementById("padding");
    var padOut = document.getElementById("pad-out");
    var padHint = document.getElementById("pad-hint");
    var film = document.getElementById("film");
    var swipeBox = document.getElementById("swipe-box");
    var downloadBtn = document.getElementById("download");
    var exportMeta = document.getElementById("export-meta");

    CS.bindSeg(document.getElementById("dir-seg"), function (v) {
      state.direction = v;
      rebuild();
    });
    CS.bindSeg(document.getElementById("fill-seg"), function (v) {
      state.fill = v;
      rebuild();
    });

    countEl.addEventListener("input", function () {
      state.count = parseInt(countEl.value, 10);
      countOut.value = String(state.count);
      rebuild();
    });
    padEl.addEventListener("input", function () {
      state.padding = parseInt(padEl.value, 10);
      padOut.value = state.padding + "%";
      rebuild();
    });

    function setImageFromFile(file) {
      if (!file) return;
      if (!file.type || file.type.indexOf("image/") !== 0) {
        CS.notify("That file is not a picture. Use a PNG, JPG, or WebP.");
        return;
      }
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        if (!CS.canvasFits(img.width, img.height)) {
          CS.notify("That picture is too big to cut here (" + img.width + " × " + img.height + " px). Shrink it and try again.");
          return;
        }
        CS.notify("");
        state.image = img;
        state.filename = CS.safeStem(file.name);
        state.swipeIndex = 0;
        thumb.src = canvasThumb(img, 280);
        thumb.hidden = false;
        rebuild();
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        CS.notify("Could not read that image. Try a PNG, JPG, or WebP.");
      };
      img.src = url;
    }

    function canvasThumb(img, maxW) {
      var s = Math.min(1, maxW / img.width);
      var c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.width * s));
      c.height = Math.max(1, Math.round(img.height * s));
      var ctx = c.getContext("2d");
      ctx.drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL("image/png");
    }

    drop.addEventListener("dragover", function (e) {
      e.preventDefault();
      drop.classList.add("drag");
    });
    drop.addEventListener("dragleave", function () { drop.classList.remove("drag"); });
    drop.addEventListener("drop", function (e) {
      e.preventDefault();
      drop.classList.remove("drag");
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
        setImageFromFile(e.dataTransfer.files[0]);
      }
    });
    fileInput.addEventListener("change", function () {
      if (fileInput.files && fileInput.files[0]) setImageFromFile(fileInput.files[0]);
      fileInput.value = ""; // lets the same file be picked again
    });

    /* Returns null when the padded canvas would be bigger than the browser allows. */
    function makePadded(img, padPct, fill, count, direction) {
      var padW = Math.round(img.width * padPct / 100);
      var padH = Math.round(img.height * padPct / 100);
      var w = img.width + padW * 2;
      var h = img.height + padH * 2;
      if (direction === "vertical") {
        if (w % count !== 0) w += count - (w % count);
      } else {
        if (h % count !== 0) h += count - (h % count);
      }
      if (!CS.canvasFits(w, h)) return null;
      var c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      var ctx = c.getContext("2d");
      if (fill === "black") {
        ctx.fillStyle = "#000000";
        ctx.fillRect(0, 0, w, h);
      } else if (fill === "white") {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
      }
      var x = Math.floor((w - img.width) / 2);
      var y = Math.floor((h - img.height) / 2);
      ctx.drawImage(img, x, y);
      return c;
    }

    function exportSize(sw, sh) {
      var long = Math.max(sw, sh);
      var scale = LONG_EDGE / long;
      return {
        w: Math.max(1, Math.round(sw * scale)),
        h: Math.max(1, Math.round(sh * scale))
      };
    }

    function rebuild() {
      updatePadHint();
      if (!state.image) {
        downloadBtn.disabled = true;
        return;
      }
      state.strips = [];
      var padded = makePadded(state.image, state.padding, state.fill, state.count, state.direction);
      if (!padded) {
        CS.notify("That picture is too big to cut at " + state.padding + "% padding. Lower the padding or shrink the picture.");
        renderFilm();
        renderSwipe();
        downloadBtn.disabled = true;
        return;
      }
      CS.notify("");
      var sw, sh, sx, sy;
      if (state.direction === "vertical") {
        sw = padded.width / state.count;
        sh = padded.height;
      } else {
        sw = padded.width;
        sh = padded.height / state.count;
      }
      var out = exportSize(sw, sh);
      for (var i = 0; i < state.count; i++) {
        if (state.direction === "vertical") {
          sx = i * sw;
          sy = 0;
        } else {
          sx = 0;
          sy = i * sh;
        }
        var c = document.createElement("canvas");
        c.width = out.w;
        c.height = out.h;
        var ctx = c.getContext("2d");
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(padded, sx, sy, sw, sh, 0, 0, out.w, out.h);
        state.strips.push({ canvas: c, w: out.w, h: out.h });
      }
      if (state.swipeIndex >= state.strips.length) state.swipeIndex = 0;
      renderFilm();
      renderSwipe();
      downloadBtn.disabled = state.strips.length === 0;
      exportMeta.textContent = "Each strip: " + out.w + " × " + out.h + " px (long edge set to 2048). Numbered 01.png to " + String(state.count).padStart(2, "0") + ".png.";
    }

    function updatePadHint() {
      if (state.padding === 0) {
        padHint.textContent = "No extra margin. The picture is split evenly into " + state.count + " strips.";
        return;
      }
      var empty = (state.padding / (100 + state.padding * 2)) * state.count;
      var n = Math.max(1, Math.round(empty));
      padHint.textContent = "About " + n + " strip" + (n === 1 ? "" : "s") + " on each end will be mostly fill.";
    }

    function renderFilm() {
      film.className = "film" + (state.direction === "horizontal" ? " horizontal" : "");
      film.innerHTML = "";
      if (!state.strips.length) {
        film.classList.add("empty");
        film.textContent = "Drop in a picture to see the strips.";
        return;
      }
      for (var i = 0; i < state.strips.length; i++) {
        (function (i) {
          var btn = document.createElement("button");
          btn.type = "button";
          btn.className = "strip";
          btn.setAttribute("aria-current", i === state.swipeIndex ? "true" : "false");
          var img = document.createElement("img");
          img.alt = "Strip " + String(i + 1).padStart(2, "0");
          img.src = state.strips[i].canvas.toDataURL("image/png");
          var num = document.createElement("span");
          num.className = "num";
          num.textContent = String(i + 1).padStart(2, "0");
          btn.appendChild(img);
          btn.appendChild(num);
          btn.addEventListener("click", function () {
            state.swipeIndex = i;
            highlightFilm();
            renderSwipe();
          });
          film.appendChild(btn);
        })(i);
      }
    }

    function highlightFilm() {
      var buttons = film.querySelectorAll(".strip");
      for (var i = 0; i < buttons.length; i++) {
        buttons[i].setAttribute("aria-current", i === state.swipeIndex ? "true" : "false");
      }
    }

    function renderSwipe() {
      if (!state.strips.length) {
        swipeBox.className = "swipe empty";
        swipeBox.textContent = "The swipe view will show one strip at a time.";
        return;
      }
      swipeBox.className = "";
      var n = state.strips.length;
      var i = state.swipeIndex;
      var strip = state.strips[i];
      swipeBox.innerHTML =
        '<div class="swipe-stage">' +
          '<button type="button" class="nav-btn" id="prev-btn" aria-label="Previous strip"' + (i === 0 ? " disabled" : "") + ">‹</button>" +
          '<div class="swipe-frame"><img id="swipe-img" alt="Strip ' + String(i + 1).padStart(2, "0") + '"></div>' +
          '<button type="button" class="nav-btn" id="next-btn" aria-label="Next strip"' + (i === n - 1 ? " disabled" : "") + ">›</button>" +
        "</div>" +
        '<div class="swipe-caption" id="swipe-cap"></div>';
      document.getElementById("swipe-img").src = strip.canvas.toDataURL("image/png");
      document.getElementById("swipe-cap").textContent =
        String(i + 1).padStart(2, "0") + " / " + String(n).padStart(2, "0") +
        "  ·  " + strip.w + " × " + strip.h + " px";
      document.getElementById("prev-btn").addEventListener("click", function () { moveSwipe(-1); });
      document.getElementById("next-btn").addEventListener("click", function () { moveSwipe(1); });
    }

    function moveSwipe(delta) {
      var next = state.swipeIndex + delta;
      if (next < 0 || next >= state.strips.length) return;
      state.swipeIndex = next;
      highlightFilm();
      renderSwipe();
      var current = film.querySelector('.strip[aria-current="true"]');
      if (current && current.scrollIntoView) current.scrollIntoView({ block: "nearest", inline: "nearest" });
    }

    document.addEventListener("keydown", function (e) {
      var chopModeEl = document.getElementById("chop-mode");
      if (chopModeEl && chopModeEl.hidden) return;
      if (!state.strips.length) return;
      // Leave arrow keys alone inside sliders, text boxes and choice groups.
      var t = e.target;
      if (t && t.closest && t.closest("input, textarea, select, .seg")) return;
      if (e.key === "ArrowLeft") { e.preventDefault(); moveSwipe(-1); }
      if (e.key === "ArrowRight") { e.preventDefault(); moveSwipe(1); }
    });

    downloadBtn.addEventListener("click", function () {
      if (!state.strips.length || typeof JSZip === "undefined") return;
      downloadBtn.disabled = true;
      downloadBtn.textContent = "Building zip…";
      var zip = new JSZip();
      var pending = [];
      for (var i = 0; i < state.strips.length; i++) {
        pending.push(blobOf(state.strips[i].canvas, i));
      }
      Promise.all(pending).then(function (files) {
        for (var i = 0; i < files.length; i++) {
          zip.file(files[i].name, files[i].blob);
        }
        return zip.generateAsync({ type: "blob", compression: "DEFLATE" });
      }).then(function (blob) {
        CS.saveBlob(blob, "chop-shop-" + state.filename + "-" + state.count + "-" + state.direction + ".zip");
      }).catch(function (err) {
        CS.notify("Could not build the zip. " + (err && err.message ? err.message : err));
      }).then(function () {
        downloadBtn.disabled = false;
        downloadBtn.textContent = "Download zip";
      });
    });

    function blobOf(canvas, i) {
      return new Promise(function (resolve, reject) {
        canvas.toBlob(function (blob) {
          if (!blob) { reject(new Error("PNG encode failed")); return; }
          resolve({ name: String(i + 1).padStart(2, "0") + ".png", blob: blob });
        }, "image/png");
      });
    }

    updatePadHint();
  })();
