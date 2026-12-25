/* The front page: a wall of labels, one lamp to handle, and the drawings. The page reads fine without it. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var PEOPLE = ['fairylights', 'kettle', 'powerstrip', 'desklamp', 'window', 'blanket', 'bicycle', 'bookshelf'];
  function label(id, extra) {
    var box = TR.art(TR.label(TR.face(id, { no: PEOPLE.indexOf(id) + 1 }), TR.faceInk[id])).firstChild;
    Object.keys(extra || {}).forEach(function (k) { box.style.setProperty(k, extra[k]); });
    return box;
  }

  TR.fill($('wall'), [label('bicycle', { '--l': '54%', '--t': '3%', '--r': '8deg' }), label('fairylights', { '--l': '0%', '--t': '27%', '--r': '-9deg' }),
    label('kettle', { '--l': '27%', '--t': '15%', '--r': '-1deg' })]);
  TR.fill($('shelf'), PEOPLE.map(function (id) { return TR.h('li', {}, label(id)); }));
  Array.prototype.forEach.call(document.querySelectorAll('[data-object]'), function (el) {
    var o = TR.O[el.dataset.object];
    el.innerHTML = TR.label(TR.objectSvg(el.dataset.object));
    if (o.set) o.set(el.querySelector('.obj'), +el.dataset.level);
  });

  // ---------------------------------------------------------------- two people, one lamp
  // The engine's own rule for a pair: a house rule has to be one Asha can keep and Meera can live with.
  // Asha has said an hour earlier would be fine. With no such rule, the room is never made.
  var SHORT = ['10:30', '11:30', '12:30', '1:30', 'Later'], FULL = ['10:30', '11:30', '12:30', '1:30', 'After 1:30'];
  var light = 2, limit = 1;
  function show() {
    var could = Math.max(0, light - 1);
    var r = light <= limit ? ['Works as it is', 'No rule needed. Meera sleeps through it.'] :
      could <= limit ? ['House rule: light off by ' + FULL[limit], 'Asha said an hour earlier is fine, and that’s early enough for Meera.'] :
        ['We’d never put them together', 'No rule suits them both, so Trach finds each of them someone else.'];
    $('res').textContent = r[0]; $('res2').textContent = r[1];
  }
  var box = $('lampbox');
  box.innerHTML = TR.label(TR.objectSvg('lamp', '', '0 0 320 300'));
  TR.objectControl({ svg: box.querySelector('.obj'), steps: $('asha'), ribbon: $('ribbon'), object: 'lamp', value: light, empty: '',
    options: SHORT.map(function (t, i) { return { short: t, big: t, full: FULL[i] }; }), onchange: function (v) { light = v; show(); } });
  var stops = SHORT.map(function (t, i) {
    var b = TR.h('button', { type: 'button', role: 'radio', 'aria-label': FULL[i], onclick: function () { pick(i); }, onkeydown: function (e) {
      var d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (d) { e.preventDefault(); pick((i + d + 5) % 5); stops[limit].focus(); }
    } }, t);
    $('meera').appendChild(b);
    return b;
  });
  function pick(i) {
    limit = i;
    stops.forEach(function (b, k) { b.setAttribute('aria-checked', k === i); b.tabIndex = k === i ? 0 : -1; });
    show();
  }
  pick(limit);
})();
