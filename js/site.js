// Hörbeispiele: Abspielen, Takt + Note markieren, Spielkopf und Sprungbögen („Wegweiser“). Keine Bibliotheken.
(function () {
  var current = null;
  var NS = "http://www.w3.org/2000/svg";
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function el(name, attrs, parent) {
    var e = document.createElementNS(NS, name);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  function setup(fig) {
    var btn = fig.querySelector(".play");
    var score = fig.querySelector(".score");
    var times = JSON.parse(fig.dataset.times);
    var order = JSON.parse(fig.dataset.order);
    var onsets = JSON.parse(fig.dataset.onsets || "[]");
    var jumps = JSON.parse(fig.dataset.jumps || "[]");
    var svgs = fig.querySelectorAll(".score svg.wide, .score svg.narrow");
    var chips = fig.querySelectorAll(".order li");
    var audio = null, raf = 0, last = -1, lastNote = "";
    var barLen = times.length > 1 ? times[1] - times[0] : 2;

    // ---------- Überlagerung: Bögen und Spielkopf
    var over = el("svg", { "class": "jumps", "aria-hidden": "true" }, null);
    score.appendChild(over);
    var defs = el("defs", {}, over);
    var mk = el("marker", { id: "pfeil-" + fig.id, viewBox: "0 0 10 10", refX: "8", refY: "5", markerWidth: "7", markerHeight: "7", orient: "auto-start-reverse" }, defs);
    el("path", { d: "M0,0 L10,5 L0,10 z", "class": "pfeil" }, mk);
    var arcLayer = el("g", {}, over);
    var head = el("g", { "class": "head" }, over);
    var headLine = el("line", { x1: 0, y1: 0, x2: 0, y2: 0 }, head);
    var headDot = el("circle", { cx: 0, cy: 0, r: 5 }, head);
    var arcs = {};
    var geo = null;

    function visibleSvg() {
      for (var s = 0; s < svgs.length; s++) if (svgs[s].getBoundingClientRect().width > 0) return svgs[s];
      return svgs[0];
    }

    function measureBox(bar) {
      var m = geo.measures[bar - 1];
      if (!m) return null;
      var st = m.querySelector("g.staff") || m;
      var r = st.getBoundingClientRect(), mr = m.getBoundingClientRect();
      var first = m.querySelector("g.note, g.rest");
      var fx = first ? first.getBoundingClientRect().left - geo.ox - 10 : mr.left - geo.ox;
      return { x1: Math.max(mr.left - geo.ox, fx), x2: mr.right - geo.ox, top: r.top - geo.oy, bottom: r.bottom - geo.oy };
    }

    function layout() {
      var sv = visibleSvg();
      var sr = score.getBoundingClientRect();
      geo = { measures: sv.querySelectorAll("g.measure"), ox: sr.left - score.scrollLeft, oy: sr.top };
      over.setAttribute("width", score.scrollWidth);
      over.setAttribute("height", score.scrollHeight);
      over.setAttribute("viewBox", "0 0 " + score.scrollWidth + " " + score.scrollHeight);
      while (arcLayer.firstChild) arcLayer.removeChild(arcLayer.firstChild);
      arcs = {};
      jumps.forEach(function (j) {
        var key = j[1] + "-" + j[2];
        if (arcs[key]) return;
        var a = measureBox(j[1]), b = measureBox(j[2]);
        if (!a || !b) return;
        var x1 = a.x2 - 4, y1 = a.top - 4, x2 = b.x1 + 8, y2 = b.top - 4;
        var lift = Math.max(26, Math.min(48, Math.abs(x2 - x1) * 0.18));
        var top = Math.min(y1, y2) - lift;
        var d = "M" + x1 + "," + y1 + " C" + x1 + "," + top + " " + x2 + "," + top + " " + x2 + "," + y2;
        var p = el("path", { d: d, "class": "arc arc-" + j[3], "marker-end": "url(#pfeil-" + fig.id + ")" }, arcLayer);
        var t = el("text", { x: (x1 + x2) / 2, y: top + lift * 0.25 - 4, "class": "arc-label", "text-anchor": "middle" }, arcLayer);
        t.textContent = j[4];
        arcs[key] = { path: p, label: t, len: p.getTotalLength() };
      });
    }

    function placeHead(i, t) {
      if (i < 0) { head.classList.remove("on"); return; }
      var b = measureBox(order[i]);
      if (!b) return;
      var f = Math.min(1, Math.max(0, (t - times[i]) / barLen));
      var x = b.x1 + 6 + f * (b.x2 - b.x1 - 14);
      headLine.setAttribute("x1", x); headLine.setAttribute("x2", x);
      headLine.setAttribute("y1", b.top - 10); headLine.setAttribute("y2", b.bottom + 10);
      headDot.setAttribute("cx", x); headDot.setAttribute("cy", b.top - 10);
      head.classList.add("on");
    }

    // Sprung: Bogen leuchtet auf, Punkt fliegt ihn entlang
    var flight = null;
    function fly(j) {
      var a = arcs[j[1] + "-" + j[2]];
      if (!a) return;
      a.path.classList.add("live"); a.label.classList.add("live");
      clearTimeout(a.off);
      a.off = setTimeout(function () { a.path.classList.remove("live"); a.label.classList.remove("live"); }, 1900);
      if (reduce) return;
      flight = { a: a, start: performance.now() };
    }
    function stepFlight(now) {
      if (!flight) return false;
      var k = Math.min(1, (now - flight.start) / 560);
      var e = 1 - Math.pow(1 - k, 3);
      var pt = flight.a.path.getPointAtLength(e * flight.a.len);
      headDot.setAttribute("cx", pt.x); headDot.setAttribute("cy", pt.y);
      headLine.setAttribute("y1", -99); headLine.setAttribute("y2", -99);
      head.classList.add("on");
      if (k >= 1) flight = null;
      return true;
    }

    function mark(i) {
      if (i === last) return;
      if (i > 0 && i - last === 1) {
        for (var q = 0; q < jumps.length; q++) if (jumps[q][0] === i) fly(jumps[q]);
      }
      last = i;
      for (var s = 0; s < svgs.length; s++) {
        var ms = svgs[s].querySelectorAll("g.measure");
        for (var m = 0; m < ms.length; m++) ms[m].classList.toggle("on", i >= 0 && m === order[i] - 1);
      }
      for (var c = 0; c < chips.length; c++) {
        chips[c].classList.toggle("on", c === i);
        chips[c].classList.toggle("done", i >= 0 && c < i);
      }
    }

    function markNote(i, t) {
      var n = -1;
      if (i >= 0) {
        var row = onsets[order[i] - 1] || [];
        for (var k = 0; k < row.length; k++) if (t - times[i] >= row[k] - 0.02) n = k;
      }
      var key = i + ":" + n;
      if (key === lastNote) return;
      lastNote = key;
      for (var s = 0; s < svgs.length; s++) {
        var old = svgs[s].querySelectorAll(".now");
        for (var o = 0; o < old.length; o++) old[o].classList.remove("now");
        if (i < 0 || n < 0) continue;
        var m = svgs[s].querySelectorAll("g.measure")[order[i] - 1];
        if (!m) continue;
        var ev = m.querySelectorAll("g.note, g.rest");
        if (ev[n]) ev[n].classList.add("now");
      }
    }

    function tick(now) {
      var t = audio.currentTime, i = -1;
      for (var k = 0; k < times.length; k++) if (t >= times[k]) i = k;
      mark(i);
      markNote(i, t);
      if (!stepFlight(now || performance.now())) placeHead(i, t);
      raf = requestAnimationFrame(tick);
    }

    function stop() {
      if (audio) { audio.pause(); audio.currentTime = 0; }
      cancelAnimationFrame(raf);
      flight = null;
      fig.classList.remove("playing");
      btn.setAttribute("aria-pressed", "false");
      mark(-1);
      last = -1;
      markNote(-1, 0);
      placeHead(-1, 0);
      for (var k in arcs) { arcs[k].path.classList.remove("live"); arcs[k].label.classList.remove("live"); }
      if (current === stop) current = null;
    }

    btn.addEventListener("click", function () {
      if (btn.getAttribute("aria-pressed") === "true") { stop(); return; }
      if (current) current();
      if (!audio) {
        audio = new Audio(fig.dataset.src);
        audio.addEventListener("ended", stop);
      }
      current = stop;
      layout();
      fig.classList.add("playing");
      btn.setAttribute("aria-pressed", "true");
      audio.play().then(function () { raf = requestAnimationFrame(tick); }, stop);
    });

    // Bögen gleich zeigen (Wegweiser auch ohne Abspielen); bei Größenänderung neu zeichnen
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout); else layout();
    var rt = 0;
    window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(layout, 120); });
  }

  var figs = document.querySelectorAll("figure.ex");
  for (var i = 0; i < figs.length; i++) setup(figs[i]);

  // Spickzettel drucken (Knopf erst sichtbar, wenn das Skript läuft)
  var pb = document.querySelector(".print-btn");
  if (pb && window.print) {
    pb.parentNode.hidden = false;
    pb.addEventListener("click", function () { document.body.classList.add("print-cheat"); window.print(); });
    window.addEventListener("afterprint", function () { document.body.classList.remove("print-cheat"); });
  }
})();
