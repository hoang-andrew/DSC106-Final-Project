// Chart 2 (bottom-left panel): when does the pinned place cross each threshold, under each emissions path?
// A dot is hidden until the year on the ruler passes its crossing year. Paths that never reach a line by 2100
// get no dot on that row. Click a row to show that threshold on the map.
// Default pin is San Diego; click the map to pin anywhere. Optional global-mean markers appear if
// data/series_data.js (window.SERIES) has been exported from the notebook.
(function () {
  const A = APP, { FIRST, LAST } = A, D = A.D;
  const W = 410, H = 190, m = { top: 30, right: 36, bottom: 22, left: 42 };
  const iw = W - m.left - m.right, ih = H - m.top - m.bottom;
  const x = d3.scaleLinear().domain([FIRST, LAST]).range([0, iw]);
  const rows = d3.scaleBand().domain(D.thresholds).range([0, ih]).padding(0.15);
  const ids = D.scenarios.map(s => s.id), dy = i => (i - 1) * 7;

  const svg = d3.select("#place").attr("viewBox", `0 0 ${W} ${H}`);
  const g = svg.append("g").attr("transform", `translate(${m.left},${m.top})`);

  g.append("g").attr("class", "axis").attr("transform", `translate(0,${ih})`)
    .call(d3.axisBottom(x).ticks(5).tickFormat(d3.format("d")));
  // legend
  const lgd = svg.append("g").attr("transform", `translate(${m.left},10)`);
  ids.forEach((id, i) => {
    lgd.append("circle").attr("cx", 4 + i * 66).attr("cy", 0).attr("r", 4).attr("fill", A.COLOR[id]);
    lgd.append("text").attr("class", "label").attr("x", 12 + i * 66).attr("y", 4).style("font-size", "11px").text(A.SHORT[id]);
  });
  const gmLegend = lgd.append("text").attr("class", "label").attr("x", 210).attr("y", 4).style("font-size", "11px")
    .style("display", "none").text("◆ global average");

  const rowG = g.selectAll("g.row").data(D.thresholds).join("g").attr("class", "row")
    .attr("transform", d => `translate(0,${rows(d) + rows.bandwidth() / 2})`)
    .style("cursor", "pointer").on("click", (ev, d) => A.set({ thr: d }));
  rowG.append("rect").attr("class", "rowbg").attr("x", -m.left + 2).attr("y", -rows.bandwidth() / 2)
    .attr("width", W - 4).attr("height", rows.bandwidth());
  rowG.append("line").attr("x1", 0).attr("x2", iw).attr("class", "track");
  rowG.append("text").attr("class", "label rowlab").attr("x", -8).attr("y", 4).attr("text-anchor", "end").text(d => d + "°C");

  const cursor = g.append("line").attr("y1", -4).attr("y2", ih).attr("class", "cursor").attr("pointer-events", "none");
  const dotsG = g.append("g");
  const gmG = g.append("g");

  const gmCross = (s, t) => {
    if (!window.SERIES || !SERIES.global || !SERIES.global[s]) return null;
    const i = SERIES.global[s].findIndex(v => v != null && v >= t);
    return i < 0 ? null : SERIES.years[i];
  };
  const moveCursor = yf => { const c = x(Math.max(FIRST, Math.min(LAST, yf))); cursor.attr("x1", c).attr("x2", c); };

  function render() {
    const { scn, thr, year, pin } = A.state;
    const { r, c } = pin;
    const isSD = r === A.SD.r && c === A.SD.c;
    const named = A.state.pinName && A.state.pinName !== "your area" ? A.state.pinName : null;
    const place = named || (isSD ? "San Diego" : A.state.pinName === "your area" ? "Your area" : "This place");
    d3.select("#placeName").text(`When ${place === "This place" ? "the pinned place" : place} (${A.fmtLatLon(r, c)}) crosses each line`);
    rowG.select(".rowbg").attr("class", d => "rowbg" + (d === thr ? " sel" : ""));
    moveCursor(Math.abs(lastFloat - year) <= 0.5 ? lastFloat : year);

    const pts = [];
    D.thresholds.forEach(t => ids.forEach((id, i) => {
      const v = A.placeCross(id, t, r, c);
      if (v != null) pts.push({ t, id, i, v });
    }));
    dotsG.selectAll("g.pt").data(pts, d => d.t + d.id).join(enter => {
      const e = enter.append("g").attr("class", "pt");
      e.append("circle").attr("r", 4);
      e.append("text").attr("class", "yrtxt").attr("x", 7).attr("y", 3.5);
      e.append("title");
      return e;
    }).attr("transform", d => `translate(${x(Math.max(FIRST, d.v))},${rows(d.t) + rows.bandwidth() / 2 + dy(d.i)})`)
      .each(function (d) {
        const s = d3.select(this), shown = d.v <= year;
        s.style("opacity", shown ? 1 : 0).style("pointer-events", shown ? null : "none");
        s.select("circle").attr("fill", A.COLOR[d.id]).attr("stroke", A.COLOR[d.id]).attr("stroke-width", 1.3);
        s.select("text").text(shown && d.id === scn ? d.v : "").attr("fill", A.COLOR[d.id]);
        s.select("title").text(`${A.label(d.id)}: crosses ${d.t}°C in ${d.v}`);
      });

    const gm = D.thresholds.map(t => ({ t, v: gmCross(scn, t) })).filter(d => d.v != null);
    gmLegend.style("display", window.SERIES ? null : "none");
    gmG.selectAll("path").data(gm, d => d.t).join("path")
      .attr("d", d3.symbol(d3.symbolDiamond, 50)).attr("fill", "var(--fg)").attr("stroke", "var(--bg)")
      .attr("transform", d => `translate(${x(d.v)},${rows(d.t) + rows.bandwidth() / 2 - 12})`);
  }

  // follow the ruler (scroll.js calls A.moveRuler with the whole year each time the line crosses a year tick)
  let lastFloat = A.state.year;
  const prevMove = A.moveRuler;
  A.moveRuler = yf => { if (prevMove) prevMove(yf); lastFloat = yf; moveCursor(yf); };

  A.on(render);
  render();
})();