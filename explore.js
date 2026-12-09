(function () {
  const A = APP, { FIRST, LAST, nLat, nLon } = A, D = A.D;
  const ids = D.scenarios.map(s => s.id);
  const NEVER = "#bbbbbb";
  const ramp = d3.scaleSequential(d3.interpolateYlOrRd).domain([LAST, FIRST + 1]).clamp(true);
  const lut = d3.range(FIRST, LAST + 1).map(y => d3.rgb(ramp(y)));
  const nv = d3.rgb(NEVER);

  const st = { scn: "ssp585", thr: 1.5, year: LAST, pin: { ...A.state.pin }, name: null };
  const root = d3.select("#explore");

  const thrBtns = root.select(".ex-thr").selectAll("button").data(D.thresholds).join("button")
    .attr("type", "button").text(t => `${t}°C`).on("click", (ev, t) => set({ thr: t }));
  const scnBtns = root.select(".ex-scn").selectAll("button").data(ids).join("button")
    .attr("type", "button").html(id => `<i style="background:${A.COLOR[id]}"></i>${A.SHORT[id]}`)
    .on("click", (ev, id) => set({ scn: id }));
  const slider = root.select("#exYear").attr("min", FIRST).attr("max", LAST)
    .on("input", ev => { stop(); set({ year: +ev.target.value }); });
  const yrOut = root.select("#exYearOut");
  const playBtn = root.select("#exPlay");

  let timer = null;
  const stop = () => { if (timer) timer.stop(); timer = null; playBtn.text("▶ Play"); };
  playBtn.on("click", () => {
    if (timer) return stop();
    if (st.year >= LAST) set({ year: FIRST });
    playBtn.text("❚❚ Pause");
    timer = d3.interval(() => (st.year >= LAST ? stop() : set({ year: st.year + 1 })), 70);
  });

  const canvas = root.select("#exMap").node();
  canvas.width = nLon; canvas.height = nLat;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(nLon, nLat);
  const over = root.select("#exMapLines").attr("viewBox", `0 0 ${nLon} ${nLat}`);
  const geo = d3.geoPath(d3.geoEquirectangular().scale(nLon / (2 * Math.PI)).translate([nLon / 2, nLat / 2]));
  over.append("path").datum(WORLD.coast).attr("d", geo).attr("class", "ex-coast");
  over.append("path").datum(WORLD.borders).attr("d", geo).attr("class", "ex-border");
  const marker = over.append("circle").attr("r", 3).attr("class", "ex-pin");
  const hoverTxt = root.select("#exHover");

  const key = d3.select(canvas.parentNode).append("div").attr("class", "ex-legend");
  key.append("span").attr("class", "ex-grip").attr("aria-hidden", true).text("⠿");
  const keyBody = key.append("div").attr("class", "ex-keybody");
  const KW = 180, kx = d3.scaleLinear().domain([FIRST, LAST]).range([0, KW]);
  const ksvg = keyBody.append("svg").attr("viewBox", `-14 -3 ${KW + 28} 30`);
  ksvg.append("defs").append("linearGradient").attr("id", "exgrad")
    .selectAll("stop").data(d3.range(0, 1.01, 0.1)).join("stop")
    .attr("offset", t => t).attr("stop-color", t => ramp(FIRST + 1 + t * (LAST - FIRST - 1)));
  ksvg.append("rect").attr("width", KW).attr("height", 10).attr("fill", "url(#exgrad)");
  const kLater = ksvg.append("rect").attr("height", 10).attr("fill", NEVER);
  ksvg.append("g").attr("class", "axis").attr("transform", "translate(0,10)")
    .call(d3.axisBottom(kx).tickValues([2000, 2050, 2100]).tickFormat(d3.format("d")).tickSize(3))
    .call(ax => ax.select(".domain").remove());
  const kNow = ksvg.append("line").attr("class", "key-now").attr("y1", -3).attr("y2", 13);
  keyBody.append("p").attr("class", "ex-legend-gray").html(`<i style="background:${NEVER}"></i>Not reached yet`);

  let kdx = 0, kdy = 0, kdrag = null;
  const moveKey = (x, y) => {
    const box = key.node().getBoundingClientRect(), area = canvas.parentNode.getBoundingClientRect();
    const gap = parseFloat(getComputedStyle(key.node()).right), left = box.left - kdx, top = box.top - kdy;
    kdx = Math.min(Math.max(x, area.left + gap - left), area.right - gap - left - box.width);
    kdy = Math.min(Math.max(y, area.top + gap - top), area.bottom - gap - top - box.height);
    key.style("transform", kdx || kdy ? `translate(${kdx}px, ${kdy}px)` : null);
  };
  key.attr("title", "Drag to move. Double-click to put it back.")
    .on("pointerdown", ev => {
      if (ev.button) return;
      kdrag = { x: ev.clientX - kdx, y: ev.clientY - kdy };
      key.node().setPointerCapture(ev.pointerId);
      key.classed("dragging", true);
      ev.preventDefault();
    })
    .on("pointermove", ev => { if (kdrag) moveKey(ev.clientX - kdrag.x, ev.clientY - kdrag.y); })
    .on("pointerup pointercancel", () => { kdrag = null; key.classed("dragging", false); })
    .on("click mousemove", ev => ev.stopPropagation())
    .on("dblclick", () => moveKey(0, 0));
  addEventListener("resize", () => { kdx = kdy = 0; key.style("transform", null); });

  const cellAt = ev => {
    const b = canvas.getBoundingClientRect();
    const c = Math.min(nLon - 1, Math.max(0, Math.floor((ev.clientX - b.left) / b.width * nLon)));
    const r = nLat - 1 - Math.min(nLat - 1, Math.max(0, Math.floor((ev.clientY - b.top) / b.height * nLat)));
    return { r, c };
  };
  d3.select(canvas.parentNode)
    .on("click", ev => set({ pin: cellAt(ev), name: null }))
    .on("mousemove", ev => {
      const { r, c } = cellAt(ev), v = A.grid(st.scn, st.thr)[r * nLon + c];
      hoverTxt.text(`${A.fmtLatLon(r, c)}: ` + (v == null ? `doesn't reach ${st.thr}°C by ${LAST}`
        : `passes ${st.thr}°C in ${v}`));
    })
    .on("mouseleave", () => hoverTxt.text("Hover to see a place's year. Click to pick it."));

  const TW = 420, TH = 190, tm = { top: 10, right: 14, bottom: 24, left: 42 };
  const tx = d3.scaleLinear().domain([FIRST, LAST]).range([0, TW - tm.left - tm.right]);
  const ty = d3.scaleLinear().domain([0, 100]).range([TH - tm.top - tm.bottom, 0]);
  const tsvg = root.select("#exTimeline").attr("viewBox", `0 0 ${TW} ${TH}`);
  const tg = tsvg.append("g").attr("transform", `translate(${tm.left},${tm.top})`);
  tg.append("g").attr("class", "axis grid").call(d3.axisLeft(ty).ticks(4).tickSize(-tx.range()[1]).tickFormat(d => d + "%"));
  tg.append("g").attr("class", "axis").attr("transform", `translate(0,${ty.range()[0]})`)
    .call(d3.axisBottom(tx).ticks(5).tickFormat(d3.format("d")));
  const tline = d3.line().x((v, i) => tx(FIRST + i)).y(v => ty(v));
  const tpaths = tg.selectAll("path.ln").data(ids).join("path").attr("class", "ln").attr("fill", "none")
    .attr("stroke", d => A.COLOR[d]);
  const tcur = tg.append("line").attr("class", "cursor").attr("y1", 0).attr("y2", ty.range()[0]);
  const tdots = tg.selectAll("circle").data(ids).join("circle").attr("r", 3.5)
    .attr("fill", d => A.COLOR[d]).attr("stroke", "var(--bg)").attr("pointer-events", "none");

  const PW = 420, PH = 190, pm = { top: 10, right: 14, bottom: 24, left: 42 };
  const px = d3.scaleLinear().domain([FIRST, LAST]).range([0, PW - pm.left - pm.right]);
  const prow = d3.scaleBand().domain(D.thresholds).range([0, PH - pm.top - pm.bottom]).padding(0.2);
  const psvg = root.select("#exPlace").attr("viewBox", `0 0 ${PW} ${PH}`);
  const pg = psvg.append("g").attr("transform", `translate(${pm.left},${pm.top})`);
  pg.selectAll("rect.rowbg").data(D.thresholds).join("rect").attr("class", "rowbg").attr("x", -pm.left + 4)
    .attr("width", PW - 8).attr("y", t => prow(t) - 2).attr("height", prow.bandwidth() + 4)
    .style("cursor", "pointer").on("click", (ev, t) => set({ thr: t }));
  pg.selectAll("line.track").data(D.thresholds).join("line").attr("class", "track")
    .attr("x1", 0).attr("x2", px.range()[1]).attr("y1", t => prow(t) + prow.bandwidth() / 2).attr("y2", t => prow(t) + prow.bandwidth() / 2)
    .attr("pointer-events", "none");
  pg.append("g").attr("class", "axis").call(d3.axisLeft(prow).tickFormat(t => `${t}°C`).tickSize(0))
    .call(ax => ax.select(".domain").remove()).attr("pointer-events", "none");
  pg.append("g").attr("class", "axis").attr("transform", `translate(0,${prow.range()[1]})`)
    .call(d3.axisBottom(px).ticks(5).tickFormat(d3.format("d")));
  const pcur = pg.append("line").attr("class", "cursor").attr("y1", 0).attr("y2", prow.range()[1]).attr("pointer-events", "none");
  const dy = i => (i - 1) * 5;

  function set(patch) {
    Object.assign(st, patch);
    render();
  }

  function render() {
    const { scn, thr, year, pin } = st;
    thrBtns.classed("on", t => t === thr).attr("aria-pressed", t => t === thr);
    scnBtns.classed("on", id => id === scn).attr("aria-pressed", id => id === scn);
    slider.property("value", year);
    yrOut.text(year);

    const g = A.grid(scn, thr);
    for (let i = 0; i < g.length; i++) {
      const r = Math.floor(i / nLon), c = i % nLon, o = ((nLat - 1 - r) * nLon + c) * 4, v = g[i];
      const col = v == null || v > year ? nv : lut[Math.max(v, FIRST) - FIRST];
      img.data[o] = col.r; img.data[o + 1] = col.g; img.data[o + 2] = col.b; img.data[o + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    kLater.attr("x", kx(year)).attr("width", KW - kx(year));
    kNow.attr("x1", kx(year)).attr("x2", kx(year));
    marker.attr("cx", pin.c + 0.5).attr("cy", nLat - 1 - pin.r + 0.5);

    const ser = Object.fromEntries(ids.map(id => [id, A.cum(id, thr)]));
    tpaths.attr("d", d => tline(ser[d].slice(0, year - FIRST + 1)))
      .attr("stroke-width", d => d === scn ? 2.5 : 1.5).attr("opacity", d => d === scn ? 1 : 0.6);
    tcur.attr("x1", tx(year)).attr("x2", tx(year));
    tdots.attr("cx", tx(year)).attr("cy", d => ty(ser[d][year - FIRST]));
    root.select("#exTlTitle").text(`Share of the globe past ${thr}°C`);
    // like the top timeline: the chosen path is highlighted (display only; pick a path with the Emissions buttons)
    root.select("#exTlKey").html(`<strong>${year}</strong>: ` + ids.map(id =>
      `<span class="pick${id === scn ? " on" : ""}"><span style="color:${A.COLOR[id]}">●</span> ${A.SHORT[id]} <strong>${ser[id][year - FIRST].toFixed(0)}%</strong></span>`).join(""));

    const name = st.name || (pin.r === A.SD.r && pin.c === A.SD.c ? "San Diego" : A.fmtLatLon(pin.r, pin.c));
    root.select("#exPlaceTitle").text(`When ${name} passes each line`);
    pg.selectAll("rect.rowbg").classed("sel", t => t === thr);
    pcur.attr("x1", px(year)).attr("x2", px(year));
    const pts = [];
    D.thresholds.forEach(t => ids.forEach((id, i) => {
      const v = A.placeCross(id, t, pin.r, pin.c);
      if (v != null) pts.push({ t, id, i, v });
    }));
    // like the top chart: a dot shows once the year reaches it, and the chosen path's dots are labelled with their year
    pg.selectAll("g.pt").data(pts, d => d.t + d.id).join(enter => {
      const e = enter.append("g").attr("class", "pt").attr("pointer-events", "none");
      e.append("circle").attr("r", 3.5).attr("stroke-width", 1.5);
      e.append("text").attr("class", "yrtxt").attr("x", 7).attr("y", 3.5);
      return e;
    }).attr("transform", d => `translate(${px(Math.max(FIRST, d.v))},${prow(d.t) + prow.bandwidth() / 2 + dy(d.i)})`)
      .style("opacity", d => d.v <= year ? 1 : 0)
      .each(function (d) {
        const g = d3.select(this);
        g.select("circle").attr("fill", A.COLOR[d.id]).attr("stroke", A.COLOR[d.id]);
        g.select("text").text(d.id === scn && d.v <= year ? d.v : "").attr("fill", A.COLOR[d.id]);
      });
  }

  A.on((s, keys) => {
    if (keys.includes("pin")) set({ pin: { ...s.pin }, name: s.pinName && s.pinName !== "your area" ? s.pinName : null });
  });
  set({});
})();