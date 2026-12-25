/* What every student screen is made of: the coloured page, the top bar, big buttons, short messages. */
(function () {
  'use strict';
  var h = TR.h, S = (TR.S = {});
  var $ = function (id) { return document.getElementById(id); };
  var main = $('main'), theme = document.querySelector('meta[name=theme-color]');
  var BACK = '<svg viewBox="0 0 26 26" aria-hidden="true"><path d="M15 4l-9 9 9 9M7 13h16" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var LIGHT = ['parrot', 'jamun', 'chilli'];       // the inks dark enough for white words

  S.main = main;
  S.cap = function (s) { return s.charAt(0).toUpperCase() + s.slice(1); };
  S.names = function (a) { return a.length ? a.join(' and ') : 'no one yet'; };

  var timer;
  S.toast = function (text) {
    var t = $('toast'); t.textContent = text; t.hidden = false;
    clearTimeout(timer); timer = setTimeout(function () { t.hidden = true; }, 4500);
  };
  S.say = function (text) { $('say').textContent = text; };

  S.light = function (ink) { return LIGHT.indexOf(ink) >= 0; };

  /** Replace the page. kind: 'app' fits one phone screen, 'page' scrolls. o.keep leaves focus alone. */
  S.screen = function (ink, kind, kids, o) {
    document.body.className = 'field ink-' + ink + (S.light(ink) ? ' lit' : '');
    main.className = kind + ' ' + ((o && o.cls) || '');
    $('toast').hidden = true;
    $('tabs').hidden = !(o && o.tabs);
    TR.fill(main, kids);
    theme.content = getComputedStyle(document.body).getPropertyValue('--bg').trim();
    window.scrollTo(0, 0);
    S.measure();
    var t = o && o.keep ? null : main.querySelector('h1');
    if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); }
  };
  /** On a screen too short to fit, a finger on a drawing must still be able to scroll the page. */
  S.measure = function () { document.body.classList.toggle('scrolls', document.documentElement.scrollHeight > innerHeight + 1); };
  addEventListener('resize', S.measure);

  /** o: {back, note, done, of} */
  S.bar = function (where, o) {
    o = o || {};
    var b = o.back ? TR.art(BACK) : null;
    return h('header', { class: 'bar' }, b ? h('button', { class: 'back', type: 'button', 'aria-label': 'Go back one question', onclick: o.back }, b) : null,
      h('b', {}, where), o.note ? h('span', { class: 'note' }, o.note) : null,
      o.of ? h('span', { class: 'box', role: 'img', 'aria-label': o.done + ' of ' + o.of + ' done' }, TR.art(TR.matchbox(o.done, o.of))) : null);
  };

  /** The one big button. The match runs along it before anything happens. */
  S.strike = function (text, fn, attrs) {
    var b = h('button', Object.assign({ class: 'strike', type: fn ? 'button' : 'submit' }, attrs), h('span', {}, text), h('i', {}, TR.art(TR.flame)));
    if (fn) b.addEventListener('click', function () { S.once(function () { b.classList.add('lit'); TR.tick(18); return 300; }, fn); });
    return b;
  };
  /** Show a choice for a moment, then act on it. Taps in between do nothing. */
  var busy = false;
  S.once = function (show, fn) {
    if (busy) return;
    busy = true;
    var ms = show();
    setTimeout(function () { busy = false; fn(); }, TR.still() ? 0 : ms);
  };
  S.free = function () { return !busy; };
  S.stage = function (svg, cls) { return h('div', { class: 'stage ' + (cls || '') }, TR.art(TR.label(svg), 'fill')); };

  /** The big matchbox: n of all matches struck. */
  S.matches = function (n, all, under) {
    var s = '', gap = 208 / (all - 1);
    for (var i = 0; i < all; i++) {
      var x = 56 + i * gap, on = i < n, lit = i === n - 1, y = lit ? 66 : 128 + (i % 3) * 4;
      s += on ? '<path d="M' + x + ' 300V' + y + '" stroke="var(--ink)" stroke-width="17"/><path d="M' + x + ' 300V' + y + '" stroke="#f4c27a" stroke-width="9"/><ellipse cx="' + x + '" cy="' + y + '" rx="11" ry="15" fill="#e5252a" stroke="var(--ink)" stroke-width="4.5"/>'
        : '<path d="M' + x + ' 230V' + y + '" stroke="var(--ink)" stroke-width="4" stroke-dasharray="2 9" stroke-linecap="round"/>';
      if (lit) s += '<path class="fl" d="M' + x + ' -28c34 40 44 58 38 84-4 20-20 32-38 32s-34-12-38-32c-6-26 18-34 38-84z" fill="#ff5a1f" stroke="var(--ink)" stroke-width="5"/><path class="fl" d="M' + x + ' 20c16 20 20 28 17 42-2 11-9 17-17 17s-15-6-17-17c-3-14 9-20 17-42z" fill="#ffe14d"/>';
    }
    return '<svg viewBox="6 -34 308 402" aria-hidden="true"><path d="M28 168h264v60H28z" fill="var(--ink)"/>' + s +
      '<path d="M29 215h284v148H29z" fill="var(--pop)"/><path d="M18 204h284v148H18z" fill="#fff" stroke="var(--ink)" stroke-width="6"/><path d="M28 214h264v128H28z" fill="var(--hot)" stroke="var(--ink)" stroke-width="4"/>' +
      '<g text-anchor="middle" fill="var(--onhot)"><text x="160" y="276" font-size="54" style="font-family:var(--show)">' + n + ' of ' + all + '</text><text x="160" y="318" font-size="21" font-weight="700" style="font-family:var(--text)">' + under + '</text></g></svg>';
  };
  /** An open matchbox with one match burning: the cover of the survey. */
  S.cover = function () {
    var K = 'stroke="var(--ink)" stroke-width="6" stroke-linejoin="round"', STAR = '<path transform="scale(1.3)" d="M10 0l2.600 6.700 7.200.400-5.600 4.500 1.900 6.900L10 14.600l-6.100 3.900 1.900-6.900L.200 7.100l7.200-.400z"/>', s = '';
    for (var i = 0; i < 7; i++) {
      var x = 82 + i * 30, y = i === 3 ? 34 : 86 - (i % 2) * 7;
      s += '<path d="M' + x + ' 150V' + y + '" stroke="var(--ink)" stroke-width="19"/><path d="M' + x + ' 150V' + y + '" stroke="#f4c27a" stroke-width="10"/><ellipse cx="' + x + '" cy="' + y + '" rx="13" ry="17" fill="' + ['#e5252a', '#ff4f8b', '#14b1e7'][i % 3] + '" stroke="var(--ink)" stroke-width="5"/>';
    }
    return '<svg viewBox="14 -76 330 424" aria-hidden="true"><g transform="rotate(-7 180 200)"><path d="M58 40h226v96H58z" fill="#fff" ' + K + '/><path d="M58 104h226v40H58z" fill="var(--ink)"/>' + s +
      '<path class="fl" d="M172-58c32 38 42 56 36 80-4 18-18 28-36 28s-32-10-36-28c-6-24 17-32 36-80z" fill="#ff5a1f" ' + K + '/><path class="fl" d="M172-10c14 18 18 27 15 40-2 9-8 14-15 14s-13-5-15-14c-3-13 8-20 15-40z" fill="#ffe14d"/>' +
      '<path d="M52 140h258v190H52z" fill="var(--pop)" transform="translate(12 12)"/><path d="M46 134h258v190H46z" fill="#fff" ' + K + '/><path d="M58 146h234v166H58z" fill="#e5252a" stroke="var(--ink)" stroke-width="4"/><g fill="#ffc400"><g transform="translate(74 158)">' + STAR + '</g><g transform="translate(250 158)">' + STAR + '</g></g>' +
      '<g text-anchor="middle" stroke="var(--ink)" paint-order="stroke" style="font-family:var(--show)"><text x="175" y="238" font-size="62" fill="#fff" stroke-width="9">Room</text><text x="175" y="288" font-size="46" fill="#ffc400" stroke-width="8">mates</text></g></g></svg>';
  };
})();
