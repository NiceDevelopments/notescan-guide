// NoteScan-Startseite: Notenzeile läuft beim Scrollen am Spielkopf vorbei; „Mit Ton anhören“ spielt sie ab.
(function () {
  var stage = document.querySelector(".stage");
  if (!stage) return;
  var order = JSON.parse(stage.dataset.order), beats = JSON.parse(stage.dataset.beats), times = JSON.parse(stage.dataset.times);
  var rail = stage.querySelector(".rail"), svg = rail.querySelector("svg"), track = stage.querySelector(".track");
  var measures = svg.querySelectorAll("g.measure");
  var boxes = [], lastI = -1, audio = null, audioMode = false;
  var btn = stage.querySelector(".listen");

  function measure() {
    var r0 = rail.getBoundingClientRect();
    boxes = [].map.call(measures, function (m) {
      var r = m.getBoundingClientRect(), first = m.querySelector("g.note, g.rest");
      var fx = first ? first.getBoundingClientRect().left - 8 : r.left;
      return { x1: Math.max(r.left, fx) - r0.left, x2: r.right - r0.left };
    });
  }

  function show(pos) {
    var n = order.length;
    pos = Math.max(0, Math.min(n - 0.001, pos));
    var i = Math.floor(pos), f = pos - i, b = boxes[order[i] - 1];
    if (!b) return;
    var x = b.x1 + f * (b.x2 - b.x1);
    rail.style.transform = "translateX(" + (track.clientWidth / 2 - x) + "px)";
    if (i !== lastI) {
      for (var m = 0; m < measures.length; m++) measures[m].classList.toggle("on", m === order[i] - 1);
      lastI = i;
    }
    var row = beats[order[i] - 1], acc = 0, k = 0, total = 0;
    for (var q = 0; q < row.length; q++) total += row[q];
    for (q = 0; q < row.length; q++) { if (f * total >= acc - 0.01) k = q; acc += row[q]; }
    var old = svg.querySelector(".now"); if (old) old.classList.remove("now");
    var ev = measures[order[i] - 1].querySelectorAll("g.note, g.rest"); if (ev[k]) ev[k].classList.add("now");
  }

  // Handy/Touch: keine festgehaltene Szene mehr – man scrollt frei drüber, die Noten laufen dabei nur mit (Gideon 29.11.).
  var free = matchMedia("(max-width: 760px), (hover: none) and (pointer: coarse)");
  var still = matchMedia("(prefers-reduced-motion: reduce)");

  function onScroll() {
    if (audioMode) return;
    var r = stage.getBoundingClientRect(), p;
    if (free.matches) {
      if (still.matches) { show(0); return; }
      // 0 = Szene taucht unten auf, 1 = Szene ist oben verschwunden
      p = (innerHeight - r.top) / (innerHeight + r.height);
    } else {
      var h = stage.offsetHeight - innerHeight;
      if (h <= 0) return;
      p = -r.top / h;
    }
    show(Math.min(1, Math.max(0, p)) * order.length);
  }

  function tick() {
    if (!audioMode) return;
    var t = audio.currentTime, i = 0;
    for (var k = 0; k < times.length; k++) if (t >= times[k]) i = k;
    var len = (times[i + 1] || times[i] + (times[1] - times[0])) - times[i];
    show(i + Math.min(.999, (t - times[i]) / len));
    requestAnimationFrame(tick);
  }

  function stopAudio() { audioMode = false; btn.setAttribute("aria-pressed", "false"); onScroll(); }
  btn.addEventListener("click", function () {
    if (!audio) { audio = new Audio(stage.dataset.src); audio.addEventListener("ended", stopAudio); }
    if (audioMode) { audio.pause(); stopAudio(); return; }
    audio.currentTime = 0; audioMode = true; lastI = -1; btn.setAttribute("aria-pressed", "true");
    audio.play().then(function () { requestAnimationFrame(tick); }, stopAudio);
  });

  function init() { rail.style.transform = "none"; measure(); lastI = -1; onScroll(); }
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", init);
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(init);
})();

// Notenlehre-Leiste (Gideon 29.11.): läuft langsam, hält nur an, solange die Maus darüber ist;
// gedrückt halten und ziehen schiebt sie von Hand. Ein Klick nach dem Ziehen öffnet keine Karte.
(function () {
  var mq = document.querySelector(".marquee"), belt = mq && mq.querySelector(".belt");
  if (!belt || !matchMedia("(hover: hover) and (pointer: fine)").matches) return; // Touch: wischen wie bisher
  var still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var dur = parseFloat(belt.style.animationDuration) || 400;
  var x = 0, half = 0, hover = false, kb = false, drag = null, moved = false, last = 0;
  mq.classList.add("js-belt");
  function measure() { half = belt.scrollWidth / 2; }
  function apply() { if (half) x = ((x % half) + half) % half; belt.style.transform = "translateX(" + (-x) + "px)"; }
  function frame(t) {
    var dt = last ? Math.min(0.1, (t - last) / 1000) : 0; last = t;
    if (!still && !hover && !kb && !drag && half) { x += (half / dur) * dt; apply(); }
    requestAnimationFrame(frame);
  }
  mq.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse") hover = true; });
  mq.addEventListener("pointerleave", function () { hover = false; });
  mq.addEventListener("pointerdown", function (e) {
    if (e.button !== 0) return;
    drag = { sx: e.clientX, x0: x }; moved = false;
  });
  addEventListener("pointermove", function (e) {
    if (!drag) return;
    var dx = e.clientX - drag.sx;
    if (!moved && Math.abs(dx) > 5) { moved = true; mq.classList.add("dragging"); }
    if (moved) { x = drag.x0 - dx; apply(); }
  });
  addEventListener("pointerup", function () { drag = null; mq.classList.remove("dragging"); });
  mq.addEventListener("click", function (e) { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
  mq.addEventListener("dragstart", function (e) { e.preventDefault(); });
  // Tastatur: fokussierte Karte ins Bild holen und stehen lassen
  mq.addEventListener("focusin", function (e) {
    var a = e.target.closest("a"); if (!a || !a.matches(":focus-visible")) return;
    kb = true; var li = a.parentNode;
    x = li.offsetLeft - mq.clientWidth / 2 + li.offsetWidth / 2; apply();
  });
  mq.addEventListener("focusout", function () { kb = false; });
  addEventListener("resize", measure);
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(function () { measure(); apply(); requestAnimationFrame(frame); });
})();

// Lieder mit Akkorden: zwei Hörproben, immer nur eine gleichzeitig
(function () {
  var b = [].slice.call(document.querySelectorAll(".song-btns button")), cur = null;
  function stop() { if (cur) { cur.a.pause(); cur.el.setAttribute("aria-pressed", "false"); cur = null; } }
  b.forEach(function (el) {
    var a = null;
    el.addEventListener("click", function () {
      var same = cur && cur.el === el; stop(); if (same) return;
      if (!a) { a = new Audio(el.dataset.src); a.addEventListener("ended", stop); }
      a.currentTime = 0; cur = { a: a, el: el }; el.setAttribute("aria-pressed", "true"); var me = cur; a.play().catch(function () { if (cur === me) stop(); });
    });
  });
})();
