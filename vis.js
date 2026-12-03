// View 2: threshold-crossing map. Linked to the timeline (year) and the place view (click to pin).
(function () {
  const A = APP, { FIRST, LAST, nLat, nLon, nCells } = Object.assign({ nCells: APP.nLat * APP.nLon }, APP);
  const D = A.D;
  const NEVER = "#bbbbbb";       // gray = never reaches the threshold by 2100
  const ALREADY = "#4a1486";     // purple = already past the threshold in 2000
  const notYet = () => matchMedia("(prefers-color-scheme: dark)").matches ? "#2a2a31" : "#eeeeee";

  // YlOrRd_r over 2001-2100: early = dark red, late = pale yellow
  const ramp = d3.scaleSequential(d3.interpolateYlOrRd).domain([LAST, FIRST + 1]).clamp(true);
  // colour lookup table by year: painting 65k cells per frame must not parse colour strings
  const lut = d3.range(FIRST, LAST + 1).map(y => d3.rgb(y <= FIRST ? ALREADY : ramp(y)));

  // ---- layout --------------------------------------------------------------
  const m = { top: 8, right: 16, bottom: 120, left: 56 };
  const mapW = 888, mapH = mapW / 2;
  const W = m.left + mapW + m.right, H = m.top + mapH + m.bottom;
  const x = d3.scaleLinear().domain([-180, 180]).range([0, mapW]);
  const y = d3.scaleLinear().domain([90, -90]).range([0, mapH]);

  const svg = d3.select("#chart").attr("viewBox", `0 0 ${W} ${H}`);
  const g = svg.append("g").attr("transform", `translate(${m.left},${m.top})`);
  svg.append("defs").append("clipPath").attr("id", "clip")
    .append("rect").attr("width", mapW).attr("height", mapH);

  const plot = g.append("g").attr("clip-path", "url(#clip)").attr("class", "zoomable");
  const zoomG = plot.append("g");
  // ONE raster holding two copies of the world side by side so panning can loop
  const imgs = zoomG.append("image")
    .attr("x", 0).attr("y", 0).attr("width", 2 * mapW).attr("height", mapH)
    .attr("preserveAspectRatio", "none").style("image-rendering", "pixelated");
  // ---- country borders (vector overlay, two copies so they loop with the raster) ----
  const proj = d3.geoEquirectangular().scale(mapW / (2 * Math.PI)).translate([mapW / 2, mapH / 2]);
  const geo = d3.geoPath(proj);
  const bordersG = zoomG.append("g").attr("class", "borders").attr("pointer-events", "none");
  [0, mapW].forEach(dx => {
    const c = bordersG.append("g").attr("transform", `translate(${dx},0)`);
    c.append("path").datum(WORLD.coast).attr("d", geo).attr("class", "halo");
    c.append("path").datum(WORLD.borders).attr("d", geo).attr("class", "halo");
    c.append("path").datum(WORLD.coast).attr("d", geo).attr("class", "coast");
    c.append("path").datum(WORLD.borders).attr("d", geo).attr("class", "border");
  });
  d3.select("#bordersToggle").on("change", function () {
    bordersG.style("display", this.checked ? null : "none");
  });
  const hit = plot.append("rect").attr("width", mapW).attr("height", mapH).attr("fill", "none")
    .attr("pointer-events", "all");
  const pinG = plot.append("g").attr("pointer-events", "none");

  const off = document.createElement("canvas");
  off.width = 2 * nLon; off.height = nLat;
  const octx = off.getContext("2d");
  function paint(grid, year) {
    const img = octx.createImageData(nLon, nLat);
    const ny = d3.rgb(notYet());
    const nv = d3.rgb(NEVER);
    for (let i = 0; i < nCells; i++) {
      const r = Math.floor(i / nLon), c = i % nLon;
      const o = ((nLat - 1 - r) * nLon + c) * 4;       // grid row 0 = south; image row 0 = north
      const v = grid[i];
      const col = v == null ? (year >= LAST ? nv : ny) : v > year ? ny : lut[v - FIRST];
      img.data[o] = col.r; img.data[o + 1] = col.g; img.data[o + 2] = col.b; img.data[o + 3] = 255;
    }
    octx.putImageData(img, 0, 0);
    octx.putImageData(img, nLon, 0);
    imgs.attr("href", off.toDataURL());
  }

  // ---- axes + frame --------------------------------------------------------
  const gx = g.append("g").attr("class", "axis").attr("transform", `translate(0,${mapH})`);
  const gy = g.append("g").attr("class", "axis");
  const wrapLon = d => { const w = ((d + 180) % 360 + 360) % 360 - 180; return (w === -180 ? 180 : w) + "°"; };
  function drawAxes(xs, ys) {
    gx.call(d3.axisBottom(xs).ticks(8).tickFormat(wrapLon));
    gy.call(d3.axisLeft(ys).ticks(6).tickFormat(d => d + "°"));
  }
  drawAxes(x, y);
  g.append("rect").attr("width", mapW).attr("height", mapH).attr("fill", "none").attr("stroke", "var(--fg)");
  g.append("text").attr("class", "label").attr("x", mapW / 2).attr("y", mapH + 38)
    .attr("text-anchor", "middle").text("Longitude");
  g.append("text").attr("class", "label").attr("transform", `translate(-42,${mapH / 2}) rotate(-90)`)
    .attr("text-anchor", "middle").text("Latitude");

  // ---- horizontal colorbar (2001-2100) with the special swatches -----------
  const lg = g.append("g").attr("transform", `translate(0,${mapH + 56})`);
  const barX = 150, barW = 440, barH = 14;
  const grad = svg.select("defs").append("linearGradient").attr("id", "grad");
  d3.range(0, 1.001, 0.05).forEach(t =>
    grad.append("stop").attr("offset", t * 100 + "%").attr("stop-color", ramp(FIRST + 1 + t * (LAST - FIRST - 1))));
  lg.append("rect").attr("x", barX).attr("width", barW).attr("height", barH).attr("fill", "url(#grad)");
  lg.append("g").attr("class", "axis").attr("transform", `translate(${barX},${barH})`)
    .call(d3.axisBottom(d3.scaleLinear().domain([FIRST + 1, LAST]).range([0, barW]))
      .tickValues([2001, 2025, 2050, 2075, 2100]).tickFormat(d3.format("d")));
  const barLabel = lg.append("text").attr("class", "label").attr("x", barX + barW / 2).attr("y", barH + 34)
    .attr("text-anchor", "middle");
  lg.append("rect").attr("width", 14).attr("height", 14).attr("fill", ALREADY);
  lg.append("text").attr("class", "label").attr("x", 20).attr("y", 12).text("Reached in 2000");
  lg.append("rect").attr("x", barX + barW + 20).attr("width", 14).attr("height", 14).attr("fill", NEVER);
  lg.append("text").attr("class", "label").attr("x", barX + barW + 40).attr("y", 12).text("Never by 2100");
  // "not yet" swatch only matters when the year slider is before 2100
  const nyRect = lg.append("rect").attr("x", barX + barW + 20).attr("y", 20).attr("width", 14).attr("height", 14)
    .attr("stroke", "var(--line)");
  const nyText = lg.append("text").attr("class", "label").attr("x", barX + barW + 40).attr("y", 32)
    .text("Not yet (at year shown)");

  // ---- controls (state lives in APP; controls only write to it) ------------
  const scn = d3.select("#scn");
  scn.selectAll("option").data(D.scenarios).join("option").attr("value", d => d.id).text(d => d.label);
  const thr = d3.select("#thr").attr("max", D.thresholds.length - 1);
  scn.on("change", () => A.set({ scn: scn.property("value") }));
  thr.on("input", () => A.set({ thr: D.thresholds[+thr.property("value")] }));

  function update() {
    const { scn: s, thr: t, year } = A.state;
    scn.property("value", s);
    thr.property("value", D.thresholds.indexOf(t));
    d3.select("#thrOut").text(t + "°C");
    barLabel.text(`Year the ${t}°C threshold was reached`);
    nyRect.attr("fill", notYet()).style("display", year < LAST ? null : "none");
    nyText.style("display", year < LAST ? null : "none");
    const c = A.cum(s, t);
    d3.select("#title").text(`When does each place reach ${t}°C of warming with ${A.label(s)} emissions?`);
    d3.select("#sub").text(year >= LAST
      ? `${c[0].toFixed(0)}% of the globe's area is already past ${t}°C in the year 2000; ${c[LAST - FIRST].toFixed(0)}% gets there by 2100.`
      : `In ${year}, ${c[year - FIRST].toFixed(0)}% of the globe's area has passed ${t}°C. Pale cells have not crossed yet.`);
    paint(A.grid(s, t), year);
    drawPin();
  }

  // ---- tooltip + click to pin ----------------------------------------------
  const tip = d3.select("#tip");
  let cur = d3.zoomIdentity;
  function cellAt(ev) {
    const [px, py] = d3.pointer(ev, plot.node());
    const wx = (((px - cur.x) / cur.k) % mapW + mapW) % mapW, wy = (py - cur.y) / cur.k;
    const c = Math.min(nLon - 1, Math.floor(wx / mapW * nLon));
    const r = nLat - 1 - Math.min(nLat - 1, Math.max(0, Math.floor(wy / mapH * nLat)));
    return { r, c };
  }
  // country under the pointer: bbox prefilter, then exact point-in-polygon on the 50m shapes
  function countryAt(ev) {
    const [px, py] = d3.pointer(ev, plot.node());
    const wx = (((px - cur.x) / cur.k) % mapW + mapW) % mapW, wy = (py - cur.y) / cur.k;
    const lon = wx / mapW * 360 - 180, lat = Math.max(-90, Math.min(90, 90 - wy / mapH * 180));
    for (const k of COUNTRIES) {
      const [w, s, e, n] = k.b;
      if (lat < s || lat > n) continue;
      if (w <= e ? (lon < w || lon > e) : (lon < w && lon > e)) continue;
      if (d3.geoContains({ type: "Feature", geometry: k.g }, [lon, lat])) return k.n;
    }
    return null;
  }
  hit.on("mousemove", ev => {
    const { r, c } = cellAt(ev);
    const v = A.grid(A.state.scn, A.state.thr)[r * nLon + c];
    const txt = v == null ? "Never reached by 2100" : v <= FIRST ? "Already reached in 2000" : `Reached in ${v}`;
    const box = document.getElementById("wrap").getBoundingClientRect();
    tip.style("opacity", 1).style("left", (ev.clientX - box.left) + "px").style("top", (ev.clientY - box.top) + "px")
      .html(`<strong>${countryAt(ev) || "Ocean / no country"}</strong><br>${A.fmtLatLon(r, c)}<br>${txt}`);
  }).on("mouseleave", () => tip.style("opacity", 0))
    .on("click", ev => A.set({ pin: cellAt(ev), pinName: null }));

  function drawPin() {
    const { r, c } = A.state.pin, worldW = mapW * cur.k;
    const px = cur.x + ((c + 0.5) / nLon) * worldW, py = cur.y + ((nLat - 1 - r + 0.5) / nLat) * mapH * cur.k;
    const dots = pinG.selectAll("g").data([px, px + worldW]).join(enter => {
      const e = enter.append("g");
      e.append("circle").attr("r", 9).attr("fill", "none").attr("stroke", "#fff").attr("stroke-width", 4);
      e.append("circle").attr("r", 9).attr("fill", "none").attr("stroke", "#111").attr("stroke-width", 2);
      return e;
    });
    dots.attr("transform", d => `translate(${d},${py})`);
  }

  // ---- zoom + pan (loops sideways) -----------------------------------------
  const zoom = d3.zoom().scaleExtent([1, 12])
    .filter(ev => ev.type === "wheel" ? ev.ctrlKey || ev.metaKey : !ev.ctrlKey && !ev.button)
    .extent([[0, 0], [mapW, mapH]])
    .translateExtent([[-Infinity, 0], [Infinity, mapH]])
    .on("zoom", ev => {
      const t = ev.transform, worldW = mapW * t.k;
      cur = d3.zoomIdentity.translate(t.x - worldW * Math.ceil(t.x / worldW), t.y).scale(t.k);
      zoomG.attr("transform", cur);
      drawAxes(cur.rescaleX(x), cur.rescaleY(y));
      tip.style("opacity", 0);
      drawPin();
    });
  plot.call(zoom);
  d3.select("#reset").on("click", () => plot.transition().duration(400).call(zoom.transform, d3.zoomIdentity));
  d3.select("#sdBtn").on("click", () => A.set({ pin: { ...A.SD }, pinName: "San Diego" }));
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", update);

  A.on((st, keys) => { if (keys.some(k => k !== "pin" && k !== "pinName")) update(); else drawPin(); });
  update();
})();