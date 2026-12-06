/* Chop Shop. Copyright 2026 Phoenix Motorworx. Licensed under the Apache License, Version 2.0 (see LICENSE).
   SPDX-License-Identifier: Apache-2.0 */
  (function () {
    "use strict";
    var CS = window.ChopShop;
    var LONG_EDGE = 2048;
    var MAX_ITEMS = 20;
    var THUMB_EDGE = 320;
    var X_MAX_BYTES = 5 * 1024 * 1024;
    var CHOP_TAG = "Turn one picture into a swipe-through post on X. Each photo is a thin strip of the same illustration.";
    var SET_TAG = "Line up to 20 pictures and ship them as one post, or a thread of fours.";
    var AVATAR_SVG = @@BRAND_AVATAR@@; // src/brand/avatar.svg, inlined by scripts/build.py

    var setState = {
      mode: "chop",
      source: "separate",
      items: [],
      nextId: 1,
      oneImage: null,
      oneCount: 20,
      curve: "even",
      oneSlices: [],
      frame: "asis",
      format: "png",
      layout: "one-post",
      numbering: true,
      dragIndex: null
    };

    var modeSeg = document.getElementById("mode-seg");
    var modeTag = document.getElementById("mode-tag");
    var chopMode = document.getElementById("chop-mode");
    var chopResults = document.getElementById("chop-results");
    var setMode = document.getElementById("set-mode");
    var setResults = document.getElementById("set-results");

    var sourceSeg = document.getElementById("set-source");
    var sepControls = document.getElementById("set-separate-controls");
    var oneControls = document.getElementById("set-one-controls");
    var sepView = document.getElementById("set-separate-view");
    var oneView = document.getElementById("set-one-view");

    var setDrop = document.getElementById("set-drop");
    var setFiles = document.getElementById("set-files");
    var limitMsg = document.getElementById("set-limit-msg");
    var frameSeg = document.getElementById("set-frame");

    var oneDrop = document.getElementById("set-one-drop");
    var oneInput = document.getElementById("set-one");
    var oneThumb = document.getElementById("set-one-thumb");
    var setCountEl = document.getElementById("set-count");
    var setCountOut = document.getElementById("set-count-out");
    var curveSeg = document.getElementById("set-curve");

    var formatSeg = document.getElementById("set-format");
    var layoutSeg = document.getElementById("set-layout");
    var setText = document.getElementById("set-text");
    var textCount = document.getElementById("set-text-count");
    var numberingWrap = document.getElementById("set-numbering-wrap");
    var numberingEl = document.getElementById("set-numbering");

    var setDownload = document.getElementById("set-download");
    var sizeWarn = document.getElementById("set-size-warn");
    var exportMeta = document.getElementById("set-export-meta");

    var countBadge = document.getElementById("set-count-badge");
    var sortBtn = document.getElementById("set-sort");
    var reverseBtn = document.getElementById("set-reverse");
    var clearBtn = document.getElementById("set-clear");
    var setList = document.getElementById("set-list");
    var sliceRow = document.getElementById("set-slice-row");
    var sliceMeta = document.getElementById("set-slice-meta");
    var previewSummary = document.getElementById("set-preview-summary");
    var previewBox = document.getElementById("set-preview");

    var pad2 = CS.pad2;
    var bindSeg = CS.bindSeg;

    function clearSizeWarn() {
      sizeWarn.hidden = true;
      sizeWarn.textContent = "";
    }

    function showLimitMsg(show) {
      if (show) {
        limitMsg.textContent = "Only 20 fit in a set. Dropped the rest.";
        limitMsg.hidden = false;
      } else {
        limitMsg.hidden = true;
        limitMsg.textContent = "";
      }
    }

    function loadImageFile(file) {
      return new Promise(function (resolve, reject) {
        var url = URL.createObjectURL(file);
        var img = new Image();
        img.onload = function () {
          URL.revokeObjectURL(url);
          resolve(img);
        };
        img.onerror = function () {
          URL.revokeObjectURL(url);
          reject(new Error("Could not read " + (file.name || "image")));
        };
        img.src = url;
      });
    }

    function computeCrop(iw, ih, frame) {
      if (frame === "asis") {
        return { sx: 0, sy: 0, sw: iw, sh: ih };
      }
      var target = 1;
      if (frame === "4:5") target = 4 / 5;
      else if (frame === "16:9") target = 16 / 9;
      var srcRatio = iw / ih;
      var sx = 0, sy = 0, sw = iw, sh = ih;
      if (srcRatio > target) {
        sw = ih * target;
        sx = (iw - sw) / 2;
      } else {
        sh = iw / target;
        sy = (ih - sh) / 2;
      }
      return { sx: sx, sy: sy, sw: sw, sh: sh };
    }

    function makeFramedThumb(img, frame) {
      var crop = computeCrop(img.width, img.height, frame);
      var longEdge = Math.max(crop.sw, crop.sh);
      var scale = longEdge > THUMB_EDGE ? (THUMB_EDGE / longEdge) : 1;
      var w = Math.max(1, Math.round(crop.sw * scale));
      var h = Math.max(1, Math.round(crop.sh * scale));
      var c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      var ctx = c.getContext("2d");
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, w, h);
      var dataUrl = c.toDataURL("image/png");
      c.width = 0;
      c.height = 0;
      return dataUrl;
    }

    function computeSliceSpecs(srcW, srcH, count, curve) {
      var weights = [];
      var totalW = 0;
      var midDist = Math.floor((count - 1) / 2);
      var i;
      for (i = 0; i < count; i++) {
        var w = 1;
        if (curve === "reveal") {
          var d = Math.min(i, count - 1 - i);
          // widths grow x1.26 per step in from the edge; the centre slice(s) jump 2.8x over the one before (matches the reference: ..190, 241, 675, 675, 241..)
          w = Math.pow(1.26, d);
          if (d === midDist && d > 0) w = Math.pow(1.26, d - 1) * 2.8;
        }
        weights.push(w);
        totalW += w;
      }
      var exact = [];
      var px = [];
      var sum = 0;
      for (i = 0; i < count; i++) {
        var e = (srcW * weights[i]) / totalW;
        exact.push(e);
        var fl = Math.floor(e);
        if (srcW >= count && fl < 1) fl = 1;
        px.push(fl);
        sum += fl;
      }
      var diff = srcW - sum;
      if (diff > 0) {
        var order = [];
        for (i = 0; i < count; i++) order.push(i);
        var center = (count - 1) / 2;
        order.sort(function (a, b) {
          var fa = exact[a] - px[a];
          var fb = exact[b] - px[b];
          if (Math.abs(fb - fa) > 1e-9) return fb - fa;
          return Math.abs(a - center) - Math.abs(b - center);
        });
        for (var k = 0; k < diff; k++) {
          px[order[k % count]] += 1;
        }
      } else if (diff < 0) {
        var over = -diff;
        while (over > 0) {
          var bestIdx = -1;
          var bestVal = 1;
          for (i = 0; i < count; i++) {
            if (px[i] > bestVal) {
              bestVal = px[i];
              bestIdx = i;
            }
          }
          if (bestIdx === -1) break;
          px[bestIdx] -= 1;
          over -= 1;
        }
      }
      var maxSliceW = 1;
      for (i = 0; i < count; i++) {
        if (px[i] > maxSliceW) maxSliceW = px[i];
      }
      var scale = LONG_EDGE / Math.max(srcH, maxSliceW);
      var outH = Math.max(1, Math.round(srcH * scale));
      var specs = [];
      var x = 0;
      for (i = 0; i < count; i++) {
        var sw = px[i];
        var outW = Math.max(1, Math.round(sw * scale));
        specs.push({ sx: x, sw: sw, srcH: srcH, outW: outW, outH: outH });
        x += sw;
      }
      return specs;
    }

    function makeSliceThumb(img, spec) {
      var longEdge = Math.max(spec.outW, spec.outH);
      var scale = longEdge > THUMB_EDGE ? (THUMB_EDGE / longEdge) : 1;
      var tw = Math.max(1, Math.round(spec.outW * scale));
      var th = Math.max(1, Math.round(spec.outH * scale));
      var c = document.createElement("canvas");
      c.width = tw;
      c.height = th;
      var ctx = c.getContext("2d");
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      var drawSw = Math.max(1, spec.sw);
      var drawSx = Math.min(spec.sx, Math.max(0, img.width - drawSw));
      ctx.drawImage(img, drawSx, 0, drawSw, spec.srcH, 0, 0, tw, th);
      var dataUrl = c.toDataURL("image/png");
      c.width = 0;
      c.height = 0;
      return dataUrl;
    }

    function rebuildOneSlices() {
      setState.oneSlices = [];
      if (!setState.oneImage) return;
      var img = setState.oneImage;
      var specs = computeSliceSpecs(img.width, img.height, setState.oneCount, setState.curve);
      for (var i = 0; i < specs.length; i++) {
        var sp = specs[i];
        sp.thumb = makeSliceThumb(img, sp);
        setState.oneSlices.push(sp);
      }
    }

    function refreshSeparateThumbs() {
      for (var i = 0; i < setState.items.length; i++) {
        setState.items[i].thumb = makeFramedThumb(setState.items[i].img, setState.frame);
      }
    }

    function activeCount() {
      return setState.source === "separate" ? setState.items.length : setState.oneSlices.length;
    }

    function activeThumbs() {
      var list = [];
      var i;
      if (setState.source === "separate") {
        for (i = 0; i < setState.items.length; i++) {
          list.push({ num: i + 1, thumb: setState.items[i].thumb, alt: setState.items[i].name });
        }
      } else {
        for (i = 0; i < setState.oneSlices.length; i++) {
          list.push({ num: i + 1, thumb: setState.oneSlices[i].thumb, alt: "Slice " + pad2(i + 1) });
        }
      }
      return list;
    }

    function buildPostGroups(entries) {
      if (!entries.length) return [];
      var rawText = setText.value;
      if (setState.layout === "one-post") {
        return [{ index: 1, total: 1, text: rawText, images: entries }];
      }
      var total = Math.ceil(entries.length / 4);
      var lead = rawText.replace(/\s+$/, "");
      var groups = [];
      for (var g = 0; g < total; g++) {
        var start = g * 4;
        var chunk = entries.slice(start, start + 4);
        var pNum = g + 1;
        var txt = "";
        if (g === 0) {
          if (setState.numbering) {
            txt = lead ? (lead + " 1/" + total) : ("1/" + total);
          } else {
            txt = lead;
          }
        } else {
          txt = setState.numbering ? (pNum + "/" + total) : "";
        }
        groups.push({ index: pNum, total: total, text: txt, images: chunk });
      }
      return groups;
    }

    function buildPostTextFile(groups) {
      if (setState.layout === "one-post") {
        return setText.value;
      }
      var parts = [];
      for (var i = 0; i < groups.length; i++) {
        parts.push("--- Post " + groups[i].index + " of " + groups[i].total + " ---\n" + groups[i].text);
      }
      return parts.join("\n\n") + "\n";
    }

    var pendingFocus = null; // {id, role}: put focus back after the list is rebuilt

    function renderList() {
      var n = setState.items.length;
      countBadge.textContent = n + " / " + MAX_ITEMS + " picture" + (n === 1 ? "" : "s");
      sortBtn.disabled = n < 2;
      reverseBtn.disabled = n < 2;
      clearBtn.disabled = n === 0;
      setList.innerHTML = "";
      if (!n) {
        setList.className = "set-list empty";
        setList.textContent = "Drop up to 20 pictures on the left to build the line-up.";
        return;
      }
      setList.className = "set-list";
      for (var i = 0; i < n; i++) {
        (function (idx) {
          var item = setState.items[idx];
          var numStr = pad2(idx + 1);
          var tile = document.createElement("div");
          tile.className = "set-tile";
          tile.draggable = true;
          tile.setAttribute("data-index", String(idx));
          tile.setAttribute("data-id", String(item.id));

          var box = document.createElement("div");
          box.className = "set-thumb-box";
          var img = document.createElement("img");
          img.src = item.thumb;
          img.alt = numStr + " " + item.name;
          var badge = document.createElement("span");
          badge.className = "set-badge";
          badge.textContent = numStr;
          box.appendChild(img);
          box.appendChild(badge);

          var nameEl = document.createElement("div");
          nameEl.className = "set-name";
          nameEl.title = item.name;
          nameEl.textContent = item.name;

          var btns = document.createElement("div");
          btns.className = "set-tile-btns";

          var prevBtn = document.createElement("button");
          prevBtn.type = "button";
          prevBtn.className = "tile-btn";
          prevBtn.textContent = "‹";
          prevBtn.disabled = idx === 0;
          prevBtn.setAttribute("aria-label", "Earlier: " + numStr + " " + item.name);
          prevBtn.setAttribute("data-role", "prev");
          prevBtn.addEventListener("click", function () { pendingFocus = { id: item.id, role: "prev" }; moveItem(idx, idx - 1); });

          var nextBtn = document.createElement("button");
          nextBtn.type = "button";
          nextBtn.className = "tile-btn";
          nextBtn.textContent = "›";
          nextBtn.disabled = idx === n - 1;
          nextBtn.setAttribute("aria-label", "Later: " + numStr + " " + item.name);
          nextBtn.setAttribute("data-role", "next");
          nextBtn.addEventListener("click", function () { pendingFocus = { id: item.id, role: "next" }; moveItem(idx, idx + 1); });

          var remBtn = document.createElement("button");
          remBtn.type = "button";
          remBtn.className = "tile-btn danger";
          remBtn.textContent = "✕";
          remBtn.setAttribute("aria-label", "Remove " + numStr + " " + item.name);
          remBtn.setAttribute("data-role", "remove");
          remBtn.addEventListener("click", function () {
            // after removing, focus the tile that slides into this slot (or the drop zone when the list empties)
            var neighbour = setState.items[idx + 1] || setState.items[idx - 1];
            pendingFocus = neighbour ? { id: neighbour.id, role: "remove" } : { id: null, role: "drop" };
            removeItem(idx);
          });

          btns.appendChild(prevBtn);
          btns.appendChild(nextBtn);
          btns.appendChild(remBtn);

          tile.appendChild(box);
          tile.appendChild(nameEl);
          tile.appendChild(btns);

          tile.addEventListener("dragstart", function (e) {
            setState.dragIndex = idx;
            tile.classList.add("dragging");
            if (e.dataTransfer) {
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("text/plain", String(idx));
            }
          });
          tile.addEventListener("dragover", function (e) {
            if (setState.dragIndex === null || setState.dragIndex === idx) return;
            e.preventDefault();
            if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
            tile.classList.add("drag-over");
          });
          tile.addEventListener("dragleave", function () {
            tile.classList.remove("drag-over");
          });
          tile.addEventListener("drop", function (e) {
            if (setState.dragIndex === null) return;
            e.preventDefault();
            tile.classList.remove("drag-over");
            var from = setState.dragIndex;
            setState.dragIndex = null;
            if (from !== idx) moveItem(from, idx);
          });
          tile.addEventListener("dragend", function () {
            setState.dragIndex = null;
            tile.classList.remove("dragging");
            var overs = setList.querySelectorAll(".drag-over");
            for (var k = 0; k < overs.length; k++) overs[k].classList.remove("drag-over");
          });

          setList.appendChild(tile);
        })(i);
      }
      restoreFocus();
    }

    function restoreFocus() {
      var want = pendingFocus;
      pendingFocus = null;
      if (!want) return;
      var target = null;
      if (want.role === "drop") {
        target = setFiles;
      } else {
        var tile = setList.querySelector('.set-tile[data-id="' + want.id + '"]');
        if (tile) {
          target = tile.querySelector('[data-role="' + want.role + '"]');
          if (target && target.disabled) {
            // a button that just became disabled (first or last tile): fall back to its enabled neighbour
            target = tile.querySelector('.tile-btn:not(:disabled)');
          }
        }
      }
      if (target && target.focus) target.focus();
    }

    function renderSliceRow() {
      sliceRow.innerHTML = "";
      sliceRow.style.maxWidth = "";
      if (!setState.oneSlices.length) {
        sliceRow.className = "set-slice-row empty";
        sliceRow.textContent = "Drop one big picture on the left to see the cut.";
        sliceMeta.hidden = true;
        return;
      }
      sliceRow.className = "set-slice-row";
      var slices = setState.oneSlices;
      var totalOutW = 0;
      var minW = slices[0].outW;
      var maxW = slices[0].outW;
      var outH = slices[0].outH;
      var i;
      for (i = 0; i < slices.length; i++) {
        totalOutW += slices[i].outW;
        if (slices[i].outW < minW) minW = slices[i].outW;
        if (slices[i].outW > maxW) maxW = slices[i].outW;
      }
      var maxRowH = 380;
      var cappedW = Math.round((maxRowH * totalOutW) / outH) + (slices.length - 1) * 2;
      if (cappedW > 0) {
        sliceRow.style.maxWidth = cappedW + "px";
      }
      for (i = 0; i < slices.length; i++) {
        var sp = slices[i];
        var el = document.createElement("div");
        el.className = "set-slice";
        el.style.flexGrow = String(sp.outW);
        el.style.flexShrink = "1";
        el.style.flexBasis = "0px";
        el.title = pad2(i + 1) + " · " + sp.outW + " × " + sp.outH + " px";

        var img = document.createElement("img");
        img.src = sp.thumb;
        img.alt = "Slice " + pad2(i + 1);
        img.style.aspectRatio = sp.outW + " / " + sp.outH; // exact proportions, even for 1-2 px wide slivers
        var num = document.createElement("span");
        num.className = "num";
        num.textContent = pad2(i + 1);

        el.appendChild(img);
        el.appendChild(num);
        sliceRow.appendChild(el);
      }
      var curveLabel = setState.curve === "reveal" ? "Reveal curve" : "Even widths";
      var widthDesc = minW === maxW ? (minW + " px wide each") : (minW + " px edges to " + maxW + " px middle");
      sliceMeta.textContent = slices.length + " slices · " + curveLabel + " · " + widthDesc + " · " + outH + " px tall.";
      sliceMeta.hidden = false;
    }

    function renderPreview() {
      var entries = activeThumbs();
      previewBox.innerHTML = "";
      if (!entries.length) {
        previewSummary.hidden = true;
        previewBox.className = "swipe empty";
        previewBox.textContent = "Add pictures to preview how they land on X.";
        return;
      }
      var groups = buildPostGroups(entries);
      var postCount = groups.length;
      previewSummary.textContent =
        postCount + " post" + (postCount === 1 ? "" : "s") +
        " · " + entries.length + " picture" + (entries.length === 1 ? "" : "s");
      previewSummary.hidden = false;

      previewBox.className = "";
      var thread = document.createElement("div");
      thread.className = "x-thread" + (postCount > 1 ? " is-thread" : "");

      for (var g = 0; g < groups.length; g++) {
        var grp = groups[g];
        var post = document.createElement("article");
        post.className = "x-post";

        var rail = document.createElement("div");
        rail.className = "x-rail";
        var av = document.createElement("div");
        av.className = "x-avatar";
        av.innerHTML = AVATAR_SVG;
        rail.appendChild(av);
        if (postCount > 1 && g < postCount - 1) {
          var line = document.createElement("div");
          line.className = "x-line";
          line.setAttribute("aria-hidden", "true");
          rail.appendChild(line);
        }

        var body = document.createElement("div");
        body.className = "x-body";

        var author = document.createElement("div");
        author.className = "x-author";
        var strong = document.createElement("strong");
        strong.textContent = "You";
        var handle = document.createElement("span");
        handle.textContent = "@yourhandle";
        author.appendChild(strong);
        author.appendChild(handle);
        body.appendChild(author);

        if (grp.text) {
          var textP = document.createElement("p");
          textP.className = "x-text";
          textP.textContent = grp.text;
          body.appendChild(textP);
        }

        var count = grp.images.length;
        var grid = document.createElement("div");
        if (count <= 4) {
          grid.className = "x-grid x-grid-" + count;
        } else {
          grid.className = "x-grid x-grid-many";
        }
        for (var j = 0; j < count; j++) {
          var cell = document.createElement("div");
          cell.className = "x-cell";
          var im = document.createElement("img");
          im.src = grp.images[j].thumb;
          im.alt = grp.images[j].alt;
          cell.appendChild(im);
          if (count > 4) {
            var numTag = document.createElement("span");
            numTag.className = "x-num";
            numTag.textContent = pad2(grp.images[j].num);
            cell.appendChild(numTag);
          }
          grid.appendChild(cell);
        }
        body.appendChild(grid);

        if (count > 4) {
          var approx = document.createElement("p");
          approx.className = "x-approx";
          approx.textContent = "Approximate. X picks the real grid.";
          body.appendChild(approx);
        }

        post.appendChild(rail);
        post.appendChild(body);
        thread.appendChild(post);
      }

      previewBox.appendChild(thread);
    }

    function updateExportMeta() {
      var n = activeCount();
      setDownload.disabled = n === 0;
      if (!n) {
        exportMeta.textContent = "Add 1 to 20 pictures, or drop one big picture to slice.";
        return;
      }
      var ext = setState.format === "jpg" ? ".jpg" : ".png";
      var rangeStr = n === 1 ? ("01" + ext) : ("01" + ext + " to " + pad2(n) + ext);
      if (setState.layout === "one-post") {
        exportMeta.textContent = "Zip packs " + rangeStr + " plus post-text.txt.";
      } else {
        var posts = Math.ceil(n / 4);
        var folderText = posts === 1 ? "post-1/" : ("post-1/ to post-" + posts + "/");
        exportMeta.textContent =
          "Zip packs " + posts + " folder" + (posts === 1 ? "" : "s") +
          " (" + folderText + ") with " + rangeStr + " plus post-text.txt.";
      }
    }

    function renderAll() {
      if (setState.source === "separate") {
        renderList();
      } else {
        renderSliceRow();
      }
      renderPreview();
      updateExportMeta();
    }

    function moveItem(from, to) {
      if (from < 0 || to < 0 || from >= setState.items.length || to >= setState.items.length || from === to) return;
      var moved = setState.items.splice(from, 1)[0];
      setState.items.splice(to, 0, moved);
      clearSizeWarn();
      renderAll();
    }

    function removeItem(idx) {
      if (idx < 0 || idx >= setState.items.length) return;
      setState.items.splice(idx, 1);
      if (setState.items.length < MAX_ITEMS) showLimitMsg(false);
      clearSizeWarn();
      renderAll();
    }

    function addSeparateFiles(fileList) {
      if (!fileList || !fileList.length) return;
      var images = [];
      for (var i = 0; i < fileList.length; i++) {
        var f = fileList[i];
        if (f && f.type && f.type.indexOf("image/") === 0) images.push(f);
      }
      if (images.length < fileList.length) {
        CS.notify((fileList.length - images.length) + " file(s) skipped: not pictures.");
      }
      if (!images.length) return;
      var slots = MAX_ITEMS - setState.items.length;
      var dropped = images.length > slots;
      showLimitMsg(dropped);
      if (slots <= 0) return;
      var toLoad = images.slice(0, slots);
      var pending = [];
      var unreadable = [];
      for (var j = 0; j < toLoad.length; j++) {
        (function (file) {
          pending.push(
            loadImageFile(file).then(function (img) {
              return { img: img, name: file.name || "image" };
            }).catch(function () {
              unreadable.push(file.name || "image");
              return null;
            })
          );
        })(toLoad[j]);
      }
      Promise.all(pending).then(function (loaded) {
        var added = 0;
        for (var k = 0; k < loaded.length; k++) {
          if (!loaded[k]) continue;
          if (setState.items.length >= MAX_ITEMS) {
            showLimitMsg(true);
            break;
          }
          setState.items.push({
            id: setState.nextId++,
            img: loaded[k].img,
            name: loaded[k].name,
            thumb: makeFramedThumb(loaded[k].img, setState.frame)
          });
          added++;
        }
        if (unreadable.length) {
          CS.notify("Could not read: " + unreadable.join(", ") + ". Use PNG, JPG, or WebP files.");
        }
        if (added > 0) {
          clearSizeWarn();
          renderAll();
        }
      });
    }

    function loadOneBigFile(file) {
      if (!file) return;
      if (!file.type || file.type.indexOf("image/") !== 0) {
        CS.notify("That file is not a picture. Use a PNG, JPG, or WebP.");
        return;
      }
      loadImageFile(file).then(function (img) {
        setState.oneImage = img;
        oneThumb.src = makeFramedThumb(img, "asis");
        oneThumb.hidden = false;
        clearSizeWarn();
        rebuildOneSlices();
        renderAll();
      }).catch(function () {
        CS.notify("Could not read that image. Try a PNG, JPG, or WebP.");
      });
    }

    function encodeExportCanvas(c, isJpg) {
      return new Promise(function (resolve, reject) {
        var mime = isJpg ? "image/jpeg" : "image/png";
        var cb = function (blob) {
          c.width = 0;
          c.height = 0;
          if (!blob) {
            reject(new Error((isJpg ? "JPG" : "PNG") + " encode failed"));
            return;
          }
          resolve(blob);
        };
        if (isJpg) {
          c.toBlob(cb, mime, 0.92);
        } else {
          c.toBlob(cb, mime);
        }
      });
    }

    // job = { source, img, frame } for a separate picture, or { source, big, spec } for a slice
    function renderExportBlob(job, isJpg) {
      var c = document.createElement("canvas");
      var ctx;
      if (job.source === "separate") {
        var img = job.img;
        var crop = computeCrop(img.width, img.height, job.frame);
        var longEdge = Math.max(crop.sw, crop.sh);
        var scale = longEdge > LONG_EDGE ? (LONG_EDGE / longEdge) : 1;
        var outW = Math.max(1, Math.round(crop.sw * scale));
        var outH = Math.max(1, Math.round(crop.sh * scale));
        c.width = outW;
        c.height = outH;
        ctx = c.getContext("2d");
        if (isJpg) {
          ctx.fillStyle = "#000000";
          ctx.fillRect(0, 0, outW, outH);
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, outW, outH);
      } else {
        var big = job.big;
        var sp = job.spec;
        c.width = sp.outW;
        c.height = sp.outH;
        ctx = c.getContext("2d");
        if (isJpg) {
          ctx.fillStyle = "#000000";
          ctx.fillRect(0, 0, sp.outW, sp.outH);
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        var drawSw = Math.max(1, sp.sw);
        var drawSx = Math.min(sp.sx, Math.max(0, big.width - drawSw));
        ctx.drawImage(big, drawSx, 0, drawSw, sp.srcH, 0, 0, sp.outW, sp.outH);
      }
      return encodeExportCanvas(c, isJpg);
    }

    /* ---------- bindings ---------- */
    bindSeg(modeSeg, function (v) {
      setState.mode = v;
      var isSet = v === "set";
      chopMode.hidden = isSet;
      chopResults.hidden = isSet;
      setMode.hidden = !isSet;
      setResults.hidden = !isSet;
      modeTag.textContent = isSet ? SET_TAG : CHOP_TAG;
    });

    bindSeg(sourceSeg, function (v) {
      setState.source = v;
      var isOne = v === "one";
      sepControls.hidden = isOne;
      oneControls.hidden = !isOne;
      sepView.hidden = isOne;
      oneView.hidden = !isOne;
      clearSizeWarn();
      renderAll();
    });

    bindSeg(frameSeg, function (v) {
      setState.frame = v;
      clearSizeWarn();
      refreshSeparateThumbs();
      renderAll();
    });

    bindSeg(curveSeg, function (v) {
      setState.curve = v;
      clearSizeWarn();
      rebuildOneSlices();
      renderAll();
    });

    bindSeg(formatSeg, function (v) {
      setState.format = v;
      clearSizeWarn();
      updateExportMeta();
    });

    bindSeg(layoutSeg, function (v) {
      setState.layout = v;
      numberingWrap.hidden = v !== "thread-of-4s";
      renderPreview();
      updateExportMeta();
    });

    setCountEl.addEventListener("input", function () {
      setState.oneCount = parseInt(setCountEl.value, 10);
      setCountOut.value = String(setState.oneCount);
      clearSizeWarn();
      rebuildOneSlices();
      renderAll();
    });

    setText.addEventListener("input", function () {
      textCount.textContent = setText.value.length + " / 280";
      renderPreview();
    });

    numberingEl.addEventListener("change", function () {
      setState.numbering = !!numberingEl.checked;
      renderPreview();
    });

    sortBtn.addEventListener("click", function () {
      setState.items.sort(function (a, b) {
        return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
      });
      clearSizeWarn();
      renderAll();
    });

    reverseBtn.addEventListener("click", function () {
      setState.items.reverse();
      clearSizeWarn();
      renderAll();
    });

    clearBtn.addEventListener("click", function () {
      setState.items = [];
      showLimitMsg(false);
      clearSizeWarn();
      renderAll();
    });

    setDrop.addEventListener("dragover", function (e) {
      e.preventDefault();
      setDrop.classList.add("drag");
    });
    setDrop.addEventListener("dragleave", function () { setDrop.classList.remove("drag"); });
    setDrop.addEventListener("drop", function (e) {
      e.preventDefault();
      setDrop.classList.remove("drag");
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
        addSeparateFiles(e.dataTransfer.files);
      }
    });
    setFiles.addEventListener("change", function () {
      if (setFiles.files && setFiles.files.length) {
        addSeparateFiles(setFiles.files);
      }
      setFiles.value = "";
    });

    oneDrop.addEventListener("dragover", function (e) {
      e.preventDefault();
      oneDrop.classList.add("drag");
    });
    oneDrop.addEventListener("dragleave", function () { oneDrop.classList.remove("drag"); });
    oneDrop.addEventListener("drop", function (e) {
      e.preventDefault();
      oneDrop.classList.remove("drag");
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
        loadOneBigFile(e.dataTransfer.files[0]);
      }
    });
    oneInput.addEventListener("change", function () {
      if (oneInput.files && oneInput.files[0]) {
        loadOneBigFile(oneInput.files[0]);
      }
      oneInput.value = "";
    });

    setDownload.addEventListener("click", function () {
      var n = activeCount();
      if (!n || typeof JSZip === "undefined") return;
      var isJpg = setState.format === "jpg";
      var ext = isJpg ? ".jpg" : ".png";
      var compression = isJpg ? "STORE" : "DEFLATE";
      var layout = setState.layout;

      setDownload.disabled = true;
      setDownload.textContent = "Building zip…";
      clearSizeWarn();

      // Freeze what is being exported now, so edits made while the zip builds cannot mix pictures up.
      var jobs = [];
      var snapshotEntries = activeThumbs();
      var snapshotGroups = buildPostGroups(snapshotEntries);
      var snapshotText = buildPostTextFile(snapshotGroups);
      var i;
      for (i = 0; i < n; i++) {
        if (setState.source === "separate") {
          jobs.push({ source: "separate", img: setState.items[i].img, frame: setState.frame });
        } else {
          jobs.push({ source: "one", big: setState.oneImage, spec: setState.oneSlices[i] });
        }
      }

      var blobs = [];
      var oversized = [];
      var chain = Promise.resolve();
      for (i = 0; i < n; i++) {
        (function (idx) {
          chain = chain.then(function () {
            return renderExportBlob(jobs[idx], isJpg).then(function (blob) {
              blobs.push(blob);
              if (blob.size > X_MAX_BYTES) {
                oversized.push(pad2(idx + 1) + ext);
              }
            });
          });
        })(i);
      }

      chain.then(function () {
        if (oversized.length) {
          sizeWarn.textContent =
            "Over X's 5 MB limit: " + oversized.join(", ") + "." +
            (isJpg ? " Try smaller source pictures." : " Switch to JPG to shrink them.");
          sizeWarn.hidden = false;
        }
        var zip = new JSZip();
        for (var k = 0; k < blobs.length; k++) {
          var fname = pad2(k + 1) + ext;
          if (layout === "thread-of-4s") {
            var folder = "post-" + (Math.floor(k / 4) + 1) + "/";
            zip.file(folder + fname, blobs[k], { compression: compression });
          } else {
            zip.file(fname, blobs[k], { compression: compression });
          }
        }
        zip.file("post-text.txt", snapshotText);
        return zip.generateAsync({ type: "blob", compression: compression });
      }).then(function (zipBlob) {
        CS.saveBlob(zipBlob, "chop-shop-set-" + n + "-" + layout + ".zip");
      }).catch(function (err) {
        CS.notify("Could not build the zip. " + (err && err.message ? err.message : err));
      }).then(function () {
        setDownload.disabled = activeCount() === 0;
        setDownload.textContent = "Download set zip";
      });
    });

    updateExportMeta();
  })();
