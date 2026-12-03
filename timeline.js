// View 1: how much of the globe has crossed the threshold, by year, for each emissions path.
// Drag the year cursor (or use the Year slider / Play) to step the map through time.
(function () {
  const A = APP, { FIRST, LAST } = A, D = A.D;
  const W = 888, H = 320, m = { top: 24, right: 96, bottom: 44, left: 56 };
  const iw = W - m.left - m.right, ih = H - m.top - m.bottom;
  const x = d3.scaleLinear().domain([FIRST, LAST]).range([0, iw]);
  const y = d3.scaleLinear().domain([0, 100]).range([ih, 0]);

  const svg = d3.select("#timeline").attr("viewBox", `0 0 ${W} ${H}`);
  const g = svg.append("g").attr("transform", `translate(${m.left},${m.top})`);

  g.append("g").attr("class", "axis grid").call(d3.axisLeft(y).ticks(5).tickSize(-iw).tickFormat(d => d + "%"));
  g.append("g").attr("class", "axis").attr("transform", `translate(0,${ih})`)
    .call(d3.axisBottom(x).ticks(10).tickFormat(d3.format("d")));
  g.append("text").attr("class", "label").attr("x", iw / 2).attr("y", ih + 38).attr("text-anchor", "middle").text("Year");
  g.append("text").attr("class", "label").attr("transform", `translate(-42,${ih / 2}) rotate(-90)`)
    .attr("text-anchor", "middle").text("Share of the globe's area past the threshold");

  // annotation: shaded span where the three futures are still indistinguishable
  const band = g.append("rect").attr("y", 0).attr("height", ih).attr("class", "band");
  const bandTxt = g.append("text").attr("class", "note-txt").attr("y", 14);

  const ids = D.scenarios.map(s => s.id);
  const line = d3.line().x((d, i) => x(FIRST + i)).y(d => y(d));
  const paths = g.selectAll("path.ln").data(ids).join("path").attr("class", "ln")
    .attr("fill", "none").attr("stroke", d => A.COLOR[d]).attr("stroke-linejoin", "round");
  const ends = g.selectAll("text.end").data(ids).join("text").attr("class", "end")
    .attr("x", iw + 8).attr("fill", d => A.COLOR[d]).style("cursor", "pointer")
    .on("click", (ev, d) => A.set({ scn: d }));

  // cursor
  const cg = g.append("g").attr("pointer-events", "none");
  const cLine = cg.append("line").attr("y1", 0).attr("y2", ih).attr("class", "cursor");
  const cYear = cg.append("text").attr("class", "label").attr("y", -8).attr("text-anchor", "middle");
  const cDots = cg.selectAll("circle").data(ids).join("circle").attr("r", 4.5)
    .attr("fill", d => A.COLOR[d]).attr("stroke", "var(--bg)").attr("stroke-width", 1.5);

  const setYear = ev => {
    const [px] = d3.pointer(ev.sourceEvent || ev, g.node());
    A.set({ year: Math.max(FIRST, Math.min(LAST, Math.round(x.invert(px)))) });
  };
  g.append("rect").attr("width", iw).attr("height", ih).attr("fill", "none").attr("pointer-events", "all")
    .style("cursor", "ew-resize").call(d3.drag().on("start drag", setYear));

  function render() {
    const { scn, thr, year } = A.state;
    const series = Object.fromEntries(ids.map(id => [id, A.cum(id, thr)]));
    paths.attr("d", d => line(series[d]))
      .attr("stroke-width", d => d === scn ? 3.5 : 2).attr("opacity", d => d === scn ? 1 : 0.6);

    // end labels with a minimum gap so close lines stay readable
    const lab = ids.map(id => ({ id, y: y(series[id][LAST - FIRST]) })).sort((a, b) => a.y - b.y);
    for (let i = 1; i < lab.length; i++) lab[i].y = Math.max(lab[i].y, lab[i - 1].y + 15);
    const ly = Object.fromEntries(lab.map(l => [l.id, l.y]));
    ends.attr("y", d => ly[d] + 4).attr("font-weight", d => d === scn ? 700 : 400)
      .text(d => `${A.SHORT[d]} ${series[d][LAST - FIRST].toFixed(0)}%`);

    // first year the spread between scenarios exceeds 5 percentage points
    // (year after the LAST year where the spread is still <= 5 points, so early noise can't end the band)
    let div = null;
    for (let i = LAST - FIRST; i >= 0; i--) {
      const v = ids.map(id => series[id][i]);
      if (d3.max(v) - d3.min(v) <= 5) { div = i === LAST - FIRST ? null : FIRST + i + 1; break; }
      if (i === 0) div = FIRST;
    }
    band.style("display", div ? null : "none").attr("x", 0).attr("width", div ? x(div) : 0);
    bandTxt.style("display", div && div - FIRST > 12 ? null : "none").attr("x", 6)
      .text(div ? `Until ~${div} the three futures look alike` : "");

    cLine.attr("x1", x(year)).attr("x2", x(year));
    cYear.attr("x", x(year)).text(year);
    cDots.attr("cx", x(year)).attr("cy", d => y(series[d][year - FIRST]));
    d3.select("#tlTitle").text(`How much of the globe has passed ${thr}°C, by emissions path`);
    d3.select("#tlReadout").html(`In <strong>${year}</strong>: ` + ids.map(id =>
      `<span style="color:${A.COLOR[id]}">■</span> ${A.SHORT[id]} <strong>${series[id][year - FIRST].toFixed(0)}%</strong>`
    ).join(" &nbsp;·&nbsp; ") + ` of the globe's area has passed ${thr}°C.`);
  }

  // ---- year slider + play button ------------------------------------------
  const yr = d3.select("#yr");
  yr.on("input", () => { stop(); A.set({ year: +yr.property("value") }); });
  let timer = null;
  const playBtn = d3.select("#play");
  function stop() { if (timer) { timer.stop(); timer = null; } playBtn.text("▶ Play"); }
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

  A.on((st, keys) => {
    yr.property("value", st.year);
    d3.select("#yrOut").text(st.year);
    if (keys.some(k => k !== "pin" && k !== "pinName")) render();
  });
  yr.property("value", A.state.year); d3.select("#yrOut").text(A.state.year);
  render();
})();