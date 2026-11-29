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
