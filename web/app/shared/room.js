/* The room: one SVG drawing that takes on the student's answers and the hour of the day.
   It shows what was said, literally and without comment. Nothing in it looks better or worse. */
(function () {
  'use strict';
  var TR = (window.TR = window.TR || {});

  // [sky top, sky bottom, wall, wall line] per part of the day; wall colours are applied to the page.
  var LIGHT = {
    morning: { hour: 6.75, sky: ['#ffd9a0', '#ffeccf'], wall: '#fbdcc9', shade: '#f0c0aa', sun: [38, 74, '#ff9d3b'] },
    afternoon: { hour: 14.5, sky: ['#7fcdee', '#cdeffa'], wall: '#f8d3ca', shade: '#e9b3a8', sun: [70, 44, '#fff3b0'] },
    evening: { hour: 19, sky: ['#6b4c9a', '#ff8f6b'], wall: '#eab4b4', shade: '#d3949a', sun: [34, 88, '#ffcf5c'] },
    night: { hour: 23.5, sky: ['#0e1b45', '#2d3f7d'], wall: '#7d6d92', shade: '#66587b', sun: [70, 46, '#f7f2d6'] },
    bedtime: { hour: 0.6, sky: ['#0a1436', '#1f2f66'], wall: '#6b6088', shade: '#574d72', sun: [48, 42, '#f7f2d6'] },
    party: { hour: 20.5, sky: ['#231a58', '#8d4c93'], wall: '#a9809f', shade: '#8f6886', sun: [72, 48, '#f7f2d6'] }
  };
  var SHEET = '#2e6fd0', SHEET2 = '#d63864';
  var SKIN = ['#8a5a3b', '#c48a5c', '#a56f47', '#d9a878'], HAIR = ['#1d1418', '#2b1a14', '#111', '#3a2418'],
    SHIRT = ['#ffb526', '#2e6fd0', '#137a4d', '#d63864'];

  function bed(x, sheet, dark) {
    return '<g transform="translate(' + x + ' 0)"><rect x="0" y="150" width="6" height="66" rx="2" fill="#5b3524"/>' +
      '<rect x="112" y="166" width="6" height="50" rx="2" fill="#5b3524"/><rect x="2" y="188" width="114" height="9" fill="#7a4a33"/>' +
      '<rect x="6" y="174" width="106" height="16" rx="6" fill="#fff"/><path d="M36 174h70q6 0 6 6v14q-40 8-76 0z" fill="' + sheet + '"/>' +
      '<path d="M36 174h16v22q-9-1-16-2z" fill="' + dark + '"/><rect x="9" y="166" width="25" height="12" rx="6" fill="#fff4e3"/>' +
      '<path d="M9 173q12 6 25 0v0q0 5-6 5H15q-6 0-6-5z" fill="#ecd8bd"/></g>';
  }
  function person(i, x, y) {
    return '<g class="guest g' + i + '" transform="translate(' + x + ' ' + y + ')"><path d="M-13 62V32q0-12 13-12t13 12v30z" fill="' + SHIRT[i] + '"/>' +
      '<rect x="-4" y="12" width="8" height="12" fill="' + SKIN[i] + '"/><circle r="11" cy="6" fill="' + SKIN[i] + '"/>' +
      '<path d="M-12 5q0-14 12-14T12 5q-3-6-8-6-8 2-16 6z" fill="' + HAIR[i] + '"/>' +
      '<path d="M-4 10q4 3.5 8 0" stroke="#3a1d12" stroke-width="1.4" fill="none" stroke-linecap="round"/></g>';
  }
  var BULB = ['#ffd45c', '#ff7f7f', '#7fd6ff', '#9be58a'];
  function bulbs(n) {
    var out = '<path d="M0 12Q66 40 133 14T266 14T400 12" fill="none" stroke="#3b2b33" stroke-width="1.5"/>';
    for (var i = 0; i < n; i++) {
      var x = 8 + i * (384 / (n - 1)), k = x / 133.33, f = k - Math.floor(k), sag = 4 * f * (1 - f) * (Math.floor(k) % 2 ? -9 : 13);
      out += '<g class="bulb" transform="translate(' + x.toFixed(1) + ' ' + (15 + sag).toFixed(1) + ')"><rect x="-1.5" y="-2" width="3" height="4" fill="#3b2b33"/>' +
        '<path class="glass" d="M0 1q5 4 0 11q-5-7 0-11z" fill="' + BULB[i % 4] + '"/></g>';
    }
    return out;
  }

  function drawing(nBulbs) {
    return '<svg viewBox="0 0 400 216" class="room" role="img" aria-label="A drawing of a hostel room that changes with your answers">' +
      '<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop class="sky0" offset="0"/><stop class="sky1" offset="1"/></linearGradient>' +
      '<radialGradient id="glow"><stop offset="0" stop-color="#ffe9a3" stop-opacity=".9"/><stop offset="1" stop-color="#ffe9a3" stop-opacity="0"/></radialGradient>' +
      '<clipPath id="pane"><rect x="22" y="34" width="68" height="78"/></clipPath><clipPath id="doorway"><path d="M340 76h52v140h-52z"/></clipPath></defs>' +
      // window with the usual grille
      '<rect x="16" y="28" width="80" height="90" rx="3" fill="#fff"/><g clip-path="url(#pane)"><rect x="22" y="34" width="68" height="78" fill="url(#sky)"/>' +
      '<circle class="sun" r="9"/><g class="stars" fill="#fff"><circle cx="32" cy="46" r="1"/><circle cx="52" cy="62" r="1.2"/><circle cx="82" cy="70" r="1"/><circle cx="40" cy="80" r=".8"/></g>' +
      '<path d="M22 112V96q8-10 17-4 5-14 18-6 8-9 16 0 8-5 17 4v22z" fill="#1e6b52"/></g>' +
      '<g stroke="#5f7780" stroke-width="1.8"><path d="M22 50h68M22 66h68M22 82h68M22 98h68"/><path d="M56 34v78" stroke="#fff" stroke-width="4"/></g><rect x="12" y="117" width="88" height="6" rx="2" fill="#fff"/><rect x="12" y="121" width="88" height="2" class="shade"/>' +
      // clock
      '<circle cx="124" cy="52" r="14" fill="#fff"/><circle cx="124" cy="52" r="14" fill="none" stroke="#0d5a62" stroke-width="3"/><g stroke="#10292d" stroke-linecap="round"><path class="hh" d="M124 52v-6.5" stroke-width="2.6"/><path class="mm" d="M124 52v-10" stroke-width="1.7"/></g>' +
      // fan
      '<path d="M228 0v18" stroke="#8a949b" stroke-width="4"/><g class="blades"><ellipse cx="196" cy="24" rx="28" ry="4" fill="#fff"/><ellipse cx="260" cy="24" rx="28" ry="4" fill="#e8eef0"/></g><ellipse cx="228" cy="23" rx="11" ry="6" fill="#b9c4c9"/><ellipse cx="228" cy="21" rx="11" ry="4.5" fill="#dfe6e9"/>' +
      '<g class="wind" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"><path d="M192 38q8 5 0 10"/><path d="M228 40q8 5 0 10"/><path d="M264 38q8 5 0 10"/></g>' +
      // shelf
      '<rect x="256" y="112" width="70" height="5" fill="#7a4a33"/><rect x="256" y="117" width="70" height="2" class="shade"/>' +
      '<g class="speaker"><rect x="260" y="89" width="17" height="23" rx="3" fill="#10292d"/><circle cx="268.5" cy="104" r="5" fill="#4d666a"/><circle cx="268.5" cy="95" r="2.5" fill="#4d666a"/></g>' +
      '<g class="notes" fill="#d63864"><g class="n1"><circle cx="286" cy="84" r="3"/><rect x="287.5" y="73" width="1.8" height="11"/></g><g class="n2"><circle cx="252" cy="78" r="3"/><rect x="253.5" y="67" width="1.8" height="11"/></g><g class="n3"><circle cx="298" cy="68" r="3"/><rect x="299.5" y="57" width="1.8" height="11"/></g><g class="n4"><circle cx="270" cy="70" r="3"/><rect x="271.5" y="59" width="1.8" height="11"/></g></g>' +
      '<g class="phones"><path d="M259 112v-7a10 10 0 0 1 20 0v7" fill="none" stroke="#10292d" stroke-width="3"/><rect x="256" y="103" width="6" height="9" rx="3" fill="#d63864"/><rect x="276" y="103" width="6" height="9" rx="3" fill="#d63864"/></g>' +
      '<g class="f1"><path d="M288 91l13-2 1 23h-13z" fill="#ffb526"/><path d="M289.5 97l12-1.500v7l-12 1z" fill="#d63864"/></g>' +
      '<g class="f2"><rect x="304" y="93" width="17" height="19" rx="3" fill="#c9d3d8"/><path d="M304 99h17M304 105.500h17" stroke="#8a979e" stroke-width="1.3"/><path d="M307 93q5.5-9 11 0" fill="none" stroke="#8a979e" stroke-width="2"/></g>' +
      '<g class="f3"><path d="M279 112q0-7 9-7t9 7z" fill="#c4502e"/><path d="M282 106q3-8 6 0zM288 106q3-8 6 0z" fill="#fff4e3"/></g>' +
      // door with friends
      '<path d="M334 70h64v146h-64z" fill="#7a4a33"/><path d="M340 76h52v140h-52z" fill="#33232d"/><g clip-path="url(#doorway)">' + person(3, 379, 122) + person(2, 353, 128) + person(1, 372, 146) + person(0, 356, 158) + '</g>' +
      '<path class="leaf" d="M340 76l40 0v140l-40 0z" fill="#b8683f"/><path class="leaf2" d="M346 88h28v46h-28zM346 146h28v56h-28z" fill="#a55a34"/><circle class="knob" cx="374" cy="150" r="2.5" fill="#ffb526"/>' +
      bed(8, SHEET, '#255cb0') + bed(210, SHEET2, '#b52a52') +
      // desk
      '<rect x="134" y="146" width="68" height="6" rx="1" fill="#8d5537"/><path d="M139 152h5v64h-5zM192 152h5v64h-5z" fill="#6c3f29"/><rect x="168" y="152" width="29" height="19" fill="#7a4a33"/><circle cx="182.5" cy="161" r="1.6" fill="#ffb526"/>' +
      '<path d="M144 144h27l3 2.500h-33z" fill="#8a949b"/><path d="M146 127h23v17h-23z" fill="#10292d"/><path class="screen" d="M148 129h19v13h-19z"/>' +
      '<circle class="lampglow" cx="187" cy="128" r="58" fill="url(#glow)"/><path d="M182 146h14M189 146l5-15-9-9" fill="none" stroke="#0d5a62" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M177 128l5-12 9 5q-3 8-14 7z" fill="#ffb526"/>' +
      // charger cable
      '<path class="cable" d="M197 160q14 34 26 20t14-10" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/><path class="cable0" d="M139 160q-14 22-20 12" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>' +
      '<rect class="cable0" x="112" y="164" width="6" height="10" rx="1.5" fill="#10292d"/><rect class="cable" x="236" y="161" width="6" height="10" rx="1.5" fill="#10292d"/>' +
      // alarm clock on the bed end
      '<g class="alarm"><circle cx="24" cy="142" r="8" fill="#d63864"/><circle cx="24" cy="142" r="5.5" fill="#fff"/><path d="M24 142v-3.500M24 142h2.5" stroke="#10292d" stroke-width="1.3"/><path d="M17 135l-3-2M31 135l3-2" stroke="#d63864" stroke-width="3" stroke-linecap="round"/><rect x="14" y="149" width="20" height="3" rx="1" fill="#7a4a33"/>' +
      '<g class="ring" stroke="#d63864" stroke-width="1.8" fill="none" stroke-linecap="round"><path d="M10 138q-3 4 0 8M38 138q3 4 0 8"/><path d="M6 135q-5 7 0 14M42 135q5 7 0 14"/></g></g>' +
      // things on the floor, one more per step
      '<g class="c1"><path d="M84 216q-3-13 8-14 4-6 10-1 12 1 9 15z" fill="#ffb526"/><path d="M92 202q5 6 2 14" stroke="#d98f00" stroke-width="1.5" fill="none"/></g>' +
      '<g class="c2"><path d="M148 216h30l-2-5h-26z" fill="#2e6fd0"/><path d="M150 211h25l-1-5h-22z" fill="#fff4e3"/><path d="M151 206h22l2-4h-22z" fill="#d63864"/></g>' +
      '<g class="c3"><path d="M216 216q-2-17 11-17t13 17z" fill="#137a4d"/><path d="M221 200q6-9 12 0" fill="none" stroke="#0c5636" stroke-width="2.5"/><rect x="222" y="207" width="12" height="6" rx="1" fill="#0c5636"/></g>' +
      '<g class="c4"><path d="M296 216q-1-9 9-10 4-7 11-1 12 0 10 11z" fill="#a9d3f0"/><path d="M118 216q0-7 7-7h6q6 2 7 7z" fill="#fff"/><path d="M118 214h20v2h-20z" fill="#d63864"/></g>' +
      '<g class="string">' + bulbs(nBulbs) + '</g></svg>';
  }

  /** TR.Room(el, bulbs): el gets the drawing. set({hour, light, levels, bulbs}). */
  TR.Room = function (el, nBulbs) {
    el.innerHTML = drawing(nBulbs || 26);
    var svg = el.firstChild, q = function (s) { return svg.querySelector(s); }, all = function (s) { return svg.querySelectorAll(s); };
    var show = function (s, on) { all(s).forEach(function (e) { e.style.opacity = on ? 1 : 0; }); };
    var api = {};
    api.set = function (o) {
      var L = LIGHT[o.light] || LIGHT.afternoon, lv = o.levels || {}, dark = /night|bedtime|party/.test(o.light);
      var at = function (k, d) { return lv[k] === undefined || lv[k] < 0 ? d : lv[k]; };
      q('.sky0').setAttribute('stop-color', L.sky[0]); q('.sky1').setAttribute('stop-color', L.sky[1]);
      var sun = q('.sun'); sun.setAttribute('cx', L.sun[0]); sun.setAttribute('cy', L.sun[1]); sun.setAttribute('fill', L.sun[2]);
      show('.stars', dark);
      document.documentElement.style.setProperty('--wall', L.wall);
      document.documentElement.style.setProperty('--wall-deep', L.shade);
      document.documentElement.classList.toggle('dark-wall', dark);
      var late = at('late_activity', -1), alarm = at('early_alarm', -1), hour = L.hour;
      if (o.light === 'night' && late >= 0) hour = [22.5, 23.25, 0.1, 1.1, 2][late];
      if (o.light === 'morning' && alarm >= 0) hour = [8.25, 7.5, 6.5, 5.5, 4.5][alarm];
      q('.hh').setAttribute('transform', 'rotate(' + (hour % 12) * 30 + ' 124 52)');
      q('.mm').setAttribute('transform', 'rotate(' + (hour % 1) * 360 + ' 124 52)');
      q('.lampglow').style.opacity = dark ? (late < 0 ? 0.6 : [0, .35, .6, .8, 1][late]) : 0;
      q('.screen').setAttribute('fill', dark && late !== 0 ? '#9fdcff' : '#33535a');
      var fan = at('fan_ac', 2);
      svg.style.setProperty('--spin', fan ? [0, 1.6, .9, .5, .28][fan] + 's' : '0s');
      svg.classList.toggle('still', !fan);
      show('.wind', fan >= 3);
      show('.alarm', true); show('.ring', false);
      if (alarm >= 2) all('.ring path')[0].parentNode.style.opacity = 1;
      if (all('.ring path')[1]) all('.ring path')[1].style.opacity = alarm >= 3 ? 1 : 0;
      var c = at('clutter', 0); [1, 2, 3, 4].forEach(function (i) { show('.c' + i, c >= i); });
      var a = at('in_room_audio', -1); show('.speaker', a !== 0); show('.phones', a === 0);
      [1, 2, 3, 4].forEach(function (i) { show('.n' + i, a >= i); });
      var f = at('food', 0); show('.f1', f >= 1); show('.f2', f >= 2); show('.f3', f >= 3);
      var b = at('borrowing', -1); show('.cable', b >= 2); show('.cable0', b === 0 || b === 1);
      var g = at('guests', 0); [0, 1, 2, 3].forEach(function (i) { show('.g' + i, g > i); });
      show('.leaf,.leaf2,.knob', !g);
      show('.string', o.bulbs !== undefined);
      all('.bulb').forEach(function (e, i) { e.classList.toggle('lit', i < (o.bulbs || 0)); });
    };
    return api;
  };
})();
