/* The student's side: agree -> your day -> this or that -> check -> report -> your room.
   Every screen offers all its options at once, and nothing on screen comments on an answer. */
(function () {
  'use strict';
  var h = TR.h, API = TR.API, D = SV.DATA.TRACH, DECK = TR.DECK, G = SV.game;
  var $ = function (id) { return document.getElementById(id); };
  var main = $('main'), bar = $('bar'), sceneEl = $('scene');
  var state = null, room = null, survey = null, deck = null, cardShown = 0, busy = false;

  // ------------------------------------------------------------------ page furniture

  var toastTimer;
  function toast(text) {
    var t = $('toast'); t.textContent = text; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.hidden = true; }, 6000);
  }
  function oops(e) { busy = false; if (e && e.status === 401 && e.data.pin) return pinScreen(e.data.name); toast((e && e.message) || 'Something went wrong. Please try again.'); if (e instanceof Error) throw e; }

  /** Replace the screen. look: 'survey' (drawing on top), 'calm' (words only) or 'sheet' (report, room). */
  function screen(look, kids, focus) {
    document.body.className = look === 'sheet' ? 'sheet' : '';
    main.className = look === 'calm' ? 'calm' : '';
    sceneEl.hidden = look !== 'survey';
    $('toast').hidden = true;
    TR.fill(main, kids);
    sceneEl.className = main.querySelector('.chips') ? 'small' : '';
    if (look === 'sheet') { var c = document.documentElement; c.classList.remove('dark-wall'); c.style.setProperty('--wall', '#f8d3ca'); }
    window.scrollTo(0, 0);
    var t = focus === false ? null : main.querySelector('h1,.ask');
    if (t) { t.tabIndex = -1; t.style.outline = 'none'; t.focus({ preventScroll: true }); }
  }
  function topbar(where, left, back) {
    TR.fill(bar, [back ? h('button', { class: 'back', type: 'button', 'aria-label': 'Go back one question', onclick: back }, '←') : null,
      h('span', { class: 'where' }, where), left ? h('span', { class: 'left' }, left) : null]);
  }
  function draw(o) { if (!room) room = TR.Room(sceneEl, DECK.cards.length); room.set(o); }

  var ICON = {
    eye: '<path d="M3 15q12-15 24 0-12 15-24 0z" fill="#fff"/><circle cx="15" cy="15" r="4.5" fill="#0d5a62"/><path d="M5 26L25 4" stroke="#ffb526" stroke-width="3" stroke-linecap="round"/>',
    bed: '<path d="M4 7v18M26 17v8M4 21h22" stroke="#ffb526" stroke-width="3" stroke-linecap="round"/><path d="M6 13h19q2 0 2 3v3H6z" fill="#fff"/>',
    mate: '<circle cx="10" cy="10" r="5" fill="#fff"/><circle cx="21" cy="11" r="4.5" fill="#ffb526"/><path d="M2 26q0-9 8-9t8 9zM19 26q0-5-2-8 11-2 11 8z" fill="#fff"/>',
    page: '<path d="M6 3h13l6 6v18H6z" fill="#fff"/><path d="M10 13h11M10 18h11M10 23h7" stroke="#0d5a62" stroke-width="2"/>',
    door: '<path d="M7 3h16v24H7z" fill="#ffb526"/><circle cx="19" cy="16" r="1.8" fill="#0d5a62"/><path d="M3 27h24" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>'
  };
  function icon(k) { return TR.art('<svg viewBox="0 0 30 30" aria-hidden="true">' + ICON[k] + '</svg>'); }

  // ------------------------------------------------------------------ start

  function load() { return API.state().then(route, function (e) {
    if (e.status === 401 && e.data.pin) return pinScreen(e.data.name);
    topbar('Your hostel room');
    draw({ light: 'evening' });
    screen('survey', [h('h1', {}, e.status === 404 ? "This link doesn't work" : "Can't open your room"), h('p', { class: 'lead', style: 'margin:12px 0 20px' }, e.message),
      e.status === 404 ? null : h('button', { class: 'btn', onclick: load }, 'Try again')]);
  }); }

  function route(s) {
    state = s; busy = false;
    if (s.stage === 'submitted' || s.room) return home(s.room ? 'room' : 'report');
    if (s.survey !== 'open') return closed();
    if (s.stage === 'started') return begin();
    if (s.stage === 'opted_out') return optedOut();
    return welcome();
  }

  function pinScreen(name) {
    topbar('Your hostel room');
    var pin = h('input', { class: 'pin', id: 'pin', type: 'password', inputmode: 'numeric', maxlength: 4, autocomplete: 'off', 'aria-label': 'Your 4-digit PIN' });
    var go = function (e) {
      e.preventDefault();
      API.unlock(pin.value).then(load, function (er) { pin.value = ''; pin.focus(); toast(er.message); });
    };
    draw({ light: 'evening', levels: { guests: 1 } });
    screen('survey', h('form', { onsubmit: go }, h('h1', {}, 'Welcome back, ' + name), h('p', { class: 'lead', style: 'margin:12px 0 18px' }, 'Enter the PIN you picked at the start.'),
      pin, h('div', { class: 'foot' }, h('button', { class: 'btn' }, 'Open')), h('p', { class: 'hint' }, "Forgot it? The hostel office can send you a fresh link. They still can't see your answers.")), false);
    pin.focus();
  }

  function minutes() { return Math.max(1, Math.round((new G.Session({ seed: state.seed }).remainingSeconds() + DECK.seconds) / 60)); }

  function welcome() {
    topbar(state.college);
    draw({ light: 'afternoon', levels: { guests: 1, food: 1, clutter: 1 } });
    screen('survey', [h('h1', {}, 'Hi ' + state.name + '. Let’s find your roommate.'),
      h('p', { class: 'lead', style: 'margin:12px 0 6px' }, 'You’ll walk through one ordinary day in the hostel. It takes about ' + minutes() + ' minutes, and there are no right answers.'),
      h('p', { class: 'lead' }, 'At the end you open a report about you: how you come across, what you’re good at, and directions to explore. It’s yours alone.'),
      h('div', { class: 'foot' }, h('button', { class: 'btn', onclick: promise }, 'Start')),
      h('p', { class: 'hint' }, 'Open until ' + TR.day(state.dates.closes) + '. You can stop and come back.')]);
  }

  function promise() {
    topbar('Before you start', null, welcome);
    var pin = h('input', { class: 'pin', id: 'newpin', type: 'text', inputmode: 'numeric', maxlength: 4, autocomplete: 'off', placeholder: '••••' });
    var ok = h('input', { type: 'checkbox', id: 'agree' });
    var line = function (ic, b, t) { return h('li', {}, icon(ic), h('span', {}, h('b', {}, b), ' ', t)); };
    var age = function (v, t) { return h('label', { class: 'pick' }, h('input', { type: 'radio', name: 'adult', value: v }), h('span', {}, t)); };
    var go = function (e) {
      e.preventDefault();
      var a = main.querySelector('[name=adult]:checked');
      if (!a) return toast('Tell us if you’re 18 yet.');
      if (!/^[0-9]{4}$/.test(pin.value)) { pin.focus(); return toast('Pick a PIN of 4 digits.'); }
      if (!ok.checked) return toast('Tick the box if you’re okay with this.');
      if (busy) return; busy = true;
      API.consent(true, a.value === '1', pin.value).then(route).catch(oops);
    };
    screen('calm', [h('h1', {}, 'Who sees what'), h('ul', { class: 'tell' },
      line('bed', 'What it’s for.', 'Your answers pick a roommate you’ll live well with, and draft the house rules for your room.'),
      line('eye', 'No one at your college reads your answers.', 'The office sees your room, its house rules and a few topics to talk about.'),
      line('mate', 'Your roommate sees', 'your first name, the interests you both picked, and the house rules. Not what you answered.'),
      line('page', 'Your report is only for you.', 'You decide whether to show it to anyone.'),
      line('door', 'It’s your choice.', 'You get a room either way. To see, fix or delete your answers later, ask ' + state.contact + '.')),
      h('form', { class: 'form', onsubmit: go },
        h('fieldset', {}, h('legend', {}, 'Your age'), h('div', { class: 'seg' }, age('1', '18 or older'), age('0', 'Under 18')),
          h('p', { class: 'hint' }, 'Under 18, the office asks your parent or guardian first. You can answer now, and we use it once they’ve said yes.')),
        h('div', {}, h('label', { class: 'lab', for: 'newpin' }, 'Pick a 4-digit PIN'), pin, h('p', { class: 'hint' }, 'It locks your answers. Even the office can’t open them with your link.')),
        h('label', { class: 'tick' }, ok, h('span', {}, 'I’m okay with my answers being used this way.')),
        h('div', { class: 'foot', style: 'margin:0' }, h('button', { class: 'btn' }, 'Begin my day'),
          h('button', { class: 'link', type: 'button', onclick: function () { API.consent(false).then(route).catch(oops); } }, 'No thanks, just give me a room')))]);
  }

  function optedOut() {
    topbar(state.college);
    draw({ light: 'afternoon', levels: { clutter: 1 } });
    screen('survey', [h('h1', {}, 'That’s fine, ' + state.name), h('p', { class: 'lead', style: 'margin:12px 0 20px' }, 'You’ll get a room without the survey. Rooms are out on ' + TR.day(state.dates.rooms_out) + '; this link will show yours.'),
      h('button', { class: 'btn', onclick: promise }, 'Changed my mind')]);
  }
  function closed() {
    topbar(state.college);
    var soon = state.survey === 'setup';
    draw({ light: soon ? 'morning' : 'night' });
    screen('survey', [h('h1', {}, soon ? 'Not open yet' : 'The survey has closed'), h('p', { class: 'lead', style: 'margin:12px 0' },
      soon ? 'Your college hasn’t opened the survey yet. Keep this link.' : 'You’ll still get a room. They’re out on ' + TR.day(state.dates.rooms_out) + ', and this link will show yours.'),
      h('p', { class: 'hint' }, 'Questions? Ask ' + state.contact + '.')]);
  }

  // ------------------------------------------------------------------ progress: on this phone and on the server

  var saveTimer, dirty = false;
  function payload() { return { answers: survey.log.answers, cards: deck.cards, quests: deck.quests, ms: deck.ms }; }
  function size(p) { return p ? (p.answers || []).length * 100 + Object.keys(p.cards || {}).length + (p.quests || []).length : -1; }
  function keep(now) {
    dirty = true;
    try { localStorage.setItem(API.key, JSON.stringify({ v: state.instrument + '/' + state.deck, at: Date.now(), p: payload() })); } catch (e) { /* private mode */ }
    clearTimeout(saveTimer);
    saveTimer = setTimeout(push, now ? 0 : 1800);
  }
  function push() {
    if (!dirty) return;
    dirty = false;
    API.save(payload()).catch(function (e) { dirty = true; if (e.status === 0) saveTimer = setTimeout(push, 15000); else if (e.status !== 400) oops(e); });
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden && survey && state && state.stage === 'started') push(); });

  function begin() {
    var saved = state.progress, mine = null;
    try { var x = JSON.parse(localStorage.getItem(API.key)); if (x && x.v === state.instrument + '/' + state.deck) mine = x.p; } catch (e) { /* nothing kept here */ }
    var p = size(mine) > size(saved) ? mine : saved;
    p = p || {};
    survey = new G.Session({ seed: state.seed, answers: p.answers || [] });
    deck = { cards: p.cards || {}, quests: p.quests || [], ms: p.ms || [] };
    next();
  }

  // ------------------------------------------------------------------ act 1: one ordinary day

  var HELLO = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', night: 'Night', bedtime: 'Bedtime' };
  function light() { var c = survey.chapter().index; return D.CHAPTERS[Math.min(c, 4)]; }
  function left(sec) { var m = Math.max(1, Math.round(sec / 60)); return 'about ' + m + ' min left'; }
  function cardsLeft() { return DECK.cards.filter(function (c) { return deck.cards[c.id] === undefined; }).length; }
  function deckSeconds() { return cardsLeft() * 5 + (DECK.quests.length - deck.quests.length) * 14; }

  function next() {
    var it = survey.next();
    if (it) return ask(it);
    if (!Object.keys(deck.cards).length && !deck.quests.length) return halfway();
    if (cardsLeft()) return card();
    if (deck.quests.length < DECK.quests.length) return quest();
    return review();
  }
  function answer(it, v) {
    try { survey.answer(it.id, v); } catch (e) { return toast('That answer didn’t fit. Please try again.'); }
    keep(); next();
  }
  function tap(btn, fn) {                      // show the choice for a moment, then move on
    if (busy) return; busy = true;
    btn.classList.add('on');
    setTimeout(function () { busy = false; fn(); }, TR.reduced() ? 0 : 170);
  }
  function goBack() {
    if (survey.reopened) { survey.reopen(null); return next(); }
    if (survey.log.answers.length) { survey.undo(); keep(); next(); }
  }

  function ask(it) {
    var ch = light();
    topbar(HELLO[ch], left(survey.remainingSeconds(false) + deckSeconds()), survey.log.answers.length ? goBack : null);
    var lv = Object.assign({}, survey.beh); if (it.topic && it.kind === 'behaviour') delete lv[it.topic];
    draw({ light: ch, levels: lv });
    ({ tolerance: it.meta.input === 'two_handle_ruler' ? ruler : single, bws: bws, firm_resolve: several, interests: several }[it.kind] || single)(it);
  }
  function head(it, small) { return [it.scene ? h('p', { class: 'scene-line' }, it.scene) : null, h('h1', { class: 'ask' }, it.prompt, small ? h('small', {}, small) : null)]; }

  function single(it) {
    var list = it.options.filter(function (o) { return o.value !== null; }), unsure = it.options.filter(function (o) { return o.value === null; })[0];
    screen('survey', [head(it), h('div', { class: 'opts pop' }, list.map(function (o) {
      return h('button', { class: 'opt', type: 'button', onmouseenter: null, onclick: function (e) {
        if (it.kind === 'behaviour') { var lv = Object.assign({}, survey.beh); lv[it.topic] = o.value; draw({ light: light(), levels: lv }); }
        tap(e.currentTarget, function () { answer(it, o.value); });
      } }, o.label);
    })), unsure ? h('button', { class: 'link skip', type: 'button', onclick: function () { answer(it, null); } }, unsure.label) : null]);
  }

  /** Two taps on one list: fine up to here, then okay up to here. Past that is a firm no. */
  function ruler(it) {
    var opts = it.options.filter(function (o) { return o.value !== null; }), top = opts.length - 1;
    function step(fine) {
      var second = fine !== null;
      screen('survey', [h('h1', { class: 'ask' }, it.prompt, h('small', {}, second ? 'And what’s the most you could live with? We’ll never place you past it.' : 'Tap the most you’d be fine with.')),
        h('div', { class: 'opts pop' }, opts.map(function (o, i) {
          var lab = o.label.charAt(0).toUpperCase() + o.label.slice(1);
          return h('button', { class: 'opt' + (second && i <= fine ? ' in' : ''), type: 'button', disabled: second && i < fine, onclick: function (e) {
            tap(e.currentTarget, function () {
              if (second) answer(it, [fine, i]); else if (i === top) answer(it, [i, i]); else step(i);
            });
          } }, second && i === top ? lab + ', anything is okay' : lab, second && i === fine ? h('span', { class: 'tag' }, 'Fine') : null);
        })), second ? h('button', { class: 'link skip', type: 'button', onclick: function () { step(null); } }, 'Change the first tap')
          : h('button', { class: 'link skip', type: 'button', onclick: function () { answer(it, null); } }, 'Not sure')]);
    }
    step(null);
  }

  function bws(it) {
    var most = null, btns, hint;
    btns = it.options.map(function (o) {
      return h('button', { class: 'opt', type: 'button', onclick: function (e) {
        var b = e.currentTarget;
        if (busy) return;
        if (most === o.value) { most = null; b.className = 'opt'; b.lastChild.remove(); hint.textContent = 'Tap the one that would bother you most.'; return; }
        if (most === null) { most = o.value; b.className = 'opt on'; b.appendChild(h('span', { class: 'tag' }, 'Most')); hint.textContent = 'Now tap the one that would bother you least.'; $('say').textContent = hint.textContent; return; }
        b.classList.add('least'); b.appendChild(h('span', { class: 'tag' }, 'Least'));
        tap(b, function () { answer(it, [most, o.value]); });
      } }, o.label);
    });
    hint = h('small', {}, 'Tap the one that would bother you most.');
    screen('survey', [h('h1', { class: 'ask' }, it.prompt, hint), h('div', { class: 'opts pop' }, btns)]);
  }

  function several(it) {
    var chosen = [], max = it.kind === 'firm_resolve' ? it.meta.budget : 99, done;
    var toggle = function (o) { return function (e) {
      var i = chosen.indexOf(o.value);
      if (i >= 0) chosen.splice(i, 1); else if (chosen.length < max) chosen.push(o.value); else return toast('Pick up to ' + max + '. Tap one to let it go.');
      e.currentTarget.classList.toggle('on', i < 0); e.currentTarget.setAttribute('aria-pressed', i < 0);
      done.textContent = it.kind === 'interests' && !chosen.length ? 'Skip this one' : 'Done'; done.disabled = max < 99 && chosen.length !== max;
    }; };
    done = h('button', { class: 'btn', type: 'button', disabled: max < 99, onclick: function () { answer(it, chosen); } }, max < 99 ? 'Done' : 'Skip this one');
    // The limit screen explains a choice, so its first sentence is the heading and the rest sits under it.
    var cut = it.prompt.indexOf('. ') + 1, top = max < 99 && cut ? [h('h1', { class: 'ask' }, it.prompt.slice(0, cut), h('small', {}, it.prompt.slice(cut + 1)))] : head(it);
    screen(max < 99 ? 'calm' : 'survey', [top, h('div', { class: max < 99 ? 'opts' : 'chips' }, it.options.map(function (o) {
      var l = o.label.charAt(0).toUpperCase() + o.label.slice(1);
      return h('button', { class: 'opt', type: 'button', 'aria-pressed': 'false', onclick: toggle(o) }, l);
    })), h('div', { class: 'foot', style: max < 99 ? '' : 'margin:0' }, done)]);
  }

  // ------------------------------------------------------------------ act 2: this or that

  function halfway() {
    topbar('Lights on', left(deckSeconds()), goBack);
    draw({ light: 'party', levels: survey.beh, bulbs: 4 });
    screen('survey', [h('h1', {}, 'That’s your room. Now, you.'), h('p', { class: 'lead', style: 'margin:12px 0' },
      'Twenty-six quick picks. Both sides are good company, so go with your first thought. Each pick lights a bulb, and your report opens when they’re all on.'),
      h('div', { class: 'foot' }, h('button', { class: 'btn', onclick: card }, 'Light the first one'))]);
  }
  function lit() { return DECK.cards.length - cardsLeft(); }

  function card(again) {
    var i = DECK.cards.findIndex(function (c) { return deck.cards[c.id] === undefined; });
    if (typeof again === 'number') i = again;
    if (i < 0) return next();
    var c = DECK.cards[i], old = deck.cards[c.id];
    topbar((i + 1) + ' of ' + DECK.cards.length, left(deckSeconds()), i ? function () { undoCard(i - 1); } : goBack);
    draw({ light: 'party', levels: survey.beh, bulbs: lit() });
    cardShown = performance.now();
    var pick = function (v) { return function (e) { tap(e.currentTarget, function () {
      deck.cards[c.id] = v; deck.ms[i] = Math.round(performance.now() - cardShown); keep(); next();
    }); }; };
    var b = function (v, strong, side) { return h('button', { type: 'button', class: (strong ? 'strong' : '') + (old === v ? ' on' : ''), onclick: pick(v),
      'aria-label': (strong ? 'Totally me: ' : 'A bit more me: ') + side }, strong ? 'Totally me' : 'A bit more me'); };
    screen('survey', [h('h1', { class: 'ask' }, c.stem), h('div', { class: 'two pop' },
      h('div', { class: 'side' }, h('p', {}, cap(c.left)), h('div', {}, b(0, true, c.left), b(1, false, c.left))), h('span', { class: 'or' }, 'or'),
      h('div', { class: 'side' }, h('p', {}, cap(c.right)), h('div', {}, b(3, true, c.right), b(2, false, c.right))))]);
  }
  function undoCard(i) { delete deck.cards[DECK.cards[i].id]; keep(); card(i); }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  function quest() {
    var q = deck.quests.length, chosen = [], go;
    topbar('Saturday ' + (q + 1) + ' of ' + DECK.quests.length, left(deckSeconds()), function () { if (q) deck.quests.pop(); else return undoCard(DECK.cards.length - 1); keep(); next(); });
    draw({ light: 'morning', levels: survey.beh, bulbs: DECK.cards.length });
    go = h('button', { class: 'btn', disabled: true, onclick: function () { deck.quests.push(chosen.slice()); keep(); next(); } }, q + 1 < DECK.quests.length ? 'Next Saturday' : 'Done');
    screen('survey', [h('h1', { class: 'ask' }, DECK.prompt), h('div', { class: 'picks pop' }, DECK.order[q].map(function (k) {
      var type = DECK.types[k];
      return h('button', { class: 'opt', type: 'button', 'aria-pressed': 'false', onclick: function (e) {
        var i = chosen.indexOf(type);
        if (i >= 0) chosen.splice(i, 1); else if (chosen.length < DECK.picks) chosen.push(type); else return toast('Two is the limit. Tap one to swap it out.');
        e.currentTarget.classList.toggle('on', i < 0); e.currentTarget.setAttribute('aria-pressed', i < 0);
        go.disabled = chosen.length !== DECK.picks;
      } }, DECK.quests[q][k]);
    })), go]);
  }

  // ------------------------------------------------------------------ check and send

  function review() {
    push();
    topbar('Last look', null, function () { deck.quests.pop(); keep(); next(); });
    var groups = {}, order = [];
    survey.summary().forEach(function (f) { if (f.topic && f.item_id) { if (!groups[f.topic]) { groups[f.topic] = []; order.push(f.topic); } groups[f.topic].push(f); } });
    var text = function (f) { return cap(f.text.replace('firm limit – the loosest rule you can accept: ', 'firm limit: ').replace('your promise if the room agrees: ', 'you’d keep to: ').replace('your ideal room rule: ', 'you’d like: ')); };
    var send = h('button', { class: 'btn', onclick: function () {
      if (busy) return; busy = true; send.disabled = true; clearTimeout(saveTimer); dirty = false;
      API.submit(payload()).then(function (s) { try { localStorage.removeItem(API.key); } catch (e) { /* fine */ } reveal(s); })
        .catch(function (e) { send.disabled = false; oops(e); });
    } }, 'Send and open my report');
    screen('calm', [h('h1', {}, 'Does this sound like a normal week?'), h('p', { class: 'lead', style: 'margin-top:10px' }, 'This is what your room gets built around. Open any line to change it.'),
      h('div', { class: 'sent' }, order.map(function (k) {
        return h('details', {}, h('summary', {}, h('span', {}, groups[k][0].label, h('small', {}, text(groups[k][0])))), h('div', { class: 'in' }, groups[k].map(function (f) {
          return h('button', { type: 'button', onclick: function () { try { survey.reopen(f.item_id); } catch (e) { return toast('That one can’t be changed on its own.'); } next(); } }, h('span', {}, text(f)), h('i', {}, 'Change'));
        })));
      })), h('div', { class: 'foot' }, send)]);
  }

  function reveal(s) {
    state = s; busy = false;
    if (TR.reduced() || !s.report) return home('report');
    topbar('');
    draw({ light: 'party', levels: survey.beh, bulbs: DECK.cards.length });
    screen('survey', [h('h1', {}, 'All lit. Turning the page…'), h('p', { class: 'lead', style: 'margin-top:12px' }, 'Your answers are in. Your report is opening.')]);
    setTimeout(function () { home('report'); }, 1500);
  }

  // ------------------------------------------------------------------ afterwards: report and room

  function home(tab) {
    var tabs = [['report', 'My report'], ['room', 'My room']].map(function (t) {
      return h('button', { type: 'button', 'aria-current': t[0] === tab ? 'page' : null, onclick: function () { home(t[0]); } }, t[1]);
    });
    TR.fill(bar, [h('span', { class: 'where' }, state.name), h('nav', { class: 'tabs', 'aria-label': 'Pages' }, tabs)]);
    screen('sheet', tab === 'room' ? roomPage() : reportPage());
  }
  function sec(title, kids) { return h('section', { class: 'sec wrap' }, h('h2', {}, title), kids); }

  function reportPage() {
    var r = state.report;
    if (!r) return h('div', { class: 'wrap sec' }, h('h1', {}, 'No report here'), h('p', { class: 'lead', style: 'margin-top:12px' },
      state.sealed ? 'The office replaced your link, so your earlier report stays closed. Your answers still count for your room.' : 'You skipped the survey, so there’s nothing to report. Your room is still here.'));
    var row = function (t, g, w, tip) { return h('li', {}, h('dl', {}, h('div', { class: 'g' }, h('dt', {}, 'What you bring'), h('dd', {}, g)), h('div', {}, h('dt', {}, 'The flip side'), h('dd', {}, w)), h('div', {}, h('dt', {}, 'Try this'), h('dd', {}, tip)))); };
    return [h('div', { class: 'hero' }, h('div', { class: 'wrap' }, h('div', { class: 'words' }, h('p', {}, state.name + ', in a room you’re'), h('h1', {}, r.persona.name), h('p', { class: 'line' }, r.persona.line), h('p', {}, r.persona.blurb)), TR.art(TR.object(r.persona.id), 'obj'))),
      state.room ? null : h('p', { class: 'wait' }, h('span', { class: 'wrap', style: 'display:block' }, state.guardian === 'pending'
        ? 'Your answers are in. The office will ask your parent or guardian before we use them. Rooms are out on ' + TR.day(state.dates.rooms_out) + '.'
        : 'Your answers are in. Rooms are out on ' + TR.day(state.dates.rooms_out) + ', and this link will show yours.')),
      sec('How you come across', r.traits.map(function (t) {
        return h('div', { class: 'dial' }, h('b', {}, t.label + ': ' + t.side.toLowerCase()), h('div', { class: 'ends' }, h('span', {}, t.minus), h('span', {}, t.plus)),
          h('div', { class: 'track' }, h('i', { style: 'left:' + (6 + (t.score + 1) * 44) + '%' })), h('p', {}, t.text));
      })),
      sec('Three things you’re good at, and their flip sides', h('ul', { class: 'flip' }, r.strengths.map(function (s, i) { return row(i, s, r.watch[i], r.tips[i]); }))),
      sec('What a roommate would notice', [h('ul', { class: 'foot5' }, r.footprint.map(function (f) {
        return h('li', {}, h('b', {}, f.label), h('span', { class: 'bar', 'aria-hidden': 'true' }, [0, 1, 2, 3, 4].map(function (i) { return h('i', { class: f.level !== null && i <= f.level ? 'f' : '' }); })), h('em', {}, f.word));
      })), h('p', { class: 'note' }, r.footprint_note)]),
      h('section', { class: 'sec wrap cols' }, h('div', {}, h('h2', {}, 'Easy about living with you'), h('ul', {}, r.easy.map(function (x) { return h('li', {}, x); }))),
        h('div', {}, h('h2', {}, 'What helps you'), h('ul', {}, r.need.map(function (x) { return h('li', {}, x); })))),
      h('section', { class: 'band' }, h('div', { class: 'wrap' }, h('h2', { style: 'margin-bottom:16px' }, 'Directions to explore'),
        h('ul', { class: 'types' }, r.careers.types.map(function (t) { return h('li', {}, h('b', {}, t.name), t.line); })),
        h('ul', { class: 'paths' }, r.careers.paths.map(function (p) { return h('li', {}, p); })),
        r.careers.tries.map(function (t, i) { return h('p', { style: 'margin-top:6px' }, (i ? 'Or ' : 'This year, ') + t + '.'); }), h('p', { class: 'note' }, r.careers.note))),
      h('section', { class: 'sec wrap' }, h('p', { class: 'note', style: 'margin-bottom:16px' }, r.note), h('button', { class: 'btn', onclick: function () { share(r); } }, 'Save my card as a picture'),
        h('p', { class: 'note', style: 'margin-top:8px' }, 'The card shows your type and nothing you answered.'))];
  }

  /** A square picture of the type, made in the browser. */
  function share(r) {
    var W = 1080, c = h('canvas', { width: W, height: W }), x = c.getContext('2d'), img = new Image();
    var F = '"Anek Latin",sans-serif';
    img.onload = function () {
      x.fillStyle = '#f8d3ca'; x.fillRect(0, 0, W, 700); x.fillStyle = '#ffb526'; x.fillRect(0, 700, W, 16); x.fillStyle = '#0d5a62'; x.fillRect(0, 716, W, W - 716);
      x.drawImage(img, 240, 70, 600, 585);
      x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '750 104px ' + F; x.fillText(r.persona.name, W / 2, 850, 980);
      x.font = '500 46px ' + F; var line = '', y = 925;
      r.persona.line.split(' ').forEach(function (w) { if (x.measureText(line + w).width > 900) { x.fillText(line.trim(), W / 2, y); y += 56; line = ''; } line += w + ' '; });
      x.fillText(line.trim(), W / 2, y);
      var url = c.toDataURL('image/png'), d = h('dialog', {}, h('h2', {}, 'Your card'), h('img', { src: url, alt: r.persona.name + '. ' + r.persona.line }), h('p', { class: 'note' }, 'Press and hold the picture to share it.'),
        h('div', { class: 'foot' }, h('a', { class: 'btn', href: url, download: 'my-room-type.png' }, 'Download'), h('button', { class: 'link', onclick: function () { d.close(); } }, 'Close')));
      d.addEventListener('close', function () { d.remove(); });
      document.body.appendChild(d); d.showModal();
    };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(TR.object(r.persona.id).replace('<svg ', '<svg width="600" height="585" '));
  }

  var CHECK = '<svg viewBox="0 0 26 26" aria-hidden="true"><circle cx="13" cy="13" r="12" fill="#0d5a62"/><path d="M7.5 13.500l4 4 7-8" fill="none" stroke="#ffb526" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function past(iso) { var d = iso.split('-'); return new Date(+d[0], d[1] - 1, +d[2]) < new Date(new Date().toDateString()); }
  function names(a) { return a.length ? a.join(' and ') : 'no one yet'; }

  function roomPage() {
    var r = state.room;
    if (!r) return h('div', { class: 'wrap sec' }, h('h1', {}, 'Rooms are out on ' + TR.day(state.dates.rooms_out)), h('p', { class: 'lead', style: 'margin-top:12px' }, 'Come back to this link then. You’ll see your room, your roommate’s first name and what you have in common.'), helpBox());
    return [h('div', { class: 'wrap' }, h('div', { class: 'key' }, h('p', {}, 'Your room'), h('h1', { class: 'no' }, r.number), h('p', { style: 'margin-top:8px' }, r.roommates.length ? 'You and ' + names(r.roommates) + '. ' : 'You have this one to yourself for now. ', (past(state.dates.move_in) ? 'You moved in on ' : 'Move-in is ') + TR.day(state.dates.move_in) + '.'))),
      r.checkin.open && !r.checkin.done ? checkin(r) : null,
      r.shared.length ? sec('You both picked', h('ul', { class: 'paths' }, r.shared.map(function (s) { return h('li', { style: 'background:#fff3d6' }, cap(s)); }))) : null,
      r.rules.length ? sec('House rules to start with', [h('ul', { class: 'rules' }, r.rules.map(function (x) { return h('li', {}, TR.art(CHECK), x.text); })),
        r.promises.length ? h('div', { class: 'hold' }, h('h3', {}, 'Your part'), h('p', { class: 'note', style: 'margin:2px 0 8px' }, 'Only you see this. It’s what you said you could do.'), h('ul', {}, r.promises.map(function (p) { return h('li', {}, p + '.'); }))) : null,
        h('div', { class: 'foot' }, r.agreed ? h('p', {}, h('b', {}, r.all_agreed ? 'You’ve both said yes to these.' : 'You’ve said yes. Waiting for ' + names(r.roommates) + '.'))
          : h('button', { class: 'btn', onclick: function () { API.agree().then(function (s) { state = s; home('room'); toast('Done. You can change any rule together, any time.'); }).catch(oops); } }, 'I’m good with these')),
        h('p', { class: 'note', style: 'margin-top:8px' }, 'They’re a starting point. Change anything you both agree on.')]) : null,
      r.talk.length && r.roommates.length ? sec('Good first conversations', h('ul', { class: 'bubble' }, r.talk.map(function (t) { return h('li', {}, t.question); }))) : null,
      r.checkin.done ? sec('Check-in', h('p', {}, 'Thanks, you’ve checked in. If something changes, write below.')) : r.checkin.open ? null : sec('Check-in', h('p', {}, 'On ' + TR.day(r.checkin.opens) + ' we’ll ask how it’s going. It takes a minute, and it’s how small things stay small.')),
      h('div', { class: 'wrap' }, helpBox())];
  }

  function radios(name, opts, cls) {
    return h('div', { class: cls }, opts.map(function (o) { return h('label', { class: 'pick' }, h('input', { type: 'radio', name: name, value: o[0] }), h('span', {}, o[1])); }));
  }
  function checkin(r) {
    var mate = r.roommates.length === 1 ? r.roommates[0] : 'your roommates';
    var val = function (n) { var e = main.querySelector('[name="' + n + '"]:checked'); return e ? e.value : null; };
    var go = function (e) {
      e.preventDefault();
      if (!val('feeling') || !val('want')) return toast('Tell us how it’s going and what you’d like next.');
      var seen = {}; r.checkin.topics.forEach(function (t) { var v = val('t_' + t.topic); if (v !== null && v !== '') seen[t.topic] = +v; });
      API.checkin({ feeling: val('feeling'), want: val('want'), seen: seen }).then(function (s) { state = s; home('room'); toast('Thanks. That’s in.'); }).catch(oops);
    };
    return sec('How’s it going?', h('form', { class: 'form', onsubmit: go },
      h('fieldset', {}, h('legend', { class: 'sr' }, 'How is it going'), radios('feeling', [['great', 'Great'], ['fine', 'Fine'], ['bumpy', 'Bumpy'], ['bad', 'Not good']], 'moods'),
        h('p', { class: 'hint' }, 'Your roommate doesn’t see any of this. The office sees that a room needs attention, not who said what. If you ask to change rooms, they see your name so they can help.')),
      r.checkin.topics.map(function (t) { return h('fieldset', {}, h('legend', {}, 'With ' + mate + ', lately: ' + t.label.charAt(0).toLowerCase() + t.label.slice(1)), radios('t_' + t.topic, t.options.map(function (o, i) { return [i, cap(o)]; }).concat([['', 'Not sure']]), 'stackopt')); }),
      h('fieldset', {}, h('legend', {}, 'What would you like next?'), radios('want', [['nothing', 'Nothing, all good'], ['rules', 'Update the house rules'], ['talk', 'Someone to talk to us'], ['move', 'To change rooms']], 'stackopt')),
      h('div', {}, h('button', { class: 'btn' }, 'Send'))));
  }

  function helpBox() {
    var box = h('textarea', { id: 'help', maxlength: 800 }), urgent = h('input', { type: 'checkbox', id: 'urgent' });
    return h('details', { style: 'margin:36px 0 50px;border-top:1px solid var(--line);padding-top:8px' }, h('summary', { style: 'min-height:44px;font-weight:650;cursor:pointer' }, 'Something wrong? Write to the hostel office'),
      h('form', { class: 'form', onsubmit: function (e) {
        e.preventDefault();
        API.help(box.value, urgent.checked).then(function () { box.value = ''; toast('Sent to the hostel office.'); }).catch(oops);
      } }, h('div', {}, h('label', { class: 'lab', for: 'help' }, 'What’s happening?'), box, h('p', { class: 'hint' }, 'The office reads this with your name on it. Your roommate doesn’t see it.')),
        h('label', { class: 'tick' }, urgent, h('span', {}, 'It’s urgent')), h('p', { class: 'hint', style: 'margin:0' }, 'If you feel unsafe, don’t wait for a reply. Go to ' + state.contact + ' or call 112.'), h('div', {}, h('button', { class: 'btn' }, 'Send'))));
  }

  TR.app = { load: load, _survey: function () { return survey; } };
  load();
})();
