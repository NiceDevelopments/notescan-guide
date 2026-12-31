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
    var band = el("rect", { "class": "band", rx: 10, ry: 10, x: 0, y: 0, width: 0, height: 0 }, over);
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
      return { x1: Math.max(mr.left - geo.ox, fx), mx1: mr.left - geo.ox, x2: mr.right - geo.ox, top: r.top - geo.oy, bottom: r.bottom - geo.oy };
    }

    function layout() {
      var sv = visibleSvg();
      var sr = score.getBoundingClientRect();
      geo = { measures: sv.querySelectorAll("g.measure"), ox: sr.left - score.scrollLeft, oy: sr.top };
      // Erst einklappen: sonst misst scrollHeight die Überlagerung selbst mit und sie wird nie wieder kleiner
      over.style.display = "none";
      // 2 px Luft: Schon ein aufgerundeter Pixel würde einen Scrollbalken auslösen (abgeschnitten wird nichts, overflow ist sichtbar)
      var sw = score.scrollWidth > score.clientWidth ? score.scrollWidth : Math.floor(sr.width);
      var sh = Math.max(0, Math.floor(score.getBoundingClientRect().height) - 2);
      over.style.display = "";
      over.setAttribute("width", sw);
      over.setAttribute("height", sh);
      over.setAttribute("viewBox", "0 0 " + sw + " " + sh);
      while (arcLayer.firstChild) arcLayer.removeChild(arcLayer.firstChild);
      arcs = {};
      jumps.forEach(function (j) {
        var key = j[1] + "-" + j[2];
        if (arcs[key]) return;
        var a = measureBox(j[1]), b = measureBox(j[2]);
        if (!a || !b) return;
        var x1 = a.x2 - 4, y1 = a.top - 4, x2 = b.x1 + 8, y2 = b.top - 3;
        var lift = Math.max(26, Math.min(48, Math.abs(x2 - x1) * 0.18));
        var top = Math.min(y1, y2) - lift;
        var d = "M" + x1 + "," + y1 + " C" + x1 + "," + top + " " + x2 + "," + top + " " + x2 + "," + y2;
        var p = el("path", { d: d, "class": "arc arc-" + j[3] }, arcLayer);
        // Pfeilspitze: eigener Winkel am Bogenende, zeigt senkrecht nach unten auf die Zielnote
        var h = el("path", { d: "M" + (x2 - 6) + "," + (y2 - 8) + " L" + x2 + "," + y2 + " L" + (x2 + 6) + "," + (y2 - 8), "class": "arc arc-head" }, arcLayer);
        var t = el("text", { x: (x1 + x2) / 2, y: top + lift * 0.25 - 4, "class": "arc-label", "text-anchor": "middle" }, arcLayer);
        t.textContent = j[4];
        arcs[key] = { path: p, head: h, label: t, len: p.getTotalLength() };
      });
    }

    function placeHead(i) {
      head.classList.remove("on");
      if (i < 0) { band.classList.remove("on"); return; }
      var b = measureBox(order[i]);
      if (!b) return;
      band.setAttribute("x", b.mx1 + 2); band.setAttribute("width", Math.max(0, b.x2 - b.mx1 - 4));
      band.setAttribute("y", b.top - 16); band.setAttribute("height", b.bottom - b.top + 32);
      band.classList.add("on");
    }

    // Sprung: Bogen leuchtet auf, Punkt fliegt ihn entlang
    var flight = null;
    function fly(j) {
      var a = arcs[j[1] + "-" + j[2]];
      if (!a) return;
      [a.path, a.head, a.label].forEach(function (e) { e.classList.add("live"); });
      clearTimeout(a.off);
      a.off = setTimeout(function () { [a.path, a.head, a.label].forEach(function (e) { e.classList.remove("live"); }); }, 1900);
      if (reduce) return;
      flight = { a: a, start: performance.now() };
    }
    function stepFlight(now) {
      if (!flight) return false;
      var k = Math.min(1, (now - flight.start) / 560);
      var e = 1 - Math.pow(1 - k, 3);
      var pt = flight.a.path.getPointAtLength(e * flight.a.len);
      headDot.setAttribute("cx", pt.x); headDot.setAttribute("cy", pt.y);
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

    // Ereignisse eines Takts in Spielfolge: nur obere Notenzeile, Akkord = ein Ereignis, ohne Vorschläge
    function events(m) {
      var st = m.querySelector("g.staff") || m;
      var all = st.querySelectorAll("g.chord, g.note, g.rest"), out = [];
      for (var k = 0; k < all.length; k++) {
        var a = all[k];
        if (a.hasAttribute("data-grace")) continue;
        if (a.classList.contains("note") && a.parentNode.closest("g.chord")) continue;
        out.push(a);
      }
      return out;
    }

    function markNote(i, t) {
      var n = -1;
      if (i >= 0) {
        var row = onsets[i] || [];  // Einsätze je Durchgang (Fermate/Ritardando verschieben sie)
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
        var ev = events(m);
        if (!ev[n]) continue;
        var hit = ev[n].classList.contains("chord") ? ev[n].querySelectorAll("g.note") : [ev[n]];
        for (var h = 0; h < hit.length; h++) hit[h].classList.add("now");
      }
    }

    function tick(now) {
      var t = audio.currentTime, i = -1;
      for (var k = 0; k < times.length; k++) if (t >= times[k]) i = k;
      mark(i);
      markNote(i, t);
      placeHead(i);
      stepFlight(now || performance.now());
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
      placeHead(-1);
      for (var k in arcs) [arcs[k].path, arcs[k].head, arcs[k].label].forEach(function (e) { e.classList.remove("live"); });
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
    var again = function () { clearTimeout(rt); rt = setTimeout(layout, 120); };
    // Auch wenn der Kasten erst nach dem Laden seine endgültige Größe bekommt
    if (window.ResizeObserver) new ResizeObserver(again).observe(score); else window.addEventListener("resize", again);
  }

  var figs = document.querySelectorAll("figure.ex");
  for (var i = 0; i < figs.length; i++) setup(figs[i]);

  // Hörvergleich: Karte antippen spielt den Ton, „Alle nacheinander“ geht der Reihe nach durch
  var hear = document.querySelector(".hear");
  if (hear) {
    var cards = [].slice.call(hear.querySelectorAll(".hear-card")), au = null, run = 0;
    var clear = function () { cards.forEach(function (c) { c.classList.remove("on"); }); };
    var tone = function (i, chain, id) {
      if (current) current();  // laufendes Notenbeispiel anhalten
      if (au) au.pause();
      clear();
      au = new Audio(cards[i].getAttribute("data-src"));
      cards[i].classList.add("on");
      if (chain && i + 1 < cards.length) setTimeout(function () { if (id === run) tone(i + 1, true, id); }, 2100);  // Nachhall nicht abwarten
      else au.onended = function () { if (id === run) clear(); };
      au.play().catch(function () { if (id === run) clear(); });
    };
    cards.forEach(function (c, i) { c.addEventListener("click", function () { tone(i, false, ++run); }); });
    var all = hear.querySelector(".hear-all");
    all.hidden = false;
    all.firstChild.addEventListener("click", function () { tone(0, true, ++run); });
    // Läuft ein Notenbeispiel an, verstummt der Hörvergleich
    document.addEventListener("click", function (e) { if (e.target.closest("figure.ex .play") && au) { run++; au.pause(); clear(); } });
  }

  // Teilen: Web Share (Handy), sonst Link kopieren; ohne beides bleibt der Knopf verborgen
  var sb = document.querySelector(".share-btn");
  if (sb) {
    var msg = sb.parentNode.querySelector(".share-msg");
    sb.parentNode.hidden = false;
    sb.addEventListener("click", function () {
      var data = { title: sb.getAttribute("data-title"), url: sb.getAttribute("data-url") };
      if (navigator.share) { navigator.share(data).catch(function () {}); return; }
      function ok() { msg.textContent = sb.getAttribute("data-done"); setTimeout(function () { msg.textContent = ""; }, 3000); }
      function fallback() {  // Zwischenablage gesperrt: alter Weg, sonst Link zum Selbstkopieren zeigen
        var ta = document.createElement("textarea"); ta.value = data.url; ta.setAttribute("readonly", "");
        ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select();
        var done = false; try { done = document.execCommand("copy"); } catch (e) {}
        document.body.removeChild(ta);
        if (done) { ok(); return; }
        msg.textContent = ""; var inp = document.createElement("input"); inp.value = data.url; inp.readOnly = true;
        inp.className = "share-url"; msg.appendChild(inp); inp.focus(); inp.select();
      }
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(data.url).then(ok, fallback); else fallback();
    });
  }

  // Spickzettel drucken (Knopf erst sichtbar, wenn das Skript läuft)
  var pb = document.querySelector(".print-btn");
  if (pb && window.print) {
    pb.parentNode.hidden = false;
    pb.addEventListener("click", function () { document.body.classList.add("print-cheat"); window.print(); });
    window.addEventListener("afterprint", function () { document.body.classList.remove("print-cheat"); });
  }
})();
