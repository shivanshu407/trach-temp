/* Demo stand-in for student/api.js: the same TR.API, answered in this browser. Nothing is sent anywhere.
   The report comes from the visitor's own picks; the roommate is really worked out among 200 fictional
   students with the product's scoring, and nobody is ever paired past a firm limit. */
(function () {
  'use strict';
  var G = SV.game, R = TR.rooms, demo = TR.demo, fail = demo.fail;
  var SEED = 20270715, NAME = 'Asha', ROOM = 'G-214', LATER = 21;
  var FEELING = ['great', 'fine', 'bumpy', 'bad'], WANTS = ['nothing', 'rules', 'talk', 'move'];
  var file = demo.json('friends.json');
  file.catch(function () { /* said again when it is needed */ });
  var shown = {}, finished = { stage: 'submitted' }, NOW = G.INSTRUMENT_VERSION + '/' + TR.DECK.version;
  var mine = kept(demo.read()) || fresh();

  function fresh() { return { stage: 'invited', guardian: 'not_needed', consent: false }; }
  function keep() { mine.v = NOW; demo.write(mine); }
  /** What this browser saved earlier, or null when it answers an older set of questions: the demo changes
      at the same address, so a returning visitor may bring those. They start again and are told why. */
  function kept(o) {
    if (!o || (o.stage !== 'started' && o.stage !== 'submitted')) return o;
    if (o.v === NOW) return o;
    try { if (!o.v && fitsNow(o)) return o; } catch (e) { /* not something this demo wrote */ }
    shown.old = true;
    return null;
  }
  /** Saved before versions were noted down. */
  function fitsNow(o) {
    var d = o.stage === 'submitted' ? o.record.deck : o.progress;
    if (!d) return true;
    try { if (JSON.parse(localStorage.getItem('trach:demo')).v !== NOW) return false; } catch (e) { /* the survey left no note of its own */ }
    TR.persona.scoreDeck(d.cards, d.quests, d.ms);
    if (o.stage === 'submitted') return o.record.responses.behaviour.length === G.KEYS.length;
    return !new G.Session({ seed: SEED, answers: d.answers }).replayError;
  }
  function visiting() { return location.hash === '#room'; }          // the ready-made room, not the visitor's own
  function wait(v, ms) { return new Promise(function (ok) { setTimeout(function () { ok(v); }, ms || 60); }); }
  function copy(x) { return JSON.parse(JSON.stringify(x)); }

  // ------------------------------------------------------------------ the room

  function scoreOf(d) { return TR.persona.scoreDeck(d.cards, d.quests, d.ms); }
  function profile(rec) {
    var r = rec.responses, traits = scoreOf(rec.deck).row;
    return { behaviour: r.behaviour, flex: r.flex, pref: r.pref, acc: r.acc, weight: r.weight, sociability: r.sociability,
      interests: r.interests, conflictStyle: r.conflict_style, traits: traits };
  }
  /** {page, fits, of} or {fits: 0, of}. */
  function findRoom(rec, pool) {
    var rows = pool.map(function (p) { return R.unpack(p[1]); }).concat([profile(rec)]), me = pool.length;
    var c = new R.Cohort(rows), all = c.rank(me, pool.map(function (_, i) { return i; }));
    if (!all.length) return { fits: 0, of: pool.length };
    return { page: R.roomPage(c, [all[0].row, me], [pool[all[0].row][0], NAME]), fits: all.length, of: pool.length };
  }
  function roomView(o, page, number, names, promises) {
    var opens = R.day(dates(o).move_in, 14), done = !!o.checkin;
    return { number: number, roommates: names, shared: page.shared, rules: page.rules, promises: promises, talk: page.talk, first_night: R.FIRST_NIGHT, version: 1,
      agreed: !!o.agreed, all_agreed: !!o.agreed, checkin: { done: done, open: R.day() >= opens, opens: opens, topics: done ? [] : R.checkinTopics(page), asks: done ? [] : R.ASKS } };
  }

  // ------------------------------------------------------------------ Service.student_state

  function dates(o) {
    return o.later || visiting() ? { closes: R.day(null, -35), rooms_out: R.day(null, -28), move_in: R.day(null, -LATER) }
      : { closes: R.day(null, 5), rooms_out: R.day(null, 12), move_in: R.day(null, 19) };
  }
  function shared(f, o) {
    return { college: f.college, contact: f.contact, food_rule: f.food_rule || '', office_note: R.officeNote(f.contact), stage: o.stage, survey: 'open', seed: SEED, guardian: o.guardian || 'not_needed', consent: true,
      dates: dates(o), instrument: G.INSTRUMENT_VERSION, deck: TR.DECK.version, sealed: false };
  }
  function state() {
    return file.catch(function () { return { college: 'Demo college (fictional)', contact: 'the hostel office', pool: [] }; }).then(function (f) {
      var out;
      if (visiting()) {
        var d = f.finished;
        if (!d) { throw { status: 0, message: 'The ready-made room didn’t load. Check your connection and try again.', data: {} }; }
        out = shared(f, finished); out.name = d.name;
        out.report = TR.persona.buildReport(scoreOf(d.deck), d.behaviour);
        if (finished.agreed === undefined) finished.agreed = d.room.agreed;
        out.room = roomView(finished, d.room, d.room.number, d.room.roommates, d.room.promises);
        out.room.all_agreed = d.room.all_agreed;
      } else {
        out = shared(f, mine); out.name = NAME; out.consent = mine.consent;
        if (mine.stage === 'started') out.progress = mine.progress || null;
        if (mine.stage === 'submitted') {
          out.report = TR.persona.buildReport(scoreOf(mine.record.deck), mine.record.responses.behaviour);
          if (mine.guardian !== 'pending' && f.pool.length) {
            if (!shown.room) shown.room = findRoom(mine.record, f.pool);
            var p = shown.room.page;
            if (p) out.room = roomView(mine, p, ROOM, [p.names[0]], p.promises[1]);
          }
        }
      }
      strip(out, f);
      return copy(out);
    }).catch(function (e) { demo.bar(['Start over', startOver]); throw e; });
  }

  // ------------------------------------------------------------------ the strip: what a visitor can do next

  function again() { return TR.app.load(); }
  function startOver() {
    mine = fresh(); shown = {}; keep(); demo.tell('');
    try { localStorage.removeItem(TR.API.key); } catch (e) { /* nothing kept */ }
    if (visiting()) location.hash = ''; else again();
  }
  function say(key, text) { if (shown.said !== key) { shown.said = key; demo.tell(text); } }
  function strip(s, f) {
    if (visiting()) {
      demo.bar(['Take the survey', function () { location.hash = ''; }]);
      return say('ready', s.name + ' is a fictional student, three weeks into the semester. Their room came from a real run of the matching.');
    }
    if (shown.old && s.stage === 'invited') {
      demo.bar(['See a finished room', function () { location.hash = '#room'; }]);
      return say('old', 'The questions have changed since you were last here, so your earlier answers no longer fit. Take the new survey, or see a finished room first.');
    }
    if (s.stage === 'submitted' && s.guardian === 'pending') {
      demo.bar(['Say guardian agreed', function () { mine.guardian = 'confirmed'; keep(); again(); }]);
      return say('guardian', 'Under 18, answers wait until a parent or guardian agrees. In the demo you can answer for them.');
    }
    if (s.room && !s.room.checkin.open) {
      demo.bar(['Skip to week three', function () { mine.later = true; keep(); demo.tell(''); again(); }]);
      return say('room', 'Your room is ready too. ' + s.room.roommates[0] + ' is the best fit for your answers among ' + f.pool.length + ' fictional students' +
        (shown.room.fits < f.pool.length ? '; ' + (f.pool.length - shown.room.fits) + ' were ruled out by a firm limit' : '') + '. In a college, everyone is matched together.');
    }
    if (s.stage === 'submitted' && !s.room) say('none', f.pool.length ? 'None of the ' + f.pool.length + ' fictional students fits every firm limit here. Trach doesn’t bend a limit, so the office would sort out this room in person.'
      : 'The fictional students didn’t load, so there’s no room to show. Reload the page to try again.');
    demo.bar(s.stage === 'invited' ? null : ['Start over', startOver], s.stage === 'invited' || s.stage === 'started' ? 'You’re playing Asha, a fictional first-year. Your answers stay in this browser' : null);
  }
  window.addEventListener('hashchange', function () { shown.said = null; demo.tell(''); again(); });

  // ------------------------------------------------------------------ TR.API

  function deckOf(b) {
    return { cards: b.cards || {}, quests: b.quests || [], ms: (b.ms || []).map(function (x) { return Math.round(Math.min(Math.max(x || 0, 0), 600000)); }) };
  }
  function here() { return visiting() ? finished : mine; }

  TR.API = {
    key: 'trach:demo',
    state: state,
    // One browser is the only device here, so nothing is ever locked and no PIN is kept.
    unlock: function () { return Promise.resolve({ ok: true }); },
    consent: function (agree, adult, pin) {
      if (agree === false) { mine = fresh(); mine.stage = 'opted_out'; keep(); return state(); }
      if (agree !== true || typeof adult !== 'boolean') return fail(400, 'Please tick the box and say whether you’re 18 or older.');
      if (!/^[0-9]{4}$/.test(pin || '')) return fail(400, 'Choose a PIN of 4 digits');
      if (shown.old) { shown.old = false; demo.tell(''); }
      mine.stage = 'started'; mine.consent = true; mine.guardian = adult ? 'not_needed' : 'pending'; keep();
      return state();
    },
    save: function (p) {
      if (mine.stage !== 'started') return fail(409, 'Please read how your answers are used and agree first.');
      mine.progress = Object.assign({ answers: copy(p.answers || []) }, copy(deckOf(p))); keep();
      return Promise.resolve({ saved: true });
    },
    submit: function (p) {
      if (mine.stage !== 'started') return fail(409, 'Your answers are already in.');
      var s = new G.Session({ seed: SEED, answers: p.answers || [] }), d = copy(deckOf(p));
      if (s.replayError || !s.complete) return fail(400, 'A few questions about the room are still open.');
      if (TR.DECK.cards.some(function (c) { return typeof d.cards[c.id] !== 'number'; }) || d.quests.length !== TR.DECK.quests.length) return fail(400, 'A few cards are still open.');
      mine.record = { responses: s.responses(), deck: d }; mine.stage = 'submitted'; delete mine.progress; shown = {}; keep();
      return state();
    },
    agree: function () { here().agreed = true; if (!visiting()) keep(); return state(); },
    checkin: function (c) {
      if (FEELING.indexOf(c.feeling) < 0 || WANTS.indexOf(c.want) < 0) return fail(400, 'Please answer how it’s going and what you’d like next');
      here().checkin = { feeling: c.feeling, want: c.want, seen: c.seen };
      if (!visiting()) keep();
      return state().then(function (s) { demo.tell('In a college, the office would now see how this room is doing, without who said what. Open the warden console from the start page to see that side.'); return s; });
    },
    help: function (text) {
      if (!String(text || '').trim()) return fail(400, 'Your message must be 1 to 800 characters');
      demo.tell('This is a demo, so your message wasn’t sent to anyone. In a college it goes to the hostel office.');
      return wait({ sent: true });
    }
  };
})();
