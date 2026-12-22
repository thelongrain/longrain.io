/* The landscape, described here as shapes. world.js cuts them into masks and
   lights them; `draw` paints them flat, for a browser without WebGL.
   From the top: the logo's own hill, the wooded slope under it, and then the
   valley, where the river comes down towards us and goes in behind a dark
   ridge. Under the ridge there is only the dark: the page goes on there in
   HTML (the products, then the village, which is a picture of its own).
   World units: the first screen is 1600 x 900. Every layer has a factor for
   how fast it slides past the camera; all of them line up at 800, 450. */
(function () {
  "use strict";
  var LR = (window.LR = window.LR || {});

  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Catmull-Rom through the points, sampled every few units.
  function spline(pts, step) {
    var out = [], p = [pts[0]].concat(pts, [pts[pts.length - 1]]);
    for (var i = 1; i < p.length - 2; i++) {
      var p0 = p[i - 1], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2];
      var n = Math.max(2, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / (step || 10)));
      for (var k = 0; k < n; k++) {
        var t = k / n, t2 = t * t, t3 = t2 * t;
        out.push([
          0.5 * (2 * p1[0] + (p2[0] - p0[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (3 * p1[0] - p0[0] - 3 * p2[0] + p3[0]) * t3),
          0.5 * (2 * p1[1] + (p2[1] - p0[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (3 * p1[1] - p0[1] - 3 * p2[1] + p3[1]) * t3)
        ]);
      }
    }
    out.push(pts[pts.length - 1]);
    return out;
  }
  function line(pts) {
    var d = "M" + pts[0][0].toFixed(1) + " " + pts[0][1].toFixed(1);
    for (var i = 1; i < pts.length; i++) d += "L" + pts[i][0].toFixed(1) + " " + pts[i][1].toFixed(1);
    return d;
  }
  function area(pts, bottom) { return line(pts) + "V" + bottom + "H" + pts[0][0].toFixed(1) + "Z"; }
  function sample(fn, x0, x1, step) {
    var pts = [];
    for (var x = x0; x <= x1; x += step) pts.push([x, fn(x)]);
    return pts;
  }
  function crest(pts) {
    return function (x) {
      for (var i = 1; i < pts.length; i++) {
        if (pts[i][0] >= x) {
          var a = pts[i - 1], b = pts[i];
          return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0] || 1);
        }
      }
      return pts[pts.length - 1][1];
    };
  }
  function top(pts) { return pts.reduce(function (m, p) { return Math.min(m, p[1]); }, 1e9); }
  function gauss(x, c, w) { var u = (x - c) / w; return Math.exp(-u * u); }
  function sstep(a, b, x) { var t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

  // colours that change with height: [[y, "#rrggbb"], ...]
  function at(stops, y) {
    var i = 1;
    while (i < stops.length - 1 && y > stops[i][0]) i++;
    var a = stops[i - 1], b = stops[i], t = Math.min(1, Math.max(0, (y - a[0]) / (b[0] - a[0]))), out = [];
    for (var k = 1; k < 6; k += 2) {
      var ca = parseInt(a[1].substr(k, 2), 16), cb = parseInt(b[1].substr(k, 2), 16);
      out.push(Math.round(ca + (cb - ca) * t));
    }
    return "rgb(" + out.join(",") + ")";
  }
  function fall(stops) {
    var y0 = stops[0][0], y1 = stops[stops.length - 1][0];
    return { raw: stops, y0: y0, y1: y1, stops: stops.map(function (s) { return [(s[0] - y0) / (y1 - y0), s[1]]; }) };
  }

  /* A spruce: a bare leader, then tiers of thick boughs that droop, never quite
     the same on both sides. (x, y) is where it stands, h its height. The
     proportions are the ones measured on the logo: a tall one widens by 0.4 for
     every unit down from its top and all but stops some 60% of the way down; a
     small one is a slimmer, plain cone. The lowest boughs sweep the ground. */
  function spruce(x, y, h, r, o) {
    o = o || {};
    var big = sstep(90, 170, h), knee = 1 - 0.38 * big;
    var W = h * (0.31 + 0.1 * big) * knee * (0.94 + r() * 0.12) * (o.w || 1);
    var tip = y - h, lead = h * (0.045 + r() * 0.04);
    var n = Math.max(4, Math.min(12, Math.round(3.4 + h / 44 + r() * 1.2)));
    var body = h * (0.955 + r() * 0.03) - lead, round = h > 44, lean = (r() - 0.5) * 0.05 * h;
    var yb = y + (o.sink == null ? h * 0.03 : o.sink);
    function ax(yy) { var u = (yy - tip) / h; return x + lean * (1 - u) * (1 - u); }
    function f(v) { return v.toFixed(1); }
    function s(p) { return f(p[0]) + " " + f(p[1]); }
    function side(sg) {
      var cuts = [], tot = 0, acc = 0, out = [], i, c;
      for (i = 0; i < n; i++) { c = 0.72 + (0.56 * i) / n + (r() - 0.5) * 0.36; cuts.push(c); tot += c; }
      var off = (r() - 0.5) * 0.5, wide = W * (0.93 + r() * 0.14); // the two sides are out of step, and one is fuller
      var from = [ax(tip + lead * 0.92) + sg * h * 0.011, tip + lead * 0.92];
      for (i = 0; i < n; i++) {
        acc += cuts[i];
        var u = Math.min(1, (acc + (i < n - 1 ? off * cuts[i] : 0)) / tot), ty = tip + lead + body * u, sp = (body * cuts[i]) / tot;
        var v = (ty - tip) / (h * knee), len = wide * (v < 1 ? v : 1 + (v - 1) * 0.22) * (0.86 + r() * 0.3) * (r() < 0.1 ? 0.8 : 1);
        var th = sp * (0.22 + r() * 0.14), cx = ax(ty);
        // where the bough leaves the trunk side, its tip, the nose of the tip, its underside, and where that meets the tree again
        var g = { a: from, t: [cx + sg * len, ty], k: [cx + sg * len * 1.03, ty + th * 0.55], b: [cx + sg * len * (0.88 + r() * 0.06), ty + th], n: [cx + sg * len * (0.46 + r() * 0.2), ty + th - sp * (0.06 + r() * 0.2)] };
        g.c = [g.a[0] + (g.t[0] - g.a[0]) * 0.45, g.a[1] + (g.t[1] - g.a[1]) * 0.78]; // it sags on the way out
        g.ta = [g.t[0] + (g.c[0] - g.t[0]) * 0.16, g.t[1] + (g.c[1] - g.t[1]) * 0.16];
        out.push(g);
        from = g.n;
      }
      return out;
    }
    var R = side(1), L = side(-1), d = "M" + f(ax(tip)) + " " + f(tip) + "L" + s(R[0].a), k, g;
    for (k = 0; k < n; k++) {
      g = R[k];
      d += round ? "Q" + s(g.c) + " " + s(g.ta) + "Q" + s(g.k) + " " + s(g.b) : "L" + s(g.t);
      if (k < n - 1) d += "L" + s(g.n);
    }
    // no trunk shows: the skirt goes straight into the ground
    d += "L" + f(g.b[0] - (g.b[0] - x) * 0.14) + " " + f(yb) + "H" + f(L[n - 1].b[0] - (L[n - 1].b[0] - x) * 0.14);
    for (k = n - 1; k >= 0; k--) { // and back up the other side
      g = L[k];
      if (k < n - 1) d += "L" + s(g.n);
      d += round ? "L" + s(g.b) + "Q" + s(g.k) + " " + s(g.ta) + "Q" + s(g.c) + " " + s(g.a) : "L" + s(g.t) + "L" + s(g.a);
    }
    return d + "Z";
  }

  /* ---------- layers ---------- */
  var layers = [];
  // the same things for world.js, back to front: a band is one silhouette with
  // its trees, solid from `solid` down unless it is `open`
  var order = [];
  function layer(fx, fy) { var l = { fx: fx, fy: fy, items: [] }; layers.push(l); return l; }
  function land(l, pts, bottom, fill, name, open) {
    var it = { d: area(pts, bottom), fill: fill, box: [pts[0][0], top(pts), pts[pts.length - 1][0], bottom] };
    l.items.push(it);
    var b = { name: name, fx: l.fx, fy: l.fy, stops: fill.raw || [[0, fill], [1, fill]], items: [it], top: it.box[1], open: open, solid: open ? bottom : pts.reduce(function (m, p) { return Math.max(m, p[1]); }, -1e9) };
    order.push(b);
    return b;
  }
  function clothe(b, items) { b.items = b.items.concat(items); items.forEach(function (i) { b.top = Math.min(b.top, i.box[1]); }); }
  // trees: [[x, y, h], ...]; kept in small groups so that only those in view are painted
  function wood(l, list, fill, r, o) {
    var d = "", box = null, n = 0, out = [];
    function flush() { if (d) out.push({ d: d, fill: fill, box: box }); d = ""; box = null; n = 0; }
    list.sort(function (a, b) { return a[0] - b[0]; }).forEach(function (t) {
      d += spruce(t[0], t[1], t[2], r, o);
      var b = [t[0] - t[2] * 0.38, t[1] - t[2], t[0] + t[2] * 0.38, t[1] + t[2] * 0.06 + 4];
      box = box ? [Math.min(box[0], b[0]), Math.min(box[1], b[1]), Math.max(box[2], b[2]), Math.max(box[3], b[3])] : b;
      if (++n > 9) flush();
    });
    flush();
    l.items = l.items.concat(out);
    return out;
  }
  function stand(fn, spans, seed, lo, hi, gap, keep) {
    var q = rng(seed), out = [];
    spans.forEach(function (s) {
      for (var x = s[0]; x < s[1]; x += gap * (0.5 + q())) {
        var h = lo + q() * q() * (hi - lo) * 1.6;
        if (!keep || keep(x)) out.push([x, fn(x) + 3, Math.min(h, hi)]);
      }
    });
    return out;
  }
  function mist(l, cx, cy, rx, ry, rgb, a, secs, ph) { order.push({ mist: [cx, cy, rx, ry], rgb: rgb.split(",").map(Number), a: a, fx: l.fx, fy: l.fy, ph: ph }); l.items.push({ mist: [cx, cy, rx, ry, rgb, a, secs, ph], box: [cx - rx - 100, cy - ry, cx + rx + 100, cy + ry] }); }

  var NIGHT = "#040e1d";

  /* ---------- the first screen, laid out as in the logo ---------- */
  // ridge lines measured off the original logo, on a 3x crop of its arch
  var K = 1600 / 1659;
  function m(q) { return [(q[0] - 39) * K, (q[1] - 24) * K - 42]; }
  var far = spline([[-700, 640], [-100, 648], [420, 652]].concat([[760, 730], [880, 690], [960, 660], [1040, 632], [1095, 620], [1135, 624], [1200, 650], [1290, 675], [1380, 690], [1480, 712], [1600, 740], [1760, 770]].map(m), [[1900, 704], [2400, 716]]), 14);
  var mid = spline([[-700, 556], [-350, 548]].concat([[-60, 632], [75, 620], [150, 607], [260, 600], [330, 580], [400, 555], [455, 535], [490, 530], [520, 534], [580, 560], [680, 612], [790, 650], [900, 680], [1050, 740], [1200, 792], [1340, 838], [1480, 880], [1620, 935], [1760, 990]].map(m), [[1900, 916], [2400, 944]]), 14);
  var near = spline([[200, 1040], [480, 980]].concat([[820, 1010], [900, 985], [1000, 955], [1100, 925], [1250, 878], [1350, 838], [1440, 802], [1500, 790], [1560, 800], [1640, 820], [1760, 846]].map(m), [[1900, 764], [2400, 800]]), 14);
  // the hill, and the tops of its trees, traced from the logo
  var HILL = [[-950, 796], [-200, 806], [0, 810], [300, 812], [420, 815], [502, 822], [568, 834], [641, 847], [704, 856], [763, 867], [833, 879], [899, 888], [966, 897], [1040, 906], [1220, 920], [1400, 934], [1600, 946], [1900, 944], [2400, 962], [6600, 962]];
  var TOPS = [[21, 761], [61.5, 678], [128, 646], [198, 627], [250, 690], [296, 592], [331, 673], [375, 677], [424, 738], [464, 715], [519.5, 766], [546, 753], [583, 793], [609, 792], [650, 824.5], [709, 847]];
  var hill = spline(HILL, 12), hillY = crest(hill);

  var l = layer(0.5, 0.5);
  l.items.push({ d: "M-1200-900h8400v3400h-8400z", fill: fall([[-900, "#1c3345"], [-200, "#1c3345"], [110, "#30495d"], [340, "#4f6a7c"], [490, "#7890a0"], [600, "#a3b6bf"], [680, "#bcc9cd"], [800, "#c3ced1"], [1800, "#c3ced1"]]), box: [-1200, -900, 7200, 2500] });
  order.push({ sky: true, fx: 0.5, fy: 0.5, stops: l.items[0].fill.raw });
  land(layer(0.6, 0.6), far, 1700, fall([[490, "#7691a0"], [840, "#9db1bb"]]), "far");
  mist(layer(0.66, 0.66), 850, 585, 950, 115, "196,210,216", 0.5, 46, 0);
  land(layer(0.72, 0.72), mid, 2000, fall([[400, "#4c6678"], [720, "#5b7687"], [1040, "#8ba2ad"]]), "mid");
  mist(layer(0.8, 0.8), 1250, 740, 750, 100, "196,210,216", 0.35, 58, 2);
  land(layer(0.86, 0.86), near, 2300, fall([[690, "#1c3143"], [1120, "#2f4759"]]), "near");

  var G = layer(1, 1), r0 = rng(11);
  // its flank stays dark a good way down: the second thing the page says is written on it
  var hillBand = land(G, hill, 3000, fall([[790, NIGHT], [990, NIGHT], [1120, "#071322"], [1240, "#0e1e2e"], [1330, "#1a3043"], [1400, "#274052"]]), "hill");
  var logoTrees = TOPS.map(function (t) { var y = hillY(t[0]) + 3; return [t[0], y, y - t[1]]; });
  var logoWood = { items: [] };
  wood(logoWood, logoTrees, NIGHT, r0);
  // under the level where two neighbours' boughs meet the wood is solid: no slivers of sky between them
  logoWood.items.push({
    d: logoTrees.map(function (t, i) {
      var u = logoTrees[i + 1];
      if (!u) return "";
      var ym = ((u[0] - t[0]) / 0.3 + t[1] - t[2] + u[1] - u[2]) / 2 + 6;
      return ym < Math.min(t[1], u[1]) ? "M" + t[0] + " " + ym.toFixed(1) + "H" + u[0] + "V" + (u[1] + 4).toFixed(1) + "L" + t[0] + " " + (t[1] + 4).toFixed(1) + "Z" : "";
    }).join(""),
    fill: NIGHT, box: [0, 680, 720, 870]
  });
  G.items = G.items.concat(logoWood.items);
  clothe(hillBand, logoWood.items);
  // the wood goes on past the edge of the logo
  clothe(hillBand, wood(G, [[-70, 150], [-150, 200], [-235, 120], [-300, 170], [-390, 110], [-460, 160], [-560, 130], [-650, 180], [-740, 120], [-830, 160]].map(function (t) { return [t[0], hillY(t[0]) + 3, t[1]]; }), NIGHT, r0));
  clothe(hillBand, wood(G, stand(hillY, [[800, 2300]], 12, 14, 40, 190), NIGHT, r0));

  /* ---------- the wooded slope under it ---------- */
  function slope(base, tilt, amp, ph) {
    return function (x) {
      return base + amp * Math.sin(x / 230 + ph) + amp * 0.46 * Math.sin(x / 89 + ph * 2.1) + amp * 0.2 * Math.sin(x / 37 + ph * 3.3) + (Math.min(x, 2400) - 800) * tilt;
    };
  }
  var y2 = slope(1352, -0.01, 21, 0.5);
  mist(G, 850, 1290, 950, 90, "140,164,177", 0.3, 52, 4);
  // the last shoulder of the slope: under its trees it thins into the air of the valley
  var AIR = [[1310, "#07131f"], [1430, "#0e1e2d"], [1540, "#1c3143"], [1620, "#2f485b"], [1690, "#4a6577"], [1760, "#6f8997"], [1820, "#94a9b3"], [1870, "#b0bfc6"], [1900, "#bcc8cc"], [3000, "#bcc8cc"]];
  clothe(land(G, sample(y2, -950, 6600, 16), 3000, fall(AIR), "slope"), wood(G, stand(y2, [[-400, 2300]], 9, 30, 130, 44), "#07131f", rng(10)));

  /* ---------- the valley ---------- */
  var YH = 1900, YB = 2330; // the horizon, and the depth the river's course is drawn at
  var FLOOR = [[1900, "#93a8b3"], [1960, "#7e96a3"], [2085, "#56707f"], [2200, "#3a5364"], [2338, "#263c4d"], [2700, "#1a2e3e"]];
  var WATER = [[1900, "#cfd9dc"], [2085, "#b7c5cb"], [2338, "#8da4af"], [2420, "#5c7788"], [2500, "#3d5769"], [2700, "#2a4254"]];
  var water = fall(WATER);

  // the floor of the valley
  var V = layer(1, 1);
  order.push({ floor: true, fx: 1, fy: 1, stops: FLOOR, top: 1900 });
  V.items.push({ d: "M-950 1900H6600V2700H-950Z", fill: fall(FLOOR), box: [-950, 1900, 6600, 2700] });

  // far ridges on both sides of the valley the river comes down
  function yA(x) {
    var y = 1836 + 24 * Math.sin(x / 310 + 0.6) + 11 * Math.sin(x / 113 + 2.1) + 4 * Math.sin(x / 47 + 1);
    y -= 46 * gauss(x, -260, 360);
    y += 58 * gauss(x, 330, 130);
    y += (1916 - y) * sstep(3900, 4400, x);
    return Math.min(y, 1915);
  }
  function yB(x) {
    var y = 1876 + 20 * Math.sin(x / 240 + 2) + 9 * Math.sin(x / 83 + 0.4) + 3 * Math.sin(x / 31);
    y += 120 * Math.exp(-Math.pow((x - 380) / 230, 4));
    y += (1962 - y) * sstep(3800, 4270, x);
    return Math.min(y, 1960);
  }
  function yC(x) {
    var y = 1986 + 22 * Math.sin(x / 205 + 1.2) + 8 * Math.sin(x / 71) + 3 * Math.sin(x / 29);
    y += (2086 - y) * (1 - sstep(820, 1250, x));
    y += (2086 - y) * sstep(3950, 4387, x);
    return Math.min(y, 2085);
  }
  land(layer(0.62, 1), sample(yA, -800, 4700, 14), 1915, fall([[1780, "#7c95a2"], [1915, "#8fa5b0"]]), "ridgeA", true);
  land(layer(0.74, 1), sample(yB, -850, 5100, 12), 1960, fall([[1840, "#587382"], [1960, "#7e96a3"]]), "ridgeB", true);
  var haze = layer(0.7, 1);
  [700, 2400, 4100].forEach(function (x, i) { mist(haze, x, 1928, 1300, 44, "206,217,221", 0.5, 70, i * 2); });

  /* The river, on the flat of the valley and seen from above the bank: where
     it runs towards us it is wide, where it runs across it is a thin line.
     Its course is given as it looks from the first view of the valley; the
     banks are worked out on the ground and brought back to the picture.
     After its last bend it comes straight down at us, and goes in behind the
     ridge in front. */
  var Z0 = 1000, HALF = 131;
  function depth(y) { return Math.max(0.012, (y - YH) / (YB - YH)); }
  function slide(t) { return Math.min(1, 0.58 + 0.42 * t); } // far water slides past slower than near water
  var course = spline([[400, 1908], [330, 1917], [250, 1931], [300, 1950], [470, 1972], [590, 2002], [520, 2040], [360, 2078], [240, 2126], [290, 2182], [460, 2250], [600, 2330], [680, 2420], [720, 2520], [740, 2640]], 5);
  var ground = course.map(function (p) { var t = depth(p[1]); return [800 + (p[0] - 800) / t, Z0 / t, t]; });
  var bankA = [], bankB = [];
  ground.forEach(function (g, i) {
    var a = ground[Math.max(0, i - 1)], b = ground[Math.min(ground.length - 1, i + 1)];
    var dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz) || 1;
    var w = HALF * Math.max(1, Math.pow(0.35 / g[2], 0.8)); // or the far reaches would be too thin to see
    [[1, bankA], [-1, bankB]].forEach(function (s) {
      var X = g[0] - (dz / len) * w * s[0], Z = Math.max(Z0 * 0.6, g[1] + (dx / len) * w * s[0]), t = Z0 / Z;
      s[1].push([800 + (X - 800) * t, YH + (YB - YH) * t, slide(t)]);
    });
  });
  var river = layer(1, 1);
  // the river as a shape, seen from x (its far reaches slide less than the near ones)
  function riverPath(ctx, x) {
    var dx = x - 800, i, p;
    ctx.beginPath();
    for (i = 0; i < bankA.length; i++) { p = bankA[i]; ctx.lineTo(p[0] + dx * (1 - p[2]), p[1]); }
    for (i = bankB.length - 1; i >= 0; i--) { p = bankB[i]; ctx.lineTo(p[0] + dx * (1 - p[2]), p[1]); }
    ctx.closePath();
  }
  order.push({ river: true, fx: 1, fy: 1, stops: WATER, top: 1896, solid: 2560, path: riverPath });
  river.items.push({
    box: [-950, 1900, 2800, 2700],
    draw: function (ctx, st) {
      riverPath(ctx, st.x);
      ctx.fillStyle = style(ctx, water);
      ctx.fill();
    }
  });
  // where the near water is wide enough to hold light, and rain rings
  var reaches = [];
  bankA.forEach(function (p, i) {
    var q = bankB[i], y = (p[1] + q[1]) / 2, w = Math.abs(q[0] - p[0]);
    if (y > 2270 && y < 2480 && w > 80) reaches.push([Math.min(p[0], q[0]), y, w]);
  });
  var rq = rng(77), glints = [];
  reaches.forEach(function (r, i) {
    if (i % 2) return;
    var len = Math.min(r[2] * 0.5, 40 + rq() * 140);
    glints.push([r[0] + 24 + rq() * (r[2] - 48 - len), r[1] + rq() * 6, len, rq() * 6.3, rq() < 0.35 ? 1 : 0]);
  });
  river.items.push({
    box: [-950, 2260, 2800, 2500],
    draw: function (ctx, st) {
      for (var pass = 0; pass < 2; pass++) {
        ctx.beginPath();
        for (var i = 0; i < glints.length; i++) {
          var g = glints[i];
          if (g[4] !== pass) continue;
          var x = g[0] + 5 * Math.sin(st.t * 0.6 + g[3]);
          ctx.moveTo(x, g[1]);
          ctx.lineTo(x + g[2], g[1]);
        }
        ctx.lineCap = "round";
        ctx.lineWidth = pass ? 1.6 : 2.4;
        ctx.strokeStyle = pass ? "rgba(232,239,241,.3)" : "rgba(106,133,149,.62)";
        ctx.stroke();
      }
    }
  });

  // the hill behind the river, wooded
  var C = layer(0.87, 1);
  var hillC = land(C, sample(yC, -900, 5650, 12), 2085, fall([[1950, "#1b3142"], [2085, "#56707f"]]), "hillC", true);
  clothe(hillC, wood(C, stand(yC, [[900, 4400]], 31, 18, 62, 24, function (x) { return 2085 - yC(x) > 16; }), "#1b3142", rng(32)));

  // a lane along the far side, with a few houses
  var M = layer(0.9, 1);
  function yM(x) {
    var y = 2233 + 5 * Math.sin(x / 140) + 3 * Math.sin(x / 53 + 1);
    y += (2272 - y) * (1 - sstep(900, 1180, x));
    y += (2272 - y) * sstep(3960, 4200, x);
    return Math.min(y, 2271);
  }
  var lane = land(M, sample(yM, 880, 4220, 12), 2271, fall([[2222, "#12273a"], [2271, "#31495a"]]), "lane", true);
  clothe(lane, wood(M, stand(yM, [[1010, 1220], [1300, 1680], [1840, 2460]], 41, 26, 72, 52), "#122637", rng(42)));
  lane.houses = [];
  var COT = "M0 0v-66l96-56 96 56V0zM-14-60 96-130 206-60v10L96-116-14-50z";
  [[1236, 0.52], [1700, 0.6, 1], [1776, 0.46], [2490, 0.58]].forEach(function (h) {
    var parts = [{ d: COT, fill: "#102334" }];
    if (h[2]) parts.push({ d: "M30-48h16v20H30z", fill: "#f0a348", key: "far" }); // this one tries its light now and then
    lane.houses.push({ x: h[0], y: yM(h[0] + 50 * h[1]) + 3, k: h[1], d: COT, lit: "M30-48h16v20H30zM150-46h14v18h-14z" });
    M.items.push({ sprite: { x: h[0], y: yM(h[0] + 50 * h[1]) + 3, k: h[1], parts: parts }, box: [h[0] - 20, 2140, h[0] + 130, 2260] });
  });
  [600, 2300].forEach(function (x, i) { mist(M, x, 2160, 900, 56, "150,172,184", 0.2, 80, i * 1.7 + 1); });

  /* ---------- the dark ridge in front ----------
     The river goes in behind it, and from its crest down there is only the
     night, where the page shows what we make. */
  function yK(x) {
    return 2482 + 20 * Math.sin(x / 260 + 0.5) + 9 * Math.sin(x / 90 + 1) + 4 * Math.sin(x / 37) - 150 * gauss(x, 1350, 380) - 60 * gauss(x, 1180, 140) - 36 * gauss(x, 100, 240);
  }
  var R = layer(1, 1), rk = rng(61), firs = [];
  for (var fx = -1000; fx < 4100; fx += 14 + rk() * 26) firs.push([fx, yK(fx) + 4, 34 + rk() * rk() * 130]);
  // and its dark goes all the way down, over the far layers that would otherwise come round again
  clothe(land(R, sample(yK, -1100, 4200, 10), 100000, NIGHT, "ridge"), wood(R, firs, NIGHT, rng(62)));

  /* ---------- paint ---------- */
  function style(ctx, f) {
    if (typeof f === "string") return f;
    if (!f.g) {
      f.g = f.r ? ctx.createRadialGradient(f.r[0], f.r[1], 0, f.r[0], f.r[1], f.r[2]) : ctx.createLinearGradient(0, f.y0, 0, f.y1);
      for (var i = 0; i < f.stops.length; i++) f.g.addColorStop(f.stops[i][0], f.stops[i][1]);
    }
    return f.g;
  }
  function shape(ctx, it, a) {
    if (!it.p) it.p = new Path2D(it.d);
    ctx.globalAlpha = a;
    if (it.fill) { ctx.fillStyle = style(ctx, it.fill); ctx.fill(it.p); }
    if (it.stroke) { ctx.strokeStyle = it.stroke; ctx.lineWidth = it.lw || 1; ctx.stroke(it.p); }
    ctx.globalAlpha = 1;
  }
  function sprite(ctx, b, st) {
    var k = b.k || 1;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.scale(k, k);
    for (var i = 0; i < b.parts.length; i++) {
      var p = b.parts[i], a = (p.a == null ? 1 : p.a) * (p.key ? st[p.key] : 1);
      if (a >= 0.004) shape(ctx, p, a);
    }
    ctx.restore();
  }
  var puffs = {};
  function fog(ctx, q, t) {
    var g = puffs[q[4]];
    if (!g) {
      g = puffs[q[4]] = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      // thins out like a cosine, so that neither its heart nor its edge shows as a line
      for (var i = 0; i <= 8; i++) g.addColorStop(i / 8, "rgba(" + q[4] + "," + (0.5 + 0.5 * Math.cos((Math.PI * i) / 8)).toFixed(3) + ")");
    }
    ctx.save();
    ctx.translate(q[0] + 90 * Math.sin((t * 6.2832) / (q[6] * 2) + q[7]), q[1]);
    ctx.scale(q[2], q[3]);
    ctx.globalAlpha = q[5];
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  /* cam: {x, y, s, ax, ay}: the world point x, y sits at the screen point ax, ay,
     s pixels to the unit. st: {t, far, clip, still} */
  function draw(ctx, cam, vw, vh, dpr, st) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = NIGHT;
    ctx.fillRect(0, 0, vw, vh);
    var c = st.clip;
    if (c) { // the logo's arch: a circle cut by a chord
      var a = Math.asin(Math.min(1, c.d / c.R));
      ctx.save();
      ctx.beginPath();
      ctx.arc(c.cx, c.cy, c.R, Math.PI - a, a + 6.2832);
      ctx.closePath();
      ctx.clip();
    }
    for (var i = 0; i < layers.length; i++) {
      var l = layers[i], cx = 800 + (cam.x - 800) * l.fx, cy = 450 + (cam.y - 450) * l.fy;
      st.x0 = cx - cam.ax / cam.s; st.x1 = cx + (vw - cam.ax) / cam.s;
      st.y0 = cy - cam.ay / cam.s; st.y1 = cy + (vh - cam.ay) / cam.s;
      st.x = cx;
      ctx.setTransform(cam.s * dpr, 0, 0, cam.s * dpr, (cam.ax - cx * cam.s) * dpr, (cam.ay - cy * cam.s) * dpr);
      for (var k = 0; k < l.items.length; k++) {
        var it = l.items[k], b = it.box;
        if (b[2] < st.x0 || b[0] > st.x1 || b[3] < st.y0 || b[1] > st.y1) continue;
        if (it.d) shape(ctx, it, it.a == null ? 1 : it.a);
        else if (it.draw) it.draw(ctx, st);
        else if (it.sprite) sprite(ctx, it.sprite, st);
        else if (it.mist) fog(ctx, it.mist, st.still ? 0 : st.t);
      }
    }
    if (c) ctx.restore();
  }

  LR.rng = rng;
  LR.scene = {
    draw: draw,
    order: order,
    ARCH: { cx: 800, cy: 758, r: 800, cut: 142 / 800 }, // the logo's arch in world units; the chord sits this far under the centre
    CREST: 2462, // the ridge in front, where it dips over the river: under it is the dark
    SKY: 1770, // the first view of the valley wants to show this much air over the ridges
    NIGHT: NIGHT,
    // the hill and its trees as paths, for redrawing the logo files from the same shapes
    logo: function () {
      return { hill: area(hill.filter(function (p) { return p[0] > -60 && p[0] < 1700; }), 1000), trees: logoWood.items.map(function (it) { return it.d; }).join("") };
    }
  };
})();
