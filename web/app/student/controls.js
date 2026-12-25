/* Turning an object into an answer. The plain steps are the real control (a radio group);
   dragging the object only moves the same value. */
(function () {
  'use strict';
  var TR = window.TR;
  TR.still = function () { return matchMedia('(prefers-reduced-motion: reduce)').matches; };
  TR.tick = function (ms) { if (navigator.vibrate && !TR.still()) try { navigator.vibrate(ms || 8); } catch (e) { /* not here */ } };

  function restart(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }

  /** o: {svg, steps, ribbon, object, options:[{short, full}], mode:'one'|'two', value, empty, onchange}
      'two' is a pair of taps, "fine up to here" then "okay up to here"; value is then [fine, okay]. */
  TR.objectControl = function (o) {
    var ob = TR.O[o.object], n = o.options.length, two = o.mode === 'two', fine = null, okay = null, v = -1;
    if (two && o.value) { fine = o.value[0]; okay = v = o.value[1]; } else if (!two && o.value !== undefined && o.value !== null) v = o.value;
    o.steps.setAttribute('role', two ? 'group' : 'radiogroup');
    var btns = o.options.map(function (p, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = p.short; b.setAttribute('aria-label', p.full);
      if (!two) b.setAttribute('role', 'radio');
      b.addEventListener('click', function () { choose(i, true); });
      b.addEventListener('keydown', function (e) {
        var d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (d && !two) { e.preventDefault(); choose((Math.max(v, 0) + d + n) % n, true); btns[v].focus(); }
      });
      o.steps.appendChild(b);
      return b;
    });
    function say(t) {
      if (o.ribbon.textContent === t) return;
      o.ribbon.textContent = t;
      o.ribbon.classList.toggle('long', t.length > 15); o.ribbon.classList.toggle('longer', t.length > 23);
      restart(o.ribbon, 'hit');
    }
    function choose(i, tapped) {
      if (two) {
        if (!tapped) return;
        if (fine === null || okay !== null || i < fine) { fine = i; okay = i === n - 1 ? i : null; }   // first tap, or starting again
        else okay = i;
      } else if (i === v) return;
      v = i; TR.tick(); paint(); o.onchange(two ? (okay === null ? null : [fine, okay]) : v, fine);
    }
    function paint() {
      if (two) {
        var c = o.options.map(function (_, i) { return fine === null ? '' : i <= fine ? 'fine' : okay === null ? '' : i <= okay ? 'okay' : 'no'; });
        btns.forEach(function (b, i) { b.className = c[i]; b.setAttribute('aria-label', o.options[i].full + (c[i] ? ', ' + { fine: 'fine', okay: 'okay', no: 'not okay' }[c[i]] : '')); });
        ob.set(o.svg, v, c); say(fine === null ? o.empty : okay === null ? 'Fine: ' + o.options[fine].short : okay === n - 1 ? 'No limit' : 'Limit: ' + o.options[okay].short);
        return;
      }
      btns.forEach(function (b, i) { b.setAttribute('aria-checked', i === v); b.tabIndex = i === Math.max(v, 0) ? 0 : -1; });
      ob.set(o.svg, v); say(v < 0 ? o.empty : o.options[v].full);
    }
    var down = false;
    function move(e) {
      var p = new DOMPoint(e.clientX, e.clientY).matrixTransform(o.svg.getScreenCTM().inverse()), i = ob.at(p.x, p.y);
      choose(Math.min(i, n - 1), two);
    }
    o.svg.addEventListener('pointerdown', function (e) { down = true; o.svg.setPointerCapture(e.pointerId); if (!two) move(e); });
    o.svg.addEventListener('pointermove', function (e) { if (down && !two) move(e); });
    o.svg.addEventListener('pointerup', function (e) { if (down && two) move(e); down = false; });
    o.svg.addEventListener('pointercancel', function () { down = false; });       // the page is scrolling instead
    paint();
    return { choose: choose };
  };

  /** This or that: drag the match towards a side; the four stops below are the same choice. */
  TR.matchControl = function (o) {
    var pos = [12, 36, 64, 88], start = null, v = null, dragged = false;
    function set(i, done) {
      if (v !== i) TR.tick();
      v = i; o.track.style.setProperty('--x', (i === null ? 50 : pos[i]) + '%');
      o.sides[0].classList.toggle('won', i !== null && i < 2); o.sides[1].classList.toggle('won', i !== null && i > 1);
      o.sides[0].classList.toggle('lost', i > 1); o.sides[1].classList.toggle('lost', i !== null && i < 2);
      o.stops.forEach(function (b, k) { b.setAttribute('aria-checked', k === i); b.tabIndex = k === (i === null ? 0 : i) ? 0 : -1; });
      if (done && i !== null) o.onpick(i);
    }
    o.stops.forEach(function (b, i) { b.addEventListener('click', function () { set(i, true); });
      b.addEventListener('keydown', function (e) {                       // arrows move, space or enter picks
        var d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (d) { e.preventDefault(); set((i + d + 4) % 4); o.stops[v].focus(); }
      }); });
    o.sides.forEach(function (s, k) { s.addEventListener('click', function () { if (!dragged) set(k ? 2 : 1, true); }); });
    o.area.addEventListener('pointerdown', function (e) { start = e.clientX; dragged = false; });
    o.area.addEventListener('pointermove', function (e) {
      if (start === null || !e.buttons) return;
      var d = (e.clientX - start) / o.area.clientWidth;
      if (Math.abs(d) > .06) { if (!dragged) { dragged = true; o.area.setPointerCapture(e.pointerId); } set(d < -.24 ? 0 : d < 0 ? 1 : d < .24 ? 2 : 3); }
    });
    o.area.addEventListener('pointerup', function () { start = null; if (dragged && v !== null) set(v, true); });
    o.area.addEventListener('pointercancel', function () { start = null; if (dragged) set(null); });   // the page is scrolling instead
    set(o.value === undefined ? null : o.value);
    return { set: set };
  };
})();
