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
  const IDS = A.D.scenarios.map(s => s.id);
  // "early 2030s" / "mid 2030s" / "late 2030s"
  const era = y => `${y % 10 <= 3 ? "early" : y % 10 <= 6 ? "mid" : "late"} ${y - (y % 10)}s`;
  // "2018" or "2018 to 2020": the spread of a value across the emissions paths (nulls dropped)
  const span = vals => {
    const v = vals.filter(x => x != null);
    if (!v.length) return null;
    const lo = d3.min(v), hi = d3.max(v);
    return lo === hi ? `${lo}` : `${lo} to ${hi}`;
  };
  // year the paths visibly split at 1.5°C, and the Arctic's (north of 66°N) median 1.5°C crossing year on each path
  const SPLIT15 = A.splitYear(1.5);
  const ARCTIC15 = span(IDS.map(id => A.bandMedian(id, 1.5, la => la > 66)));
  // true when most of the area still below 1.5°C in 2100 (high emissions) is the Southern Ocean (south of 50°S)
  // or the North Atlantic (40-65°N, 60-10°W), so the "climb" step can name them
  const HOLDOUTS = (() => {
    const g = A.grid("ssp585", 1.5);
    let all = 0, sea = 0;
    for (let i = 0; i < g.length; i++) {
      if (g[i] != null) continue;
      const la = A.lat[Math.floor(i / A.nLon)], lo = A.lon[i % A.nLon];
      all += A.wts[i];
      if (la < -50 || (la > 40 && la < 65 && lo > -60 && lo < -10)) sea += A.wts[i];
    }
    return all > 0 && sea / all >= 0.8;
  })();

  const STEPS = {
    and: {
      view: "map", focus: "world", scn: "ssp585", thr: 1.5, from: 2000, year: 2015,
      text: () => {
        const avg = Math.round(d3.mean(IDS, id => A.cum(id, 1.5)[2015 - FIRST]));
        return `Every emissions path warms the planet. By 2015, all three paths have pushed about ${b(avg + "%")} of the globe past 1.5°C. ` +
          `For now, the future we pick barely shows.`;
      },
    },
    surprise: {
      view: "map", focus: "world", scn: "ssp585", thr: 1.5, from: 2015, year: 2030,
      text: () => {
        const arcticEnd = ARCTIC15 && +ARCTIC15.split(" ").pop(), a = arcticEnd ? age(arcticEnd) : null;
        return `Some places are already there. ` +
          (ARCTIC15 ? `The Arctic passed 1.5°C around ${ARCTIC15}` + (a != null && a >= 0 ? `, when you were ${b(a)}` : ``) + `. ` : ``) +
          `By 2030, ${b(pct("ssp585", 1.5, 2030) + "%")} of the globe has crossed it.`;
      },
    },
    but: {
      view: "map", focus: "world", scn: "ssp585", thr: 1.5, from: 2030, year: 2060,
      text: () => {
        const a1 = age(2030), a2 = age(2060);
        const split = SPLIT15 == null ? `the paths stay close` : `from around ${SPLIT15} the paths split apart`;
        return `The globe doesn’t warm evenly, and ${split}. Under high emissions, the share past 1.5°C ` +
          `climbs from ${b(pct("ssp585", 1.5, 2030) + "%")} in 2030 to ${b(pct("ssp585", 1.5, 2060) + "%")} in 2060.` +
          (a1 != null && a1 >= 0 ? ` That’s while you go from ${a1} to ${a2}.` : "");
      },
    },
    // 2060-2100 on high emissions: 1.5°C barely moves after 2060, so these steps climb to the next lines (the map switches with them)
    two: {
      view: "map", focus: "world", scn: "ssp585", thr: 2, from: 2060, year: 2075,
      text: () => `1.5°C was only the first line. On the same path, the share of the globe past ${b("2°C")} ` +
        `jumps from ${b(pct("ssp585", 2, 2060) + "%")} in 2060 to ${b(pct("ssp585", 2, 2075) + "%")} in 2075.`,
    },
    three: {
      view: "map", focus: "world", scn: "ssp585", thr: 3, from: 2075, year: 2090,
      text: () => {
        const a = age(2090);
        return `Then ${b("3°C")}, twice the headline number. It covers ${b(pct("ssp585", 3, 2075) + "%")} of the globe in 2075 ` +
          `and ${b(pct("ssp585", 3, 2090) + "%")} by 2090.` + (a != null && a >= 0 && a <= 105 ? ` You’d be ${b(a)}.` : "");
      },
    },
    climb: {
      view: "map", focus: "world", scn: "ssp585", thr: 1.5, from: 2090, year: 2100,
      // the share for 2100 is given once, in the "high" step below
      text: () => (pct("ssp585", 1.5, 2100) >= 95
          ? `Back at 1.5°C, almost nowhere is left below the line by 2100.`
          : `Back at 1.5°C, most of the globe is past the line by 2100.`) +
        (HOLDOUTS ? ` The last holdouts are patches of cold ocean: the Southern Ocean and the North Atlantic.` : ``),
    },
    low: {
      view: "map", focus: "world", scn: "ssp126", thr: 1.5, year: 2100,
      text: () => {
        const p60 = pct("ssp126", 1.5, 2060), p100 = pct("ssp126", 1.5, 2100);
        return `Same year, 2100, but now the world cuts emissions fast. Only ${b(p100 + "%")} of the globe is past 1.5°C, ` +
          `and ${p60}% was already there by 2060. Cutting emissions doesn’t undo the warming already here, but it nearly stops the spread.`;
      },
    },
    high: {
      view: "map", focus: "world", scn: "ssp585", thr: 1.5, year: 2100,
      text: () => {
        const lo = pct("ssp126", 1.5, 2100), hi = pct("ssp585", 1.5, 2100);
        return `Flip back to high emissions and it’s ${b(hi + "%")}. Same year, same planet, a gap of ${b(hi - lo + " points")}. ` +
          `That gap is the part we still get to decide.`;
      },
    },
    place: {
      view: "map", scn: "ssp585", thr: 1.5, year: 2100,   // no focus: the map stays as it is (use "Your place" to zoom in)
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
    life: {
      view: "map", scn: "ssp585", thr: 1.5, year: 2100,   // untimed: on desktop the year stays at 2100 (the end of the ruler)
      text: () => {
        const { r, c } = A.state.pin, name = placeName(), a = age(2100);
        // the highest line our data tracks that this place has passed by 2100 under a path (null: it hasn't passed even the lowest)
        const top = sc => d3.max(A.D.thresholds.filter(t => A.placeCross(sc, t, r, c) != null));
        const hi = top("ssp585"), lo = top("ssp126");
        const you = a != null && a >= 0 && a <= 105 ? `In 2100 you’ll be ${b(a)}. ` : `By 2100, `;
        const deg = t => b(t + "°C");
        const loPart = lo == null ? `it hasn’t passed even the ${A.D.thresholds[0]}°C line under low emissions`
          : lo === hi ? `it ends up at the same line, ${deg(lo)}, under low emissions`
          : `under low emissions it will have passed only ${deg(lo)}`;
        if (hi == null) return you + `${name} hasn’t passed even the ${A.D.thresholds[0]}°C line under any path we track.`;
        return you + `${name} will have passed ${deg(hi)} under high emissions; ${loPart}.` +
          (lo === hi ? `` : ` That gap is the choice still ahead of us.`);
      },
    },
    explore: {
      view: null,
      text: () => `Click anywhere on the map to pin a new place and see its story, or scroll back to the top to pick another city. Drag to pan, and use the + and − buttons (or Ctrl and scroll) to zoom.`,
    },
  };

  const steps = d3.selectAll(".story-step");
  function fillText() {
    steps.each(function () { d3.select(this).select(".txt").html(STEPS[this.dataset.step].text()); });
    layoutTimeline();
  }

  // ---- timeline: the year ruler scrolls with the story at PX_PER_YEAR px per year ----------------------
  // A step with a year range (`from` to `year`) is exactly as tall as that range, so its box sits at its start
  // year on the ruler and scrolling through it moves the year evenly. A box taller than its range nudges the next box down so they never overlap; the brackets still mark the true ranges.
  const PX_PER_YEAR = 22;
  const yearRuler = document.getElementById("yr");
  const rulerOn = () => yearRuler.offsetHeight > 0;   // the ruler is hidden on phones
  let scroller = null;
  function layoutTimeline() {
    let rulerTop = null, prevBottom = -Infinity;
    steps.each(function () {
      const s = STEPS[this.dataset.step], timed = s.from != null;
      this.classList.toggle("timed", timed);
      if (!timed) return;
      this.style.height = (s.year - s.from) * PX_PER_YEAR + "px";
      this.style.paddingTop = "0px";
      const top = this.offsetTop;
      if (rulerTop == null) rulerTop = top;
      const pad = Math.max(0, Math.ceil(prevBottom + 14 - top));
      this.style.paddingTop = pad + "px";
      const last = this.lastElementChild;
      prevBottom = top + last.offsetTop + last.offsetHeight;
    });
    yearRuler.style.top = rulerTop + "px";
    yearRuler.style.height = (LAST - FIRST) * PX_PER_YEAR + "px";
    if (scroller) scroller.resize();
  }
  addEventListener("resize", layoutTimeline);
  document.fonts.ready.then(layoutTimeline);

  // Phones only (no ruler there): the year follows the story steps but glides toward the target instead of jumping,
  // so the map steps through every year. On desktop the year comes straight from the ruler (placeNowLine below).
  const YEAR_EASE_MS = 60;    // smaller = snappier, larger = smoother
  let targetYear = FIRST, shownYear = FIRST, yearRaf = null, lastFrame = 0;
  function goYear(y) {
    targetYear = y;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      shownYear = y;
      if (Math.round(y) !== A.state.year) A.set({ year: Math.round(y) });
      return;
    }
    if (!yearRaf) { lastFrame = performance.now(); yearRaf = requestAnimationFrame(glideYear); }
  }
  function glideYear(now) {
    // a frame's timestamp can be a little earlier than the performance.now() taken when the motion started: never let
    // the elapsed time go negative, or the ease formula runs backwards for a frame
    const dt = Math.max(0, Math.min(now - lastFrame, 100));
    lastFrame = now;
    shownYear += (targetYear - shownYear) * (1 - Math.exp(-dt / YEAR_EASE_MS));
    if (Math.abs(targetYear - shownYear) < 0.02) shownYear = targetYear;
    const y = Math.round(shownYear);
    if (y !== A.state.year) A.set({ year: y });
    yearRaf = shownYear === targetYear ? null : requestAnimationFrame(glideYear);
  }

  function enter({ element, direction }) {
    steps.classed("is-active", function () { return this === element; });
    const s = STEPS[element.dataset.step];
    if (s.view) showView(s.view);
    const patch = {};
    if (s.scn) patch.scn = s.scn;
    if (s.thr != null) patch.thr = s.thr;
    if (s.focus) patch.focus = s.focus;
    if (Object.keys(patch).length) A.set(patch);
    // start of the range when scrolling down into a step, end of it when scrolling back up
    // the year comes from the ruler (placeNowLine below); only phones, which hide the ruler, take it from the steps
    if (s.year != null && !rulerOn()) goYear(s.from != null && direction === "down" ? s.from : s.year);
  }

  // scrolling through a step moves the year from `from` to `year`
  function progress({ element, progress: p }) {
    if (rulerOn()) return;     // desktop: the year is read straight from the ruler instead (see placeNowLine)
    const s = STEPS[element.dataset.step];
    if (s.from == null) return;
    goYear(s.from + (s.year - s.from) * p);
  }

  const OFFSET = matchMedia("(max-width: 860px)").matches ? 0.85 : 0.5, firstStep = document.querySelector('.story-step[data-step="and"]');
  // size the timeline before scrollama measures the steps: scrollama 3.2 drops a step's progress updates if the
  // step's height changes after setup (the timed steps keep a fixed height after this; box nudges use padding)
  fillText();
  scroller = scrollama();
  scroller.setup({ step: ".story-step", progress: true, offset: OFFSET })
    .onStepEnter(enter).onStepProgress(progress)
    // scrolling back above the first step (even in one jump) puts the map back at the start: year 2000, nothing highlighted
    .onStepExit(({ direction }) => {
      if (direction !== "up" || firstStep.getBoundingClientRect().top <= innerHeight * OFFSET) return;
      steps.classed("is-active", false);
      if (!rulerOn()) goYear(FIRST);
    });

  // "Scroll to see what that means" glides to the point where the map locks at the top of the screen; the story starts from there
  // the two "↓" links on the intro pages glide at the same speed as the mouse wheel (glideTo below)
  [[".next", "about"], [".start", "scrolly"]].forEach(([sel, id]) => document.querySelector(sel).addEventListener("click", e => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;   // let the browser's instant anchor jump happen
    e.preventDefault();
    glideTo(Math.round(document.getElementById(id).getBoundingClientRect().top + scrollY));
  }));

  // ---- mouse wheel ----------------------------------------------------------------------------------
  // Intro: one wheel click = one page. Stops: the title page, the birth-year/city page, and the point where the
  // map locks (the start of the story). Story on the ruler (2000-2100): one click = one year; after 2100 a short
  // fixed distance. At the last box: one click lifts it a third of the screen, the next glides to the takeaway.
  // Every glide moves at the same speed (GLIDE_MS per screen height). Touch screens, the scrollbar and the keyboard
  // are unaffected.
  const docTop = el => el.getBoundingClientRect().top + scrollY;
  const introStops = () => [...document.querySelectorAll(".intro-page"), document.getElementById("scrolly")].map(el => Math.round(docTop(el)));
  let anim = null, quietUntil = 0, lastWheel = 0;
  // Glide speed: moving one screen height takes GLIDE_MS, so a long glide takes longer and a short one less
  // (never under GLIDE_MIN_MS, so a short hop still reads as a glide). Used by the wheel and the two "↓" links.
  const GLIDE_MS = 800, GLIDE_MIN_MS = 350;
  function glideTo(y, ms = Math.max(GLIDE_MIN_MS, GLIDE_MS * Math.abs(y - scrollY) / innerHeight)) {
    if (anim) cancelAnimationFrame(anim);
    anim = null;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return scrollTo({ top: y, behavior: "instant" });
    // ease in and out: starts and ends gently, so the glide reads as slow and smooth
    const y0 = scrollY, t0 = performance.now(), ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const tick = now => {
      const p = Math.max(0, Math.min(1, (now - t0) / ms));   // >= 0: see storyGlide
      scrollTo({ top: y0 + (y - y0) * ease(p), behavior: "instant" });
      anim = p < 1 ? requestAnimationFrame(tick) : null;
      if (!anim) quietUntil = performance.now() + 150;   // swallow the tail of a swipe that outlasts the glide
    };
    anim = requestAnimationFrame(tick);
  }

  const STORY_WHEEL = 0.33;    // after 2100 only: distance per click as a share of the browser's usual (33 px)
  const STORY_EASE_MS = 45;    // how quickly each click settles: motion stops ~0.2 s after the last click
  let storyPos = 0, storyTarget = 0, storyRaf = null, storyFrame = 0;
  function storyGlide(now) {
    // The wheel handler stamps storyFrame with performance.now(), but this frame's timestamp can be a few ms earlier.
    // A negative dt would make the ease below move the page backwards for a frame (the year flipped back and forth).
    const dt = Math.max(0, Math.min(now - storyFrame, 50));
    storyFrame = now;
    storyPos += (storyTarget - storyPos) * (1 - Math.exp(-dt / STORY_EASE_MS));
    if (Math.abs(storyTarget - storyPos) < 0.5) storyPos = storyTarget;
    scrollTo({ top: Math.round(storyPos), behavior: "instant" });   // whole pixels, so the sticky year line never shifts by a sub-pixel
    storyRaf = storyPos === storyTarget ? null : requestAnimationFrame(storyGlide);
  }
  // Story wheel: on the ruler (2000-2100) one notch moves YEARS_PER_NOTCH years (a trackpad: the same per ~100 px of
  // swipe). The page stays wherever it stops (no snapping); the year changes only when the line crosses a year tick
  // (placeNowLine below). The year line itself is fixed by CSS, so only the ruler, boxes, charts and map move.
  // After 2100 a notch moves 100 x STORY_WHEEL px.
  const YEARS_PER_NOTCH = 1;
  function storyWheel(ev, storyTop) {
    if (!storyRaf) storyPos = storyTarget = scrollY;   // start from where the page is now
    const notches = ev.deltaMode !== 0 || Math.abs(ev.deltaY) >= 50 ? Math.sign(ev.deltaY) : ev.deltaY / 100;   // mouse | trackpad
    const origin = docTop(yearRuler) - OFFSET * innerHeight;      // scroll position where 2000 sits on the line
    const end = origin + (LAST - FIRST) * PX_PER_YEAR;
    let t = storyTarget;
    if (notches > 0 ? t >= end - 0.5 : t > end + 0.5)             // after 2100: the last boxes
      t = notches > 0 ? t + notches * 100 * STORY_WHEEL : Math.max(end, t + notches * 100 * STORY_WHEEL);
    else t = Math.min(end, t + notches * YEARS_PER_NOTCH * PX_PER_YEAR);   // on the ruler (stops at 2100 first)
    const max = document.documentElement.scrollHeight - innerHeight;
    storyTarget = Math.max(storyTop, Math.min(max, t));
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return scrollTo({ top: storyTarget, behavior: "instant" });
    if (!storyRaf) { storyFrame = performance.now(); storyRaf = requestAnimationFrame(storyGlide); }
  }

  const lastStep = document.querySelector('.story-step[data-step="explore"]'), outro = document.querySelector("main"), scrolly = document.getElementById("scrolly");
  let introGesture = false;
  addEventListener("wheel", ev => {
    if (ev.ctrlKey || ev.metaKey || Math.abs(ev.deltaY) <= Math.abs(ev.deltaX)) return;
    const now = performance.now(), gap = now - lastWheel;
    lastWheel = now;
    if (gap >= 200) introGesture = false;              // a pause ends a gesture
    // A glide (intro pages, last box, takeaway) answers one move per gesture, so a trackpad swipe's momentum can't fly
    // through several stops: the rest of the swipe is held until a 200 ms pause. A mouse-wheel notch is a deliberate
    // move of its own, so it is never held: it works as soon as the previous glide has finished.
    const notch = ev.deltaMode !== 0 || Math.abs(ev.deltaY) >= 50;
    const held = !notch && introGesture && gap < 200;
    const s = introStops(), storyTop = s[s.length - 1], y = scrollY, down = ev.deltaY > 0;
    // + 4: the last box's top sits just past the year line, so it is the highlighted box from either direction
    const outroTop = Math.round(docTop(outro)), lastAt = Math.round(docTop(lastStep) - OFFSET * innerHeight) + 4;
    if (down ? y >= outroTop - 2 : y > outroTop + 2) return;   // takeaway and below: normal scrolling
    ev.preventDefault();
    if (down ? y >= lastAt - 2 : y > lastAt + 2) {
      // between the last story box and the takeaway, like the intro pages: one wheel move per stop.
      // First the last box lifts (about a third of the screen) to the point where the map lets go of the top of the
      // screen (the end of #scrolly reaches the bottom; style.css sizes .steps so that is a third). From there the
      // next move glides on to the takeaway, with the box, map and charts moving up together.
      if (anim || storyRaf || now < quietUntil || held) return;
      introGesture = true;
      const release = Math.round(docTop(scrolly) + scrolly.offsetHeight - innerHeight);
      const stops = [lastAt, Math.max(lastAt + 60, release), outroTop];
      const target = down ? stops.find(v => v > y + 2) : [...stops].reverse().find(v => v < y - 2);
      if (target != null) glideTo(target);
      return;
    }
    if (down ? y >= storyTop - 2 : y > storyTop + 2) {
      // story and below. The rest of a trackpad swipe that just glided onto the story start (or back from the last
      // box) doesn't carry on into it; mouse notches carry on once the glide has finished.
      if (anim || now < quietUntil || held) return;
      return storyWheel(ev, storyTop);
    }
    introGesture = true;
    // one move per trackpad gesture (see `held`), one per mouse notch; nothing mid-glide
    if (anim || storyRaf || now < quietUntil || held) return;
    const target = down ? s.find(v => v > y + 2) : [...s].reverse().find(v => v < y - 2);
    if (target != null) glideTo(target);
  }, { passive: false });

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

  // ---- takeaway (below the story): every figure computed from the data; the example place is San Diego (the default pin) ----
  function fillTakeaway() {
    const p = (s, t, y = LAST) => pct(s, t, y);
    const now = Math.max(FIRST, Math.min(LAST, new Date().getFullYear()));
    let s = `Today about ${span(IDS.map(id => pct(id, 1.5, now)))}% of the globe is already past 1.5°C on every path` +
      (ARCTIC15 ? `, the Arctic since around ${ARCTIC15}` : ``) + `. `;
    s += SPLIT15 == null
      ? `Through ${LAST} the low, middle and high paths stay within a few points of each other. `
      : `Until the ${era(SPLIT15 - 1)} the low, middle and high paths are nearly indistinguishable; after that they fan out. `;
    s += `By ${LAST}, 1.5°C covers ${p("ssp585", 1.5)}% of the globe under high emissions and ${p("ssp126", 1.5)}% under low`;
    const higher = [2, 3].filter(t => A.D.thresholds.includes(t)).map(t => `${p("ssp585", t)}% versus ${p("ssp126", t)}% past ${t}°C`);
    s += higher.length ? `, and the gap grows at the higher lines: ${higher.join(", ")}. ` : `. `;

    // San Diego: passes 1.5°C on both paths, but how far past it goes depends on the path
    const sd = (sc, t) => A.placeCross(sc, t, A.SD.r, A.SD.c);
    const top = sc => d3.max(A.D.thresholds.filter(t => sd(sc, t) != null));
    const h15 = sd("ssp585", 1.5), l15 = sd("ssp126", 1.5), hiTop = top("ssp585"), loTop = top("ssp126");
    if (h15 != null && l15 != null && hiTop != null && loTop != null && hiTop > loTop)
      s += `San Diego shows both halves: it passes 1.5°C on either path (${h15} under high emissions, ${l15} under low), ` +
        `but by ${LAST} it is past ${hiTop}°C under high emissions and only ${loTop}°C under low.`;
    d3.select("#takeawayText").text(s);

    const gap = p("ssp585", 1.5) - p("ssp126", 1.5);
    d3.select("#takeawayChoice").text(`The “What if” and “Therefore” steps hold the year at ${LAST} and change only the emissions path, ` +
      `so the only thing that moves on screen is the choice: ${gap} points of the globe go gray, then red again. ` +
      (SPLIT15 == null ? `The timeline’s three lines stay together, so here the choice barely shows.`
        : `The timeline shows when that choice starts to matter: its three lines overlap until about ${SPLIT15}, then fan out.`));
  }
  fillTakeaway();

  showView("map");
  A.set({ year: FIRST });
  // The current-year line is held at the middle of the screen by CSS while the ruler, boxes and charts move past it.
  // The year (map, readout, chart cursors, dots) is the last year tick the line has crossed: it changes exactly when
  // the line passes a tick, in either direction, and not in between (scrolling down past the 2031 tick shows 2031;
  // scrolling back up past it shows 2030). It is read from the ruler on every scroll, so it always matches the ruler:
  // it can't get stuck if scrollama misses an update, and it is right straight after a reload.
  const TICK_EPS = 0.03;   // ~0.7 px: sitting on a tick (give or take sub-pixel rounding) counts as having crossed it
  let tickYear = null;
  function placeNowLine() {
    if (!rulerOn()) return;
    const yf = FIRST + (innerHeight * OFFSET - yearRuler.getBoundingClientRect().top) / PX_PER_YEAR;
    const y = Math.max(FIRST, Math.min(LAST, Math.floor(yf + TICK_EPS)));
    if (y === tickYear && y === A.state.year) return;    // still between the same two ticks: nothing changes
    tickYear = y;
    A.moveRuler(y);
    if (y !== A.state.year) A.set({ year: y });
  }
  addEventListener("scroll", placeNowLine, { passive: true });
  addEventListener("resize", placeNowLine);
  placeNowLine();
  fillText();
})();