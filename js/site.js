// Hörbeispiele: Abspielen und den gerade klingenden Takt markieren. Keine Bibliotheken.
(function () {
  var current = null;

  function setup(fig) {
    var btn = fig.querySelector(".play");
    var times = JSON.parse(fig.dataset.times);
    var order = JSON.parse(fig.dataset.order);
    var onsets = JSON.parse(fig.dataset.onsets || "[]");
    var svgs = fig.querySelectorAll(".score svg");
    var chips = fig.querySelectorAll(".order li");
    var audio = null, raf = 0, last = -1, lastNote = "";

    function mark(i) {
      if (i === last) return;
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

    // Die gerade klingende Note (oder Pause) im aktiven Takt hervorheben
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

    function tick() {
      var t = audio.currentTime, i = -1;
      for (var k = 0; k < times.length; k++) if (t >= times[k]) i = k;
      mark(i);
      markNote(i, t);
      raf = requestAnimationFrame(tick);
    }

    function stop() {
      if (audio) { audio.pause(); audio.currentTime = 0; }
      cancelAnimationFrame(raf);
      fig.classList.remove("playing");
      btn.setAttribute("aria-pressed", "false");
      mark(-1);
      markNote(-1, 0);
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
      fig.classList.add("playing");
      btn.setAttribute("aria-pressed", "true");
      audio.play().then(function () { raf = requestAnimationFrame(tick); }, stop);
    });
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
