// Full-screen threshold-crossing map behind the story. The story steps set the year, scenario, threshold and
// focus ("world" or "pin"); click a cell to pin it. Zoom with the + / - buttons, Ctrl (or ⌘) + scroll, pinch or
// double-click; drag to pan (the world loops sideways).
(function () {
  const A = APP, { FIRST, LAST, nLat, nLon } = A, nCells = nLat * nLon;
  const EXACT = A.D.firstYear < FIRST;   // true once the data export keeps real crossing years before 2000 (see the notebook)
  const NEVER = "#bbbbbb";       // gray = not reached yet (or never, by 2100)

  // YlOrRd_r over 2001-2100: early = dark red, late = pale yellow
  const ramp = d3.scaleSequential(d3.interpolateYlOrRd).domain([LAST, FIRST + 1]).clamp(true);
  // colour lookup table by year: painting 65k cells per frame must not parse colour strings
  const lut = d3.range(FIRST, LAST + 1).map(y => d3.rgb(ramp(y)));
  // ---- layout --------------------------------------------------------------
  // Map units: the world is mapW x mapH. The zoom transform turns map units into screen pixels,
  // and the svg viewBox always matches the size of the screen.
  const COPIES = 3;                                  // worlds drawn side by side so panning can loop on wide screens
  const mapW = 888, mapH = mapW / 2;
  const ZOOM_PIN = 5;                                // zoom on a pinned place, as a multiple of the fit-to-screen zoom
  const wrap = document.getElementById("wrap");
  const svg = d3.select("#chart");
  let W = 0, H = 0, K0 = 1;                          // screen size, and the zoom at which the map fills the screen height

  const rightPad = () => (innerWidth > 860 ? 404 : 0);   // width covered by the story column and year rail (380 * UI scale .8 + 84 + 16; see --s in style.css)
  const centerX = () => (W - rightPad()) / 2;
  const centerY = () => (innerWidth > 860 ? H / 2 : H * 0.3);

  const clipRect = svg.append("defs").append("clipPath").attr("id", "clip").append("rect");
  const plot = svg.append("g").attr("clip-path", "url(#clip)").attr("class", "zoomable");
  const zoomG = plot.append("g");
  const imgs = zoomG.append("image")
    .attr("x", 0).attr("y", 0).attr("width", COPIES * mapW).attr("height", mapH)
    .attr("preserveAspectRatio", "none").style("image-rendering", "pixelated");
  // ---- country borders (vector overlay, one copy per world so they loop with the raster) ----
  const proj = d3.geoEquirectangular().scale(mapW / (2 * Math.PI)).translate([mapW / 2, mapH / 2]);
  const geo = d3.geoPath(proj);
  const bordersG = zoomG.append("g").attr("class", "borders").attr("pointer-events", "none");
  d3.range(COPIES).forEach(i => {
    const c = bordersG.append("g").attr("transform", `translate(${i * mapW},0)`);
    c.append("path").datum(WORLD.coast).attr("d", geo).attr("class", "halo");
    c.append("path").datum(WORLD.borders).attr("d", geo).attr("class", "halo");
    c.append("path").datum(WORLD.coast).attr("d", geo).attr("class", "coast");
    c.append("path").datum(WORLD.borders).attr("d", geo).attr("class", "border");
  });
  const hit = plot.append("rect").attr("fill", "none").attr("pointer-events", "all");
  const pinG = plot.append("g").attr("pointer-events", "none");

  const off = document.createElement("canvas");
  off.width = COPIES * nLon; off.height = nLat;
  const octx = off.getContext("2d");
  function paint(grid, year) {
    const img = octx.createImageData(nLon, nLat);
    const nv = d3.rgb(NEVER);
    for (let i = 0; i < nCells; i++) {
      const r = Math.floor(i / nLon), c = i % nLon;
      const o = ((nLat - 1 - r) * nLon + c) * 4;       // grid row 0 = south; image row 0 = north
      const v = grid[i];
      const col = v == null || v > year ? nv : lut[Math.max(v, FIRST) - FIRST];   // earlier than 2000 gets the darkest color
      img.data[o] = col.r; img.data[o + 1] = col.g; img.data[o + 2] = col.b; img.data[o + 3] = 255;
    }
    for (let k = 0; k < COPIES; k++) octx.putImageData(img, k * nLon, 0);
    imgs.attr("href", off.toDataURL());
  }

  function update() {
    const { scn: s, thr: t, year } = A.state;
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
  let lastEv = null;                       // last pointer event over the map, so the tooltip can refresh without a mouse move
  function showTip(ev) {
    const { r, c } = cellAt(ev);
    const v = A.grid(A.state.scn, A.state.thr)[r * nLon + c];
    // gray cells (not reached yet) still get a tooltip, just without a "reached" line;
    // the crossing year is only revealed once the map's year has reached it
    const txt = v == null || v > A.state.year ? "" : v <= FIRST && !EXACT ? "Already reached in 2000" : `Reached in ${v}`;
    tip.html(`<strong>${countryAt(ev) || "Ocean"}</strong><br>${A.fmtLatLon(r, c)}` + (txt ? `<br>${txt}` : ""))
      .style("opacity", 1);
    // below-right of the pointer; flip left / above when that would go off screen, and never past the edges
    const GAP = 14, PAD = 8, n = tip.node(), w = n.offsetWidth, h = n.offsetHeight;
    const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
    let x = ev.clientX + GAP, y = ev.clientY + GAP;
    if (x + w > vw - PAD) x = ev.clientX - GAP - w;
    if (y + h > vh - PAD) y = ev.clientY - GAP - h;
    tip.style("left", Math.max(PAD, Math.min(vw - PAD - w, x)) + "px")
      .style("top", Math.max(PAD, Math.min(vh - PAD - h, y)) + "px");
  }
  hit.on("mousemove", ev => { lastEv = ev; showTip(ev); })
    .on("mouseleave", () => { lastEv = null; tip.style("opacity", 0); })
    .on("click", ev => A.set({ pin: cellAt(ev), pinName: null }));
  // scrolling can slide a story box (or the end of the page) under a pointer that hasn't moved: hide the tip then
  addEventListener("scroll", () => {
    if (lastEv && document.elementFromPoint(lastEv.clientX, lastEv.clientY) !== hit.node()) {
      lastEv = null;
      tip.style("opacity", 0);
    }
  }, { passive: true });

  function drawPin() {
    const { r, c } = A.state.pin, worldW = mapW * cur.k;
    const px = cur.x + ((c + 0.5) / nLon) * worldW, py = cur.y + ((nLat - 1 - r + 0.5) / nLat) * mapH * cur.k;
    const dots = pinG.selectAll("g").data(d3.range(COPIES).map(i => px + i * worldW)).join(enter => {
      const e = enter.append("g");
      e.append("circle").attr("r", 9).attr("fill", "none").attr("stroke", "#fff").attr("stroke-width", 4);
      e.append("circle").attr("r", 9).attr("fill", "none").attr("stroke", "#111").attr("stroke-width", 2);
      return e;
    });
    dots.attr("transform", d => `translate(${d},${py})`);
  }

  // ---- zoom + pan (loops sideways) -----------------------------------------
  const zoom = d3.zoom()
    // d3's default zoom animation arcs out and back in on long moves; interpolate the view directly so it only pans and zooms
    .interpolate(d3.interpolate)
    .filter(ev => ev.type === "wheel" ? ev.ctrlKey || ev.metaKey : !ev.ctrlKey && !ev.button)
    .on("zoom", ev => {
      const t = ev.transform, worldW = mapW * t.k;
      // keep the drawn copy of the world within one world-width of the left edge so the copies always cover the screen
      cur = d3.zoomIdentity.translate(t.x - worldW * Math.ceil(t.x / worldW), t.y).scale(t.k);
      zoomG.attr("transform", cur);
      tip.style("opacity", 0);
      drawPin();
    });
  plot.call(zoom);
  plot.style("touch-action", "pan-y");     // d3.zoom sets "none", which would stop a finger scrolling the story

  // ---- sizing: the map always fills its container ---------------------------
  function size() {
    const w = wrap.clientWidth, h = wrap.clientHeight;
    if (!w || !h) return false;
    W = w; H = h; K0 = H / mapH;                          // the map always fills the screen top to bottom; the sides can be cropped
    svg.attr("viewBox", `0 0 ${W} ${H}`);
    clipRect.attr("width", W).attr("height", H);
    hit.attr("width", W).attr("height", H);
    const pad = Math.max(0, H / K0 - mapH);            // map units of spare screen height, so the map can sit off-center
    zoom.scaleExtent([K0, K0 * 14]).extent([[0, 0], [W, H]]).translateExtent([[-Infinity, -pad], [Infinity, mapH + pad]]);
    return true;
  }

  // transform that puts (lon, lat) at screen point (sx, sy) at zoom k
  function viewAt(lon, lat, k, sx, sy) {
    const mx = (lon + 180) / 360 * mapW, my = (90 - lat) / 180 * mapH, worldW = mapW * k, hk = mapH * k;
    const y0 = sy - my * k;
    const y = hk <= H ? Math.max(0, Math.min(H - hk, y0)) : Math.min(0, Math.max(H - hk, y0));   // keep the map on screen
    let x = sx - mx * k;
    // The world repeats every mapW map units, so the target can be drawn at any of its copies. Pick the copy whose view
    // centre (in map units) is closest to where the view is now, so the move never sweeps across the planet or ends
    // up on a copy of the pin that isn't the one on screen.
    const now = d3.zoomTransform(plot.node());
    const centreNow = (W / 2 - now.x) / now.k, centreNew = (W / 2 - x) / k;
    x -= Math.round((centreNow - centreNew) / mapW) * worldW;
    return d3.zoomIdentity.translate(x, y).scale(k);
  }
  // "pin" = zoom into the pinned place. Anything else = the world at full height, panned left or right (it loops)
  // so the pinned place sits in the part of the screen the story column doesn't cover.
  function applyFocus(animate) {
    if (!W) return;
    const { r, c } = A.state.pin;
    const t = A.state.focus === "pin"
      ? viewAt(A.lon[c], A.lat[r], K0 * ZOOM_PIN, centerX(), centerY())
      : viewAt(A.lon[c], 0, K0, centerX(), centerY());
    (animate ? plot.transition().duration(1100) : plot).call(zoom.transform, t);
  }

  const mid = () => [centerX(), centerY()];
  d3.select("#zin").on("click", () => plot.transition().duration(250).call(zoom.scaleBy, 1.8, mid()));
  d3.select("#zout").on("click", () => plot.transition().duration(250).call(zoom.scaleBy, 1 / 1.8, mid()));
  d3.select("#zplace").on("click", () => A.set({ focus: "pin" }));
  d3.select("#zworld").on("click", () => A.set({ focus: "world" }));

  new ResizeObserver(() => {
    const oldW = W, oldH = H;
    if (!size()) return;
    // re-frame on a real resize, but not for the small height changes of a phone's address bar
    if (Math.abs(W - oldW) > 2 || Math.abs(H - oldH) > 120) applyFocus(false);
  }).observe(wrap);

  // ---- year ruler: scrolls with the story (scroll.js sets its size). A mark every year, longer every 5 and 10. ----
  const rail = d3.select("#yr");
  rail.append("div").attr("class", "yr-line");
  rail.selectAll("i.yr-minor").data(d3.range(FIRST, LAST + 1).filter(y => y % 10)).join("i")
    .attr("class", d => "yr-minor" + (d % 5 ? "" : " mid")).style("top", d => `${(d - FIRST) / (LAST - FIRST) * 100}%`);
  rail.selectAll("div.yr-tick").data(d3.range(FIRST, LAST + 1, 10)).join("div").attr("class", "yr-tick")
    .style("top", d => `${(d - FIRST) / (LAST - FIRST) * 100}%`).html(`<i></i>`);   // decade ticks, no labels
  // the year line and the orange fill above it are held in place by CSS (position: sticky), so they never lag.
  // scroll.js still calls A.moveRuler with the fractional year at the line; the charts (timeline.js, place.js) hook in.
  A.moveRuler = () => {};
  const syncYear = st => {
    d3.select("#yrOut").text(st.year);
  };
  syncYear(A.state);

  const key = d3.select("#legend"), KW = 220;
  const keyTitle = key.append("p").attr("class", "key-title");
  const kx = d3.scaleLinear().domain([FIRST, LAST]).range([0, KW]);
  const keySvg = key.append("svg").attr("viewBox", `-14 -3 ${KW + 28} 32`);
  keySvg.append("defs").append("linearGradient").attr("id", "keygrad")
    .selectAll("stop").data(d3.range(0, 1.01, 0.1)).join("stop")
    .attr("offset", t => t).attr("stop-color", t => ramp(FIRST + 1 + t * (LAST - FIRST - 1)));
  keySvg.append("rect").attr("width", KW).attr("height", 10).attr("fill", "url(#keygrad)");
  const keyLater = keySvg.append("rect").attr("height", 10).attr("fill", NEVER);
  keySvg.append("g").attr("class", "axis").attr("transform", "translate(0,10)")
    .call(d3.axisBottom(kx).tickValues([2000, 2025, 2050, 2075, 2100]).tickFormat(d3.format("d")).tickSize(3))
    .call(ax => ax.select(".domain").remove());
  const keyNow = keySvg.append("line").attr("class", "key-now").attr("y1", -3).attr("y2", 13);
  key.append("p").attr("class", "key-gray").html(`<i style="background:${NEVER}"></i>Not reached yet, or never by 2100`);
  const drawKey = ({ scn, thr, year }) => {
    keyTitle.text(`Year each place passed ${thr}°C, ${A.SHORT[scn].toLowerCase()} emissions`);
    keyLater.attr("x", kx(year)).attr("width", KW - kx(year));
    keyNow.attr("x1", kx(year)).attr("x2", kx(year));
  };
  drawKey(A.state);

  A.on((st, keys) => {
    syncYear(st);
    drawKey(st);
    if (keys.some(k => k !== "pin" && k !== "pinName" && k !== "focus")) update(); else drawPin();
    // re-frame when the story changes focus, or when a city / "my location" is picked
    // (clicking a cell leaves pinName null, so the view stays where the person is already looking)
    if (keys.includes("focus") || (keys.includes("pin") && st.pinName)) applyFocus(true);
    if (lastEv) showTip(lastEv);           // refresh the tooltip under a stationary mouse
  });
  update();
  if (size()) applyFocus(false);
})();