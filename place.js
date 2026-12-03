// View 3: when does the pinned place cross each threshold, under each emissions path?
// Default pin is San Diego; click the map to pin anywhere. Optional global-mean markers
// appear if data/series_data.js (window.SERIES) has been exported from the notebook.
(function () {
  const A = APP, { FIRST, LAST } = A, D = A.D;
  const W = 888, H = 330, m = { top: 44, right: 150, bottom: 40, left: 64 };
  const iw = W - m.left - m.right, ih = H - m.top - m.bottom;
  const x = d3.scaleLinear().domain([FIRST, LAST]).range([0, iw]);
  const rows = d3.scaleBand().domain(D.thresholds).range([0, ih]).padding(0.25);
  const GUT = iw + 40;                                   // x of the "not by 2100" column
  const ids = D.scenarios.map(s => s.id), dy = i => (i - 1) * 10;

  const svg = d3.select("#place").attr("viewBox", `0 0 ${W} ${H}`);
  const g = svg.append("g").attr("transform", `translate(${m.left},${m.top})`);

  g.append("g").attr("class", "axis").attr("transform", `translate(0,${ih})`)
    .call(d3.axisBottom(x).ticks(10).tickFormat(d3.format("d")));
  g.append("text").attr("class", "label").attr("x", GUT).attr("y", -10).attr("text-anchor", "middle").text("Not by 2100");
  // legend
  const lgd = svg.append("g").attr("transform", `translate(${m.left},14)`);
  ids.forEach((id, i) => {
    lgd.append("circle").attr("cx", 6 + i * 150).attr("cy", 0).attr("r", 5.5).attr("fill", A.COLOR[id]);
    lgd.append("text").attr("class", "label").attr("x", 18 + i * 150).attr("y", 4).text(A.label(id));
  });
  const gmLegend = lgd.append("text").attr("class", "label").attr("x", 470).attr("y", 4).style("display", "none")
    .text("◆ global average, selected path");

  const rowG = g.selectAll("g.row").data(D.thresholds).join("g").attr("class", "row")
    .attr("transform", d => `translate(0,${rows(d) + rows.bandwidth() / 2})`)
    .style("cursor", "pointer").on("click", (ev, d) => A.set({ thr: d }));
  rowG.append("rect").attr("class", "rowbg").attr("x", -m.left + 4).attr("y", -rows.bandwidth() / 2)
    .attr("width", W - 8).attr("height", rows.bandwidth());
  rowG.append("line").attr("x1", 0).attr("x2", iw).attr("class", "track");
  rowG.append("text").attr("class", "label rowlab").attr("x", -10).attr("y", 4).attr("text-anchor", "end").text(d => d + "°C");

  const cursor = g.append("line").attr("y1", -4).attr("y2", ih).attr("class", "cursor").attr("pointer-events", "none");
  const dotsG = g.append("g");
  const gmG = g.append("g");

  const gmCross = (s, t) => {
    if (!window.SERIES || !SERIES.global || !SERIES.global[s]) return null;
    const i = SERIES.global[s].findIndex(v => v != null && v >= t);
    return i < 0 ? null : SERIES.years[i];
  };

  function render() {
    const { scn, thr, year, pin } = A.state;
    const { r, c } = pin;
    const isSD = r === A.SD.r && c === A.SD.c;
    const named = A.state.pinName && A.state.pinName !== "your area" ? A.state.pinName : null;
    const place = named || (isSD ? "San Diego" : "This place");
    const coords = A.fmtLatLon(r, c);
    d3.select("#placeName").text(named || isSD ? `${place} (grid cell at ${coords})` : `Pinned place (${coords})`);
    rowG.select(".rowbg").attr("class", d => "rowbg" + (d === thr ? " sel" : ""));
    cursor.attr("x1", x(year)).attr("x2", x(year));

    const pts = [];
    D.thresholds.forEach(t => ids.forEach((id, i) => pts.push({ t, id, i, v: A.placeCross(id, t, r, c) })));
    dotsG.selectAll("g.pt").data(pts, d => d.t + d.id).join(enter => {
      const e = enter.append("g").attr("class", "pt");
      e.append("circle").attr("r", 5.5);
      e.append("text").attr("class", "yrtxt").attr("x", 9).attr("y", 3.5);
      e.append("title");
      return e;
    }).attr("transform", d => `translate(${d.v == null ? GUT + dy(d.i) * 1.2 : x(Math.max(FIRST, d.v))},${rows(d.t) + rows.bandwidth() / 2 + dy(d.i)})`)
      .each(function (d) {
        const s = d3.select(this), ok = d.v != null;
        s.select("circle").attr("fill", ok ? A.COLOR[d.id] : "var(--bg)").attr("stroke", A.COLOR[d.id]).attr("stroke-width", ok ? 1.5 : 2);
        s.select("text").text(ok && d.id === scn ? (d.v <= FIRST ? "≤2000" : d.v) : "").attr("fill", A.COLOR[d.id]);
        s.select("title").text(`${A.label(d.id)}: ` + (ok ? (d.v <= FIRST ? "already past it in 2000" : `crosses ${d.t}°C in ${d.v}`) : `does not reach ${d.t}°C by 2100`));
      });

    const gm = D.thresholds.map(t => ({ t, v: gmCross(scn, t) })).filter(d => d.v != null);
    gmLegend.style("display", window.SERIES ? null : "none");
    gmG.selectAll("path").data(gm, d => d.t).join("path")
      .attr("d", d3.symbol(d3.symbolDiamond, 90)).attr("fill", "var(--fg)").attr("stroke", "var(--bg)")
      .attr("transform", d => `translate(${x(d.v)},${rows(d.t) + rows.bandwidth() / 2 - 20})`);

    // headline sentence for the selected threshold
    const v = Object.fromEntries(ids.map(id => [id, A.placeCross(id, thr, r, c)]));
    const reach = ids.filter(id => v[id] != null), never = ids.filter(id => v[id] == null);
    let s;
    if (!reach.length) s = `${place} does not reach ${thr}°C by 2100 under any of the three paths.`;
    else {
      const yrs = reach.map(id => v[id]), lo = d3.min(yrs), hi = d3.max(yrs);
      s = `${place} crosses ${thr}°C ` + (lo === hi ? `in ${lo}` : `between ${lo} and ${hi}`) +
        ` (${reach.map(id => `${A.SHORT[id].toLowerCase()} ${v[id]}`).join(", ")})`;
      s += never.length ? `, but <strong>never</strong> under the ${never.map(id => A.SHORT[id].toLowerCase()).join(" or ")} path${never.length > 1 ? "s" : ""}.` : ".";
    }
    d3.select("#placeReadout").html(s);
  }

  A.on(render);
  render();
})();