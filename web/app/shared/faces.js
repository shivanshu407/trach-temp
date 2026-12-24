/* Report labels as single drawings, their share picture, and the picture for every this-or-that card.
   Needs objects2.js. Everything is drawn in 320 x 300; people never appear, only things. */
(function () {
  'use strict';
  var TR = (window.TR = window.TR || {}), O = TR.O;
  var RED = '#e5252a', YEL = '#ffc400', SKY = '#14b1e7', GRN = '#2ccf74', PUR = '#5a23c8', ORG = '#ff7a00', PNK = '#ff4f8b', LIM = '#d9f24a', WHT = '#fff', INK = 'var(--ink)', POP = 'var(--pop)', HOT = 'var(--hot)', RAY = 'var(--ray)';

  // ---- small pens. Every filled shape is outlined; line() is a bare stroke, tube() an outlined one.
  var W = 7;
  function pen(w) { return ' stroke="var(--ink)" stroke-width="' + (w || W) + '" stroke-linejoin="round" stroke-linecap="round"/>'; }
  function path(d, fill, w) { return '<path d="' + d + '" fill="' + (fill || 'none') + '"' + pen(w); }
  function circ(x, y, r, fill, w) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + (fill || 'none') + '"' + pen(w); }
  function rect(x, y, w, h, r, fill, s) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + r + '" fill="' + (fill || 'none') + '"' + pen(s); }
  function line(d, color, w, dash) { return '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="' + w + '" stroke-linejoin="round" stroke-linecap="round"' + (dash ? ' stroke-dasharray="' + dash + '"' : '') + '/>'; }
  function tube(d, color, w) { return line(d, INK, w + 2 * W - 3) + line(d, color, w); }
  function flat(d, fill) { return '<path d="' + d + '" fill="' + fill + '"/>'; }
  function dot(x, y, r, fill) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + fill + '"/>'; }
  function at(t, s) { return '<g transform="' + t + '">' + s + '</g>'; }
  function word(x, y, size, t, fill) { return '<text x="' + x + '" y="' + y + '" font-size="' + size + '" text-anchor="middle" fill="' + (fill || INK) + '" style="font-family:var(--show)">' + t + '</text>'; }
  /** The misprinted second ink: the same shapes in one flat colour, slipped to the lower right. */
  function slip(s) { return at('translate(9 9)', s.replace(/fill="(?!none)[^"]*"/g, 'fill="' + POP + '"').replace(/stroke="[^"]*"/g, 'stroke="' + POP + '"')); }
  function art(body, more) { return slip(body) + body + (more || ''); }

  function star(x, y, s, fill) { return at('translate(' + (x - 10 * s) + ' ' + (y - 10 * s) + ') scale(' + s + ')', '<path d="M10 0l2.6 6.7 7.2.4-5.6 4.5 1.9 7L10 14.700l-6.1 3.9 1.9-7L.2 7.100l7.2-.4z" fill="' + fill + '"/>'); }
  function heart(x, y, s, fill) { return at('translate(' + x + ' ' + y + ') scale(' + s + ')', '<path d="M0 30C-46-2-28-34-12-30-4-28 0-20 0-16 0-20 4-28 12-30 28-34 46-2 0 30z" fill="' + fill + '"' + pen(W / s)); }
  function bubble(x, y, w, h, fill, right) {
    var r = 24;
    return path('M' + (x + r) + ' ' + y + 'h' + (w - 2 * r) + 'q' + r + ' 0 ' + r + ' ' + r + 'v' + (h - 2 * r) + 'q0 ' + r + ' ' + -r + ' ' + r +
      (right ? 'l4 34-42-34' + 'H' + (x + r) : 'H' + (x + r + 38) + 'l-42 34 4-34') + 'q' + -r + ' 0 ' + -r + ' ' + -r + 'v' + -(h - 2 * r) + 'q0 ' + -r + ' ' + r + ' ' + -r + 'z', fill);
  }
  function glass(x, y, s) { return at('translate(' + x + ' ' + y + ') scale(' + s + ')', path('M0 0h92l-13 134H13z', WHT, W / s) + flat('M7 34h78l-9 94H17z', ORG) + line('M26 14l7 108M46 14v108M66 14l-7 108', INK, 4) + path('M0 0h92l-13 134H13z', '', W / s)); }
  function steam(x, y) { return path('M' + x + ' ' + y + 'q-14-12 0-26t0-26'); }

  // ---------------------------------------------------------------- the eight labels
  W = 5;
  function bulb(x, y, a, c) { return at('translate(' + x + ' ' + y + ') rotate(' + a + ')', at('translate(7 7)', flat('M0 8c32 26 30 58 0 90-30-32-32-64 0-90z', POP)) + path('M0 8c32 26 30 58 0 90-30-32-32-64 0-90z', c) + rect(-12, -9, 24, 24, 4, INK) + line('M-10 38q-6 16 1 30', WHT, 7)); }
  function book(x, h, w, c, d) { return rect(x, 138 - h, w, h, 3, c) + line('M' + (x + 4) + ' ' + (138 - h + 14) + 'h' + (w - 8), d, 6) + line('M' + (x + 4) + ' ' + (138 - 14) + 'h' + (w - 8), d, 6); }
  function socket(x) { return rect(x - 27, 176, 54, 62, 9, WHT) + dot(x, 192, 8, INK) + dot(x - 12, 217, 6, INK) + dot(x + 12, 217, 6, INK); }
  function plug(x, c, d) { return line(d, INK, 20) + line(d, c, 10) + rect(x - 11, 138, 22, 36, 4, c) + line('M' + (x - 9) + ' 150h18M' + (x - 9) + ' 160h18', INK, 4) + rect(x - 25, 172, 50, 68, 13, c) + line('M' + (x - 11) + ' 226h22M' + (x - 11) + ' 215h22', INK, 4) + line('M' + (x - 14) + ' 186v14', WHT, 6); }
  var P = {
    fairylights: function () {
      return line('M-4 30Q70 112 160 58T326 24', INK, 7) + line('M-4 158Q80 232 164 178T326 150', INK, 7) +
        bulb(40, 66, 10, RED) + bulb(112, 78, -2, YEL) + bulb(188, 48, -10, SKY) + bulb(268, 34, 4, GRN) + bulb(66, 194, 8, SKY) + bulb(148, 190, -8, GRN) + bulb(230, 160, -4, RED) + bulb(294, 158, 4, YEL);
    },
    kettle: function () { return O.kettle.svg; },
    bicycle: function () { return O.bicycle.svg; },
    powerstrip: function () {
      return art(rect(-6, 158, 332, 100, 20, WHT)) + path('M-6 236v2q0 20 20 20h292q20 0 20-20v-2z', HOT) + socket(42) + socket(106) + socket(170) + socket(234) +
        plug(42, SKY, 'M42 142C42 92 10 96 22 -20') + plug(106, PNK, 'M106 142C106 70 78 80 96 -40') + plug(234, GRN, 'M234 142C234 80 184 90 208 -40') +
        rect(277, 180, 32, 54, 7, RED) + flat('M280 183h26v24h-26z', '#ff9a86') + line('M293 214v10', WHT, 5) + rect(277, 180, 32, 54, 7);
    },
    desklamp: function () {
      return path('M96 128L6 286h222l-60-152z', '#ffe14d') + art(line('M254 268L272 150 176 62', INK, 25) + path('M196 288q0-26 56-26t56 26z', HOT)) + line('M254 268L272 150 176 62', WHT, 13) + circ(272, 150, 14, HOT) + path('M196 288q0-26 56-26t56 26z', HOT) +
        at('rotate(14 140 90)', art(path('M112 134a30 30 0 0 0 60 0z', WHT) + path('M62 134q4-76 60-86v-20h40v20q56 10 60 86z', HOT)) + line('M84 112q10-32 34-42', WHT, 9)) +
        path('M24 288v-22q44-18 74 0 30-18 74 0v22q-44-16-74 0-30-16-74 0z', WHT) + path('M98 266v22', '') + line('M42 270q22-5 38 1M116 271q16-6 38-1', INK, 4);
    },
    window: function () {
      return art(rect(54, 8, 212, 226, 6, WHT)) + flat('M68 22h184v198H68z', SKY) + circ(204, 70, 27, YEL) + path('M68 222v-34q34-44 78-14 44-46 106 10v38z', GRN) + path('M86 98q-2-18 16-18 4-20 24-16 16 4 16 18 14 2 12 16z', WHT, 4) +
        path('M68 22h184v198H68z') + path('M160 22v198', '', 9) +
        path('M54 8L8 32v220l46-18zM266 8l46 24v220l-46-18z', HOT) + line('M20 60l24-10M20 86l24-9M20 112l24-8M20 138l24-7M20 164l24-6M20 190l24-5M20 216l24-5M300 60l-24-10M300 86l-24-9M300 112l-24-8M300 138l-24-7M300 164l-24-6M300 190l-24-5M300 216l-24-5', WHT, 6) +
        rect(34, 234, 252, 22, 5, WHT) + path('M126 236q-34-36-20-60 24 4 26 34-4-38 16-54 20 22 10 56 8-26 32-26 2 34-28 50z', '#0a8a43') + path('M108 232h72l-10 50h-52z', ORG) + line('M118 250h52', WHT, 6);
    },
    blanket: function () {
      var s = '', cs = [PNK, YEL, SKY, WHT, ORG, GRN];
      for (var i = 0; i < 4; i++) for (var j = 0; j < 3; j++) { var x = 64 + 48 * i, y = 112 + 48 * j; s += flat('M' + x + ' ' + y + 'h48v48h-48z', cs[(i * 2 + j * 3 + i * j) % 6]) + path('M' + (x + 24) + ' ' + (y + 9) + 'l15 15-15 15-15-15z', cs[(i + j * 2 + 3) % 6], 4); }
      var tass = ''; for (i = 0; i < 9; i++) tass += tubeT(70 + 22.5 * i);
      return art(path('M20 66q-14 26 0 54 140 14 280 0 14-28 0-54-140-14-280 0z', WHT) + path('M34 20q-14 24 0 50 126 12 252 0 14-26 0-50-126-12-252 0z', YEL)) + line('M52 34v24M76 32v28M244 32v28M268 34v24', RED, 8) + line('M38 84v24M282 84v24', SKY, 8) +
        tass + path('M58 6h204v252H58z', HOT) + s + path('M64 112h192v144H64zM112 112v144M160 112v144M208 112v144M64 160h192M64 208h192', '', 4) + path('M58 6h204v252H58z') + line('M72 30h176', WHT, 9, '1 17') + line('M72 56h176', RAY, 10) + line('M72 82h176', WHT, 9, '1 17');
    },
    bookshelf: function () {
      var top = book(38, 92, 26, RED, WHT) + book(64, 76, 22, YEL, RED) + book(86, 98, 30, PUR, LIM) + at('rotate(13 132 138)', book(122, 86, 24, SKY, WHT)) +
        at('translate(36 22) scale(.86)', circ(226, 66, 36, SKY) + path('M202 46q14-12 26-6-2 16-14 18t-14 22q-10-16 2-34zM240 64q14-4 18 4-2 14-12 18-12-8-6-22z', GRN, 3.5) + line('M184 44q-10 50 38 72 44 2 54-28', YEL, 7) + path('M196 134q2-16 28-16t28 16z', YEL));
      var low = book(38, 80, 24, GRN, WHT) + book(62, 96, 28, ORG, WHT) + book(90, 86, 20, WHT, RED) + path('M150 98q-26-18-22-44 20 2 26 28-4-36 14-50 18 18 8 48 10-22 28-20 0 26-26 38z', '#0a8a43') + path('M134 96h64l-8 42h-48z', PNK) + line('M144 112h44', WHT, 6) +
        book(212, 92, 26, RED, YEL) + book(238, 78, 22, SKY, WHT) + book(260, 98, 24, YEL, RED);
      return '<g transform="translate(12 20) scale(.925)">' + art(rect(16, 0, 288, 288, 8, HOT)) + flat('M32 16h256v122H32zM32 154h256v118H32z', INK) + top + at('translate(0 134)', low) + path('M16 138h288v16H16z', HOT) + path('M32 16h256v122H32zM32 154h256v118H32z') + rect(16, 0, 288, 288, 8) + '</g>';
    }
  };
  function tubeT(x) { return line('M' + x + ' 258v24', INK, 14) + line('M' + x + ' 258v24', WHT, 5); }

  // name, two lines, ink, place in the set
  var FACE = {
    fairylights: ['The Fairy Lights', 'You like to start things,', 'and you like company.', 'parrot'],
    kettle: ['The Kettle', 'You bring people in,', 'a couple at a time.', 'kesar'],
    powerstrip: ['The Power Strip', 'Plugged into a lot,', 'with a corner of your own.', 'chilli'],
    desklamp: ['The Desk Lamp', 'You know where you want', 'to point your light.', 'dawn'],
    window: ['The Window', 'Open, easy, and close', 'to what\u2019s going on.', 'breeze'],
    blanket: ['The Blanket', 'Close company,', 'low volume.', 'jamun'],
    bicycle: ['The Bicycle', 'Up for a ride,', 'on any route.', 'gulabi'],
    bookshelf: ['The Bookshelf', 'Quiet, steady,', 'with plenty inside.', 'neem']
  };
  TR.faceIds = Object.keys(FACE);
  TR.faceInk = {};
  TR.faceIds.forEach(function (id) { TR.faceInk[id] = 'ink-' + FACE[id][3]; });

  // The same values as label.css, for pictures that leave the page.
  var INKS = {
    dawn: ['#ffc400', '#2a0f5e', WHT, '#ffe27a', ORG, RED, WHT], gulabi: [PNK, '#3a0838', WHT, '#ffd0df', YEL, '#007a80', WHT], breeze: [SKY, '#0b1d6b', WHT, '#bfeafb', PNK, RED, WHT],
    parrot: ['#08803d', '#042f2b', '#fff6b8', '#ffe14d', PNK, RED, WHT], jamun: [PUR, '#1c0750', WHT, LIM, PNK, '#ff5a1f', '#1c0750'], chilli: [RED, '#3c0410', WHT, '#ffd23f', SKY, YEL, '#3c0410'],
    kesar: [ORG, '#33105c', WHT, YEL, PNK, PUR, WHT], neem: ['#00a69a', '#06263f', WHT, '#b9efe4', ORG, '#b3125c', WHT]
  };
  var NAMES = ['bg', 'ink', 'sheet', 'ray', 'pop', 'hot', 'onhot'];
  // The eighth ink isn't in label.css: seven screens' worth of inks was enough until there were eight labels.
  var css = document.createElement('style');
  css.textContent = '.ink-neem{' + INKS.neem.map(function (v, i) { return '--' + NAMES[i] + ':' + v; }).join(';') + '}';
  document.head.appendChild(css);

  function scene(id) { return '<g transform="translate(37 86) scale(.77)">' + P[id]() + '</g>'; }
  function bands() {
    return '<path d="M-4-4h328v80Q160-6-4 76z" fill="' + INK + '"/>' + '<path d="M-6 61Q160-20 326 61v52Q160 32-6 113z" fill="' + HOT + '" stroke="' + INK + '" stroke-width="5"/>';
  }
  function foot() { return '<path d="M-4 326h328v84H-4z" fill="' + INK + '"/><path d="M-4 326h328" stroke="' + RAY + '" stroke-width="4"/>'; }
  function nameSize(n) { return Math.min(43, 450 / n.length); }
  var made = 0;
  /** The finished label as one drawing (320 x 404). Put it in TR.label(…, 'card') under TR.faceInk[id]. */
  TR.face = function (id, o) {
    var f = FACE[id], arc = 'face-arc-' + (++made), no = (o && o.no) || TR.faceIds.indexOf(id) + 1;
    if (!f) return '';
    return '<svg class="face" viewBox="0 0 320 404" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><defs><path id="' + arc + '" d="M22 98Q160 20 298 98"/></defs>' + scene(id) + bands() +
      '<text font-size="' + nameSize(f[0]) + '" text-anchor="middle" fill="var(--onhot)" style="font-family:var(--show)"><textPath href="#' + arc + '" startOffset="50%">' + f[0] + '</textPath></text>' + foot() +
      [f[1], f[2]].map(function (t, i) { return '<text x="160" y="' + (356 + 24 * i) + '" font-size="19" font-weight="750" text-anchor="middle" fill="#fff" style="font-family:var(--text)">' + t + '</text>'; }).join('') +
      '<circle cx="34" cy="128" r="21" fill="var(--sheet)" stroke="' + INK + '" stroke-width="4"/><text x="34" y="137" font-size="25" text-anchor="middle" fill="' + INK + '" style="font-family:var(--show)">' + no + '</text></svg>';
  };

  // ---------------------------------------------------------------- the picture to share
  /** Words are drawn on the canvas with the page's own fonts, because browsers don't load fonts inside a picture. */
  TR.facePng = function (id, cb) {
    var f = FACE[id], ink = INKS[f[3]], S = 2.75, X = 56 + 16 * S, Y = 40 + 16 * S;      // label at 56, 40; inside it 16 of frame
    function fix(s) { return NAMES.reduce(function (t, n, i) { return t.split('var(--' + n + ')').join(ink[i]); }, s); }
    var dots = '', rays = '', teeth = '', a, i, bg = ink[0], dark = ink[1];
    for (a = 0; a < 40; a += 2) { var p = (a * 9 - 4.5) * Math.PI / 180, q = p + 9 * Math.PI / 180; rays += 'M160 206L' + (160 + 420 * Math.cos(p)).toFixed(1) + ' ' + (206 + 420 * Math.sin(p)).toFixed(1) + 'L' + (160 + 420 * Math.cos(q)).toFixed(1) + ' ' + (206 + 420 * Math.sin(q)).toFixed(1) + 'z'; }
    for (i = 0; i < 23; i++) teeth += 'M' + (14 * i - 1) + ' 404l7-8 7 8z';
    var corners = [[2, 2], [350, 2], [2, 434], [350, 434]].map(function (c) { return '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="14" fill="' + ink[2] + '" stroke="' + dark + '" stroke-width="3"/>' + star(c[0], c[1], .92, ink[5]); }).join('');
    dots = '<pattern id="d" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="12" cy="12" r="3" fill="' + dark + '" opacity=".14"/></pattern><clipPath id="c"><rect width="320" height="404" rx="3"/></clipPath>';
    var svg = '<svg width="1080" height="1350" viewBox="0 0 1080 1350"><defs>' + dots + '</defs><path fill="' + bg + '" d="M0 0h1080v1350H0z"/><path fill="url(#d)" d="M0 0h1080v1350H0z"/>' +
      '<g transform="translate(56 40) scale(' + S + ')"><rect x="6" y="6" width="352" height="436" rx="10" fill="' + dark + '"/><rect x="2" y="2" width="348" height="432" rx="9" fill="' + ink[2] + '" stroke="' + dark + '" stroke-width="4"/>' +
      '<g transform="translate(16 16)"><g clip-path="url(#c)"><path fill="' + ink[2] + '" d="M0 0h320v404H0z"/><path fill="' + ink[3] + '" d="' + rays + '"/>' + fix(scene(id) + bands() + foot()) + '</g><rect x="-1.500" y="-1.500" width="323" height="407" rx="4" fill="none" stroke="' + dark + '" stroke-width="3"/></g>' + corners + '</g></svg>';
    // The page's parser forgives an attribute given twice (the first wins); a picture's parser doesn't, so let the page tidy it.
    var box = document.createElement('div'); box.innerHTML = svg; svg = new XMLSerializer().serializeToString(box.firstChild);
    var img = new Image();
    img.onerror = function () { cb(null); };
    img.onload = function () {
      var c = document.createElement('canvas'); c.width = 1080; c.height = 1350;
      var g = c.getContext('2d'); g.drawImage(img, 0, 0, 1080, 1350);
      g.textBaseline = 'alphabetic'; g.textAlign = 'center';
      function put(t, x, y, font, color) { g.font = font; g.fillStyle = color; g.fillText(t, x, y); }
      put(f[1], X + 160 * S, Y + 356 * S, '750 ' + 19 * S + 'px "Anek Latin"', WHT);
      put(f[2], X + 160 * S, Y + 380 * S, '750 ' + 19 * S + 'px "Anek Latin"', WHT);
      put('Trach', 540, 1318, '58px Shrikhand', f[3] === 'jamun' || f[3] === 'parrot' || f[3] === 'chilli' ? WHT : dark);
      // the name, letter by letter along the same curve as on screen
      var size = nameSize(f[0]) * S; g.font = size + 'px Shrikhand'; g.fillStyle = ink[6];
      var N = 400, xs = [], ys = [], len = [0], k, t;
      for (k = 0; k <= N; k++) { t = k / N; xs.push(X + S * (22 * (1 - t) * (1 - t) + 320 * t * (1 - t) + 298 * t * t)); ys.push(Y + S * (98 * (1 - t) * (1 - t) + 40 * t * (1 - t) + 98 * t * t)); if (k) len.push(len[k - 1] + Math.hypot(xs[k] - xs[k - 1], ys[k] - ys[k - 1])); }
      var start = len[N] / 2 - g.measureText(f[0]).width / 2;
      f[0].split('').forEach(function (ch, j) {
        var to = g.measureText(f[0].slice(0, j + 1)).width, w = g.measureText(ch).width, mid = start + to - w / 2;
        for (k = 1; k < N && len[k] < mid; k++);
        g.save(); g.translate(xs[k], ys[k]); g.rotate(Math.atan2(ys[k] - ys[k - 1], xs[k] - xs[k - 1])); g.fillText(ch, 0, 0); g.restore();
      });
      c.toBlob(cb, 'image/png');
    };
    function go() { img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); }
    (document.fonts && document.fonts.load ? Promise.all([document.fonts.load('40px Shrikhand'), document.fonts.load('750 40px "Anek Latin"')]) : Promise.resolve()).then(go, go);
  };

  // ---------------------------------------------------------------- this or that: one thing for each side
  // Both sides are things you'd be glad to have. Keep them the same size and weight as each other.
  W = 7;
  var C = {
    steer1: [function () { return O.wheel.svg; }, function () { return O.ticket.svg; }],
    mend1: [ // bring tea / say sorry
      function () { return art(path('M18 262h284q-6 26-40 26H58q-34 0-40-26z', SKY) + glass(74, 82, 1.35)) + art(circ(250, 226, 36, ORG)) + dot(238, 216, 5, INK) + dot(258, 214, 5, INK) + dot(246, 238, 5, INK) + dot(266, 234, 5, INK) + steam(112, 62) + steam(160, 62); },
      function () { return art(bubble(38, 40, 244, 178, PNK)) + heart(160, 126, 1.7, WHT); }],
    close1: [ // tell about my day / own plans
      function () { return art(bubble(20, 26, 190, 124, YEL) + bubble(112, 132, 188, 118, SKY, 1)) + line('M58 72h112M58 102h70', INK, 11) + line('M150 176h112M150 206h74', INK, 11); },
      function () { return line('M112 196q-46 40-14 92M238 164q50 50 6 120', INK, 6) + art(path('M102 32l84 78-74 86-76-74z', RED) + path('M238 28l58 74-58 74-56-72z', YEL)) + path('M102 32l10 164M36 122l150-12') + path('M238 28v148M182 104l114-2') + path('M100 232l-24-10 2 26zM100 232l22-14 2 26zM262 226l-24-10 2 26zM262 226l22-14 2 26z', PNK, 5); }],
    order1: [ // comes together at the end / a little every day
      function () { return art(path('M112 212l-44 30 6-66 34-34zM208 212l44 30-6-66-34-34z', SKY) + path('M160 8q62 58 52 206H108Q98 66 160 8z', WHT)) + path('M160 8q34 32 46 84H114q12-52 46-84z', RED) + circ(160, 130, 25, SKY) + path('M126 214h68l-6 24q-4 34-28 56-24-22-28-56z', ORG) + flat('M146 238h28q-2 20-14 32-12-12-14-32z', '#ffe14d'); },
      function () { return art(path('M82 186h156l-22 104H104z', ORG)) + path('M160 186V76', '', 12) + path('M160 142q-70 4-84-60 70-6 84 60zM160 116q70 0 84-62-72-4-84 62z', GRN) + path('M160 78q-36-32 0-70 36 38 0 70z', GRN) + rect(70, 172, 180, 34, 8, ORG) + line('M112 236h92', WHT, 9); }],
    voice1: [ // the same day / it passes
      function () { return art(path('M44 218q4-134 116-138 112 4 116 138z', YEL)) + line('M76 186q10-62 58-76', WHT, 11) + path('M144 78V58h32v20z', RED) + rect(28, 214, 264, 40, 14, RED) + path('M116 40L98 16M160 30V2M204 40l18-24', '', 9); },
      function () { return art(path('M160 24l66 126H94z', WHT) + path('M20 128l76 34h128l76-34-52 106H72z', WHT)) + path('M160 24v138M20 128l76 34 64-138M300 128l-76 34') + path('M4 250q26-26 52 0t52 0 52 0 52 0 52 0 52 0', '', 19) + line('M4 250q26-26 52 0t52 0 52 0 52 0 52 0 52 0', SKY, 9); }],
    energy1: [ // by yourself / around people
      function () { return art(path('M38 178v-26a122 122 0 0 1 244 0v26h-32v-22a90 90 0 0 0-180 0v22z', PUR) + rect(24, 154, 66, 112, 28, YEL) + rect(230, 154, 66, 112, 28, YEL)) + line('M46 184v42M252 184v42', WHT, 10) + path('M150 200V146l44-10v52', '', 9) + dot(138, 202, 15, INK) + dot(182, 190, 15, INK); },
      function () { return art(glass(10, 132, .98) + glass(220, 132, .98) + glass(104, 108, 1.2)) + rect(4, 262, 312, 24, 10, PNK) + steam(56, 114) + steam(160, 88) + steam(266, 114); }],
    steer2: [ // roommate's layout is fine / I suggest one
      function () { return art(rect(22, 60, 26, 224, 8, ORG) + rect(272, 130, 26, 154, 8, ORG) + rect(40, 200, 240, 50, 6, ORG) + rect(44, 164, 232, 44, 14, WHT)) + rect(52, 118, 84, 56, 24, PNK) + path('M140 208v-46q0-24 24-24h84q28 0 28 28v42z', SKY) + line('M170 142v64M204 142v64M238 142v64', WHT, 9); },
      function () { return art(rect(24, 34, 236, 232, 10, SKY)) + line('M24 92h34M86 266v-34', WHT, 6) + rect(48, 58, 62, 104, 6, SKY) + rect(174, 58, 62, 104, 6, SKY) + line('M54 86h50M180 86h50', INK, 6) + rect(92, 200, 100, 42, 6, YEL) + at('rotate(38 246 210)', rect(230, 112, 34, 126, 3, YEL) + path('M230 238h34l-17 38z', WHT) + rect(230, 96, 34, 24, 6, RED) + flat('M241 262h12l-6 14z', INK)); }],
    mend2: [ // wish them luck / leave a snack
      function () { return art(bubble(22, 36, 276, 186, GRN)) + word(160, 122, 60, 'All the') + word(160, 184, 66, 'best!'); },
      function () { return art(path('M66 30l19 14 19-14 19 14 19-14 18 14 19-14 19 14 19-14 19 14 18-14v254l-18-14-19 14-19-14-19 14-19-14-18 14-19-14-19 14-19-14-19 14z', RED)) + path('M66 92h188v128H66z', YEL) + circ(128, 150, 33, ORG) + circ(192, 166, 33, ORG) + dot(118, 142, 5, INK) + dot(138, 158, 5, INK) + dot(182, 158, 5, INK) + dot(202, 176, 5, INK) + dot(200, 152, 5, INK) + line('M84 62h152M84 250h152', WHT, 8, '1 19'); }],
    close2: [ // a smile, then my own thing / sit down and talk
      function () { return art(path('M112 288q-20-20-40-66l-32-56q-8-20 8-26 14-4 24 12l24 32-22-108q0-20 16-22 16 0 20 18l16 76-2-108q2-20 20-20 18 2 18 20l6 104 18-88q6-18 22-14 16 4 14 22l-14 96 22-46q10-16 24-10 14 8 8 26l-40 108-10 50z', YEL)) + path('M130 208q14 24 60 22', '') + path('M30 86Q34 56 60 42M288 58q22 14 26 40', '', 9); },
      function () { return art(path('M42 116q0-50 48-50h140q48 0 48 50v90H42z', PUR) + rect(16, 126, 60, 126, 24, PNK) + rect(244, 126, 60, 126, 24, PNK) + rect(66, 178, 188, 74, 10, PNK)) + path('M160 70v182M52 254v30M268 254v30', '', 9) + rect(94, 132, 50, 50, 10, YEL) + rect(178, 132, 50, 50, 10, SKY); }],
    order2: [ // a list / one bag
      function () { return art(rect(52, 30, 216, 256, 16, ORG)) + rect(74, 58, 172, 206, 5, WHT) + rect(114, 14, 92, 44, 12, SKY) + [92, 142, 192].map(function (y) { return path('M94 ' + (y + 14) + 'l14 14 24-32', '', 10) + line('M156 ' + (y + 14) + 'h66', INK, 10); }).join(''); },
      function () { return path('M118 74V46q0-28 42-28t42 28v28', '', 17) + art(rect(30, 160, 60, 96, 20, SKY) + rect(230, 160, 60, 96, 20, SKY) + path('M62 286V138q0-80 98-80t98 80v148z', RED)) + rect(92, 176, 136, 90, 14, YEL) + path('M92 206h136M160 206v24', '') + line('M96 126q14-32 42-38', WHT, 10); }],
    voice2: [ // pick it up / pick it up and mention it
      function () { return tube('M156 160C156 262 28 296 32 212S150 172 196 226 292 262 292 170', WHT, 11) + art(rect(88, 50, 136, 124, 24, GRN)) + path('M124 50V14h16v36zM172 50V14h16v36z', WHT) + path('M166 78l-34 40h24l-10 34 36-42h-24z', WHT, 5); },
      function () { return art(rect(42, 70, 128, 218, 20, SKY)) + rect(58, 96, 96, 160, 6, WHT) + circ(106, 272, 4, INK, 3) + art(bubble(122, 16, 178, 116, YEL)) + path('M212 32l-34 42h26l-10 34 38-46h-26z', RED, 5); }],
    energy2: [ // on my way / happy up here
      function () { return art(path('M20 226q-6-66 20-118 28 24 62 4l34-26q30 54 98 74 62 10 66 66z', RED)) + rect(14, 220, 294, 42, 20, WHT) + path('M150 104l-26 28M178 128l-24 28M206 146l-20 28', '', 9) + line('M44 186q48 6 82-8', WHT, 12) + line('M50 242h210', SKY, 8, '1 20'); },
      function () { return art(path('M12 72q82-32 148 12 66-44 148-12v182q-82-30-148 10-66-40-148-10z', PUR)) + path('M30 52q74-24 130 22 56-46 130-22v178q-74-22-130 18-56-40-130-18z', WHT) + path('M160 74v174') + line('M56 96q42-6 78 14M56 134q42-6 78 14M56 172q42-6 78 14M264 96q-42-6-78 14M264 134q-42-6-78 14M264 172q-42-6-78 14', INK, 6) + path('M222 40h32v72l-16-14-16 14z', RED, 5); }],
    steer3: [ // split the parts / take whichever is left
      function () { return art(circ(152, 160, 122, YEL)) + circ(152, 160, 98, ORG) + path('M152 38v244M46 99l212 122M46 221l106-61') + [[104, 96], [92, 170], [128, 232], [186, 224]].map(function (p) { return circ(p[0], p[1], 14, RED, 5); }).join('') + at('translate(24 -24)', slip(path('M152 160V38a122 122 0 0 1 106 61z', YEL)) + path('M152 160V38a122 122 0 0 1 106 61z', YEL) + path('M152 160V62a98 98 0 0 1 85 49z', ORG) + circ(180, 104, 14, RED, 5)); },
      function () { return art(path('M48 84h66q-20-62 34-64 54 2 34 64h66v66q62-20 64 34-2 54-64 34v66H48v-66q56 18 58-34-2-54-58-34z', SKY)) + line('M72 108h40', WHT, 11); }],
    mend3: [ // save a seat / sort out the fan
      function () { return art(path('M84 24q76-24 152 0l-10 144H94z', ORG) + path('M64 166h192l10 34H54z', ORG)) + path('M76 200l-14 90M244 200l14 90M70 246h180', '', 14) + heart(160, 82, 1.25, RED); },
      function () { return art(path('M92 288q6-34 68-34t68 34z', GRN) + circ(160, 126, 116, WHT)) + path('M146 236h28v22h-28z', GRN) + [0, 120, 240].map(function (a) { return at('rotate(' + a + ' 160 126)', path('M150 112Q112 40 160 28q52 2 14 84z', SKY)); }).join('') + circ(160, 126, 22, RED) + circ(160, 126, 72, '', 3.5) + circ(160, 126, 116); }],
    close3: [ // our own Sundays / breakfast together
      function () { return art(rect(14, 58, 292, 190, 20, PNK)) + rect(40, 80, 240, 110, 10, WHT) + rect(74, 106, 172, 58, 28, YEL) + circ(104, 135, 18, WHT) + circ(216, 135, 18, WHT) + path('M136 118h48v34h-48z', PUR, 5) + path('M84 248l16-40h120l16 40z', YEL) + dot(126, 230, 7, INK) + dot(194, 230, 7, INK); },
      function () { return art(path('M4 232h312q-12 40-60 40H64q-48 0-60-40z', SKY)) + at('translate(0 28)', art(path('M44 204V96q-26-52 40-58h52q66 6 40 58v108z', ORG)) + path('M62 204V92q-18-34 28-36h42q46 2 28 36v112z', '#ffe9b0', 4) + rect(92, 104, 44, 40, 7, YEL, 5)) + at('translate(200 122)', path('M74 22q38-4 36 28t-44 34', '', 12) + path('M0 0h84v72q0 38-42 38T0 72z', RED)) + steam(242, 106); }],
    energy3: [ // a quiet corner, busy / wherever everyone is
      function () { return art(path('M160 14l126 62v142l-126 70L34 218V76z', WHT)) + path('M160 14l126 62-126 66L34 76z', YEL) + path('M160 142l126-66v142l-126 70z', RED) + path('M34 76l126 66v146L34 218z', SKY) + path('M76 55l126 65v146M118 35l126 63v144M244 55L118 120v146M202 35L76 98v144M34 124l126 66 126-66M34 171l126 68 126-68', '', 5); },
      function () { return art(at('rotate(38 160 150)', path('M128 116h64v146q0 24-32 24t-32-24z', YEL) + rect(144, -4, 32, 122, 14, RED))) + at('rotate(38 160 150)', line('M150 22h20M150 46h20M150 70h20', WHT, 7) + path('M160 140v120', '', 5)) + art(circ(238, 218, 48, RED)) + path('M216 178q26 40 4 82M234 174q26 44 4 90', '', 5); }],
    order3: [ // open / mostly set
      function () { return art(circ(160, 160, 126, YEL)) + circ(160, 160, 98, WHT) + [0, 90, 180, 270].map(function (a) { return at('rotate(' + a + ' 160 160)', path('M160 74v16', '', 9)); }).join('') + at('rotate(38 160 160)', path('M160 84l26 76h-52z', RED) + path('M160 236l26-76h-52z', SKY)) + circ(160, 160, 10, WHT) + circ(160, 22, 15, YEL); },
      function () { return art(rect(28, 44, 264, 236, 18, WHT)) + path('M28 106V62q0-18 18-18h228q18 0 18 18v44z', RED) + path('M90 24v44M230 24v44', '', 17) + [0, 1, 2, 3].map(function (i) { return [0, 1, 2].map(function (j) { var on = [0, 1, 2, 4, 5, 7, 8, 9, 11].indexOf(i + 4 * j) + 1; return rect(50 + 58 * i, 124 + 49 * j, 44, 36, 7, on ? [SKY, YEL, GRN, PNK][(i + j) % 4] : WHT, 4.5); }).join(''); }).join(''); }],
    voice3: [ // right then / if it keeps happening
      function () { return art(rect(138, 6, 44, 40, 8, RED) + at('rotate(42 160 168)', rect(142, 26, 36, 34, 7, RED)) + circ(160, 168, 118, RED)) + circ(160, 168, 90, WHT) + path('M160 168V78a90 90 0 0 1 78 45z', YEL) + path('M160 90v10M238 168h-10M160 246v-10M82 168h10', '', 9) + path('M160 168l46-46', '', 13) + circ(160, 168, 12, RED); },
      function () { return art(path('M82 40h156q0 74-58 110 58 36 58 110H82q0-74 58-110-58-36-58-110z', WHT) + rect(58, 14, 204, 38, 12, PUR) + rect(58, 250, 204, 38, 12, PUR)) + flat('M106 92h108q-12 32-54 56-42-24-54-56zM98 246q8-38 62-46 54 8 62 46z', ORG) + line('M160 146v56', ORG, 8) + path('M82 52q0 62 58 98-58 36-58 100M238 52q0 62-58 98 58 36 58 100'); }],
    steer4: [ // someone else picks / one in mind
      function () { return art(path('M84 98q-34-24-6-50 4-34 42-28 24-26 48-4 34-18 52 12 38 6 24 40 10 20-10 34z', '#ffe9b0') + path('M66 98h188l-24 190H90z', WHT)) + flat('M104 101h30l8 184h-26zM186 101h30l-12 184h-26z', RED) + path('M66 98h188l-24 190H90z') + path('M112 62q18-14 30 6M168 44q22-6 26 16M196 82q14-8 24 2', '', 5); },
      function () { return art(rect(26, 110, 268, 172, 12, INK) + at('rotate(-13 32 104)', rect(26, 54, 268, 50, 8, WHT))) + at('rotate(-13 32 104)', flat('M62 57h40l-26 44H36zM142 57h40l-26 44h-40zM222 57h40l-26 44h-40z', INK) + rect(26, 54, 268, 50, 8)) + rect(26, 110, 268, 172, 12, SKY) + path('M134 156l66 40-66 40z', YEL); }],
    mend4: [ // tell them / do something back
      function () { return art(bubble(22, 40, 276, 176, YEL)) + word(160, 146, 58, 'Thanks!'); },
      function () { return art(rect(46, 126, 228, 160, 8, PNK) + rect(30, 90, 260, 52, 8, PNK)) + path('M138 90h44v196h-44z', YEL) + path('M160 88q-94 14-84-42 18-42 84 42zM160 88q94 14 84-42-18-42-84 42z', YEL); }],
    close4: [ // along for the company / the room to myself
      function () { return path('M104 116V82q0-62 56-62t56 62v34', '', 19) + line('M104 116V82q0-62 56-62t56 62v34', ORG, 8) + path('M184 112l22-50 62 26-20 40z', SKY) + rect(64, 66, 78, 70, 8, RED) + line('M80 90h46', WHT, 9) + art(path('M42 110h236l18 176H24z', GRN)) + star(160, 208, 4.6, YEL) + line('M64 132h192', WHT, 7, '1 16'); },
      function () { return '<g transform="translate(18 32) scale(.88)">' + art(at('rotate(24 160 150)', rect(142, -24, 36, 150, 6, PUR) + path('M160 100q62-14 58 36-6 26 14 44 28 64-72 72-100-8-72-72 20-18 14-44-4-50 58-36z', ORG))) + at('rotate(24 160 150)', rect(136, -34, 48, 34, 8, PUR) + circ(160, 166, 26, INK) + rect(128, 216, 64, 15, 6, INK, 3) + line('M152 0v218M168 0v218', WHT, 4) + line('M142 28h36M142 56h36M142 84h36', YEL, 5)) + '</g>'; }],
    order4: [ // the bookings are done / no fixed plan
      function () { return art(path('M62 246V88q0-66 98-66t98 66v158z', SKY)) + path('M80 146V94q0-40 80-40t80 40v52z', WHT) + path('M160 54v92') + path('M62 176h196v32H62z', YEL) + circ(98, 228, 13, WHT, 5) + circ(222, 228, 13, WHT, 5) + rect(120, 24, 80, 26, 8, YEL, 5) + path('M46 246h228l-18 26H64z', RED) + path('M96 274l-22 20M224 274l22 20M60 290h200', '', 8); },
      function () { return rect(146, 14, 28, 276, 6, ORG) + art(path('M70 34h170l44 32-44 32H70z', YEL) + path('M250 108H82l-46 32 46 32h168z', PNK) + path('M84 182h136l42 30-42 30H84z', GRN)) + line('M96 66h110M112 140h110M108 212h84', INK, 9); }],
    voice4: [ // some quiet first / talk right away
      function () { return art(circ(160, 156, 128, PUR)) + circ(160, 156, 100, PNK) + rect(114, 104, 32, 104, 8, WHT) + rect(174, 104, 32, 104, 8, WHT) + line('M88 118q14-28 38-38', WHT, 9); },
      function () { return path('M88 168C100 290 156 286 160 236S224 290 234 168', '', 9) + art(at('rotate(-16 80 112)', rect(26, 54, 112, 124, 12, RED)) + at('rotate(16 240 112)', rect(182, 54, 112, 124, 12, SKY))) + at('rotate(-16 80 112)', '<ellipse cx="82" cy="56" rx="56" ry="20" fill="#fff"' + pen() + line('M44 104h76M44 146h76', WHT, 8)) + at('rotate(16 240 112)', '<ellipse cx="238" cy="56" rx="56" ry="20" fill="#fff"' + pen() + line('M200 104h76M200 146h76', WHT, 8)); }],
    energy4: [ // where next / a quiet walk back
      function () { return art(path('M24 170V84q0-46 48-46h122q18 0 26 18l10 22H84v92z', YEL) + path('M24 164h62v36h104v-36h76q32 8 34 46l-4 24H24z', GRN)) + rect(86, 98, 24, 72, 10, RED) + rect(86, 152, 84, 48, 10, RED) + path('M204 78h26l36 86h-34z', WHT) + path('M188 146l28-10', '', 10) + line('M44 74v68', WHT, 9) + line('M40 216h232', YEL, 9) +
        circ(84, 242, 38, INK) + dot(84, 242, 14, WHT) + circ(254, 242, 38, INK) + dot(254, 242, 14, WHT) + circ(288, 188, 13, WHT, 5); },
      function () { return art(path('M196 24A126 126 0 1 0 296 206 104 104 0 0 1 196 24z', YEL)) + art(star(232, 104, 4, SKY) + '') + star(232, 104, 4, SKY) + at('translate(192 64) scale(4)', '<path d="M10 0l2.6 6.7 7.2.4-5.6 4.5 1.9 7L10 14.700l-6.1 3.9 1.9-7L.2 7.100l7.2-.4z" fill="none"' + pen(W / 4)) + at('translate(262 142) scale(2.2)', '<path d="M10 0l2.6 6.7 7.2.4-5.6 4.5 1.9 7L10 14.700l-6.1 3.9 1.9-7L.2 7.100l7.2-.4z" fill="' + WHT + '"' + pen(W / 2.2)); }],
    steer5: [ // know where next / any route
      function () { return art(path('M20 128l88-30 104 30 88-30v156l-88 32-104-32-88 32z', GRN)) + path('M108 98l104 30v158l-104-32z', '#ffe9b0') + line('M44 226q40-40 84-22t76-14', INK, 7, '1 17') + slip(path('M216 184q-58-70-58-112a58 58 0 0 1 116 0q0 42-58 112z', RED)) + path('M216 184q-58-70-58-112a58 58 0 0 1 116 0q0 42-58 112z', RED) + circ(216, 72, 22, WHT); },
      function () { return path('M112 186l24 56M208 186l-24 56', '', 6) + art(path('M160 8q104 2 104 100 0 56-66 92h-76q-66-36-66-92Q56 10 160 8z', RED)) + path('M160 8q-46 46-46 100t24 92h44q24-38 24-92T160 8z', YEL) + rect(124, 236, 72, 52, 10, ORG) + line('M140 254h42M140 270h42', INK, 5) + path('M8 116q0-20 20-18 10-20 28-6', '', 6); }],
    close5: [ // gave each other space / a hundred stories
      function () { return art(circ(160, 78, 62, WHT) + at('rotate(26 126 130)', path('M88 118h76v46l-22 16v82l-16 16-18-18v-16l12-10-12-12v-42l-20-16z', YEL)) + at('rotate(-26 194 130)', path('M156 118h76v46l-22 16v82l-16 16-18-18v-16l12-10-12-12v-42l-20-16z', SKY))) + circ(160, 78, 40, WHT) + at('rotate(26 126 130)', circ(126, 140, 9, WHT, 5)) + at('rotate(-26 194 130)', circ(194, 140, 9, WHT, 5)); },
      function () { return art(at('rotate(-13 120 150)', rect(26, 62, 164, 192, 6, WHT)) + at('rotate(9 200 150)', rect(130, 50, 164, 196, 6, WHT))) + at('rotate(-13 120 150)', rect(44, 80, 128, 118, 3, ORG)) + at('rotate(9 200 150)', rect(130, 50, 164, 196, 6, WHT) + rect(148, 68, 128, 122, 3, SKY) + circ(240, 100, 14, YEL, 5) + path('M148 190v-28l40-50 32 38 20-20 36 40v20z', GRN, 5) + line('M172 218h80', INK, 8)); }]
  };
  var PLAIN = [function () { return art(at('rotate(-24 160 150)', rect(148, 74, 24, 214, 4, '#f4c27a'))) + at('rotate(-24 160 150)', '<ellipse cx="160" cy="58" rx="30" ry="42" fill="' + RED + '"' + pen()); }];
  TR.cardIds = Object.keys(C);
  /** The picture for one side of a card: 'a' is the left option, 'b' the right. Decorative: the words carry the meaning. */
  TR.cardArt = function (id, side) {
    var f = C[id] ? C[id][side === 'b' ? 1 : 0] : PLAIN[0];
    return '<svg class="obj" viewBox="-6 -10 338 316" aria-hidden="true" focusable="false">' + f() + '</svg>';
  };
})();
