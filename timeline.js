// Chart 1 (bottom-left panel): how much of the globe has crossed the threshold, by year, for each emissions path.
// Display only: the story scroll moves the cursor, together with the map and the year ruler.
// The chart is drawn only up to the current year, so it develops as the story scrolls (nothing from later years is shown).
// Click a line's end label to show that path on the map.
(function () {
  const A = APP, { FIRST, LAST } = A, D = A.D;
  const W = 410, H = 160, m = { top: 8, right: 72, bottom: 22, left: 36 };
  const iw = W - m.left - m.right, ih = H - m.top - m.bottom;
  const x = d3.scaleLinear().domain([FIRST, LAST]).range([0, iw]);
  const y = d3.scaleLinear().domain([0, 100]).range([ih, 0]);

  const svg = d3.select("#timeline").attr("viewBox", `0 0 ${W} ${H}`);
  const g = svg.append("g").attr("transform", `translate(${m.left},${m.top})`);

  g.append("g").attr("class", "axis grid").call(d3.axisLeft(y).ticks(4).tickSize(-iw).tickFormat(d => d + "%"));
  g.append("g").attr("class", "axis").attr("transform", `translate(0,${ih})`)
    .call(d3.axisBottom(x).ticks(5).tickFormat(d3.format("d")));

  // annotation: shaded span where the three futures are still indistinguishable
  const band = g.append("rect").attr("y", 0).attr("height", ih).attr("class", "band");
  const bandTxt = g.append("text").attr("class", "note-txt").attr("y", 12).style("font-size", "11px");

  const ids = D.scenarios.map(s => s.id);
  const line = d3.line().x((d, i) => x(FIRST + i)).y(d => y(d));
  // lines are clipped at the current year: the width of this rect is set in moveCursor
  const clipW = svg.append("defs").append("clipPath").attr("id", "tl-clip").append("rect")
    .attr("x", 0).attr("y", -4).attr("height", ih + 8).attr("width", 0);
  const lineG = g.append("g").attr("clip-path", "url(#tl-clip)");
  const paths = lineG.selectAll("path.ln").data(ids).join("path").attr("class", "ln")
    .attr("fill", "none").attr("stroke", d => A.COLOR[d]).attr("stroke-linejoin", "round");
  const ends = g.selectAll("text.end").data(ids).join("text").attr("class", "end")
    .attr("x", iw + 6).attr("fill", d => A.COLOR[d]).style("cursor", "pointer")
    .on("click", (ev, d) => A.set({ scn: d }));

  // cursor: follows the ruler smoothly (fractional year), dots ride on the lines
  const cg = g.append("g").attr("pointer-events", "none");
  const cLine = cg.append("line").attr("y1", 0).attr("y2", ih).attr("class", "cursor");
  const cDots = cg.selectAll("circle").data(ids).join("circle").attr("r", 3.5)
    .attr("fill", d => A.COLOR[d]).attr("stroke", "var(--bg)").attr("stroke-width", 1.2);

  let series = {}, lastFloat = A.state.year, div = null;
  const at = (s, yf) => {                     // series value at a fractional year
    const i = Math.max(0, Math.min(LAST - FIRST, yf - FIRST)), a = Math.floor(i), b = Math.min(LAST - FIRST, a + 1);
    return s[a] + (s[b] - s[a]) * (i - a);
  };
  function moveCursor(yf) {
    yf = Math.max(FIRST, Math.min(LAST, yf));
    cLine.attr("x1", x(yf)).attr("x2", x(yf));
    cDots.attr("cx", x(yf)).attr("cy", d => y(at(series[d], yf)));
    clipW.attr("width", x(yf));                                   // reveal the lines only up to now
    // end labels ride at the tip of each line with the value so far, and keep a minimum gap so they stay readable
    const lab = ids.map(id => ({ id, v: at(series[id], yf), y: y(at(series[id], yf)) })).sort((a, b) => a.y - b.y);
    for (let i = 1; i < lab.length; i++) lab[i].y = Math.max(lab[i].y, lab[i - 1].y + 13);
    // near 0% the labels would stack below the plot and off the chart: keep the lowest above the x-axis, push the rest up
    lab[lab.length - 1].y = Math.min(lab[lab.length - 1].y, ih - 6);
    for (let i = lab.length - 2; i >= 0; i--) lab[i].y = Math.min(lab[i].y, lab[i + 1].y - 13);
    const L = Object.fromEntries(lab.map(l => [l.id, l]));
    ends.attr("y", d => L[d].y + 4).text(d => `${A.SHORT[d]} ${L[d].v.toFixed(0)}%`);
    // the "paths look alike" band grows with the story; its label appears only once the year reaches the split
    band.style("display", div ? null : "none").attr("x", 0).attr("width", div ? x(Math.min(div, yf)) : 0);
    bandTxt.style("display", div && div - FIRST > 12 && yf >= div ? null : "none");
  }

  function render() {
    const { scn, thr, year } = A.state;
    series = Object.fromEntries(ids.map(id => [id, A.cum(id, thr)]));
    paths.attr("d", d => line(series[d]))
      .attr("stroke-width", d => d === scn ? 2.5 : 1.5).attr("opacity", d => d === scn ? 1 : 0.6);

    ends.attr("font-weight", d => d === scn ? 700 : 400);

    // first year the spread between scenarios exceeds 5 percentage points
    // (year after the LAST year where the spread is still <= 5 points, so early noise can't end the band)
    div = null;
    for (let i = LAST - FIRST; i >= 0; i--) {
      const v = ids.map(id => series[id][i]);
      if (d3.max(v) - d3.min(v) <= 5) { div = i === LAST - FIRST ? null : FIRST + i + 1; break; }
      if (i === 0) div = FIRST;
    }
    bandTxt.attr("x", 4).text(div ? `Paths look alike until ~${div}` : "");

    moveCursor(Math.abs(lastFloat - year) <= 0.5 ? lastFloat : year);
    d3.select("#tlTitle").text(`How much of the globe has passed ${thr}°C, by emissions path`);
    d3.select("#tlReadout").html(`<strong>${year}</strong>: ` + ids.map(id =>
      `<span style="color:${A.COLOR[id]}">■</span> ${A.SHORT[id]} <strong>${series[id][year - FIRST].toFixed(0)}%</strong>`
    ).join(" &nbsp;·&nbsp; "));
  }

  // scroll.js calls A.moveRuler on every scroll with the fractional year at the middle line; follow it too
  const prevMove = A.moveRuler;
  A.moveRuler = yf => { if (prevMove) prevMove(yf); lastFloat = yf; moveCursor(yf); };

  A.on((st, keys) => { if (keys.some(k => k !== "pin" && k !== "pinName" && k !== "focus")) render(); });
  render();
})();