/* The camera, and what the page tells the picture. Scrolling takes the camera
   down the hill to the valley, where the river goes in behind the dark ridge.
   From there on the picture moves with the page, a pixel for a pixel: the dark
   where the products are, the village, the sea.
   The shapes are in scene.js and village.js, the painting in world.js.
   World units: the first screen is 1600 x 900 with its centre at 800, 450. */
(function () {
  "use strict";
  var LR = window.LR, S = LR.scene, AR = S.ARCH;
  var $ = function (s) { return document.querySelector(s); };
  var all = function (s) { return [].slice.call(document.querySelectorAll(s)); };
  var still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var qs = new URLSearchParams(location.search);
  var root = document.documentElement, cv = $("#world");
  var nav = $(".nav"), lockup = $("#lockup"), cue = $(".cue");
  var products = $("#products"), teams = $(".s-village"), art = $("#village"), hero = $(".s-hero .copy");

  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function seg(p, a, b) { return clamp((p - a) / (b - a)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { return t * t * (3 - 2 * t); }
  function inOutCubic(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

  // the button in the frame stops everything that moves by itself; scrolling still moves the page
  var paused = false, held = 0;

  var W = null, flat = null;
  // the same landscape without weather, and the village as the drawing it is
  function goFlat() {
    W = null;
    var plain = document.createElement("canvas"); // a canvas keeps its first kind of context
    plain.id = cv.id; plain.className = cv.className; plain.setAttribute("aria-hidden", "true");
    cv.replaceWith(plain); cv = plain;
    flat = cv.getContext("2d", { alpha: false });
    root.classList.add("flat");
    art.innerHTML = '<img src="assets/img/village.svg" alt="" width="1440" height="1900">';
  }
  try { W = qs.has("flat") ? null : LR.world(cv); } catch (e) { if (window.console) console.warn(e.message); }
  if (!W) goFlat();

  /* --- what can wait is done between frames, a few milliseconds at a time, and
     never while the logo is opening. A job is a generator: the page can leave it
     at any yield, and one that yields a promise goes on with what it brings. --- */
  var jobs = [], job = null, open = false;
  var idle = window.requestIdleCallback ? function (f) { requestIdleCallback(f, { timeout: 60 }); } : function (f) { setTimeout(f, 10, { didTimeout: true }); };
  function later(name, make) {
    if (!jobs.some(function (j) { return j.name === name; })) jobs.push({ name: name, make: make });
    if (open && !job) next();
  }
  function next() {
    var j = jobs.shift();
    job = j ? j.make() : null;
    if (job) idle(work);
  }
  function work(spare, given) {
    var r, end = performance.now() + (spare.didTimeout ? 4 : 0);
    try {
      do { r = job.next(given); given = undefined; } while (!r.done && !r.value && (performance.now() < end || (!spare.didTimeout && spare.timeRemaining() > 3)));
    } catch (e) { failed(e); return; }
    if (r.done) next();
    else if (r.value) r.value.then(function (v) { idle(function (d) { work(d, v); }); }, failed);
    else idle(work);
  }
  function failed(e) { if (window.console) console.warn(e && e.message); next(); }
  function wait(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }

  /* --- Arin's hummingbird: it flutters once when it first comes into view, and
     after that only when the pointer is on it or someone taps it --- */
  var bird = $("#arin-bird");
  bird.innerHTML = '<div class="bob">' + LR.bird.svg() + "</div>";
  var birdSvg = bird.querySelector("svg"), overBird = false, settle = 0, rest = 0;
  function beat(much) {
    clearTimeout(settle);
    if (much) birdSvg.classList.add("beating");
    else settle = setTimeout(function () { birdSvg.classList.remove("beating"); }, 700);
    birdSvg.style.transitionDuration = much ? ".2s" : ""; // up at once, down slowly
    birdSvg.style.setProperty("--beat", much);
  }
  function flutter(ms) {
    clearTimeout(rest);
    beat(1);
    rest = setTimeout(function () { if (!overBird) beat(0); }, ms);
  }
  var demo = $("#arin-demo"), film = demo.querySelector("video"), phone = window.matchMedia("(max-width:600px)"), watched = false;
  // the picture under it is this moment of it: the agent has done its work, and the editor is not empty as when it opens
  film.addEventListener("loadedmetadata", function () { film.currentTime = phone.matches ? 8 : 12; });
  film.addEventListener("timeupdate", function () { if (!film.seeking && !film.paused) demo.classList.add("live"); });
  function roll() {
    if (paused) return;
    var src = film.getAttribute(phone.matches ? "data-phone" : "data-wide");
    if (film.getAttribute("src") !== src) film.src = src;
    var p = film.play();
    if (p) p.catch(function () {}); // not allowed to: the picture stays
  }
  if (!still) {
    var mark = $(".arin-mark");
    mark.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse") { overBird = true; clearTimeout(rest); beat(1); } });
    mark.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") { overBird = false; beat(0); } });
    mark.addEventListener("pointerdown", function (e) { if (e.pointerType !== "mouse") flutter(900); });
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (es) {
        if (!es[0].isIntersecting) return;
        io.disconnect();
        if (!overBird) flutter(900);
      }, { threshold: 0.6 });
      io.observe(bird);
      // Arin at work, while there is someone looking
      new IntersectionObserver(function (es) {
        watched = es[0].isIntersecting;
        if (watched) roll(); else film.pause();
      }, { threshold: 0.35 }).observe(demo);
      phone.addEventListener("change", function () { demo.classList.remove("live"); if (watched) roll(); });
    }
  }

  var hush = $(".hush");
  if (!still) {
    root.classList.add("moves");
    hush.addEventListener("click", function () {
      paused = !paused;
      root.classList.toggle("is-paused", paused);
      hush.title = paused ? "Play the animation" : "Pause the animation";
      hush.setAttribute("aria-label", hush.title);
      if (paused) film.pause(); else if (watched) roll();
      pointer = null; dirty = true;
    });
  }

  /* --- on a phone the sections are behind a button --- */
  var menu = $(".menu");
  root.classList.add("has-menu");
  function unfold(yes) {
    if (yes === root.classList.contains("menu-open")) return;
    root.classList.toggle("menu-open", yes);
    menu.setAttribute("aria-expanded", yes);
    dirty = true; // the rain has no words to break on, or has them back
  }
  menu.addEventListener("click", function () { unfold(!root.classList.contains("menu-open")); });
  document.addEventListener("click", function (e) { if (e.target.closest("a") || e.target.id === "sections") unfold(false); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && root.classList.contains("menu-open")) { unfold(false); menu.focus(); } });
  phone.addEventListener("change", function () { unfold(false); });

  /* --- what the page measures --- */
  var vw = 0, vh = 0, dpr = 1, budget = 5.2e6, F = {}, stops = [], down = 0, navBottom = 0, M = {};
  var cam = { x: 800, y: 450, s: 1, ax: 0, ay: 0 };
  function cover(w, h) { return Math.max(vw / w, vh / h); }
  function box(el) { var b = el.getBoundingClientRect(), y = window.scrollY; return { x0: b.left, x1: b.right, y0: b.top + y, y1: b.bottom + y, w: b.width, h: b.height }; }

  // Between two framings the position follows the zoom, so the thing we are
  // heading for stays put on screen instead of sliding past.
  function mix(a, b, t) {
    var s = a.s * Math.pow(b.s / a.s, t), u = t;
    if (Math.abs(b.s / a.s - 1) > 0.02) u = (a.s / s - 1) / (a.s / b.s - 1);
    return { x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u), s: s };
  }

  var bakedFor = "", sizedFor = "", patience = 12;
  // what the camera gets to see: of the entrance too, where for a moment the arch is wider than the first view
  function views() {
    var v = [F.hero, F.slopes, F.valley];
    if (intro.on) for (var e = 0; e <= 1; e += 0.1) { var c = opening(e); v.push({ x: c.x, s: Math.max(c.s, vw / 2 / (AR.r * (1 + 0.9 * e))) }); }
    return v;
  }
  function bake() { return W.bake(views()); }
  // the camera of the entrance, from the logo (e = 0) to the first view (1). R: the radius of the arch as the logo sits on the page, in pixels
  function opening(e) {
    var R = Math.min(vw * 0.21, vh * 0.3, 300), top = vh * 0.46 - R * (1 + AR.cut) * 0.6, s0 = R / AR.r;
    return { x: lerp(AR.cx, F.hero.x, e), y: lerp(AR.cy, F.hero.y, e), s: s0 * Math.pow(F.hero.s / s0, e), ay: lerp(top + R, vh / 2, e), R: R, foot: top + R * (1 + AR.cut) };
  }
  // inside a frame the page can be running before it is given a size
  function sized() { return root.clientWidth > 0 && window.innerHeight > 0; }
  // quiet: only the frame, not what the water holds of the page
  function measure(quiet) {
    if (!sized()) return; // hidden: keep what there was
    vw = root.clientWidth;
    vh = cv.clientHeight || window.innerHeight;
    dpr = Math.max(0.75, Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(budget / (vw * vh))));
    if (flat) { cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr); }
    else W.size(vw, vh, dpr);

    var tall = vw / vh < 0.8, small = vw <= 760, s = tall ? cover(560, 900) : cover(1600, 900);
    navBottom = nav.getBoundingClientRect().bottom - parseFloat(getComputedStyle(nav).paddingBottom);
    F.hero = { x: tall ? 470 : 800, y: 450, s: s };
    F.slopes = { x: tall ? 610 : 800, y: tall ? 1060 : 1100, s: s };
    // the valley: from the air over the far ridges, under the navigation, down
    // to the crest of the ridge in front; under it, the words
    var crestAt = $(".s-valley .copy").getBoundingClientRect().top - $(".s-valley").getBoundingClientRect().top - vh * 0.05;
    var vs = Math.max(vw / 2600, (crestAt - navBottom - 10) / (S.CREST - S.SKY));
    F.valley = { x: tall ? 640 : 800, y: S.CREST - (crestAt - vh / 2) / vs, s: vs };

    var s1 = box($(".s-slopes")).y0, s2 = box($(".s-valley")).y0;
    stops = [[0, F.hero], [s1, F.slopes], [s2, F.valley]];
    down = s2;
    M.products = box(products); M.more = box($(".more")); M.teams = box(teams); M.art = box(art); M.hero = box(hero);
    // the village: all of its width, or on a small screen its middle, at 206% of it
    M.artK = (small ? vw * 2.06 : vw) / 1440;
    M.artX = small ? -0.5 * vw : 0;
    streams();

    if (W) {
      var size = [vw, vh, dpr].join(), key = size + "," + (crestAt | 0);
      // before the first frame, all of it; and if the window changes during the entrance, which nothing queued gets to interrupt
      if (!bakedFor || (intro.on && size !== sizedFor)) for (var part of bake()) void part;
      else if (key !== bakedFor) later("bake", bake);
      bakedFor = key; sizedFor = size;
      if (!quiet) later("village", village);
    }
    dirty = true;
  }
  function* village() {
    // it is a long way down: let the first words come in, unless someone is already on the way
    for (; patience > 0 && window.scrollY < vh / 2; patience--) yield wait(100);
    yield* W.village([Math.max(0, -M.artX / M.artK), Math.min(1440, (vw - M.artX) / M.artK)], M.artK * dpr);
  }

  /* --- the three streams: from what our software rests on, down to the river of the village --- */
  var brook = $("#streams"), springs = all(".bases li");
  // the upper bank of that river, in the units of the drawing
  var BANK = [[0, 78], [200, 105], [300, 118], [400, 127], [480, 140], [560, 155], [640, 179], [720, 209], [800, 248]];
  function bank(x) {
    var u = (x - M.artX) / M.artK, i = 1;
    while (i < BANK.length - 1 && u > BANK[i][0]) i++;
    var a = BANK[i - 1], b = BANK[i];
    return M.art.y0 + lerp(a[1], b[1], (u - a[0]) / (b[0] - a[0])) * M.artK;
  }
  // a line of water through some points, wider as it goes: [x, y, half its width]
  function water(pts) {
    var mid = [], left = [], right = [], n = 14;
    function far(a, b) { return Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; }
    // which way it runs at each point: the nearer neighbour counts for more, so a short stretch after a long one does not kink
    var way = pts.map(function (p, i) {
      var a = pts[i - 1], b = pts[i + 1], d = a && far(a, p), e = b && far(p, b);
      return [0, 1].map(function (k) { return !a ? (b[k] - p[k]) / e : !b ? (p[k] - a[k]) / d : ((p[k] - a[k]) * e / d + (b[k] - p[k]) * d / e) / (d + e); });
    });
    for (var i = 0; i < pts.length - 1; i++) {
      var a = pts[i], b = pts[i + 1], s = far(a, b);
      for (var j = 0; j < n + (i === pts.length - 2 ? 1 : 0); j++) {
        var t = j / n, t2 = t * t, t3 = t2 * t, h = [2 * t3 - 3 * t2 + 1, t3 - 2 * t2 + t, 3 * t2 - 2 * t3, t3 - t2];
        mid.push([0, 1].map(function (k) { return h[0] * a[k] + h[1] * s * way[i][k] + h[2] * b[k] + h[3] * s * way[i + 1][k]; }).concat(lerp(a[2], b[2], t)));
      }
    }
    mid.forEach(function (p, i) {
      var a = mid[i - 1] || p, b = mid[i + 1] || p, dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1;
      left.push((p[0] - (dy / d) * p[2]).toFixed(1) + " " + (p[1] + (dx / d) * p[2]).toFixed(1));
      right.unshift((p[0] + (dy / d) * p[2]).toFixed(1) + " " + (p[1] - (dx / d) * p[2]).toFixed(1));
    });
    return { body: "M" + left.concat(right).join("L") + "Z", line: "M" + mid.map(function (p) { return p[0].toFixed(1) + " " + p[1].toFixed(1); }).join("L") };
  }
  function streams() {
    var at = springs.map(box), y0 = M.teams.y0, runs, from, x, end, w;
    // where it comes in: it opens out at the bank, leaning with the current. How far along, how far in, how wide
    function mouth() { return [[-2, -17, 5.4], [2, -6, 6.6], [7, 4, 9.5], [15, 15, 14], [28, 30, 19]].map(function (p) { return [x + p[0] * w, bank(x + p[0] * w) + p[1] * w, p[2] * w]; }); }
    // from a spring to where it joins: straight down at first, then in bends, and in with the current
    function bends(a, b, w) {
      return [[0, 0, 0.7], [0.03, 0.2, 0.9], [0.2, 0.4, 1.2], [0.42, 0.44, 1.6], [0.62, 0.64, 2], [0.84, 0.68, 2.3], [0.96, 0.8, 2.5], [1, 1, 2.6]].map(function (p, i) { return [lerp(a[0], b[0], p[0]), lerp(a[1], b[1], p[1]), i < 2 ? p[2] : p[2] * w]; });
    }
    if (at[1].x0 > at[0].x1) { // side by side: the middle one runs down, the others join it
      from = at.map(function (b) { return [b.x0 + 5, Math.max(at[0].y1, at[1].y1, at[2].y1) + 26]; });
      x = lerp(from[1][0], vw * 0.4, 0.5); end = bank(x);
      w = Math.max(0.8, vw / 1440);
      var y = from[1][1], H = end - y, j1 = [x + 20 * w, y + H * 0.5], j2 = [x - 14 * w, y + H * 0.76];
      runs = [
        [from[1].concat(0.7), [from[1][0] + 2 * w, y + H * 0.2, 1.4], j1.concat(2.4 * w), j2.concat(4.6 * w)].concat(mouth()),
        bends(from[0], j2, w),
        bends(from[2], j1, w)
      ];
    } else { // one under the other: the water runs down beside them
      from = springs.map(function (li, i) { var b = box(li.firstElementChild); return [at[0].x0 - (i ? 17 : 24), b.y0 + b.h / 2]; });
      x = at[0].x0 - 32; end = bank(x); w = 0.6;
      var a = from[0][1], b = from[1][1] + 34, c = from[2][1] + 34;
      runs = [
        [from[0].concat(0.8), [x + 2, lerp(a, b, 0.3), 0.9], [x + 9, lerp(a, b, 0.62), 1.1], [x - 1, b, 1.4], [x + 1, lerp(b, c, 0.34), 1.7], [x + 9, lerp(b, c, 0.66), 1.9], [x - 1, c, 2.2], [x + 6, lerp(c, end, 0.36), 2.6], [x + 3, lerp(c, end, 0.72), 3]].concat(mouth()),
        [from[1].concat(0.8), [from[1][0] - 1, from[1][1] + 13, 0.9], [x + 8, b - 12, 1.1], [x - 1, b + 2, 1.2]],
        [from[2].concat(0.8), [from[2][0] - 1, from[2][1] + 13, 0.9], [x + 8, c - 12, 1.1], [x - 1, c + 2, 1.3]]
      ];
    }
    var top = from[0][1] - 10, foot = end - top, high = foot + 70 * w;
    // it has the colour of the river by the time it gets there, and is gone just past the bank: straight across from it, so that it leaves no edge
    var lean = (bank(x + 40 * w) - bank(x - 10 * w)) / (50 * w), nx = -lean / Math.hypot(1, lean), ny = 1 / Math.hypot(1, lean);
    // what is left of it in the river is a little light, carried down by the current: it starts at the bank and has no outline
    var glow = [], g;
    for (g = -60; g <= 130; g += 10) glow.push((x + g * w).toFixed(1) + " " + (bank(x + g * w) - top + 0.5).toFixed(1));
    glow = "M" + glow.join("L") + "V" + high + "H" + (x - 60 * w).toFixed(1) + "Z";
    function along(id, x1, y1, x2, y2, stops) {
      return '<linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '">' + stops.map(function (q) { return '<stop offset="' + q[0] + '" stop-color="' + q[1] + '"/>'; }).join("") + "</linearGradient>";
    }
    brook.style.top = top - y0 + "px"; brook.style.height = high + "px";
    var drawn = runs.map(function (r) { return water(r.map(function (p) { return [p[0], p[1] - top, p[2]]; })); });
    brook.innerHTML = "<defs>" + along("brook", 0, 0, 0, foot, flat ? [[0, "#bccbd2"], [1, "#99adb8"]] : [[0, "#bccbd2"], [0.4, "#93a8b5"], [0.75, "#687f91"], [1, "#465c6e"]]) +
      along("brook-end", x - nx * 5 * w, foot - ny * 5 * w, x + nx * 13 * w, foot + ny * 13 * w, [[0, "#fff"], [0.28, "#b4b4b4"], [0.52, "#484848"], [0.76, "#121212"], [1, "#000"]]) +
      '<radialGradient id="brook-glow" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="translate(' + (x + 16 * w) + " " + (foot + 9 * w) + ") rotate(" + Math.atan(lean) * 57.3 + ") scale(" + 74 * w + " " + 21 * w + ')">' +
      [[0, 0.5], [0.25, 0.4], [0.5, 0.21], [0.75, 0.06], [1, 0]].map(function (q) { return '<stop offset="' + q[0] + '" stop-color="' + (flat ? "#a9bbc4" : "#7f9aad") + '" stop-opacity="' + q[1] + '"/>'; }).join("") + "</radialGradient>" +
      '<mask id="brook-in" maskUnits="userSpaceOnUse" x="0" y="0" width="' + vw + '" height="' + high + '"><rect width="' + vw + '" height="' + high + '" fill="url(#brook-end)"/></mask></defs><path fill="url(#brook-glow)" d="' + glow + '"/><g mask="url(#brook-in)"><g fill="url(#brook)">' +
      drawn.map(function (d) { return '<path d="' + d.body + '"/>'; }).join("") + from.map(function (p) { return '<circle cx="' + p[0] + '" cy="' + (p[1] - top) + '" r="4.5"/>'; }).join("") + "</g>" +
      drawn.map(function (d) { return '<path class="flow" d="' + d.line + '"/>'; }).join("") + "</g>";
  }
  if (window.IntersectionObserver) new IntersectionObserver(function (seen, io) { if (seen[0].isIntersecting) { brook.classList.add("run"); io.disconnect(); } }, { rootMargin: "0px 0px -22% 0px" }).observe($(".bases"));
  else brook.classList.add("run");

  /* --- the camera --- */
  var sy = window.scrollY, shown = -1, dirty = true, drift = 0, last = 0, painted = 0, edgesAt = -99, edges = [], heldAt = -1;
  function camAt(y) {
    var c;
    if (still && y < down) {
      // with reduced motion the camera does not fly: each part of the page has its own view
      var i = y < stops[1][0] - vh * 0.5 ? 0 : y < down - vh * 0.5 ? 1 : 2;
      if (i !== heldAt && heldAt >= 0) {
        cv.style.transition = "none"; cv.style.opacity = 0;
        cv.getBoundingClientRect(); // so that the fade starts from the night
        cv.style.transition = "opacity .5s ease"; cv.style.opacity = 1;
      }
      heldAt = i;
      c = stops[i][1];
    } else if (y >= down) c = { x: F.valley.x, y: F.valley.y + (y - down) / F.valley.s, s: F.valley.s };
    else {
      var k = 1;
      while (k < stops.length - 1 && y > stops[k][0]) k++;
      var a = stops[k - 1], b = stops[k], t = clamp((y - a[0]) / (b[0] - a[0] || 1));
      c = mix(a[1], b[1], lerp(t, smooth(t), 0.7)); // a soft start and stop on each leg, but never a dead halt
    }
    cam.x = c.x + (lean.x * 16) / c.s; cam.y = c.y + (lean.y * 9) / c.s; cam.s = c.s; cam.ax = vw / 2; cam.ay = vh / 2;
  }

  // the tops of the big lines of type: rain breaks on them
  var rainOn = all("[data-rain]");
  function readEdges() {
    var range = document.createRange();
    edges = [];
    if (root.classList.contains("menu-open")) return;
    rainOn.forEach(function (el) {
      var b = el.getBoundingClientRect();
      if (b.bottom < 0 || b.top > vh) return;
      range.selectNodeContents(el);
      [].forEach.call(range.getClientRects(), function (r) {
        if (r.width > 40 && r.top > navBottom + 10) edges.push([r.left, r.right, r.top + r.height * 0.27]);
      });
    });
  }

  // the navigation underlines the part of the page we are in
  var marks = [["#products", ".s-work"], ["#how", ".s-village"], ["#contact", ".end"]].map(function (m) { return { a: $('.nav a[href="' + m[0] + '"]'), el: $(m[1]) }; });
  function markNav() {
    var on = null, bottom = window.scrollY + window.innerHeight >= root.scrollHeight - 4;
    marks.forEach(function (m) { if (m.el.getBoundingClientRect().top < vh * 0.5) on = m; });
    if (bottom) on = marks[marks.length - 1];
    marks.forEach(function (m) { if (m === on) m.a.setAttribute("aria-current", "location"); else m.a.removeAttribute("aria-current"); });
  }

  // words that scroll away upwards dissolve before they reach the navigation
  var ducking = all(".s-hero .copy > *, .s-slopes .copy, .s-valley .copy > *, .how > *"), ducked = [];
  function duck() {
    for (var i = 0; i < ducking.length; i++) {
      var a = Math.round(navBottom - ducking[i].getBoundingClientRect().top);
      var m = a > -56 ? "linear-gradient(transparent " + a + "px,#000 " + (a + 56) + "px)" : "";
      if (m !== ducked[i]) { ducked[i] = m; ducking[i].style.webkitMaskImage = ducking[i].style.maskImage = m; }
    }
  }

  /* --- the weather --- */
  var DRIFT = 200; // pixels a second
  var wind = -0.21, blow = 0, fall = 0, up = still ? 1 : 0, sySeen = sy, lean = { x: 0, y: 0, tx: 0, ty: 0 }, rnd = LR.rng(8);
  var pointer = null;
  function state(now, dt) {
    var t = still ? 40 : now / 1000, s = { t: t, now: now, dt: dt, still: still, sy: sy, scrolled: sy - sySeen, cam: cam, up: up, drift: drift, wind: wind, fall: fall, edges: edges, thin: budget < 3e6 ? 0.6 : 1 };
    sySeen = sy;
    var crest = cam.ay + (S.CREST - cam.y) * cam.s;
    s.land = crest + 340 * cam.s > 0;
    // the cloud covers the first words and goes on past the corner of the sky
    s.cloud = { at: [-400, -400, Math.max(0, M.hero.x1 - vw * 0.14), M.hero.y1 - sy - vh * 0.02], rx: Math.min(460, vw * 0.42), ry: vh * 0.24, k: 1 };
    // one of the houses on the lane tries its lights now and then
    var c = t % 9;
    s.lamps = still ? 0.9 : 0.5 + 0.5 * seg(c, 0, 0.4) * (1 - seg(c, 4.3, 4.8));
    // no rain gets in where the products are
    var p0 = M.products.y0 - sy, p1 = M.products.y1 - sy, last = M.more.y0 - sy;
    s.dry = [p0 - vh * 0.34, p0 - vh * 0.1, last - vh * 0.02, p1 - vh * 0.04];
    var top = M.art.y0 - sy, h = 1900 * M.artK;
    if (top < vh && top + h > 0) {
      // the windows light up one by one as we come down
      s.village = { x0: M.artX, top: top, k: M.artK, dusk: still ? 1 : clamp((vh * 0.92 - top) / (vh * 0.95)) };
      if (!still && W) for (var i = 0, n = Math.min(14, dt * 60 * (vw * vh) / 170000); i < n; i++) if (rnd() < n - i) W.drop(rnd() * vw, rnd() * vh, 3 + rnd() * 2, -0.16 - rnd() * 0.5);
    } else if (s.land && !still && !paused && W && cam.y > 1700) { for (var j = 0; j < 2; j++) W.drop(rnd() * vw, rnd() * vh, 3, -0.2 - rnd() * 0.3); }
    return s;
  }

  /* --- the entrance: rain on nothing, the logo, then the logo opens --- */
  var intro = { on: root.classList.contains("is-intro") && window.scrollY < 4, ms: 0, lw: 0 };
  if (!intro.on) { root.classList.remove("is-intro"); up = 1; }
  function endIntro() {
    root.classList.remove("is-intro");
    intro.on = false; up = 1; dirty = true;
    lockup.style.display = "none";
    if (W) later("bake", bake); // the entrance needed them wide; from here on, sharp
  }
  function runIntro(now, dt) {
    var ms = intro.ms;
    if (qs.has("at")) ms = Math.min(ms, +qs.get("at")); // for looking at one moment of it
    if (window.scrollY > 4) ms = 1e6; // someone is already scrolling: get out of the way
    intro.ms += Math.min(dt, 0.034) * 1000; // its own clock: after a slow frame it goes on from where it was, it does not jump
    up = seg(ms, 0, 500);
    var fade = seg(ms, 260, 620), e = inOutCubic(seg(ms, 900, 1900));
    var o = opening(e), R = o.R;
    cam.x = o.x; cam.y = o.y; cam.s = o.s; cam.ax = vw / 2; cam.ay = o.ay;
    var q = state(now, dt), r = AR.r * cam.s, cx = cam.ax + (AR.cx - cam.x) * cam.s, cy = cam.ay + (AR.cy - cam.y) * cam.s;
    // the arch grows until the whole screen is inside it
    q.arch = [cx, cy, r * (1 + 0.9 * e) * smooth(fade), r * (AR.cut + 1.9 * e)];
    q.cloud.k = e;
    q.edges = [];
    if (W) W.draw(q); else paintFlat(q);
    var lw = R * 2.08;
    if (lw !== intro.lw) lockup.style.width = (intro.lw = lw) + "px";
    lockup.style.transform = "translate(" + (vw / 2 - lw / 2).toFixed(1) + "px," + (o.foot + R * 0.217 + e * 60).toFixed(1) + "px)";
    lockup.style.opacity = fade * (1 - seg(e, 0, 0.3));
    if (ms > 1450) root.classList.remove("is-intro");
    if (ms >= 1900) endIntro();
  }

  function paintFlat(s) {
    if (s.land) S.draw(flat, cam, vw, vh, dpr, { t: 0, far: 0, still: true, clip: s.arch ? { cx: s.arch[0], cy: s.arch[1], R: s.arch[2], d: s.arch[3] } : null });
    else { flat.setTransform(1, 0, 0, 1, 0, 0); flat.fillStyle = S.NIGHT; flat.fillRect(0, 0, cv.width, cv.height); }
  }

  // ?hud shows where the page is, for pointing at a moment of it
  var hud = qs.has("hud") ? document.body.appendChild(document.createElement("pre")) : null, fps = 60, run = 0, slow = 0;
  if (hud) hud.className = "hud";

  // Nothing moves until the picture can be drawn without a stop. If that takes
  // too long there is no entrance: the page, and then its picture.
  var asked = performance.now(), here = false;
  function prepared() {
    if (W) {
      try { if (!W.ready(here)) { if (intro.on && performance.now() - asked > 1800) endIntro(); return false; } }
      catch (e) { if (window.console) console.warn(e.message); goFlat(); measure(true); }
    }
    return true;
  }
  // the first picture, when there is no entrance: at once, or softly if it comes after the page
  function appear() {
    var hidden = root.classList.contains("is-waiting");
    var bare = function () { root.classList.remove("is-bare"); };
    root.classList.remove("is-waiting");
    if (!here && !still && cv.animate) (hidden ? document.body : cv).animate({ opacity: [0, 1] }, { duration: 450, easing: "ease-out" }).onfinish = bare;
    else bare();
  }
  var ready = false, appeared = false;
  function frame(now) {
    requestAnimationFrame(frame);
    if (!ready) { ready = prepared(); last = now; if (!ready) return; }
    if (!intro.on && !open && loaded) { open = true; next(); }
    var raw = Math.max(0, now - last) / 1000 || 0.016, dt = Math.min(0.05, raw), air = paused ? 0 : dt; // air: the time of what moves by itself
    if (paused) held += now - last;
    last = now; now -= held;
    var target = window.scrollY, before = sy;
    // A jump (a link, Home or End, a restored position) is a cut, not a flight;
    // and past the valley the picture must not lag behind the page.
    sy = still || Math.abs(target - sy) > vh * 1.5 || (target >= down && sy >= down) ? target : sy + (target - sy) * (1 - Math.exp(-dt * 10));
    if (Math.abs(target - sy) < 0.3) sy = target;
    // The rain falls through the page, not with it: scrolling carries it along
    // a little, never faster than this, or it would shoot past.
    drift += DRIFT * dt * Math.tanh((sy - before) / dt / (DRIFT * 4));
    var k = Math.min(1, air * 3.5);
    lean.x += (lean.tx - lean.x) * k; lean.y += (lean.ty - lean.y) * k;
    blow *= Math.exp(-air * 0.9);
    wind += (-0.21 + blow + 0.035 * Math.sin(now / 5300) - wind) * Math.min(1, air * 2.2);
    if (still) wind = -0.21;
    fall += air;
    if (still) fall = 40;

    if (intro.on) return runIntro(now, dt);
    var moving = sy !== shown;
    if (moving || dirty) {
      shown = sy;
      duck();
      if (Math.abs(sy - edgesAt) > 1 || dirty) { edgesAt = sy; readEdges(); markNav(); }
      nav.classList.toggle("over", sy > down + vh * 0.2);
      nav.classList.toggle("hazy", sy > vh * 0.45);
      cue.classList.toggle("gone", sy > vh * 0.05); // whoever is already going down needs no telling
    }
    camAt(sy);
    var s = state(now, air);
    // everything here moves by itself, except with reduced motion or on pause, where only the reader does
    if (still || paused || !W) { if (moving || dirty || (W && W.fresh)) { if (W) W.draw(s); else paintFlat(s); } }
    else if (s.up) W.draw(s);
    if (root.classList.contains("is-bare") && !appeared) { appeared = true; appear(); }
    dirty = false;
    // a machine that cannot keep up gets a lighter picture
    if (job) run = slow = 0; // not while it is busy with something else
    else if (!still && !paused && W && raw < 0.5 && document.visibilityState === "visible") {
      slow += raw;
      if (++run === 80) { if (slow / run > 0.037 && budget > 1.2e6) { budget *= 0.6; measure(true); } run = slow = 0; }
    }
    if (hud) {
      fps += (1 / raw - fps) * 0.08;
      hud.textContent = "y " + Math.round(sy) + " / " + Math.round(root.scrollHeight - window.innerHeight) +
        "\ncam " + cam.x.toFixed(0) + ", " + cam.y.toFixed(0) + " x" + cam.s.toFixed(2) + "   " + vw + "x" + vh + " @" + dpr.toFixed(2) + "   " + fps.toFixed(0) + " fps";
    }
  }

  if (!still) {
    // a hand through the air blows the rain about; a hand through the water moves it
    window.addEventListener("pointermove", function (e) {
      if (paused) return;
      var now = e.timeStamp, x = e.clientX, y = e.clientY;
      if (e.pointerType === "mouse") { lean.tx = x / vw - 0.5; lean.ty = y / vh - 0.5; }
      if (pointer && now - pointer.t < 120) {
        var dx = x - pointer.x, dy = y - pointer.y, d = Math.hypot(dx, dy), ms = Math.max(4, now - pointer.t);
        blow = Math.max(-0.5, Math.min(0.5, blow + dx * 0.0011));
        if (W && d > 2) for (var i = 0, n = Math.min(8, Math.ceil(d / 9)); i < n; i++) W.drop(pointer.x + (dx * i) / n, pointer.y + (dy * i) / n, 6, -Math.min(0.34, (d / ms) * 0.16));
      }
      pointer = { x: x, y: y, t: now };
    }, { passive: true });
    window.addEventListener("pointerdown", function (e) { if (W && !paused) W.drop(e.clientX, e.clientY, 9, -1.6); }, { passive: true });
    root.addEventListener("pointerleave", function () { lean.tx = lean.ty = 0; pointer = null; });
  }

  function start() {
    if (!sized()) { asked = performance.now(); return void setTimeout(start, 50); }
    measure(true);
    // for looking at one moment of the page: ?y=<pixels>
    if (qs.has("y")) { sy = sySeen = +qs.get("y"); window.scrollTo(0, sy); }
    if (W) {
      later("rest", W.rest);
      cv.addEventListener("webglcontextlost", function (e) { e.preventDefault(); });
      cv.addEventListener("webglcontextrestored", function () { location.reload(); });
    }
    measure();
    if (here) frame(performance.now()); else requestAnimationFrame(frame);
  }
  // the valley is framed by its words, so it needs their type; but not for long
  var type = document.fonts ? Promise.all([document.fonts.load('300 1em "Figtree"'), document.fonts.load('400 1em "Figtree"')]).catch(function () {}) : wait(0);
  var loaded = document.readyState === "complete";
  // without an entrance nothing is on the screen yet, and stopping does not show: the first picture is painted here, before the browser shows the page
  here = !intro.on && sized() && (!document.fonts || document.fonts.check('300 1em "Figtree"'));
  if (here) start(); else Promise.race([type, wait(500)]).then(start);
  function again() { if (!bakedFor && !flat) return; measure(); edgesAt = -99; }
  var late = 0;
  window.addEventListener("resize", function () { measure(true); edgesAt = -99; clearTimeout(late); late = setTimeout(function () { measure(); }, 180); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(again);
  document.addEventListener("DOMContentLoaded", function () { loaded = true; });
  window.addEventListener("load", again);
})();
