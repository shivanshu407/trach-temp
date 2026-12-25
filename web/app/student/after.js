/* After sending: the label and report, then the room. */
(function () {
  'use strict';
  var h = TR.h, S = TR.S, API = TR.API, state = null;
  var A = (TR.after = {});

  A.open = function (s, tab) { state = s; tab === 'room' ? room() : report(); };
  /** Straight after sending: the label drops in like a stamp. */
  A.reveal = function (s) { state = s; report(true); };

  function show(kids, ink, tab, cls) {
    S.screen(ink, 'page', kids, { tabs: true, cls: cls });
    TR.fill(document.getElementById('tabs'), [['report', 'My report', report], ['room', 'My room', room]].map(function (t) {
      return h('button', { type: 'button', 'aria-current': t[0] === tab ? 'page' : null, onclick: function () { t[2](); } }, t[1]);
    }));
  }
  function band(ink, title, kids, cls) { return h('section', { class: 'band field ink-' + ink + (S.light(ink) ? ' lit' : '') + ' ' + (cls || '') }, h('div', { class: 'in' }, title ? h('h2', {}, title) : null, kids)); }
  function when(k) { return TR.day(state.dates[k]); }

  // ------------------------------------------------------------------ report

  function report(fresh) {
    var r = state.report;
    if (!r) return show([band('kesar', null, [h('h1', { class: 'big' }, 'No report here.'), h('p', { class: 'under' },
      state.sealed ? 'The office replaced your link, so your earlier report stays closed. Your answers still count for your room.' : state.stage === 'submitted' ? 'The questions have changed since your report was made. Your room is still here.' : 'You skipped the survey, so there’s nothing to report. Your room is still here.')])], 'kesar', 'report', 'report');
    var p = r.persona, ink = TR.faceInk[p.id].replace('ink-', '');
    var first = h('section', { class: 'traits', id: 'read' });
    show([h('section', { class: 'hero' + (fresh === true && !TR.still() ? ' fresh' : '') }, h('p', { class: 'q' }, state.name + ', in a room you’re'), h('h1', { class: 'sr' }, p.name), TR.art(TR.label(TR.face(p.id, {}), 'card'), 'facebox'),
        h('div', { class: 'tear' }, h('p', {}, p.blurb),
          S.strike('Read my report', function () { document.querySelector('.traits').scrollIntoView({ behavior: TR.still() ? 'auto' : 'smooth' }); }), h('button', { class: 'quiet', type: 'button', onclick: function () { share(p); } }, 'Share my label'))),
      state.room ? null : h('p', { class: 'wait' }, state.guardian === 'pending' ? 'Your answers are in. The office will ask your parent or guardian before we use them. Rooms are out on ' + when('rooms_out') + '.'
        : 'Your answers are in. Rooms are out on ' + when('rooms_out') + ', and this link will show yours.'),
      band('dawn', 'How you come across', h('ul', { class: 'dials' }, r.traits.map(function (t) {
        return h('li', {}, h('h3', {}, h('small', {}, t.label), t.side), h('div', { class: 'scale', 'aria-hidden': 'true' }, h('span', {}, t.minus), h('span', {}, t.plus), TR.art(STICK, 'at')), h('p', {}, t.text));
      })), 'traits'),
      band('gulabi', 'What you bring, and the flip side', h('ol', { class: 'flips' }, r.strengths.map(function (s, i) {
        return h('li', {}, h('p', { class: 'lead' }, s), h('p', {}, h('b', {}, 'The flip side'), r.watch[i]), h('p', { class: 'try' }, h('b', {}, 'Try this'), r.tips[i]));
      }))),
      band('breeze', 'What a roommate would notice', [h('ul', { class: 'notice' }, r.footprint.map(function (f) {
        return h('li', {}, h('b', {}, f.label), h('span', { class: 'sticks', 'aria-hidden': 'true' }, [0, 1, 2, 3, 4].map(function (i) { return h('i', { class: f.level !== null && i <= f.level ? 'on' : '' }); })), h('em', {}, S.cap(f.word)));
      })), h('p', { class: 'fine' }, r.footprint_note)]),
      band('parrot', null, h('div', { class: 'pair' }, h('div', {}, h('h2', {}, 'Easy about living with you'), h('ul', { class: 'rules' }, r.easy.map(function (x) { return h('li', {}, x); }))),
        h('div', {}, h('h2', {}, 'What helps you'), h('ul', { class: 'rules' }, r.need.map(function (x) { return h('li', {}, x); }))))),
      band('jamun', 'Directions to explore', [h('ul', { class: 'kinds' }, r.careers.types.map(function (t) { return h('li', {}, h('b', {}, t.name), t.line); })),
        h('ul', { class: 'stamps' }, r.careers.paths.map(function (x) { return h('li', {}, x); })),
        r.careers.tries.length ? h('div', { class: 'tries' }, h('h3', {}, 'This year, try one'), h('ul', {}, r.careers.tries.map(function (t) { return h('li', {}, S.cap(t) + '.'); }))) : null, h('p', { class: 'fine' }, r.careers.note)]),
      band('kesar', null, [h('p', { class: 'fine' }, r.note), S.strike('Share my label', function () { share(p); }), h('p', { class: 'fine' }, 'The picture shows your label and nothing you answered.')], 'last')], ink, 'report', 'report');
    Array.prototype.forEach.call(S.main.querySelectorAll('.scale .at'), function (e, i) { e.style.left = (8 + (r.traits[i].score + 1) * 42) + '%'; });
  }
  var STICK = '<svg viewBox="0 0 42 64" aria-hidden="true"><path d="M21 62V20" stroke="var(--ink)" stroke-width="12"/><path d="M21 61V20" stroke="#f4c27a" stroke-width="6"/><ellipse cx="21" cy="15" rx="9" ry="12" fill="var(--hot)" stroke="var(--ink)" stroke-width="4"/></svg>';

  /** The phone's own share sheet where there is one; a picture to hold or download anywhere else. */
  function share(p) {
    TR.facePng(p.id, function (blob) {
      if (!blob) return S.toast('This browser can’t draw the picture. A screenshot works too.');
      var url = URL.createObjectURL(blob), file = new File([blob], 'my-room-label.png', { type: 'image/png' });
      var d = h('dialog', { 'aria-label': 'Your label as a picture' }, h('img', { src: url, alt: p.name + '. ' + p.line }),
        navigator.canShare && navigator.canShare({ files: [file] }) ? S.strike('Share', function () { navigator.share({ files: [file] }).catch(function () { /* closed again */ }); }) : null,
        h('a', { class: 'strike', href: url, download: 'my-room-label.png' }, 'Download'), h('button', { class: 'quiet', type: 'button', onclick: function () { d.close(); } }, 'Close'));
      d.addEventListener('close', function () { d.remove(); URL.revokeObjectURL(url); });
      document.body.appendChild(d); d.showModal();
    });
  }

  // ------------------------------------------------------------------ room

  function past(iso) { var d = iso.split('-'); return new Date(+d[0], d[1] - 1, +d[2]) < new Date(new Date().toDateString()); }
  function door(r) {
    var who = [state.name].concat(r.roommates).join(' & '), fit = function (max, width, s) { return Math.min(max, width / s.length); };
    var svg = TR.art('<svg class="face" viewBox="0 0 320 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g transform="translate(0 16)"><path d="M84 206L188 74M236 206L132 74" stroke="var(--ink)" stroke-width="25"/><path d="M84 206L188 74M236 206L132 74" stroke="#f4c27a" stroke-width="14"/><path class="fl" d="M169 15c31 40 46 65 37 96-6 25-25 37-48 37s-41-12-48-37c-8-35 25-40 59-96z" fill="#ff5a1f" stroke="var(--ink)" stroke-width="6"/><path class="fl" d="M160 72c14 20 20 32 17 46-3 12-9 18-17 18s-15-6-17-18c-3-16 9-24 17-46z" fill="#ffe14d"/></g>' +
      '<path d="M-60 214h440v100H-60z" fill="var(--hot)" stroke="var(--ink)" stroke-width="5"/><g text-anchor="middle" style="font-family:var(--show)"><text class="no" x="160" fill="#fff" stroke="var(--ink)" stroke-width="9" paint-order="stroke"></text><text class="who" x="160" y="362" fill="var(--ink)"></text></g></svg>', 'fill');
    var no = svg.querySelector('.no'), size = fit(86, 440, r.number), two = svg.querySelector('.who');
    no.textContent = r.number; no.setAttribute('font-size', size); no.setAttribute('y', 264 + size * .34);
    two.textContent = who; two.setAttribute('font-size', fit(35, 480, who));
    var l = TR.art(TR.label('', 'ink-dawn'), 'door');
    l.querySelector('.in').appendChild(svg.firstChild);
    return l;
  }

  // Every room gets the same list, so it says nothing about anyone's answers.
  var FIRST_NIGHT = ['Whose bed is okay to sit on?', 'One alarm or a few snoozes?', 'When someone calls home, does the other step out, or are earphones enough?', 'Who sweeps, and on which day?',
    'Who has the key when one of you is out?', 'Shared things like soap: split the cost or keep separate?', 'What changes in exam week?', 'If something bothers one of us, how do we say it?'];
  function firstNight() {
    var key = API.key + ':talked', done = [];
    try { done = JSON.parse(localStorage.getItem(key)) || []; } catch (e) { /* start afresh */ }
    return h('ul', { class: 'talk' }, FIRST_NIGHT.map(function (q, i) {
      return h('li', {}, h('label', {}, h('input', { type: 'checkbox', checked: done.indexOf(i) >= 0, onchange: function (e) {
        done = done.filter(function (x) { return x !== i; }); if (e.target.checked) done.push(i);
        try { localStorage.setItem(key, JSON.stringify(done)); } catch (x) { /* private mode */ }
      } }), h('span', {}, q)));
    }));
  }

  function room() {
    var r = state.room;
    if (!r) return show([h('section', { class: 'band' }, h('div', { class: 'in' }, h('h1', { class: 'big' }, 'Rooms are out on ' + when('rooms_out') + '.'), h('p', { class: 'under' }, 'Come back to this link then. You’ll see your room, your roommate’s first name and what you have in common.'),
      TR.art(S.cover(), 'cover'), help()))], 'breeze', 'room', 'room');
    var mates = r.roommates.length;
    show([h('section', { class: 'band hero' }, h('div', { class: 'in' }, h('h1', { class: 'sr' }, 'Room ' + r.number), door(r),
        h('p', { class: 'under' }, mates ? 'You and ' + S.names(r.roommates) + '. ' : 'You have this one to yourself for now. ', (past(state.dates.move_in) ? 'You moved in on ' : 'Move-in is ') + when('move_in') + '.'))),
      r.checkin.open && !r.checkin.done ? checkin(r) : null,
      r.shared.length ? band('jamun', 'You both picked', h('ul', { class: 'stamps' }, r.shared.map(function (s) { return h('li', {}, S.cap(s)); }))) : null,
      r.rules.length ? band('dawn', 'House rules to start with', [h('ul', { class: 'rules' }, r.rules.map(function (x) { return h('li', {}, x.text); })), h('p', { class: 'fine' }, 'They’re a starting point. Change anything you both agree on.'),
        r.promises.length ? h('div', { class: 'part' }, h('h3', {}, 'Your part'), h('p', {}, 'Only you see this. It’s what you said you could do.'), h('ul', {}, r.promises.map(function (p) { return h('li', {}, p + '.'); }))) : null,
        r.agreed ? h('p', { class: 'yes' }, r.all_agreed ? 'You’ve both said yes to these.' : 'You’ve said yes. Waiting for ' + S.names(r.roommates) + '.')
          : S.strike('I’m good with these', function () { API.agree().then(function (s) { state = s; room(); S.toast('Done. You can change any rule together, any time.'); }).catch(TR.oops); })]) : null,
      mates ? band('gulabi', 'Good first conversations', [r.talk.length ? h('ul', { class: 'bubbles' }, r.talk.map(function (t) { return h('li', {}, t.question); })) : null,
        h('h3', {}, 'The first-night list'), h('p', {}, 'The same eight for every room. Tick them off as you talk.'), firstNight()]) : null,
      band('breeze', null, [r.checkin.done ? [h('h2', {}, 'Check-in'), h('p', {}, 'Thanks, you’ve checked in. If something changes, write below.')]
        : r.checkin.open ? null : [h('h2', {}, 'Check-in'), h('p', {}, 'On ' + TR.day(r.checkin.opens) + ' we’ll ask how it’s going. It takes a minute, and it’s how small things stay small.')], help()], 'last')], 'chilli', 'room', 'room');
  }

  function radios(name, opts, cls) {
    return h('div', { class: cls }, opts.map(function (o) { return h('label', {}, h('input', { type: 'radio', name: name, value: o[0] }), h('span', {}, o[1])); }));
  }
  function checkin(r) {
    var mate = r.roommates.length === 1 ? r.roommates[0] : 'your roommates';
    var val = function (n) { var e = S.main.querySelector('[name="' + n + '"]:checked'); return e ? e.value : null; };
    var send = function (e) {
      e.preventDefault();
      if (!val('feeling') || !val('want')) return S.toast('Tell us how it’s going and what you’d like next.');
      var seen = {}; r.checkin.topics.forEach(function (t) { var v = val('t_' + t.topic); if (v !== null && v !== '') seen[t.topic] = +v; });
      API.checkin({ feeling: val('feeling'), want: val('want'), seen: seen }).then(function (s) { state = s; room(); S.toast('Thanks. That’s in.'); }).catch(TR.oops);
    };
    return band('parrot', 'How’s it going?', h('form', { class: 'form check', onsubmit: send },
      h('fieldset', {}, h('legend', { class: 'sr' }, 'How is it going'), radios('feeling', [['great', 'Great'], ['fine', 'Fine'], ['bumpy', 'Bumpy'], ['bad', 'Not good']], 'moods')),
      r.checkin.topics.map(function (t) { return h('fieldset', {}, h('legend', {}, t.question || 'With ' + mate + ', lately: ' + t.label.charAt(0).toLowerCase() + t.label.slice(1)), radios('t_' + t.topic, t.options.map(function (o, i) { return [i, S.cap(o)]; }).concat([['', 'Not sure']]), 'choices')); }),
      h('fieldset', {}, h('legend', {}, 'What would you like next?'), radios('want', [['nothing', 'Nothing, all good'], ['rules', 'Update the house rules'], ['talk', 'Someone to talk to us'], ['move', 'To change rooms']], 'choices')),
      h('p', { class: 'fine' }, 'Your roommate doesn’t see any of this. The office sees that a room needs attention, not who said what. If you ask to change rooms, they see your name so they can help.'), S.strike('Send', null)));
  }

  /** A message to the hostel office. */
  function help() {
    var box = h('textarea', { id: 'help', maxlength: 800, rows: 4 }), urgent = h('input', { type: 'checkbox', id: 'urgent' });
    return h('details', { class: 'help' }, h('summary', {}, 'Write to the hostel office'),
      h('form', { class: 'form', onsubmit: function (e) {
        e.preventDefault();
        API.help(box.value, urgent.checked).then(function () { box.value = ''; urgent.checked = false; S.toast('Sent to the hostel office.'); }).catch(TR.oops);
      } }, h('p', {}, 'Something wrong, or something the survey didn’t ask about, like food or smoke in the room? Tell them here.'), h('div', {}, h('label', { class: 'lab', for: 'help' }, 'Your message'), box, h('p', { class: 'fine' }, 'The office reads this with your name on it. Your roommate doesn’t see it.')),
        h('label', { class: 'tick' }, urgent, h('span', {}, 'It’s urgent')), h('p', { class: 'fine' }, 'If you feel unsafe, don’t wait for a reply. Go to ' + state.contact + ' or call 112.'), S.strike('Send', null)));
  }
  A.help = function (s) { state = s; return help(); };
})();
