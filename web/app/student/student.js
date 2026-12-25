/* The student's side starts here: open the link, agree, pick a PIN, and go to whichever part is next. */
(function () {
  'use strict';
  var h = TR.h, S = TR.S, API = TR.API, state = null, busy = false;

  /** Any failed request ends here. A locked phone goes to the PIN; anything else is said out loud. */
  TR.oops = function (e) {
    busy = false;
    if (e && e.status === 401 && e.data.pin) return pinScreen(e.data.name);
    S.toast((e && e.message) || 'Something went wrong. Please try again.');
    if (e instanceof Error) throw e;
  };

  function load() {
    return API.state().then(route, function (e) {
      if (e.status === 401 && e.data.pin) return pinScreen(e.data.name);
      cover('kesar', 'Your hostel room', e.status === 404 ? 'This link doesn’t work.' : 'Can’t open your room.', [h('p', { class: 'under' }, e instanceof Error ? 'Something went wrong on this page.' : e.message)],
        e.status === 404 ? null : S.strike('Try again', load));
    });
  }
  function route(s) {
    state = s; busy = false;
    if (s.stage === 'submitted' || s.room) return TR.after.open(s, s.room ? 'room' : 'report');
    if (s.survey !== 'open') return closed();
    if (s.stage === 'started') return TR.survey.begin(s);
    if (s.stage === 'opted_out') return optedOut();
    return welcome();
  }

  /** One headline, the matchbox, one button. */
  function cover(ink, where, title, words, foot, back) {
    S.screen(ink, 'app', [S.bar(where, { back: back }), h('h1', { class: 'big' }, title), words, TR.art(S.cover(), 'stage show'), h('div', { class: 'dock' }, foot)], { cls: 'wel' });
  }

  function welcome() {
    cover('dawn', state.college, 'Find your match, ' + state.name + '.', [h('p', { class: 'under' }, 'One ordinary hostel day, about ' + TR.survey.minutes(state.seed) + ' minutes. No right answers. You leave with a report about you, and a roommate you can live with.')],
      [S.strike('Start', promise), h('p', { class: 'fine' }, 'Open until ' + TR.day(state.dates.closes) + '. You can stop and come back.')]);
  }

  // ------------------------------------------------------------------ who sees what, then age and PIN

  var EYE = '<path d="M4 20q16-19 32 0-16 19-32 0z" fill="#fff" stroke="var(--ink)" stroke-width="3.500"/><circle cx="20" cy="20" r="6" fill="var(--ink)"/>';
  var ICON = {
    room: '<path d="M9 4h22v32H9z" fill="var(--hot)" stroke="var(--ink)" stroke-width="3.500" stroke-linejoin="round"/><circle cx="25" cy="21" r="2.500" fill="#fff"/>',
    no: EYE + '<path d="M6 35L34 5" stroke="var(--hot)" stroke-width="5" stroke-linecap="round"/>',
    mate: '<g fill="var(--pop)" stroke="var(--ink)" stroke-width="3.500" stroke-linejoin="round"><path d="M4 36q0-14 10-14t10 14zM20 36q1-13 9-13t8 13z"/><circle cx="14" cy="13" r="7"/><circle cx="29" cy="15" r="6" fill="#fff"/></g>',
    page: '<path d="M8 4h18l7 7v25H8z" fill="#fff" stroke="var(--ink)" stroke-width="3.500" stroke-linejoin="round"/><path d="M14 17h13M14 23h13M14 29h8" stroke="var(--hot)" stroke-width="3"/>',
    way: '<path d="M4 20h30M24 9l11 11-11 11" fill="none" stroke="var(--hot)" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>'
  };
  function promise() {
    var line = function (k, b, t) { return h('li', {}, TR.art('<svg viewBox="0 0 40 40" aria-hidden="true">' + ICON[k] + '</svg>'), h('p', {}, h('b', {}, b), ' ', t)); };
    S.screen('dawn', 'page', [S.bar('Before you start', { back: state.stage === 'opted_out' ? optedOut : welcome }), h('h1', { class: 'big' }, 'Who sees what'), h('ul', { class: 'rules tell' },
      line('no', 'No one at your college reads your answers.', 'The office sees your room, its house rules and a few topics to talk about.'),
      line('room', 'What they’re for:', 'picking a roommate you’ll live well with, and drafting your room’s house rules.'),
      line('mate', 'Your roommate sees', 'your first name, the interests you both picked, and the house rules. Not what you answered.'),
      line('page', 'Your report is only for you.', 'You decide whether to show it to anyone.'),
      line('way', 'It’s your choice.', 'You get a room either way. To see, fix or delete your answers later, ask ' + state.contact + '.')),
    h('div', { class: 'dock' }, S.strike('Okay, next', lock), h('button', { class: 'quiet', type: 'button', onclick: function () { API.consent(false).then(route).catch(TR.oops); } }, 'No thanks, just give me a room'))]);
  }

  /** Four boxes over one real input, so the phone's number pad and pasting just work. */
  function pinField(id, secret, attrs) {
    var boxes = [0, 1, 2, 3].map(function () { return h('i', {}); });
    var input = h('input', Object.assign({ id: id, type: 'text', inputmode: 'numeric', pattern: '[0-9]*', maxlength: 4, autocomplete: 'off', oninput: function () {
      input.value = input.value.replace(/[^0-9]/g, ''); paint();
    } }, attrs));
    function paint() { boxes.forEach(function (b, i) { b.textContent = input.value[i] ? (secret ? '•' : input.value[i]) : ''; b.className = i === input.value.length ? 'next' : ''; }); }
    input.clear = function () { input.value = ''; paint(); input.focus(); };
    paint();
    return { input: input, el: h('div', { class: 'pin' + (secret ? ' secret' : '') }, input, h('span', { 'aria-hidden': 'true' }, boxes)) };
  }

  function lock() {
    var pin = pinField('newpin', false), ok = h('input', { type: 'checkbox', id: 'agree' });
    var age = function (v, t) { return h('label', {}, h('input', { type: 'radio', name: 'adult', value: v }), h('span', {}, t)); };
    var go = function (e) {
      e.preventDefault();
      var a = S.main.querySelector('[name=adult]:checked');
      if (!a) return S.toast('Tell us if you’re 18 yet.');
      if (pin.input.value.length !== 4) { pin.input.focus(); return S.toast('Pick a PIN of 4 digits.'); }
      if (!ok.checked) return S.toast('Tick the box if you’re okay with this.');
      if (busy) return; busy = true;
      API.consent(true, a.value === '1', pin.input.value).then(route).catch(TR.oops);
    };
    S.screen('gulabi', 'app', [S.bar('Before you start', { back: promise }), h('h1', { class: 'big' }, 'Lock it with a PIN'),
      h('form', { class: 'form', onsubmit: go },
        h('div', {}, h('label', { class: 'lab', for: 'newpin' }, 'Four digits you’ll remember'), pin.el, h('p', { class: 'fine' }, 'Even the office can’t open your answers with your link.')),
        h('fieldset', {}, h('legend', {}, 'Your age'), h('div', { class: 'choices two' }, age('1', '18 or older'), age('0', 'Under 18')),
          h('p', { class: 'fine' }, 'Under 18, the office asks your parent or guardian first. You can answer now, and we use it once they’ve said yes.')),
        h('label', { class: 'tick' }, ok, h('span', {}, 'I’m okay with my answers being used this way.')),
        h('div', { class: 'dock' }, S.strike('Begin my day', null)))], { cls: 'lock' });
  }

  function pinScreen(name) {
    var pin = pinField('pin', true, { 'aria-label': 'Your 4-digit PIN' });
    var go = function (e) { e.preventDefault(); API.unlock(pin.input.value).then(load, function (er) { pin.input.clear(); S.toast(er.message); }); };
    S.screen('jamun', 'app', [S.bar('Your hostel room'), h('h1', { class: 'big' }, 'Welcome back, ' + name + '.'), h('form', { class: 'form', onsubmit: go }, h('p', { class: 'under' }, 'Enter the PIN you picked at the start.'), pin.el,
      h('p', { class: 'fine' }, 'Forgot it? The hostel office can send you a fresh link. They still can’t see your answers.'), h('div', { class: 'dock' }, S.strike('Open', null)))], { cls: 'lock', keep: true });
    pin.input.focus();
  }

  // ------------------------------------------------------------------ no survey

  function optedOut() {
    S.screen('breeze', 'page', [S.bar(state.college), h('h1', { class: 'big' }, 'That’s fine, ' + state.name + '.'), h('p', { class: 'under' }, 'You’ll get a room without the survey. Rooms are out on ' + TR.day(state.dates.rooms_out) + '; this link will show yours.'),
      TR.art(S.cover(), 'cover'), h('div', { class: 'dock' }, S.strike('Changed my mind', promise)), TR.after.help(state)]);
  }
  function closed() {
    var soon = state.survey === 'setup';
    cover(soon ? 'dawn' : 'breeze', state.college, soon ? 'Not open yet.' : 'The survey has closed.', [h('p', { class: 'under' },
      soon ? 'Your college hasn’t opened the survey yet. Keep this link.' : 'You’ll still get a room. They’re out on ' + TR.day(state.dates.rooms_out) + ', and this link will show yours.')], h('p', { class: 'fine' }, 'Questions? Ask ' + state.contact + '.'));
  }

  TR.app = { load: load, _survey: TR.survey._session };
  load();
})();
