// Shared state + derived data for all three views. Loaded after the data, before the views.
window.APP = (function () {
  const D = CROSSING, FIRST = 2000, LAST = 2100;

  // ---- grid geometry (inferred from the data so lat/lon can never disagree with the grids)
  const nCells = Object.values(D.scenarios[0].grids)[0].length;
  const nLat = Math.round(Math.sqrt(nCells / 2)), nLon = nLat * 2;
  if (nLat * nLon !== nCells) throw new Error("grid size " + nCells + " is not a 2:1 lat/lon grid");
  const STEP = 180 / nLat;
  const lat = d3.range(nLat).map(i => -90 + STEP / 2 + i * STEP);
  const lon = d3.range(nLon).map(i => -180 + STEP / 2 + i * STEP);
  // cos(latitude) area weights: polar cells cover less ground
  const wts = d3.range(nCells).map(i => Math.cos(lat[Math.floor(i / nLon)] * Math.PI / 180));
  const wTotal = d3.sum(wts);

  // The model's longitudes only reach about +-179.4. The notebook export now extrapolates when regridding, so the
  // 1-degree edge columns are filled; this stays as a safety net for older exports that left them empty.
  function healEdges(src) {
    const out = src.slice();
    for (let r = 0; r < nLat; r++) {
      const a = r * nLon, b = a + nLon - 1;
      if (out[a] == null) out[a] = out[a + 1];
      if (out[b] == null) out[b] = out[b - 1];
    }
    return out;
  }
  const gridCache = {}, cumCache = {};
  const grid = (s, t) => gridCache[s + "|" + t] ||
    (gridCache[s + "|" + t] = healEdges(D.scenarios.find(d => d.id === s).grids[String(t)]));

  // % of the globe's area that has crossed threshold t by each year FIRST..LAST (index = year - FIRST)
  function cum(s, t) {
    const k = s + "|" + t;
    if (cumCache[k]) return cumCache[k];
    const g = grid(s, t), bins = new Float64Array(LAST - FIRST + 1);
    for (let i = 0; i < nCells; i++) {
      const v = g[i];
      if (v != null) bins[Math.min(LAST, Math.max(FIRST, v)) - FIRST] += wts[i];
    }
    let a = 0;
    return (cumCache[k] = Float64Array.from(bins, b => (a += b, 100 * a / wTotal)));
  }

  // Crossing year for a place = median of the 3x3 cells around it (a single 1-degree cell is noisy:
  // neighbours of the San Diego cell differ by ~10 years). "Never" counts as later than any year.
  function placeCross(s, t, r, c) {
    const g = grid(s, t), vals = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const rr = r + dr; if (rr < 0 || rr >= nLat) continue;
      const v = g[rr * nLon + (c + dc + nLon) % nLon];
      vals.push(v == null ? Infinity : v);
    }
    vals.sort((a, b) => a - b);
    const med = vals[Math.floor(vals.length / 2)];
    return isFinite(med) ? med : null;
  }

  // Area-weighted median crossing year of the cells whose latitude passes inBand ("never" counts as later than any year)
  function bandMedian(s, t, inBand) {
    const g = grid(s, t), items = [];
    let tot = 0;
    for (let i = 0; i < nCells; i++) {
      if (!inBand(lat[Math.floor(i / nLon)])) continue;
      items.push([g[i] == null ? Infinity : g[i], wts[i]]); tot += wts[i];
    }
    items.sort((a, b) => a[0] - b[0]);
    let acc = 0;
    for (const [v, w] of items) { acc += w; if (acc >= tot / 2) return isFinite(v) ? v : null; }
    return null;
  }

  // First year the emissions paths visibly split at threshold t: the year after the LAST year where the share of the
  // globe past t is within `gap` percentage points across all paths (so early noise can't end the "alike" span).
  // null = they never split by 2100.
  function splitYear(t, gap = 5) {
    const ser = D.scenarios.map(s => cum(s.id, t));
    for (let i = LAST - FIRST; i >= 0; i--) {
      const v = ser.map(a => a[i]);
      if (d3.max(v) - d3.min(v) <= gap) return i === LAST - FIRST ? null : FIRST + i + 1;
    }
    return FIRST;
  }

  const fmtLatLon = (r, c) => {
    const la = lat[r], lo = lon[c];
    return `${Math.abs(la)}°${la < 0 ? "S" : "N"}, ${Math.abs(lo)}°${lo < 0 ? "W" : "E"}`;
  };

  // San Diego (32.7N, 117.2W) sits in this grid cell. The cell centre is just offshore.
  const SD = { r: Math.floor((32.7 + 90) / STEP), c: Math.floor((-117.2 + 180) / STEP) };

  const state = {
    scn: D.scenarios.some(s => s.id === "ssp585") ? "ssp585" : D.scenarios[0].id,
    thr: D.thresholds.includes(1.5) ? 1.5 : D.thresholds[0],
    year: LAST,
    pin: { ...SD },
  };
  const subs = [];
  const on = fn => subs.push(fn);
  const set = patch => {
    // the year always stays within FIRST..LAST (the data and every chart index by year - FIRST)
    if (patch.year != null) patch = { ...patch, year: Math.max(FIRST, Math.min(LAST, Math.round(patch.year))) };
    Object.assign(state, patch);
    // one view failing must not stop the others (map, ruler, charts) from updating
    subs.forEach(f => { try { f(state, Object.keys(patch)); } catch (err) { console.error(err); } });
  };

  // Okabe-Ito picks (colour-blind safe), deliberately away from the map's yellow-red ramp
  const COLOR = { ssp126: "#56B4E9", ssp245: "#CC79A7", ssp585: "#D55E00" };
  const SHORT = { ssp126: "Low", ssp245: "Middle", ssp585: "High" };
  const label = id => D.scenarios.find(s => s.id === id).label;

  return { D, FIRST, LAST, nLat, nLon, STEP, lat, lon, wts, wTotal, grid, cum, placeCross, bandMedian, splitYear,
           fmtLatLon, SD, state, set, on, COLOR, SHORT, label };
})();