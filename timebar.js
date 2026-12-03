// The project's single clock: a vertical timeline (2000 at the top, 2100 at the bottom) that sits
// beside the story text. The map and the cursors on the other views change year ONLY through this
// control (drag, click, keys, Play) or through the scroll story.
(function () {
  const A = APP, { FIRST, LAST } = A, D = A.D;
  const m = { top: 14, bottom: 14 }, TX = 46;                  // TX = x of the track
  let W = 124, H = 500, ih = H - m.top - m.bottom;             // re-measured in layout() to fill the column
  const y = d3.scaleLinear().domain([FIRST, LAST]).range([0, ih]);

  const svg = d3.select("#timebar")
    .attr("role", "slider").attr("tabindex", 0).attr("aria-label", "Year").attr("aria-orientation", "vertical")
    .attr("aria-valuemin", FIRST).attr("aria-valuemax", LAST);
  const g = svg.append("g").attr("transform", `translate(0,${m.top})`);

  const track = g.append("rect").attr("class", "tb-track").attr("x", TX - 3).attr("y", 0).attr("width", 6).attr("rx", 3);
  const fill = g.append("rect").attr("class", "tb-fill").attr("x", TX - 3).attr("y", 0).attr("width", 6).attr("rx", 3);
  const axis = g.append("g").attr("class", "axis").attr("transform", `translate(${TX - 9},0)`);
  const msG = g.append("g");
  const head = g.append("circle").attr("class", "tb-head").attr("r", 9).attr("cx", TX);

  const ids = D.scenarios.map(s => s.id);
  // weighted median crossing year of the cells in a latitude band ("never" counts as later than any year)
  function bandMedian(s, t, inBand) {
    const gr = A.grid(s, t), items = [];
    let tot = 0;
    for (let i = 0; i < gr.length; i++) {
      if (!inBand(A.lat[Math.floor(i / A.nLon)])) continue;
      items.push([gr[i] == null ? Infinity : gr[i], A.wts[i]]); tot += A.wts[i];
    }
    items.sort((a, b) => a[0] - b[0]);
    let acc = 0;
    for (const [v, w] of items) { acc += w; if (acc >= tot / 2) return isFinite(v) ? v : null; }
    return null;
  }
  // year after the last year where the three paths are within 5 points of each other
  function splitYear(t) {
    const ser = ids.map(id => A.cum(id, t));
    for (let i = LAST - FIRST; i >= 0; i--) {
      const v = ser.map(s => s[i]);
      if (d3.max(v) - d3.min(v) <= 5) return i === LAST - FIRST ? null : FIRST + i + 1;
    }
    return FIRST;
  }

  function drawMilestones() {
    const { scn, thr } = A.state;
    const ms = [
      { yr: bandMedian(scn, thr, la => la > 66), text: "Arctic" },
      { yr: bandMedian(scn, thr, la => Math.abs(la) < 23), text: "Tropics" },
      { yr: splitYear(thr), text: "Paths split" },
    ].filter(d => d.yr != null && d.yr > FIRST).sort((a, b) => a.yr - b.yr);
    // labels keep a minimum vertical gap; a short leader joins each label to its dot
    let prev = -1e9;
    ms.forEach(d => { d.py = y(d.yr); d.ly = Math.max(d.py, prev + 15); prev = d.ly; });
    const sel = msG.selectAll("g.ms").data(ms, d => d.text).join(enter => {
      const e = enter.append("g").attr("class", "ms");
      e.append("path"); e.append("circle").attr("r", 4).attr("cx", TX); e.append("text").attr("x", TX + 20);
      return e;
    });
    sel.select("path").attr("d", d => `M${TX + 4},${d.py}L${TX + 14},${d.ly}`);
    sel.select("circle").attr("cy", d => d.py);
    sel.select("text").attr("y", d => d.ly + 4).text(d => `${d.text} ${d.yr}`);
  }

  function drawYear() {
    const yr = A.state.year;
    fill.attr("height", y(yr)); head.attr("cy", y(yr));
    svg.attr("aria-valuenow", yr).attr("aria-valuetext", String(yr));
    d3.select("#yrOut").text(yr);
  }

  // ---- drag / click / keyboard ---------------------------------------------
  const setFromPointer = ev => {
    const [, py] = d3.pointer(ev.sourceEvent || ev, g.node());
    stop(); A.set({ year: Math.max(FIRST, Math.min(LAST, Math.round(y.invert(py)))) });
  };
  const hit = g.append("rect").attr("x", 0).attr("y", -m.top).attr("width", TX + 14).attr("fill", "none")
    .attr("pointer-events", "all").style("cursor", "ns-resize")
    .call(d3.drag().on("start drag", setFromPointer));
  head.raise();
  svg.on("keydown", ev => {
    const step = ev.shiftKey ? 10 : 1, k = ev.key;
    const dir = k === "ArrowDown" || k === "ArrowRight" ? 1 : k === "ArrowUp" || k === "ArrowLeft" ? -1 : 0;
    if (k === "Home") A.set({ year: FIRST }); else if (k === "End") A.set({ year: LAST });
    else if (dir) A.set({ year: Math.max(FIRST, Math.min(LAST, A.state.year + dir * step)) });
    else return;
    stop(); ev.preventDefault();
  });

  // ---- play ----------------------------------------------------------------
  let timer = null;
  const playBtn = d3.select("#play");
  function stop() { if (timer) { timer.stop(); timer = null; } playBtn.text("▶ Play"); }
  A.stopPlay = stop;
  playBtn.on("click", () => {
    if (timer) return stop();
    if (A.state.year >= LAST) A.set({ year: FIRST });
    playBtn.text("❚❚ Pause");
    let last = 0;
    timer = d3.timer(el => {
      if (el - last < 70) return;
      last = el;
      if (A.state.year >= LAST) return stop();
      A.set({ year: A.state.year + 1 });
    });
  });

  // fill the whole height of the column: 1 year ~ (viewport height / 100) px, so dragging is finer
  function layout() {
    const r = svg.node().getBoundingClientRect();
    if (r.width < 10 || r.height < 10) return;
    W = Math.round(r.width); H = Math.round(r.height); ih = H - m.top - m.bottom;
    svg.attr("viewBox", `0 0 ${W} ${H}`);
    y.range([0, ih]);
    track.attr("height", ih);
    axis.call(d3.axisLeft(y).tickValues(d3.range(FIRST, LAST + 1, 10)).tickFormat(d3.format("d")).tickSizeOuter(0));
    hit.attr("height", H);
    drawMilestones(); drawYear();
  }
  if (window.ResizeObserver) new ResizeObserver(layout).observe(svg.node());
  window.addEventListener("resize", layout);

  A.on((st, keys) => {
    if (keys.includes("year")) drawYear();
    if (keys.includes("scn") || keys.includes("thr")) drawMilestones();
  });
  layout(); drawMilestones(); drawYear();
})();
