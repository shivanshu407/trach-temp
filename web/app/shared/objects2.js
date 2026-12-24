/* The objects. Each is {box, svg, set(root, level, paint), at(x, y) -> level}. Coordinates are 320 x 300.
   Print look: a silhouette in --pop slips out from under the ink drawing (class "mis"). */
(function () {
  'use strict';
  var TR = (window.TR = window.TR || {}), O = (TR.O = {});
  var K = 'stroke="var(--ink)" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"';
  function each(root, sel, fn) { Array.prototype.forEach.call(root.querySelectorAll(sel), fn); }
  function clamp(v, n) { return Math.max(0, Math.min(n, v)); }
  function show(root, prefix, n) {                 // reveal .p1 .. .pn; new ones drop in
    each(root, '[data-' + prefix + ']', function (e) {
      var on = +e.getAttribute('data-' + prefix) <= n, was = e.style.display !== 'none';
      e.style.display = on ? '' : 'none';
      e.classList.toggle('drop', on && !was);
    });
  }
  function polar(cx, cy, r, deg) { var a = (deg - 90) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }
  function sector(cx, cy, r0, r1, a, b) {
    var p = polar(cx, cy, r1, a), q = polar(cx, cy, r1, b), s = polar(cx, cy, r0, b), t = polar(cx, cy, r0, a);
    return 'M' + p + 'A' + r1 + ' ' + r1 + ' 0 0 1 ' + q + 'L' + s + 'A' + r0 + ' ' + r0 + ' 0 0 0 ' + t + 'Z';
  }
  TR.star = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 0l2.6 6.7 7.2.4-5.6 4.5 1.9 6.900L10 14.600l-6.1 3.9 1.9-6.900L.2 7.100l7.2-.4z"/></svg>';
  TR.flame = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 1c9 9 13 15 11 24-1 8-6 13-11 13S10 33 9 25C8 16 15 12 20 1z" fill="#ff5a1f"/><path d="M20 14c5 6 6 9 5 14-1 4-3 7-5 7s-5-3-5-7c-1-5 3-8 5-14z" fill="#ffe14d"/></svg>';

  // ---------------------------------------------------------------- alarm clock: turn the hand
  var faceArcs = [0, 1, 2, 3, 4].map(function (i) { return '<path class="arc" data-i="' + i + '" d="' + sector(160, 170, 52, 80, 30 * (8 - i), 30 * (9 - i)) + '" fill="none"/>'; }).join('');
  O.alarm = {
    svg: '<g class="shake"><path class="mis" d="M160 82a94 94 0 1 1-.1 0zM62 78a45 45 0 0 1 78-34zM258 78a45 45 0 0 0-78-34z" fill="var(--pop)" transform="translate(9 9)"/>' +
      '<path d="M98 240l-24 36M222 240l24 36" stroke-width="15" ' + K + '/><path d="M132 36q28-32 56 0" fill="none" stroke-width="9" ' + K + '/>' +
      '<path d="M112 78L98 60M208 78l14-18" stroke-width="9" ' + K + '/>' +
      '<path d="M60 82a46 46 0 0 1 80-37z" fill="#e5252a" ' + K + '/><path d="M260 82a46 46 0 0 0-80-37z" fill="#e5252a" ' + K + '/><path d="M72 64q8-18 26-24M192 42q24 2 37 14" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".85"/>' +
      '<path d="M160 72V46" stroke-width="7" ' + K + '/><circle class="ham" cx="160" cy="44" r="10" fill="var(--ink)"/>' +
      '<circle cx="160" cy="170" r="98" fill="#e5252a" ' + K + '/><path d="M84 120a92 92 0 0 1 60-41" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round" opacity=".85"/><circle cx="160" cy="170" r="81" fill="#fff" ' + K + '/>' + faceArcs +
      '<g fill="var(--ink)" font-size="27" text-anchor="middle"><text x="160" y="116">12</text><text x="224" y="180">3</text><text x="160" y="242">6</text><text x="97" y="180">9</text></g>' +
      '<g class="hand" style="transform-origin:160px 170px"><path d="M160 184l-11-14 11-46 11 46z" fill="var(--ink)" ' + K + '/><path d="M160 112l-12 18h24z" fill="var(--ink)" ' + K + '/></g><circle cx="160" cy="170" r="9" fill="var(--ray)" ' + K + '/></g>' +
      '<g class="ding" stroke="var(--ink)" stroke-width="6" stroke-linecap="round" fill="none"><path d="M42 58q-13 16-9 36M278 58q13 16 9 36"/><path d="M24 44q-19 26-13 58M296 44q19 26 13 58"/></g>',
    set: function (r, lv, paint) {
      r.querySelector('.hand').style.transform = 'rotate(' + (lv < 0 ? 0 : 30 * (8.5 - lv)) + 'deg)';
      r.querySelector('.hand').style.opacity = lv < 0 && paint ? 0.25 : 1;
      each(r, '.ding path', function (e, i) { e.style.opacity = lv > 2 + i ? 1 : 0; });
      r.classList.toggle('ringing', lv >= 3);
      each(r, '.arc', function (e, i) { var c = paint && paint[i]; e.setAttribute('fill', c === 'fine' ? '#2ccf74' : c === 'okay' ? '#ffd23f' : c === 'no' ? '#ffb9bd' : 'none'); });
    },
    at: function (x, y) { var a = (Math.atan2(y - 170, x - 160) * 180 / Math.PI + 450) % 360; return clamp(Math.round(8.5 - a / 30), 4); }
  };

  // ---------------------------------------------------------------- the chair: it collects clothes
  O.chair = {
    svg: '<path class="mis" d="M92 74q68-24 136 0l-8 116h22l10 108h-26l-10-66H104l-10 66H68l10-108h22z" fill="var(--pop)" transform="translate(9 6)"/>' +
      '<path d="M96 200L78 294M224 200l18 94" stroke-width="22" ' + K + '/><path d="M96 200L78 294M224 200l18 94" stroke="#fff" stroke-width="11" stroke-linecap="round"/><path d="M90 252h140" stroke-width="16" ' + K + '/><path d="M90 252h140" stroke="#fff" stroke-width="6"/>' +
      '<path d="M92 72q68-24 136 0l-10 116H102z" fill="#fff" ' + K + '/><path d="M118 84l6 92M146 78l3 98M174 78l-3 98M202 84l-6 92" stroke-width="10" ' + K + '/>' +
      '<path d="M72 190q88-20 176 0l4 24q-92 16-184 0z" fill="#fff" ' + K + '/>' +
      '<g data-n="1"><path d="M106 58q26 8 54 8t54-8l34 22-14 44-20-8 4 52q-58 14-116 0l4-52-20 8-14-44z" fill="#ffc400" ' + K + '/><path d="M136 63q24 24 48 0" fill="none" ' + K + '/><path d="M107 122h106M106 144h108" stroke="#e5252a" stroke-width="10"/></g>' +
      '<g data-n="2"><path d="M80 164q80-20 160 0 10 20 0 38-34 8-60 4l6 64-38 4-10-68q-30 2-58-4-8-18 0-34z" fill="#14b1e7" ' + K + '/><path d="M96 180h128M160 206l8 60" fill="none" stroke="#fff" stroke-width="4" stroke-dasharray="8 7"/><path d="M196 170v14h22v-14" fill="none" stroke-width="4" ' + K + '/></g>' +
      '<g data-n="3"><path d="M70 172q-12-42 34-46 18-22 56-12 42-14 58 12 44 4 34 44-90 22-182 2z" fill="#ff7a00" ' + K + '/><path d="M104 128q22 16 14 48M160 116q16 28 2 64M214 128q-12 20 4 48" fill="none" stroke-width="4" ' + K + '/><g transform="translate(238 160) rotate(-9)"><path d="M-13 0h28v46q24 4 24 20 0 8-10 8H-2q-11 0-11-12z" fill="#fff" ' + K + '/><path d="M-11 12h24M-11 23h24" stroke="#5a23c8" stroke-width="6"/></g></g>' +
      '<g data-n="4"><path d="M84 132q-14-34 24-42 6-34 46-30 36-14 50 18 42 6 32 50-74 24-152 4z" fill="#5a23c8" ' + K + '/><path d="M110 92q22 14 16 44M154 62q-10 36 12 76M204 80q-2 28 6 54" fill="none" stroke="#d9f24a" stroke-width="6" stroke-linecap="round"/>' +
      '<path d="M122 62q-2-44 40-46 40 2 40 44z" fill="#e5252a" ' + K + '/><path d="M200 58q34-6 44 10-34 10-122-4 30-10 78-6z" fill="#ffc400" ' + K + '/><circle cx="162" cy="16" r="6" fill="#ffc400" stroke-width="4" ' + K + '/><path d="M162 18q-12 16-12 38M162 18q14 16 14 38" fill="none" stroke-width="3" ' + K + '/>' +
      '<path d="M60 128q-22 12-14 44l8 36 24-4-6-34q0-12 12-20z" fill="#2ccf74" ' + K + '/><path d="M50 190l24-4" stroke="#fff" stroke-width="6"/></g>',
    set: function (r, lv) { show(r, 'n', lv); },
    at: function (x, y) { return clamp(Math.round((250 - y) / 48), 4); }
  };

  // ---------------------------------------------------------------- the regulator: five clicks
  function blade(a) { return '<path d="M-14-20Q-34-120-24-158 0-172 24-158 34-120 14-20z" fill="#fff" vector-effect="non-scaling-stroke" ' + K + ' transform="rotate(' + a + ')"/><path d="M-22-138q22-10 44 0" fill="none" stroke="var(--pop)" stroke-width="13" transform="rotate(' + a + ')"/>'; }
  O.fan = {
    svg: '<path d="M160-60V30" stroke-width="13" ' + K + '/><g transform="translate(160 44) scale(.84 .28)"><g class="spin">' + blade(0) + blade(120) + blade(240) + '</g></g><path d="M126 34q34-26 68 0v16q-34 22-68 0z" fill="var(--hot)" ' + K + '/>' +
      '<rect x="69" y="107" width="200" height="196" rx="20" fill="var(--pop)"/><rect x="60" y="100" width="200" height="196" rx="20" fill="#fff" ' + K + '/>' +
      '<g fill="var(--ink)"><circle cx="77" cy="117" r="5"/><circle cx="243" cy="117" r="5"/><circle cx="77" cy="279" r="5"/><circle cx="243" cy="279" r="5"/></g>' +
      '<g text-anchor="middle" font-size="25" fill="var(--ink)">' + [0, 1, 2, 3, 4].map(function (i) { var p = polar(160, 205, 80, -120 + 60 * i); return '<text x="' + p[0].toFixed(1) + '" y="' + (p[1] + 9).toFixed(1) + '">' + i + '</text>'; }).join('') + '</g>' +
      '<circle cx="160" cy="205" r="61" fill="var(--hot)" ' + K + '/><circle cx="160" cy="205" r="54" fill="none" stroke="var(--ink)" stroke-width="10" stroke-dasharray="4 7.1"/>' +
      '<g class="hand" style="transform-origin:160px 205px"><path d="M146 248v-74l14-18 14 18v74q-14 8-28 0z" fill="#fff" ' + K + '/><circle cx="160" cy="177" r="5" fill="var(--ink)"/></g>',
    set: function (r, lv) {
      r.querySelector('.hand').style.transform = 'rotate(' + (-120 + 60 * Math.max(lv, 0)) + 'deg)';
      r.style.setProperty('--turn', [0, 3.2, 1.7, .95, .5][Math.max(lv, 0)] + 's');
      r.classList.toggle('still', lv <= 0);
    },
    at: function (x, y) { var a = (Math.atan2(y - 205, x - 160) * 180 / Math.PI + 450) % 360; if (a > 180) a -= 360; return clamp(Math.round((a + 120) / 60), 4); }
  };

  // ---------------------------------------------------------------- the door: slippers outside
  function chappal(x, y, a, sole, strap) {
    var one = function (dx) { return '<g transform="translate(' + dx + ' 0)"><path d="M-10-24q10-9 20 0 5 15 0 27 5 14-1 21-9 6-18 0-6-7-1-21-5-12 0-27z" fill="' + sole + '" stroke="var(--ink)" stroke-width="4.5"/><path d="M0-17q-3 13-10 17M0-17q3 13 10 17" fill="none" stroke="' + strap + '" stroke-width="6" stroke-linecap="round"/><circle cy="-17" r="3" fill="var(--ink)"/></g>'; };
    return '<g transform="translate(' + x + ' ' + y + ') rotate(' + a + ')">' + one(-13) + one(13) + '</g>';
  }
  O.door = {
    svg: '<path d="M84 12h162v232H84z" fill="var(--pop)" transform="translate(9 8)"/><path d="M76 8h168v236H76z" fill="var(--ink)"/><path d="M88 20h144v224H88z" fill="#ff7a00" ' + K + '/>' +
      '<path d="M102 36h52v82h-52zM166 36h52v82h-52zM102 132h52v96h-52zM166 132h52v96h-52z" fill="#ffc400" stroke-width="4" ' + K + '/><path d="M128 50l16 27-16 27-16-27zM192 50l16 27-16 27-16-27z" fill="#e5252a" stroke="var(--ink)" stroke-width="3.5"/>' +
      '<circle cx="222" cy="126" r="8" fill="#fff" stroke-width="4" ' + K + '/><g class="music" fill="var(--ink)"><path d="M262 60v-34l26-7v33a9 8 0 1 1-6-7V29l-14 4v29a9 8 0 1 1-6-2z"/></g>' +
      '<path d="M0 244h320v60H0z" fill="var(--bg)"/><path d="M0 244h320" ' + K + '/><path d="M90 250h140l12 26H78z" fill="#14b1e7" ' + K + '/><path d="M108 258h104M103 267h114" stroke="#fff" stroke-width="4" stroke-dasharray="8 6"/>' +
      '<g data-n="1">' + chappal(124, 248, -8, '#ff4f8b', '#fff') + '</g><g data-n="2">' + chappal(196, 258, 14, '#5a23c8', '#d9f24a') + '</g>' +
      '<g data-n="3">' + chappal(54, 264, -24, '#14b1e7', '#fff') + chappal(266, 256, 32, '#e5252a', '#ffc400') + '</g>' +
      '<g data-n="4">' + chappal(160, 274, 84, '#ffc400', '#e5252a') + chappal(94, 286, 50, '#fff', '#5a23c8') + chappal(232, 284, -40, '#ff7a00', '#fff') + chappal(22, 246, 10, '#5a23c8', '#ffc400') + '</g>',
    set: function (r, lv) { show(r, 'n', lv); r.querySelector('.music').style.opacity = lv >= 3 ? 1 : 0; },
    at: function (x) { return clamp(Math.round((x - 40) / 60), 4); }
  };

  // ---------------------------------------------------------------- the chat: how you ask
  var TALK = [[[1, 'Found my own charger.'], [1, 'It was under the bed.']], [[1, 'Can I use your charger?'], [0, 'Sure, top drawer']],
    [[1, 'Took a pen!'], [1, 'Can I use your laptop?'], [0, 'Till six, okay?']], [[1, 'Using your charger btw'], [0, 'Cool. I have your bucket.']]];
  O.chat = {
    svg: '<rect x="55" y="7" width="228" height="300" rx="28" fill="var(--pop)"/><rect x="46" y="-2" width="228" height="302" rx="28" fill="var(--ink)"/><rect x="58" y="12" width="204" height="276" rx="16" fill="#e9ddff"/><path d="M58 28q0-16 16-16h172q16 0 16 16v26H58z" fill="var(--bg)"/><circle cx="82" cy="33" r="13" fill="#ffc400"/><path d="M73 40q9-10 18 0" fill="none" stroke="var(--ink)" stroke-width="3"/><circle cx="82" cy="30" r="5" fill="var(--ink)"/><text x="104" y="40" font-size="19" fill="#fff">Roommate</text><g class="talk"></g>',
    set: function (r, lv) {
      var y = 74, out = '';
      (TALK[lv] || [[0, 'Hey, need anything?']]).forEach(function (m, i) {
        var words = m[1].split(' '), lines = [''];
        words.forEach(function (w) { var l = lines[lines.length - 1]; if ((l + ' ' + w).length > 15 && l) lines.push(w); else lines[lines.length - 1] = l ? l + ' ' + w : w; });
        var w = 24 + 9.1 * Math.max.apply(null, lines.map(function (l) { return l.length; })), h = 16 + 21 * lines.length, x = m[0] ? 252 - w : 68;
        out += '<g class="drop" style="animation-delay:' + i * 130 + 'ms"><rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="13" fill="' + (m[0] ? '#d9f24a' : '#fff') + '" stroke="var(--ink)" stroke-width="4"/>' +
          lines.map(function (l, k) { return '<text class="say" x="' + (x + 12) + '" y="' + (y + 23 + 21 * k) + '" fill="var(--ink)">' + l + '</text>'; }).join('') + '</g>';
        y += h + 11;
      });
      r.querySelector('.talk').innerHTML = out;
    },
    at: function (x, y) { return clamp(Math.floor((y - 50) / 60), 3); }
  };

  // ---------------------------------------------------------------- the study lamp: drag the moon across the night
  var MOON = [[40, 108], [92, 56], [160, 38], [228, 56], [280, 108]];
  function clockText(lv) { return lv < 0 ? '--:--' : ['10:30', '11:30', '12:30', '1:30', 'late'][lv]; }
  O.lamp = {
    svg: '<path d="M40 108Q160-32 280 108" fill="none" stroke="var(--ink)" stroke-width="4" stroke-dasharray="1 12" stroke-linecap="round"/><g class="ticks"></g>' +
      '<g class="glow"><path d="M112 172L36 280h206l-38-108z" fill="#ffe14d" stroke-width="4" ' + K + '/></g>' +
      '<path class="mis" d="M100 172q2-56 56-60 52 4 56 60zM214 268h70v18h-70z" fill="var(--pop)" transform="translate(9 8)"/>' +
      '<path d="M250 268V196L176 122" fill="none" stroke="var(--ink)" stroke-width="21" stroke-linejoin="round" stroke-linecap="round"/><path d="M250 268V196L176 122" fill="none" stroke="#fff" stroke-width="10" stroke-linejoin="round" stroke-linecap="round"/><circle cx="250" cy="196" r="11" fill="var(--hot)" ' + K + '/>' +
      '<path class="bulb" d="M136 168a22 22 0 0 0 44 0z" fill="#fff" ' + K + '/><path d="M98 172q2-58 58-62 56 4 58 62z" fill="var(--hot)" ' + K + '/><path d="M116 154q6-22 24-29" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".85"/>' +
      '<path d="M206 284q0-20 44-20t44 20z" fill="var(--hot)" ' + K + '/>' +
      '<rect x="66" y="222" width="126" height="62" rx="11" fill="var(--ink)"/><rect x="74" y="230" width="110" height="46" rx="5" fill="#fff"/><text class="time" x="129" y="265" font-size="34" text-anchor="middle" fill="var(--ink)"></text><path d="M20 286h286" ' + K + '/>' +
      '<g class="moon"><circle r="34" fill="none" pointer-events="all"/><path d="M8-31A32 32 0 1 0 31 10 27 27 0 0 1 8-31z" fill="#ffc400" ' + K + '/></g>',
    set: function (r, lv, paint) {
      var m = MOON[lv < 0 ? 2 : lv];
      r.querySelector('.moon').setAttribute('transform', 'translate(' + m + ')');
      r.querySelector('.moon').style.opacity = lv < 0 && paint ? 0.35 : 1;
      r.querySelector('.glow').style.opacity = lv < 0 ? 0 : 1;
      r.querySelector('.bulb').setAttribute('fill', lv < 0 ? '#fff' : '#ffe14d');
      r.querySelector('.time').textContent = clockText(lv);
      r.querySelector('.ticks').innerHTML = MOON.map(function (p, i) { var c = paint && paint[i]; return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (c ? 15 : 8) + '" fill="' + (c === 'fine' ? '#2ccf74' : c === 'okay' ? '#ffd23f' : c === 'no' ? '#ffb9bd' : '#fff') + '" stroke="var(--ink)" stroke-width="4"/>'; }).join('');
    },
    at: function (x) { return x < 66 ? 0 : x < 126 ? 1 : x < 194 ? 2 : x < 254 ? 3 : 4; }
  };

  // ---------------------------------------------------------------- the speaker: pull the sound outwards
  function arcs(cx, cy, radii, a, b, w) {          // one ring segment per level, data-n = level
    return radii.map(function (q, i) {
      var p = polar(cx, cy, q, a), s = polar(cx, cy, q, b);
      return 'M' + p[0].toFixed(1) + ' ' + p[1].toFixed(1) + 'A' + q + ' ' + q + ' 0 0 1 ' + s[0].toFixed(1) + ' ' + s[1].toFixed(1);
    }).map(function (d, i) { return { n: i + 1, svg: '<path d="' + d + '" fill="none" stroke="var(--ink)" stroke-width="' + (w + 8) + '" stroke-linecap="round"/><path d="' + d + '" fill="none" stroke="' + ['#ffc400', '#ff7a00', '#ff4f8b', '#e5252a'][i] + '" stroke-width="' + w + '" stroke-linecap="round"/>' }; });
  }
  var RIGHT = arcs(160, 164, [92, 113, 134, 155], 58, 122, 6), LEFT = arcs(160, 164, [92, 113, 134, 155], 238, 302, 6);
  O.speaker = {
    svg: RIGHT.map(function (a, i) { return '<g data-n="' + a.n + '">' + a.svg + LEFT[i].svg + '</g>'; }).join('') +
      '<rect x="99" y="46" width="140" height="244" rx="20" fill="var(--pop)"/><rect x="90" y="38" width="140" height="244" rx="20" fill="var(--hot)" ' + K + '/><path d="M104 66q2-14 16-15" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".85"/>' +
      '<circle cx="160" cy="96" r="29" fill="#fff" ' + K + '/><circle cx="160" cy="96" r="12" fill="var(--ink)"/><g class="cone"><circle cx="160" cy="202" r="58" fill="#fff" ' + K + '/><circle cx="160" cy="202" r="40" fill="var(--ray)" ' + K + '/><circle cx="160" cy="202" r="17" fill="var(--ink)"/><path d="M151 197q3-6 9-7" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/></g>' +
      '<g fill="var(--ink)"><circle cx="106" cy="138" r="4"/><circle cx="214" cy="138" r="4"/><circle cx="106" cy="267" r="4"/><circle cx="214" cy="267" r="4"/></g>' +
      '<g class="phones"><path d="M84 112V96a76 76 0 0 1 152 0v16" fill="none" stroke="var(--ink)" stroke-width="23"/><path d="M84 112V96a76 76 0 0 1 152 0v16" fill="none" stroke="#14b1e7" stroke-width="12"/><rect x="62" y="94" width="38" height="76" rx="17" fill="#14b1e7" ' + K + '/><rect x="220" y="94" width="38" height="76" rx="17" fill="#14b1e7" ' + K + '/><path d="M74 112v28" stroke="#fff" stroke-width="6" stroke-linecap="round"/></g>',
    set: function (r, lv) { show(r, 'n', lv); r.querySelector('.phones').style.display = lv === 0 ? '' : 'none'; },
    at: function (x) { return clamp(Math.round((Math.abs(x - 160) - 70) / 21), 4); }
  };

  // ---------------------------------------------------------------- the phone by the bed: pull the talk across the room
  O.phonebed = {
    svg: '<path class="mis" d="M8 126h22v74h170v54H30v28H8z" fill="var(--pop)" transform="translate(8 8)"/>' +
      '<path d="M8 118h24v164H8z" fill="#ff7a00" ' + K + '/><path d="M32 222h172v36H32z" fill="#ff7a00" ' + K + '/><path d="M184 258h20v24h-20z" fill="#ff7a00" ' + K + '/>' +
      '<path d="M32 200h172v24H32z" fill="#fff" ' + K + '/><path d="M38 200q-8-28 14-32 26-4 38 4 8 18-2 28z" fill="#fff" ' + K + '/>' +
      '<path d="M66 224q-6-36 18-50 28-14 52 2 22-20 46-4 24 12 22 52z" fill="#5a23c8" ' + K + '/><path d="M88 220q-4-24 10-40M124 220q-2-24 6-42M160 220q0-28 8-52M188 220q0-20-2-36" fill="none" stroke="#d9f24a" stroke-width="6" stroke-linecap="round"/>' +
      '<g class="waves">' + arcs(252, 172, [84, 112, 140, 168], 296, 352, 8).map(function (a) { return '<g data-n="' + a.n + '">' + a.svg + '</g>'; }).join('') + '</g>' +
      '<path d="M206 284h104" ' + K + '/><g transform="rotate(7 256 200)"><rect x="217" y="119" width="92" height="166" rx="17" fill="var(--pop)"/><rect x="209" y="112" width="92" height="166" rx="17" fill="var(--ink)"/><rect x="218" y="124" width="74" height="142" rx="9" fill="#ffe14d"/>' +
      '<g class="text"><path d="M226 140h48v28h-34l-9 10v-10h-5zM284 188v28h-5v10l-9-10h-32v-28z" fill="#2ccf74" stroke="var(--ink)" stroke-width="4" stroke-linejoin="round"/><path d="M235 154h30M247 202h27" stroke="var(--ink)" stroke-width="4" stroke-linecap="round"/><path d="M226 244h58" stroke="var(--ink)" stroke-width="9" stroke-linecap="round"/></g>' +
      '<g class="call"><circle cx="255" cy="180" r="29" fill="#2ccf74" ' + K + '/><path transform="translate(255 180) rotate(-45)" d="M-19-2q19-13 38 0l-1 9q-6 3-10 0l-1-5q-7-3-14 0l-1 5q-4 3-10 0z" fill="#fff" stroke="var(--ink)" stroke-width="3" stroke-linejoin="round"/><path d="M234 236v8M244 230v20M255 224v32M266 230v20M276 236v8" stroke="var(--ink)" stroke-width="5" stroke-linecap="round"/></g></g>',
    set: function (r, lv) { show(r, 'n', lv); r.querySelector('.text').style.display = lv === 0 ? '' : 'none'; r.querySelector('.call').style.display = lv === 0 ? 'none' : ''; },
    at: function (x, y) { return clamp(Math.round((Math.sqrt(Math.pow(x - 252, 2) + Math.pow(y - 172, 2)) - 56) / 28), 4); }
  };

  // ---------------------------------------------------------------- the dabba: what gets eaten in the room
  O.dabba = {
    svg: '<path class="mis" d="M34 176h252v24h-8l-12 92H54l-12-92h-8z" fill="var(--pop)" transform="translate(9 7)"/>' +
      '<g data-n="1"><path d="M50 58l8 8 9-8 9 8 9-8 9 8 9-8 9 8 9-8 6 142H46z" fill="#14b1e7" ' + K + '/><path d="M49 84h76" stroke-width="4" ' + K + '/><path d="M58 104q30-14 60 0v44q-30 14-60 0z" fill="#ffe14d" ' + K + '/><path d="M71 126q8-14 17 0t17 0" fill="none" stroke-width="6" ' + K + '/></g>' +
      '<g data-n="2"><path d="M178 88q-30-6-34-40 30-4 38 26 0-32 28-44 16 30-10 54 20-14 36 2-14 22-40 14z" fill="#2ccf74" ' + K + '/><path d="M150 96q24-22 62 0-4 66-31 110-27-44-31-110z" fill="#ff7a00" ' + K + '/><path d="M153 116h22M209 128h-22M160 148h16" fill="none" stroke-width="5" ' + K + '/></g>' +
      '<g data-n="3"><path d="M232 96q-6-34 24-40 34-2 32 36 0 34-18 50l-6 62h-18l-4-60q-10-22-10-48z" fill="#b5541c" transform="rotate(14 256 130)" ' + K + '/><path d="M252 74q12-8 20 2" fill="none" stroke="#ffd9a8" stroke-width="7" stroke-linecap="round" transform="rotate(14 256 130)"/>' +
      '<ellipse cx="218" cy="170" rx="31" ry="38" fill="#fff" ' + K + '/><circle cx="218" cy="174" r="15" fill="#ffc400" stroke-width="4" ' + K + '/></g>' +
      '<path d="M42 192h236l-12 98H54z" fill="#dfe6f2" ' + K + '/><path d="M28 176h264v22H28z" fill="#fff" ' + K + '/><path d="M70 214l7 60M88 214l5 60" stroke="#fff" stroke-width="8" stroke-linecap="round"/><path d="M58 248h204" stroke="var(--ink)" stroke-width="4"/>' +
      '<g class="lid"><path d="M36 176q4-46 58-50h132q54 4 58 50z" fill="#fff" ' + K + '/><path d="M60 158q8-16 32-18" fill="none" stroke="#dfe6f2" stroke-width="9" stroke-linecap="round"/><path d="M130 126q0-28 30-28t30 28" fill="none" stroke-width="19" ' + K + '/><path d="M130 126q0-28 30-28t30 28" fill="none" stroke="#dfe6f2" stroke-width="9"/></g>' +
      '<path class="lid" d="M144 164h32v48h-32z" fill="var(--hot)" ' + K + '/>',
    set: function (r, lv) { show(r, 'n', lv); each(r, '.lid', function (e) { e.style.display = lv > 0 ? 'none' : ''; }); },
    at: function (x) { return clamp(Math.round((x - 55) / 68), 3); }
  };

  // ---------------------------------------------------------------- label stars: drawn once, never moved by a finger
  O.kettle = { svg:
    '<path class="mis" d="M70 132q8-60 84-62 78 2 86 62l52-34 14 14-58 76q-6 70-92 72-88-2-94-74-4-30 8-54z" fill="var(--pop)" transform="translate(9 9)"/>' +
    '<path d="M78 112Q82 12 156 12t78 100" fill="none" stroke-width="21" ' + K + '/><path d="M78 112Q82 12 156 12t78 100" fill="none" stroke="#fff" stroke-width="10"/>' +
    '<path d="M232 152l52-60 20 14-58 90z" fill="#fff" ' + K + '/><path d="M58 186q0-88 98-90 96 2 96 90 0 66-96 68-98-2-98-68z" fill="#fff" ' + K + '/><path d="M58 186q0 66 98 68 96-2 96-68-40 26-96 26t-98-26z" fill="var(--hot)" ' + K + '/>' +
    '<ellipse cx="156" cy="100" rx="52" ry="13" fill="#fff" ' + K + '/><path d="M144 88q-4-20 12-20t12 20z" fill="var(--hot)" ' + K + '/><path d="M82 170q6-36 34-48" stroke="var(--ray)" stroke-width="11" fill="none" stroke-linecap="round"/>' +
    '<g fill="var(--ray)" stroke="var(--ink)" stroke-width="3"><path d="M156 222l5 9 10 1-7 7 2 10-10-5-10 5 2-10-7-7 10-1z"/></g>' +
    '<g transform="translate(258 206)"><path d="M0 0h46l-7 72H7z" fill="#fff" ' + K + '/><path d="M2 20h42l-5 50H7z" fill="#ff7a00"/><path d="M12 6l4 60M23 6v60M34 6l-4 60" stroke="var(--ink)" stroke-width="3"/><path d="M0 0h46l-7 72H7z" fill="none" ' + K + '/></g>' +
    '<g transform="translate(8 214)"><path d="M0 0h42l-7 64H7z" fill="#fff" ' + K + '/><path d="M2 18h38l-5 44H7z" fill="#ff7a00"/><path d="M11 6l4 52M21 6v52M31 6l-4 52" stroke="var(--ink)" stroke-width="3"/><path d="M0 0h42l-7 64H7z" fill="none" ' + K + '/></g>' +
    '<path class="steam" d="M298 78q-14-12 0-26t0-28M274 196q-9-8 0-17M26 204q-9-8 0-17" fill="none" stroke-width="6" ' + K + '/>' };
  O.bicycle = { svg:
    '<g class="mis" fill="none" stroke="var(--pop)" stroke-width="12" transform="translate(8 8)"><circle cx="78" cy="206" r="60"/><circle cx="244" cy="206" r="60"/></g>' +
    [78, 244].map(function (x) { var s = ''; for (var a = 0; a < 180; a += 30) { var p = polar(x, 206, 56, a), q = polar(x, 206, 56, a + 180); s += 'M' + p + 'L' + q; } return '<circle cx="' + x + '" cy="206" r="60" fill="#fff" stroke="var(--ink)" stroke-width="13"/><path d="' + s + '" stroke="var(--ink)" stroke-width="2.5"/><circle cx="' + x + '" cy="206" r="9" fill="var(--hot)" ' + K + '/>'; }).join('') +
    '<path d="M78 206l46-92h88l-52 92zM124 114l36 92M212 114l32 92M212 114l-10-36" fill="none" stroke="var(--ink)" stroke-width="19" stroke-linejoin="round" stroke-linecap="round"/><path d="M78 206l46-92h88l-52 92zM124 114l36 92M212 114l32 92M212 114l-10-36" fill="none" stroke="var(--hot)" stroke-width="9" stroke-linejoin="round" stroke-linecap="round"/>' +
    '<path d="M202 78q34-18 48 8" fill="none" stroke-width="10" ' + K + '/><path d="M92 90h54q10 0 8 10-22 10-42 6-20 6-20-16z" fill="var(--ink)"/><path d="M226 112h56l-7 42h-42z" fill="var(--ray)" ' + K + '/><path d="M228 126h52M231 140h46M245 112l2 42M263 112l-2 42" stroke="var(--ink)" stroke-width="3"/><path d="M238 110q-6-22 8-28 2 14 8 14 0-20 14-22-2 24 4 36z" fill="#2ccf74" stroke-width="4" ' + K + '/><circle cx="160" cy="206" r="16" fill="#fff" ' + K + '/><path d="M160 206l16 26h16" fill="none" stroke-width="8" ' + K + '/><path d="M20 278h280" ' + K + '/>' };
  O.lights = { svg: '<path d="M6 60Q80 150 160 80T314 60" fill="none" ' + K + '/><path d="M6 160Q80 250 160 180T314 160" fill="none" ' + K + '/>' +
    [[42, 98, 0], [94, 112, 1], [146, 92, 2], [200, 66, 3], [258, 64, 0], [42, 198, 2], [94, 212, 3], [146, 192, 0], [200, 166, 1], [258, 164, 2]].map(function (b) {
      var c = ['#e5252a', '#ffc400', '#14b1e7', '#2ccf74'][b[2]];
      return '<g transform="translate(' + b[0] + ' ' + b[1] + ')"><path d="M0 8c22 18 20 40 0 64c-20-24-22-46 0-64z" fill="var(--pop)" transform="translate(6 6)"/><path d="M0 8c22 18 20 40 0 64c-20-24-22-46 0-64z" fill="' + c + '" ' + K + '/><rect x="-9" y="-4" width="18" height="16" rx="3" fill="var(--ink)"/><path d="M-6 28q-4 12 2 22" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/></g>'; }).join('') };
  O.wheel = { svg: '<circle cx="169" cy="159" r="112" fill="none" stroke="var(--pop)" stroke-width="34"/><circle cx="160" cy="150" r="112" fill="none" stroke="var(--ink)" stroke-width="40"/><circle cx="160" cy="150" r="112" fill="none" stroke="#fff" stroke-width="28"/><circle cx="160" cy="150" r="112" fill="none" stroke="var(--hot)" stroke-width="28" stroke-dasharray="44 73.3" stroke-dashoffset="22"/><path d="M58 142q100-42 204 0l-6 26q-58-4-66 28l-10 60h-40l-10-60q-8-32-66-28z" fill="var(--hot)" ' + K + '/><circle cx="160" cy="170" r="27" fill="#fff" ' + K + '/>' };
  O.ticket = { svg: '<g transform="rotate(-11 160 150)"><path d="M29 84h276v44a24 24 0 0 0 0 48v44H29v-44a24 24 0 0 0 0-48z" fill="var(--pop)"/><path d="M20 74h276v44a24 24 0 0 0 0 48v44H20v-44a24 24 0 0 0 0-48z" fill="#fff" ' + K + '/><path d="M206 80v128" ' + K + ' stroke-dasharray="3 13"/><path d="M50 98h132v62H50z" fill="var(--hot)" ' + K + '/><path d="M64 160v-34h40v34M118 126h50v18h-50z" fill="#fff" stroke="var(--ink)" stroke-width="4"/><path d="M52 184h110" stroke-width="7" ' + K + '/><text x="250" y="168" font-size="60" text-anchor="middle" fill="var(--ink)">2</text></g>' };

  /** An object as an <svg> string. */
  TR.objectSvg = function (key, cls, box) { return '<svg class="obj ' + (cls || '') + '" viewBox="' + (box || '0 0 320 300') + '" aria-hidden="true" focusable="false">' + O[key].svg.replace(/(\d\.\d)00\b/g, '$1') + '</svg>'; };
  /** The arched name every label carries. */
  TR.arch = function (name) {
    return '<svg class="arch" viewBox="0 0 320 112" preserveAspectRatio="xMidYMin slice" aria-hidden="true"><defs><path id="arch" d="M16 92Q160 20 304 92"/></defs><path d="M-4-4h328v70Q160-4-4 66z" fill="var(--ink)"/><path d="M-6 54Q160-18 326 54v52Q160 34-6 106z" fill="var(--pop)" stroke="var(--ink)" stroke-width="5"/><text font-size="' + Math.min(42, 500 / name.length) + '" text-anchor="middle" fill="var(--ink)"><textPath href="#arch" startOffset="50%">' + name + '</textPath></text></svg>';
  };
  /** A framed label. inner = svg string. */
  TR.label = function (inner, cls) {
    return '<div class="label ' + (cls || '') + '"><div class="in">' + inner + '</div>' + ['a', 'b', 'c', 'd'].map(function (c) { return '<span class="corner ' + c + '">' + TR.star + '</span>'; }).join('') + '</div>';
  };
  TR.star = TR.star.replace(/(\d\.\d)00\b/g, '$1');
  /** The little matchbox that shows how far along you are: n matches in it, of max. */
  TR.matchbox = function (n, max) {
    var s = '', gap = 78 / max;
    for (var i = 0; i < max; i++) s += '<g opacity="' + (i < n ? 1 : .22) + '"><path d="M' + (9 + gap * (i + .5)) + ' 26V11" stroke="' + (i < n ? '#f4c27a' : 'var(--ink)') + '" stroke-width="' + Math.min(3.6, gap * .55) + '"/>' + (i < n ? '<circle cx="' + (9 + gap * (i + .5)) + '" cy="10" r="' + Math.min(3.8, gap * .55) + '" fill="#e5252a"/>' : '') + '</g>';
    return '<svg viewBox="0 0 96 36" aria-hidden="true"><path d="M4 3h88v30H4z" fill="#fff" stroke="var(--ink)" stroke-width="3.5"/>' + s + '<path d="M4 23h88v10H4z" fill="var(--hot)" stroke="var(--ink)" stroke-width="3.5"/></svg>';
  };
})();
