(() => {
  const area = document.querySelector(".graphic"), rail = document.querySelector(".yearrail"), charts = document.querySelector("#charts"),
    btnRow = document.querySelector(".zoombtns .row");
  const reclamps = [];   // one per box: pulls a moved box back inside the map after something changed size

  document.querySelectorAll(".chart, .legend").forEach(box => {
    const grip = box.querySelector("figcaption, .key-title");
    let dx = 0, dy = 0, drag = null;

    const clampTo = (x, y) => {
      const home = box.getBoundingClientRect(), bounds = area.getBoundingClientRect();
      const left = home.left - dx, top = home.top - dy, gap = parseFloat(getComputedStyle(charts).left);
      dx = Math.min(Math.max(x, bounds.left + gap - left), rail.getBoundingClientRect().left - gap - left - home.width);
      dy = Math.min(Math.max(y, Math.max(bounds.top, btnRow.getBoundingClientRect().bottom) + gap - top), bounds.bottom - gap - top - home.height);
      box.style.transform = dx || dy ? `translate(${dx}px, ${dy}px)` : "";
    };
    reclamps.push(() => clampTo(dx, dy));

    grip.tabIndex = 0;
    grip.title = "Drag to move. Double-click to put it back.";

    grip.addEventListener("pointerdown", ev => {
      if (ev.button) return;
      drag = { x: ev.clientX - dx, y: ev.clientY - dy };
      grip.setPointerCapture(ev.pointerId);
      box.classList.add("dragging");
      ev.preventDefault();
    });
    grip.addEventListener("pointermove", ev => {
      if (drag) clampTo(ev.clientX - drag.x, ev.clientY - drag.y);
    });
    const drop = () => { drag = null; box.classList.remove("dragging"); };
    grip.addEventListener("pointerup", drop);
    grip.addEventListener("pointercancel", drop);
    grip.addEventListener("dblclick", () => clampTo(0, 0));

    grip.addEventListener("keydown", ev => {
      const step = ev.shiftKey ? 60 : 20;
      const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[ev.key];
      if (ev.key === "Home") clampTo(0, 0);
      else if (move) clampTo(dx + move[0], dy + move[1]);
      else return;
      ev.preventDefault();
    });

    if (box.classList.contains("chart")) addResize(box);
  });
  const reclampAll = () => reclamps.forEach(f => f());

  // ---- resize the two charts: a handle in each chart's top-right corner ------------------------------------
  // The charts sit on the bottom-left corner of the map, so a bigger chart grows up and to the right: drag the handle
  // up or right to enlarge, down or left to shrink. Only the width is set; the charts' SVGs keep their shape, so the
  // height (and the axis text) follows. Double-click the handle (or press Home on it) for the original size.
  function addResize(box) {
    const MIN = 260;
    const handle = document.createElement("span");
    handle.className = "chart-resize";
    handle.tabIndex = 0;
    handle.setAttribute("role", "button");
    handle.setAttribute("aria-label", "Resize chart: arrow keys to change the size, Home for the original size");
    handle.title = "Drag to resize. Double-click for the original size.";
    box.appendChild(handle);

    // set a width, then shrink it if the chart would run past the year rail or above the map buttons
    function setWidth(w) {
      if (w == null) { box.style.width = ""; reclampAll(); return; }
      const gap = parseFloat(getComputedStyle(charts).left), bounds = area.getBoundingClientRect();
      const topLimit = Math.max(bounds.top, btnRow.getBoundingClientRect().bottom) + gap;
      const maxW = rail.getBoundingClientRect().left - gap - (bounds.left + gap);
      box.style.width = Math.round(Math.max(MIN, Math.min(maxW, w))) + "px";
      for (let i = 0; i < 4; i++) {                       // height follows width, so scale down until it fits
        const r = box.getBoundingClientRect(), room = bounds.bottom - gap - topLimit;
        if (r.height <= room || r.width <= MIN) break;
        box.style.width = Math.round(Math.max(MIN, r.width * room / r.height - 2)) + "px";
      }
      reclampAll();
    }

    let start = null;
    handle.addEventListener("pointerdown", ev => {
      if (ev.button) return;
      const r = box.getBoundingClientRect();
      start = { x: ev.clientX, y: ev.clientY, w: r.width, ratio: r.width / r.height };
      handle.setPointerCapture(ev.pointerId);
      box.classList.add("resizing");
      ev.preventDefault();
      ev.stopPropagation();
    });
    handle.addEventListener("pointermove", ev => {
      if (!start) return;
      const across = ev.clientX - start.x, up = (start.y - ev.clientY) * start.ratio;   // up, in width units
      setWidth(start.w + (Math.abs(across) >= Math.abs(up) ? across : up));
    });
    const end = () => { start = null; box.classList.remove("resizing"); };
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
    handle.addEventListener("dblclick", ev => { ev.stopPropagation(); setWidth(null); });
    handle.addEventListener("click", ev => ev.stopPropagation());
    handle.addEventListener("keydown", ev => {
      const step = ev.shiftKey ? 60 : 20, w = box.getBoundingClientRect().width;
      const d = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step }[ev.key];
      if (ev.key === "Home") setWidth(null);
      else if (d) setWidth(w + d);
      else return;
      ev.preventDefault();
    });
    // a window resize resets positions (below); keep a resized chart within the new screen too
    addEventListener("resize", () => { if (box.style.width) setWidth(parseFloat(box.style.width)); });
  }

  const legend = document.querySelector(".legend");
  new ResizeObserver(() => (legend.style.width = btnRow.getBoundingClientRect().width + "px")).observe(btnRow);

  const toggle = document.querySelector("#chartsToggle");
  toggle.addEventListener("click", () => {
    const hide = charts.classList.toggle("hidden");
    toggle.textContent = hide ? "Show charts" : "Hide charts";
    toggle.setAttribute("aria-expanded", !hide);
  });

  addEventListener("resize", () => document.querySelectorAll(".chart, .legend").forEach(box => (box.style.transform = "")));
})();