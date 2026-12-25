/* The survey: one ordinary day, then this or that, then Saturdays, then a last look.
   Every question fits one phone screen, and nothing on screen comments on an answer. */
(function () {
  'use strict';
  var h = TR.h, S = TR.S, API = TR.API, D = SV.DATA.TRACH, DECK = TR.DECK, G = SV.game;
  var state = null, survey = null, deck = null, shownAt = 0, told = false, last = {};
  var L = (TR.survey = {});

  // ------------------------------------------------------------------ progress: on this phone and on the server

  var saveTimer, dirty = false, offline = false;
  function payload() { return { answers: survey.log.answers, cards: deck.cards, quests: deck.quests, ms: deck.ms }; }
  function size(p) { return p ? (p.answers || []).length * 100 + Object.keys(p.cards || {}).length + (p.quests || []).length : -1; }
  function keep() {
    dirty = true;
    try { localStorage.setItem(API.key, JSON.stringify({ v: state.instrument + '/' + state.deck, p: payload() })); } catch (e) { /* private mode */ }
    clearTimeout(saveTimer); saveTimer = setTimeout(push, 1800);
  }
  function push() {
    clearTimeout(saveTimer);
    if (!dirty) return;
    dirty = false;
    API.save(payload()).then(function () { offline = false; }, function (e) {
      if (e.status === 0) { dirty = offline = true; saveTimer = setTimeout(push, 15000); }
      else if (e.status !== 400) { dirty = true; TR.oops(e); }
    });
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden && survey) push(); });
  addEventListener('online', function () { if (survey) push(); });

  L.begin = function (s) {
    var mine = null;
    state = s;
    try { var x = JSON.parse(localStorage.getItem(API.key)); if (x && x.v === s.instrument + '/' + s.deck) mine = x.p; } catch (e) { /* nothing kept here */ }
    var p = (size(mine) > size(s.progress) ? mine : s.progress) || {};
    survey = new G.Session({ seed: s.seed, answers: p.answers || [] });
    deck = { cards: p.cards || {}, quests: p.quests || [], ms: p.ms || [] };
    next();
    if (size(p) > 0) S.toast('Picked up where you left off.');
  };
  L.minutes = function (seed) { return Math.max(1, Math.round((new G.Session({ seed: seed }).remainingSeconds() + DECK.seconds) / 60)); };
  L._session = function () { return survey; };

  // ------------------------------------------------------------------ moving along

  function cardsLeft() { return DECK.cards.filter(function (c) { return deck.cards[c.id] === undefined; }).length; }
  function deckSeconds() { return cardsLeft() * 5 + (DECK.quests.length - deck.quests.length) * 14; }
  function left(sec) { return offline ? 'Offline, saved here' : Math.max(1, Math.round(sec / 60)) + ' min left'; }
  function dayLeft() { return left(survey.remainingSeconds(false) + deckSeconds()); }

  function next() {
    var it = survey.next();
    if (it) return ask(it);
    if (!Object.keys(deck.cards).length && !deck.quests.length) return halfway();
    if (cardsLeft()) return card();
    if (deck.quests.length < DECK.quests.length) return quest();
    return review();
  }
  function answer(it, v) {
    var before = survey.chapter(), again = survey.reopened;
    try { survey.answer(it.id, v); } catch (e) { return S.toast('That answer didn’t fit. Please try again.'); }
    keep();
    var now = survey.chapter();
    if (!again && now.index !== before.index && (now.index === 3 || now.index === 4)) return struck(now.index, now.done);
    next();
  }
  function goBack() {
    if (survey.reopened) { survey.reopen(null); return next(); }
    if (survey.log.answers.length) { survey.undo(); keep(); next(); }
  }

  var HELLO = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', night: 'Night', bedtime: 'Bedtime' };
  var ALL = D.TOPICS.length;
  function bar() {
    var c = survey.chapter();
    return S.bar(survey.reopened ? 'Change this' : HELLO[D.CHAPTERS[Math.min(c.index, 4)]], { back: survey.log.answers.length ? goBack : null,
      note: survey.reopened ? null : dayLeft(), done: c.done, of: ALL });
  }
  function screen(ink, kids, o) { S.screen(ink, 'app', kids, o); }

  function struck(chapter, done) {
    var end = chapter === 4;
    screen('kesar', [bar(), h('h1', { class: 'big' }, end ? 'That’s your day.' : 'Evening’s done.'), TR.art(S.matches(done, ALL, end ? 'all of them lit' : 'matches lit'), 'stage show'),
      h('div', { class: 'dock' }, h('p', { class: 'under' }, end ? 'Next: which of these things get to you, and which don’t.' : 'Lights off next. The night has the last few.'), S.strike('Keep going', next))], { cls: 'done' });
  }

  // ------------------------------------------------------------------ act 1: one ordinary day

  function ask(it) {
    var kind = it.kind;
    if (kind === 'behaviour') return habit(it);
    if (kind === 'tolerance' && it.meta.input === 'two_handle_ruler') return told || Object.keys(survey.tol).length ? limit(it) : explain(it);
    if (kind === 'bws') return bothers(it);
    if (kind === 'interests') return interests(it);
    if (kind === 'firm_resolve') return keepLimits(it);
    return list(it);
  }
  function real(it) { return it.options.filter(function (o) { return o.value !== null; }); }
  function unsure(it) {
    var o = it.options.filter(function (x) { return x.value === null; })[0];
    return o ? h('button', { class: 'quiet', type: 'button', onclick: function () { if (S.free()) answer(it, null); } }, o.label) : h('span', {});
  }
  function heading(it) { return h('h1', { class: 'q' }, it.scene ? h('span', { class: 'scene' }, it.scene) : null, it.prompt); }

  /** The object is the answer: turn the hand, pile the chair, or tap a step. */
  function control(it, mode, opts, value, sub) {
    var t = TR.topic(it.topic), drawing = TR.art(TR.label(TR.arch(t.name) + TR.objectSvg(t.object, '', '14 -8 292 312')), 'fill');
    var steps = h('div', { class: 'steps', 'aria-label': it.prompt }), ribbon = h('div', { class: 'ribbon' }), now = value;
    var ok = S.strike(mode === 'two' ? 'My limit' : 'That’s me', function () { answer(it, now); }, { disabled: value === undefined });
    screen(t.ink, [bar(), sub ? [h('h1', { class: 'q' }, it.prompt), sub] : heading(it), h('div', { class: 'stage enter' }, drawing), ribbon,
      h('div', { class: 'dock' }, steps, h('div', { class: 'row' }, unsure(it), ok))]);
    TR.objectControl({ svg: drawing.querySelector('.obj'), steps: steps, ribbon: ribbon, object: t.object, mode: mode, options: opts, value: value,
      empty: mode === 'two' ? 'Fine up to…' : 'You choose', onchange: function (v, fine) {
        now = v; ok.disabled = v === null;
        if (sub) sub.textContent = v !== null ? (v[1] === opts.length - 1 ? 'Anything here is okay with you.' : 'Crossed out is a no. We’ll never place you past it.')
          : fine !== null ? 'Now the most you could live with. It can be the same one.' : FIRST;
      } });
    S.measure();
  }
  var FIRST = 'Tap the most you’d be fine with.';
  function habit(it) {
    var old = survey.beh[it.topic];
    control(it, 'one', real(it).map(function (o) { return { short: TR.shortAnswer(o.label), full: o.label }; }), old >= 0 ? old : undefined);
  }
  function limit(it) {
    var old = survey.tol[it.topic];
    control(it, 'two', real(it).map(function (o) { return { short: S.cap(o.label), full: S.cap(o.label) }; }), old || undefined, h('p', { class: 'sub', 'aria-live': 'polite' }, FIRST));
  }

  /** Before the first limit: what fine, okay and no mean. */
  function explain(it) {
    var row = function (cls, name, text) { return h('li', {}, h('b', { class: cls }, name), h('span', {}, text)); };
    screen(TR.topic(it.topic).ink, [bar(), h('h1', { class: 'big' }, 'Now it’s your roommate’s turn.'), h('p', { class: 'under' }, 'Same things, done by someone else. You tap twice: the most you’d be fine with, then the most you could live with.'),
      h('ul', { class: 'bands enter' }, row('fine', 'Fine', 'It wouldn’t bother you.'), row('okay', 'Okay', 'Not your favourite, but you’d live with it.'), row('no', 'No', 'Your limit. We’ll never place you past it.')),
      h('div', { class: 'dock' }, h('p', { class: 'under' }, 'Save the no for what you really couldn’t live with. Fewer limits leave more people to choose from.'), S.strike('Got it', function () { told = true; limit(it); }))]);
  }

  /** A short question with its answers one under the other. Tapping one moves on. */
  function list(it) {
    var key = it.topic || (it.meta.check === 'sleep' ? 'late_activity' : it.meta.check && it.meta.check.split(':')[1]), t = key ? TR.topic(key) : null;
    var level = it.meta.norm !== undefined ? it.meta.norm : key && survey.beh[key] >= 0 ? survey.beh[key] : undefined;
    var rows = h('div', { class: 'answers' }, real(it).map(function (o) {
      return h('button', { type: 'button', onclick: function (e) { var b = e.currentTarget; S.once(function () { b.classList.add('on'); TR.tick(18); return 240; }, function () { answer(it, o.value); }); } }, S.cap(o.label));
    }));
    screen(t ? t.ink : 'kesar', [bar(), heading(it), h('div', { class: 'stage enter' }, TR.art(TR.label(t ? '' : TR.objectSvg('kettle')), 'fill')), h('div', { class: 'dock' }, rows, unsure(it))]);
    if (t) S.main.querySelector('.label>.in').appendChild(TR.objectAt(key, level).firstChild);
  }

  /** Four things, two taps: bothers me most, bothers me least. */
  function bothers(it) {
    var most = null, sub = h('p', { class: 'sub', 'aria-live': 'polite' }, 'Tap the one that would bother you most.');
    var mark = function (b, text) { b.setAttribute('aria-pressed', 'true'); b.appendChild(h('em', { class: text === 'Most' ? 'most' : 'least' }, text)); };
    screen('chilli', [bar(), h('h1', { class: 'q' }, it.prompt), sub, h('div', { class: 'four enter' }, it.options.map(function (o) {
      var b = h('button', { type: 'button', 'aria-pressed': 'false', class: 'ink-' + TR.topic(o.value).ink, onclick: function () {
        if (!S.free()) return;
        if (most === o.value) { most = null; b.setAttribute('aria-pressed', 'false'); b.lastChild.remove(); sub.textContent = 'Tap the one that would bother you most.'; return; }
        if (most === null) { most = o.value; mark(b, 'Most'); TR.tick(); sub.textContent = 'And the one that would bother you least.'; return; }
        S.once(function () { mark(b, 'Least'); TR.tick(18); return 380; }, function () { answer(it, [most, o.value]); });
      } }, TR.objectAt(o.value, undefined, 'mini'), h('strong', {}, o.label));
      return b;
    }))]);
  }

  /** Pick several. o: {max, exact, done(chosen) -> button text} */
  function many(options, o) {
    var chosen = [], go, box = h('div', { class: o.cls }, options.map(function (x, i) {
      return h('button', { type: 'button', 'aria-pressed': 'false', class: x.cls, onclick: function (e) {
        var at = chosen.indexOf(x.value);
        if (at >= 0) chosen.splice(at, 1); else if (chosen.length < o.max) chosen.push(x.value); else return S.toast('Up to ' + o.max + '. Tap one to swap it out.');
        TR.tick(); e.currentTarget.setAttribute('aria-pressed', at < 0);
        paint();
      } }, x.art, x.label);
    }));
    function paint() { go.firstChild.textContent = o.text(chosen.length); go.disabled = !!o.exact && chosen.length !== o.max; }
    go = S.strike('', function () { o.done(chosen.slice()); });
    paint();
    return [box, h('div', { class: 'dock' }, go)];
  }
  function interests(it) {
    screen('gulabi', [bar(), h('h1', { class: 'q ask' }, it.prompt), many(it.options.map(function (o) { return { value: o.value, label: S.cap(o.label) }; }),
      { cls: 'stamps pick enter', max: 99, text: function (n) { return n ? 'These ' + n : 'None of these'; }, done: function (v) { answer(it, v); } })]);
  }
  function keepLimits(it) {
    var n = it.meta.budget, cut = it.prompt.indexOf('. ') + 1;
    screen('parrot', [bar(), h('h1', { class: 'q' }, it.prompt.slice(0, cut)), h('p', { class: 'sub' }, it.prompt.slice(cut + 1)), many(it.options.map(function (o) { return { value: o.value, label: h('strong', {}, o.label), art: TR.objectAt(o.value, undefined, 'mini'), cls: 'ink-' + TR.topic(o.value).ink }; }),
      { cls: 'four eight' + (n < it.options.length && it.options.length > 8 ? ' nine' : '') + ' enter', max: n, exact: true, text: function (k) { return k + ' of ' + n; }, done: function (v) { answer(it, v); } })]);
  }

  // ------------------------------------------------------------------ act 2: this or that

  function halfway() {
    screen('chilli', [S.bar('This or that', { back: goBack, note: left(deckSeconds()), done: 0, of: ALL }), h('h1', { class: 'big' }, 'That’s your room. Now, you.'), TR.art(S.cover(), 'stage show'),
      h('div', { class: 'dock' }, h('p', { class: 'under' }, DECK.cards.length + ' quick picks. Both sides are good company, so go with your first thought. They light up your report.'), S.strike('Strike the first', card))]);
  }
  var STICK = '<svg viewBox="0 0 42 64" aria-hidden="true"><path d="M21 62V20" stroke="#3c0410" stroke-width="12"/><path d="M21 61V20" stroke="#f4c27a" stroke-width="6"/><ellipse cx="21" cy="15" rx="9" ry="12" fill="#e5252a" stroke="#3c0410" stroke-width="4"/></svg>';
  var INKS = [['dawn', 'breeze'], ['gulabi', 'dawn'], ['breeze', 'kesar'], ['parrot', 'gulabi']];

  function card() {
    var i = DECK.cards.findIndex(function (c) { return deck.cards[c.id] === undefined; }), c = DECK.cards[i], n = DECK.cards.length;
    var text = [S.cap(c.left), S.cap(c.right)], ink = INKS[i % INKS.length];
    var side = function (k) { return h('button', { type: 'button', class: 'side ' + 'lr'[k] + ' ink-' + ink[k], tabindex: -1, 'aria-hidden': 'true' }, TR.art(TR.label('<div class="pic">' + TR.cardArt(c.id, 'ab'[k]) + '</div><strong></strong>'), 'fill')); };
    var sides = [side(0), side(1)], track = TR.art(STICK, 'track'), area = h('div', { class: 'duel enter' }, sides);
    sides.forEach(function (s, k) { s.querySelector('strong').textContent = text[k]; if (text[k].length > 34) s.classList.add('wordy'); });
    var stops = ['Totally', 'A bit', 'A bit', 'Totally'].map(function (t, k) { return h('button', { type: 'button', role: 'radio', 'aria-label': t + ': ' + text[k < 2 ? 0 : 1] }, t); });
    screen('chilli', [S.bar((i + 1) + ' of ' + n, { back: i ? function () { undoCard(i - 1); } : goBack, note: left(deckSeconds()), done: Math.floor(i * ALL / n), of: ALL }),
      h('h1', { class: 'q ask' + (c.stem.length > 58 ? ' wordy' : '') }, c.stem), area, h('div', { class: 'dock' }, track, h('div', { class: 'steps', role: 'radiogroup', 'aria-label': 'Which is more you?' }, stops))]);
    shownAt = performance.now();
    TR.matchControl({ area: area, track: track, sides: sides, stops: stops, value: last[c.id], onpick: function (v) {
      S.once(function () { TR.tick(18); return 300; }, function () { deck.cards[c.id] = v; deck.ms[i] = Math.round(performance.now() - shownAt); keep(); next(); });
    } });
  }
  function undoCard(i) { var id = DECK.cards[i].id; last[id] = deck.cards[id]; delete deck.cards[id]; keep(); next(); }

  var TILES = ['dawn', 'breeze', 'gulabi', 'parrot', 'kesar', 'jamun'];
  function quest() {
    var q = deck.quests.length, n = DECK.quests.length;
    var back = function () { if (!q) return undoCard(DECK.cards.length - 1); deck.quests.pop(); keep(); next(); };
    screen('kesar', [S.bar('Saturday ' + (q + 1) + ' of ' + n, { back: back, note: left(deckSeconds()), done: ALL, of: ALL }), h('h1', { class: 'q ask' }, DECK.prompt),
      many(DECK.order[q].map(function (k, i) { return { value: DECK.types[k], label: DECK.quests[q][k], cls: 'ink-' + TILES[(i + q) % 6] }; }),
        { cls: 'tiles enter', max: DECK.picks, exact: true, text: function (k) { return k < DECK.picks ? 'Pick ' + (DECK.picks - k) + (k ? ' more' : '') : q + 1 < n ? 'Next Saturday' : 'That’s all of them'; },
          done: function (v) { deck.quests.push(v); keep(); next(); } })]);
  }

  // ------------------------------------------------------------------ check and send

  var PLAIN = { ideal: ['your ideal room rule: ', 'You’d like: '], firm: ['firm limit – the loosest rule you can accept: ', 'Your limit: '], promise: ['your promise if the room agrees: ', 'You’d keep to: '] };
  function line(f) { var p = PLAIN[f.role]; return p ? S.cap(f.text.replace(p[0], p[1])) : S.cap(f.text); }

  function review() {
    push();
    var groups = {}, order = [];
    survey.summary().forEach(function (f) { if (f.topic && f.item_id) { if (!groups[f.topic]) { groups[f.topic] = []; order.push(f.topic); } groups[f.topic].push(f); } });
    var send = S.strike('Send and open my report', function () {
      send.disabled = true; clearTimeout(saveTimer); dirty = false;
      API.submit(payload()).then(function (s) { survey = null; try { localStorage.removeItem(API.key); } catch (e) { /* fine */ } TR.after.reveal(s); })
        .catch(function (e) { send.disabled = false; send.classList.remove('lit'); dirty = true; TR.oops(e); });
    });
    var change = function (f) { try { survey.reopen(f.item_id); } catch (e) { return S.toast('That one can’t be changed on its own.'); } next(); };
    S.screen('dawn', 'page review', [S.bar('Last look', { back: function () { deck.quests.pop(); keep(); next(); }, done: ALL, of: ALL }),
      h('h1', { class: 'big' }, 'Does this sound like a normal week?'), h('p', { class: 'under' }, 'Your room gets built around this. Open any line to change it. Once it’s sent, only the office can reopen it.'),
      h('div', { class: 'sheets' }, order.map(function (k) {
        return h('details', { class: 'ink-' + TR.topic(k).ink }, h('summary', {}, TR.objectAt(k, survey.beh[k] >= 0 ? survey.beh[k] : undefined, 'mini'), h('span', {}, h('small', {}, groups[k][0].label), line(groups[k][0]))),
          h('ul', {}, groups[k].map(function (f) { return h('li', {}, h('span', {}, line(f)), h('button', { class: 'quiet', type: 'button', 'aria-label': 'Change: ' + line(f), onclick: function () { change(f); } }, 'Change')); })));
      })), h('div', { class: 'dock' }, send)]);
  }
})();
