(() => {
  const area = document.querySelector(".graphic"), rail = document.querySelector(".yearrail"), charts = document.querySelector("#charts"),
    btnRow = document.querySelector(".zoombtns .row");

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
  });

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