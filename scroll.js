(function () {
  const A = APP, { FIRST, LAST, STEP } = A;

  const cellOf = (lat, lon) => ({
    r: Math.min(A.nLat - 1, Math.floor((lat + 90) / STEP)),
    c: Math.min(A.nLon - 1, Math.floor((lon + 180) / STEP)),
  });

  const CITIES = [
    ["San Diego", 32.72, -117.16], ["Los Angeles", 34.05, -118.24], ["San Francisco", 37.77, -122.42],
    ["Seattle", 47.61, -122.33], ["Phoenix", 33.45, -112.07], ["Houston", 29.76, -95.37],
    ["Chicago", 41.88, -87.63], ["New York", 40.71, -74.01], ["Toronto", 43.65, -79.38],
    ["Mexico City", 19.43, -99.13], ["São Paulo", -23.55, -46.63], ["London", 51.51, -0.13],
    ["Lagos", 6.52, 3.38], ["Cairo", 30.04, 31.24], ["Delhi", 28.61, 77.21], ["Mumbai", 19.08, 72.88],
    ["Beijing", 39.9, 116.4], ["Shanghai", 31.23, 121.47], ["Seoul", 37.57, 126.98], ["Tokyo", 35.68, 139.69],
    ["Manila", 14.6, 120.98], ["Ho Chi Minh City", 10.82, 106.63], ["Jakarta", -6.2, 106.85], ["Sydney", -33.87, 151.21],
  ];

  const EXACT = A.D.firstYear < FIRST;   // true once the data export keeps real crossing years before 2000
  let birth = null;
  const panels = d3.selectAll(".panel");
  const tabs = d3.selectAll(".tabs button");
  function showView(v) {
    if (!panels.nodes().some(p => p.dataset.view === v)) v = "map";   // timeline/place views are commented out
    panels.classed("on", function () { return this.dataset.view === v; });
    tabs.attr("aria-selected", function () { return String(this.dataset.view === v); });
  }
  tabs.on("click", function () { showView(this.dataset.view); });
  const pct = (s, t, y) => Math.round(A.cum(s, t)[y - FIRST]);
  const age = y => (birth ? y - birth : null);
  const isSD = () => A.state.pin.r === A.SD.r && A.state.pin.c === A.SD.c;
  const placeName = () => A.state.pinName || (isSD() ? "San Diego" : "the place you pinned");
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const b = x => `<strong>${x}</strong>`;

  const STEPS = {
    and: {
      view: "map", focus: "world", scn: "ssp585", thr: 1.5, from: 2000, year: 2025,
      text: () => {
        // the three paths are within a few points of each other in 2025, so give one number (their average)
        const avg = Math.round(d3.mean(["ssp126", "ssp245", "ssp585"], id => A.cum(id, 1.5)[2025 - FIRST]));
        return `Every emissions path warms the planet. In 2025, all three paths have pushed about ${b(avg + "%")} of the globe past 1.5°C. ` +
          `For now, the future we pick barely shows.`;
      },
    },
    surprise: {
      view: "map", focus: "world", scn: "ssp585", thr: 1.5, from: 2025, year: 2030,
      text: () => `Some places are already there. The Arctic passed 1.5°C around 2018 to 2020` +
        (age(2020) != null && age(2020) >= 0 ? `, when you were ${b(age(2020))}` : ``) +
        `. By 2030, ${b(pct("ssp585", 1.5, 2030) + "%")} of the globe has crossed it.`,
    },
    but: {
      view: "map", focus: "world", scn: "ssp585", thr: 1.5, from: 2030, year: 2060,
      text: () => {
        const a1 = age(2030), a2 = age(2060);
        return `The globe doesn’t warm evenly, and after the 2030s the paths split apart. Under high emissions, the share past 1.5°C ` +
          `climbs from ${b(pct("ssp585", 1.5, 2030) + "%")} in 2030 to ${b(pct("ssp585", 1.5, 2060) + "%")} in 2060.` +
          (a1 != null && a1 >= 0 ? ` That’s while you go from ${a1} to ${a2}.` : "");
      },
    },
    low: {
      view: "map", focus: "world", scn: "ssp126", thr: 1.5, from: 2060, year: 2100,
      text: () => `Now follow the low-emissions path on to 2100. If the world cuts emissions fast, ${b(pct("ssp126", 1.5, 2100) + "%")} of the globe ends up past 1.5°C.`,
    },
    high: {
      view: "map", focus: "world", scn: "ssp585", thr: 1.5, year: 2100,
      text: () => {
        const lo = pct("ssp126", 1.5, 2100), hi = pct("ssp585", 1.5, 2100);
        return `If emissions keep climbing, it’s ${b(hi + "%")}. That gap of ${hi - lo} points is the part we still get to decide.`;
      },
    },
    place: {
      view: "map", focus: "pin", scn: "ssp585", thr: 1.5, year: 2100,
      text: () => {
        const { r, c } = A.state.pin, name = placeName(), now = new Date().getFullYear();
        const cross = (sc, t) => A.placeCross(sc, t, r, c);
        // ", when you were 16" / ", when you’ll be 30" / ", 5 years before you were born"; no birth year: "" (past) or ", N years from now"
        const ageClause = (y, past) => {
          const a = age(y);
          if (a == null) return past ? "" : `, ${y - now} years from now`;
          if (a >= 0) return past ? `, when you were ${b(a)}` : `, when you’ll be ${b(a)}`;
          return `, ${b(-a)} year${-a === 1 ? "" : "s"} before you were born`;
        };
        // one sentence for the low-emissions path, given the low and high crossing years.
        // When low comes out earlier than high, say so: that is natural variation in a single run, not a payoff for emitting more.
        const lowSentence = (l, h) => {
          if (l == null) return `Under low emissions, it ${b("never gets there")} this century.`;
          const gap = l - h, when = `${b(l)}${ageClause(l, l <= now)}`;
          if (gap < 0) return `Under low emissions this one model run shows ${when}, earlier than high. That’s natural variation, not a payoff for emitting more.`;
          if (gap === 0) return `Under low emissions it’s the same year: ${when}.`;
          return `Under low emissions, that moves to ${when}.`;
        };
        const hi = cross("ssp585", 1.5), lo = cross("ssp126", 1.5);
        let s = `What you live through depends on where you stand and what we choose. `;
        if (hi == null) return s + `${cap(name)} doesn’t reach 1.5°C by 2100, even under high emissions.`;

        if (hi > now) {
          // 1.5°C is still ahead: compare the two paths
          s += `Under high emissions, ${name} crosses 1.5°C in ${b(hi)}${ageClause(hi, false)}. `;
          s += lowSentence(lo, hi);
          return s;
        }

        // 1.5°C is already behind us: say when, then climb the ladder in 0.5°C steps (never below 1.5)
        s += hi <= FIRST && !EXACT
          ? `${cap(name)} was already past 1.5°C by 2000. `
          : `${cap(name)} crossed 1.5°C in ${b(hi)}${ageClause(hi, true)}. `;
        let latest = 1.5, latestYear = hi, next = null, nextHi = null;
        for (const t of [2, 2.5, 3].filter(t => A.D.thresholds.includes(t))) {
          const h = cross("ssp585", t);
          if (h != null && h <= now) { latest = t; latestYear = h; }
          else { next = t; nextHi = h; break; }
        }
        if (latest > 1.5) s += `The latest line it has passed is ${b(latest + "°C")}, in ${b(latestYear)}${ageClause(latestYear, true)}. `;
        if (next == null) return s + `It has passed every line we track.`;
        if (nextHi == null) return s + `Even under high emissions, it doesn’t reach ${next}°C this century.`;
        const nextLo = cross("ssp126", next);
        s += `The next line is ${b(next + "°C")}. Under high emissions, ${name} crosses it in ${b(nextHi)}${ageClause(nextHi, false)}. `;
        s += lowSentence(nextLo, nextHi);
        return s;
      },
    },
    explore: {
      view: null,
      text: () => `Click anywhere on the map to pin a new place, or scroll back to the top to pick another city. Drag to pan, and use the + and − buttons (or Ctrl and scroll) to zoom.`,
    },
  };

  const steps = d3.selectAll(".story-step");
  function fillText() {
    steps.each(function () { d3.select(this).select(".txt").html(STEPS[this.dataset.step].text()); });
  }

  function enter({ element, direction }) {
    steps.classed("is-active", function () { return this === element; });
    const s = STEPS[element.dataset.step];
    if (s.view) showView(s.view);
    const patch = {};
    if (s.scn) patch.scn = s.scn;
    if (s.thr != null) patch.thr = s.thr;
    if (s.focus) patch.focus = s.focus;
    // start of the range when scrolling down into a step, end of it when scrolling back up
    if (s.year != null) patch.year = s.from != null && direction === "down" ? s.from : s.year;
    if (Object.keys(patch).length) A.set(patch);
  }

  // scrolling through a step moves the year slider from `from` to `year`
  function progress({ element, progress: p }) {
    const s = STEPS[element.dataset.step];
    if (s.from == null) return;
    const y = Math.round(s.from + (s.year - s.from) * p);
    if (y !== A.state.year) A.set({ year: y });
  }

  const OFFSET = matchMedia("(max-width: 860px)").matches ? 0.85 : 0.6, firstStep = document.querySelector('.story-step[data-step="and"]');
  scrollama().setup({ step: ".story-step", progress: true, offset: OFFSET })
    .onStepEnter(enter).onStepProgress(progress)
    // scrolling back above the first step (even in one jump) puts the map back at the start: year 2000, nothing highlighted
    .onStepExit(({ direction }) => {
      if (direction !== "up" || firstStep.getBoundingClientRect().top <= innerHeight * OFFSET) return;
      steps.classed("is-active", false);
      A.set({ year: FIRST });
    });

  // "Scroll to see what that means" glides to the point where the map locks at the top of the screen; the story starts from there
  document.querySelector(".start").addEventListener("click", e => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;   // let the browser's instant anchor jump happen
    e.preventDefault();
    document.getElementById("scrolly").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  const birthIn = d3.select("#birth"), birthMsg = d3.select("#birthMsg");
  birthIn.on("input", () => {
    const raw = birthIn.property("value"), v = +raw;
    const ok = raw !== "" && Number.isInteger(v) && v >= 1930 && v <= 2025;
    birth = ok ? v : null;
    birthIn.attr("aria-invalid", raw !== "" && !ok ? "true" : null);
    birthMsg.text(raw !== "" && !ok ? "Enter a year between 1930 and 2025." : "");
    fillText();
    fillReveal();
  });

  const city = d3.select("#city");
  city.selectAll("option").data(CITIES).join("option").attr("value", d => d[0]).text(d => d[0]);
  // hidden = not listed in the dropdown, but still shown in the closed select when that state is active
  city.append("option").attr("value", "me").attr("disabled", true).attr("hidden", true).text("My location");
  city.append("option").attr("value", "map").attr("disabled", true).attr("hidden", true).text("Pinned on the map");
  const ruler = document.createElement("canvas").getContext("2d");
  function fitCity() {
    const el = city.node(), cs = getComputedStyle(el);
    ruler.font = `${cs.fontSize} ${cs.fontFamily}`;
    el.style.width = Math.ceil(ruler.measureText(el.selectedOptions[0]?.text || "").width) + 24 + "px";
  }
  document.fonts.ready.then(fitCity);
  city.on("change", () => {
    fitCity();
    const d = CITIES.find(k => k[0] === city.property("value"));
    if (d) A.set({ pin: cellOf(d[1], d[2]), pinName: d[0] });
  });

  const locMsg = d3.select("#locMsg"), locBtn = d3.select("#locate");
  locBtn.on("click", () => {
    if (!navigator.geolocation) return locMsg.text("Your browser can’t share a location. Pick a city instead.");
    locBtn.attr("disabled", true).text("Finding you…");
    navigator.geolocation.getCurrentPosition(pos => {
      A.set({ pin: cellOf(pos.coords.latitude, pos.coords.longitude), pinName: "your area" });
      locMsg.text("Pinned to your area, rounded to the nearest 1° grid cell.");
      locBtn.attr("disabled", null).text("Use my location");
    }, () => {
      locMsg.text("Couldn’t get your location. Pick a city instead.");
      locBtn.attr("disabled", null).text("Use my location");
    }, { timeout: 10000, maximumAge: 600000 });
  });

  A.on((st, keys) => {
    if (!keys.includes("pin")) return;
    const match = CITIES.find(k => k[0] === st.pinName);
    city.property("value", match ? match[0] : st.pinName === "your area" ? "me" : isSD() ? "San Diego" : "map");
    fitCity();
    if (!st.pinName) locMsg.text("");
    fillText();
    fillReveal();
  });

  const stripes = d3.select("#stripes").attr("viewBox", `0 0 ${LAST - FIRST + 1} 1`).attr("preserveAspectRatio", "none");
  const heat = d3.scaleSequential(t => d3.interpolateRdBu(1 - t)).domain([0, 100]);
  stripes.selectAll("rect").data(d3.range(FIRST, LAST + 1)).join("rect")
    .attr("x", y => y - FIRST).attr("width", 1.02).attr("height", 1).attr("fill", y => heat(pct("ssp585", 1.5, y)));

  const reveal = d3.select("#reveal");
  function fillReveal() {
    const { r, c } = A.state.pin, hi = A.placeCross("ssp585", 1.5, r, c);
    if (hi == null || birth == null) return reveal.classed("show", false);
    const now = new Date().getFullYear(), name = placeName();
    const yrs = n => `${n} year${n === 1 ? "" : "s"}`;
    let s;
    if (hi <= FIRST && !EXACT) {
      // the data starts in 2000, so the true crossing year is unknown
      s = birth > FIRST
        ? `${cap(name)} had already crossed 1.5°C of warming before you were born.`
        : `${cap(name)} had already crossed 1.5°C of warming by 2000, when you were ${b(FIRST - birth)}.`;
    } else {
      const a = hi - birth;
      if (a < 0) s = `${cap(name)} crossed 1.5°C of warming ${b(yrs(-a))} before you were born.`;
      else if (a === 0) s = `${cap(name)} crossed 1.5°C of warming in the year you were born.`;
      else if (hi <= now) s = `You were ${b(a)} when ${name} crossed 1.5°C of warming.`;
      else s = `Under high emissions, you’ll be ${b(a)} when ${name} crosses 1.5°C of warming.`;
    }
    reveal.html(s).classed("show", true);
  }

  showView("map");
  A.set({ year: FIRST });
  fillText();
})();
