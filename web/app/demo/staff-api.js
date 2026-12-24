/* Demo stand-in for staff/api.js: the same TR.STAFF, answered in this browser from a recorded run of the
   real server (record.py). Follows trach/product/service.py route by route; tests/test_demo_parity.py
   compares the two. Edits, rules, check-ins and swaps are worked out here with the engine port. Matching
   replays the recorded solver run; once the lists have changed it re-fits only the rooms concerned. */
(function () {
  'use strict';
  var G = SV.game, X = G.TRACH, R = TR.rooms, demo = TR.demo, T = G.TOPICS.length;
  var LEVEL = G.TOPICS.map(function (t) { return t.levels.length - 1; }), FEW = 1500;
  var db = null, user = 'demo', jobs = {}, engines = {}, fixed = {};

  // ------------------------------------------------------------ small things

  function err(status, message, extra) { throw { status: status, message: message, data: Object.assign({ error: message }, extra || {}) }; }
  function copy(x) { return JSON.parse(JSON.stringify(x)); }
  function now() { return new Date().toISOString().slice(0, 19) + '+00:00'; }
  function by(a, b) { return a < b ? -1 : a > b ? 1 : 0; }
  function text(v, field, limit) {
    v = String(v === null || v === undefined ? '' : v).split(/\s+/).filter(Boolean).join(' ');
    if (!v || v.length > limit) err(400, field + ' must be 1 to ' + limit + ' characters');
    return v;
  }
  function num(v) { var n = typeof v === 'number' ? Math.trunc(v) : /^\s*[-+]?\d+\s*$/.test(String(v)) ? parseInt(v, 10) : NaN; if (isNaN(n)) err(400, 'Something is missing from that request'); return n; }
  function shiftTime(at, days) { return at ? R.day(at.slice(0, 10), days) + at.slice(10) : at; }
  function event(action, detail, hid) {
    db.events.push({ id: db.events.length ? db.events[db.events.length - 1].id + 1 : 1, at: now(), actor: user || 'demo', hostel_id: hid || null, action: action, detail: detail || {} });
  }

  // ------------------------------------------------------------ the recorded college

  function open(d) {
    // The recording is a few days old by now: move its dates so that today is the day it was made.
    var days = Math.round((new Date(R.day() + 'T12:00:00Z') - new Date(d.recorded + 'T12:00:00Z')) / 864e5);
    ['closes', 'rooms_out', 'move_in'].forEach(function (k) { d.settings[k] = R.day(d.settings[k], days); });
    d.events.forEach(function (e) { e.at = shiftTime(e.at, days); ['closes', 'rooms_out', 'move_in'].forEach(function (k) { if (e.detail[k]) e.detail[k] = R.day(e.detail[k], days); }); });
    d.help.forEach(function (x) { x.at = shiftTime(x.at, days); });
    db = { settings: d.settings, reasons: d.reasons, none: d.none, events: d.events, help: d.help, checkins: d.checkins, agreed: {}, hostels: [], nextId: 1 };
    d.hostels.forEach(function (h) {
      var o = { id: h.id, name: h.name, published_at: shiftTime(h.published_at, days), rooms: h.rooms, noise: h.noise, draft: null, published: [],
        students: h.students.map(function (s) { db.nextId = Math.max(db.nextId, s[0] + 1); return { id: s[0], roll: s[1], name: s[2], stage: s[3], guardian: s[4], rec: s[5], link: 0 }; }) };
      db.hostels.push(o);
      var draft = { entries: h.draft.entries.map(function (e) { return { key: e[0], cap: e[1], ids: e[2], locked: false, edited: false }; }),
        reasons: h.draft.reasons, seconds: h.draft.seconds, version: h.draft.version, approved: h.draft.approved, inputs: inputs(o), rows: rowsOf(o) };
      if (o.published_at) o.draft = draft; else o.recorded = draft;
      h.published.forEach(function (p) { writeRoom(o, engine(o), p[0], p[2], p[1]); });
    });
    d.agreed.forEach(function (a) { db.agreed[a[0]] = a[1]; });
  }

  function hostel(hid) { var o = db.hostels.filter(function (h) { return h.id === num(hid); })[0]; return o || err(404, 'No such hostel'); }
  function hostelNamed(name) {
    name = text(name, 'Hostel', 60);
    var o = db.hostels.filter(function (h) { return h.name.toLowerCase() === name.toLowerCase(); })[0];
    if (!o) { o = { id: Math.max.apply(null, [0].concat(db.hostels.map(function (h) { return h.id; }))) + 1, name: name, published_at: null, rooms: [], noise: null, draft: null, published: [], students: [] }; db.hostels.push(o); }
    return o;
  }
  function idle(o) { if (jobs[o.id] && jobs[o.id].running) err(409, 'Matching is running for this hostel. Wait for it to finish.'); }
  function unpublished(o) { if (o.published_at) err(409, 'Rooms in this hostel are already published, so its lists are frozen'); }
  function find(sid) {
    for (var i = 0; i < db.hostels.length; i++) for (var j = 0; j < db.hostels[i].students.length; j++)
      if (db.hostels[i].students[j].id === num(sid)) return { h: db.hostels[i], s: db.hostels[i].students[j] };
    return err(404, 'No such student');
  }

  // ------------------------------------------------------------ engine state (api.Hostel)

  function usable(s) { return s.stage === 'submitted' && s.guardian !== 'pending' && !!s.rec; }
  function rowsOf(o) { var m = {}; o.students.forEach(function (s) { m[s.id] = usable(s) ? s.rec.join() : ''; }); return m; }
  function inputs(o) { return JSON.stringify([o.students.map(function (s) { return [s.id, usable(s) ? s.rec : 0]; }), o.rooms]); }

  function Engine(o, rows, students) {
    var self = this;
    this.students = students;
    this.row = {}; students.forEach(function (s, i) { self.row[s.id] = i; });
    this.cohort = new R.Cohort(rows);
    this.noise = o.noise || db.hostels[0].noise;    // draws depend on row and seed only; a new hostel borrows them
    this.cache = {}; this.costs = {};
  }
  function engine(o) {
    var key = inputs(o), c = engines[o.id];
    if (c && c.key === key) return c;
    if (!o.students.length) err(409, "Import this hostel's students first");
    c = engines[o.id] = new Engine(o, o.students.map(function (s) { return R.unpack(usable(s) ? s.rec : db.none); }), o.students.slice());
    c.key = key;
    return c;
  }
  Engine.prototype.group = function (ids) { var r = this.row; return ids.filter(function (i) { return r[i] !== undefined; }).map(function (i) { return r[i]; }).sort(function (a, b) { return a - b; }); };
  /** Negotiate under the k-th "what they may really have meant" (scoring.Scorer._draw_samples). */
  Engine.prototype.sample = function (g, k) {
    var sc = Object.create(this.cohort.scorer), rows = this.cohort.rows, base = this.cohort.scorer, noise = this.noise, beh = {}, flex = {};
    sc.rows = {};
    g.forEach(function (s) {
      var d = noise[s % noise.length], b = [], f = [], p = [], r = rows[s];
      for (var t = 0; t < T; t++) {
        var v = d.charCodeAt(k * T + t) - 48;
        b.push(Math.min(LEVEL[t], Math.max(0, base.behCons[s][t] + Math.floor(v / 12) - 1)));
        f.push(v % 2 ? b[t] : Math.min(base.flexCons[s][t] + (v >> 1) % 2, b[t]));
        p.push(Math.min(r.acc[t], Math.max(0, r.pref[t] + (v >> 2) % 3 - 1)));
      }
      beh[s] = b; flex[s] = f; sc.rows[s] = { pref: p, acc: r.acc, weight: r.weight, sociability: r.sociability };
    });
    return sc.negotiate(g, beh, flex);
  };
  /** Hostel._room_scores: what a warden may know about one group. */
  Engine.prototype.scores = function (g) {
    var k = g.join();
    if (this.cache[k]) return this.cache[k];
    if (g.length < 2) return (this.cache[k] = { feasible: true, review: false, max: 0, fragility: 0 });
    var s = this.cohort.score(g), fails = 0, n = this.noise[0].length / T;
    for (var i = 0; i < n; i++) if (!this.sample(g, i).feasible) fails++;
    return (this.cache[k] = { feasible: s.feasible, review: s.review, max: s.feasible ? Math.max.apply(null, s.burden) : null,
      fragility: Math.round(100 * fails / n) / 100 });
  };

  function roomRow(eng, e) {
    var g = eng.group(e.ids), sc = eng.scores(g), high = sc.max !== null && sc.max >= 6, why = [];
    if (g.length < 2) why.push('One student on their own');
    if (sc.review) why.push('Works only if unanswered questions turn out fine');
    if (!sc.feasible) why.push('No longer works after new answers');
    if (high) why.push('One side gives a lot');
    if (sc.fragility >= 0.4) why.push("Close to someone's limit");
    if (!g.every(function (r) { return usable(eng.students[r]); })) why.push('Based on few answers');
    return { room: e.key, beds: e.cap, locked: e.locked, edited: e.edited,
      members: g.map(function (r) { var s = eng.students[r]; return { id: s.id, roll: s.roll, name: s.name, answered: usable(s) }; }),
      comfort: R.comfort(sc.max), attention: why, review: sc.review || high || !sc.feasible || g.length < 2 };
  }
  var WHY = { firm: 'No room here works for them yet. Talk to them about options.', missing: 'Too few answers to place safely. Ask them to finish the survey.',
    room: 'No beds left. Add a room.', packing: 'Fits some rooms, but those were better used. Place by hand.' };
  var ODD = 'One student is left over because the number is odd. Make one room a 3-bed room and match again, or give them a room of their own.';

  function draft(hid) {
    var o = hostel(hid), job = jobs[o.id] || { running: false, error: null }, head = { hostel: { id: o.id, name: o.name } };
    if (!o.draft || job.running) return Object.assign(head, { rooms: [], unplaced: [], ready: false }, job);
    var eng = engine(o), d = o.draft, placed = {};
    var rooms = d.entries.map(function (e) { e.ids.forEach(function (i) { placed[i] = 1; }); return roomRow(eng, e); });
    var odd = o.students.length % 2 && Object.keys(placed).length === o.students.length - 1 && o.rooms.every(function (r) { return r[1] === 2; });
    var reason = function (s) { var k = WHY[d.reasons[s.id]] ? d.reasons[s.id] : 'packing'; return odd && (k === 'room' || k === 'packing') ? ODD : WHY[k]; };
    return Object.assign(head, { ready: true }, job, { rooms: rooms, version: d.version, approved: d.approved, published_at: o.published_at,
      unplaced: o.students.filter(function (s) { return !placed[s.id]; }).map(function (s) { return { id: s.id, roll: s.roll, name: s.name, answered: usable(s), reason: reason(s) }; }),
      stale: d.inputs !== inputs(o), seconds: d.seconds, free_rooms: o.rooms.length - d.entries.length });
  }
  function entry(o, key) { return (o.draft ? o.draft.entries : []).filter(function (e) { return e.key === key; })[0] || err(404, "no room '" + key + "' in the current draft"); }
  function room(hid, key) {
    var o = hostel(hid), eng = engine(o), e = entry(o, key), out = roomRow(eng, e), g = eng.group(e.ids);
    // With one answer in the room, its rules are that student's own limits: roommates only.
    if (g.length >= 2 && out.members.filter(function (m) { return m.answered; }).length !== 1 && eng.scores(g).feasible) {
      var page = R.roomPage(eng.cohort, g, out.members.map(function (m) { return m.name; }));
      out.why = R.whyLines(eng.cohort, g); out.rules = R.forStaff(page.rules); out.talk = R.forStaff(page.talk);
    }
    return out;
  }

  // ------------------------------------------------------------ edits (Hostel._check, pages.neutral_reasons)

  var CLASH = {};      // a room no house rule works for; staff are never told which topic
  function neutral(reasons, eng) {
    var clash = false, out = [], left;
    reasons.forEach(function (r) {
      if (r === CLASH) clash = true;
      else if (r.indexOf('OK') === 0) return;
      else if (r.indexOf('unknown answers') >= 0) out.push('Only works if unanswered questions turn out fine');
      else if ((left = /^(.+) would have 1 students; /.exec(r))) out.push(left[1] + ' would be left with one student. Swap two students instead');
      else { r = r.replace(/#(\d+)/g, function (m, i) { return eng.row[i] === undefined ? m : eng.students[eng.row[i]].roll; }); out.push(r.charAt(0).toUpperCase() + r.slice(1)); }
    });
    if (clash) out.unshift('No set of house rules would work for everyone in the new room');
    return out;
  }
  /** {allowed, reasons, changes: [[entry, new ids]]} */
  function checkEdit(o, eng, edit) {
    if (!Array.isArray(edit) || edit.length !== 3 || (edit[0] !== 'swap' && edit[0] !== 'move')) err(400, 'Choose two students to swap, or a student and a room');
    if (!o.draft) err(409, 'there is no draft yet: run a placement job first');
    if (o.draft.approved) err(409, 'the draft is approved and frozen');
    var id = function (x) { return eng.row[x] === undefined ? err(404, "unknown student '#" + x + "'") : +x; };
    var home = function (x) { return o.draft.entries.filter(function (e) { return e.ids.indexOf(x) >= 0; })[0]; };
    var no = function (why) { return { allowed: false, reasons: neutral(why, eng), changes: [] }; };
    var a = id(edit[1]), from = home(a), next, without = function (e, x) { return e.ids.filter(function (i) { return i !== x; }); };
    if (edit[0] === 'swap') {
      var b = id(edit[2]), to = home(b);
      if (!from || !to) return no(['#' + (from ? b : a) + ' is not placed; use a move into a room with a free bed']);
      next = [[from, without(from, a).concat(b)], [to, without(to, b).concat(a)]];
    } else {
      var target = entry(o, edit[2]);
      if (from === target) return no(['#' + a + ' is already in ' + target.key]);
      if (target.ids.length >= target.cap) return no([target.key + ' is full (' + target.ids.length + ' of ' + target.cap + ' beds); swap with someone instead']);
      next = [[target, target.ids.concat(a)]].concat(from ? [[from, without(from, a)]] : []);
    }
    var locked = next.filter(function (c) { return c[0].locked; });
    if (locked.length) return no(locked.map(function (c) { return c[0].key + ' is locked; unlock it first'; }));
    if (edit[0] === 'swap' && from === to) return no(['both students are already in the same room']);
    var first = [], ok = true;
    (from && edit[0] === 'move' ? [next[1], next[0]] : next).forEach(function (c) {
      var g = eng.group(c[1]);
      if (g.length < 2 || g.length > 3) {
        ok = false; first.push(c[0].key + ' would have ' + g.length + ' students; rooms must be complete (2 or 3)');
        return;
      }
      var s = eng.scores(g);
      if (!s.feasible) { ok = false; first.push(CLASH); }
      else if (s.review) first.push(c[0].key + ': only works if unknown answers are benign, needs follow-up');
    });
    if (!ok) return no(first);
    return { allowed: true, reasons: neutral(first, eng), changes: next };
  }
  function editCheck(hid, edit) {
    var o = hostel(hid); unpublished(o); idle(o);
    var eng = engine(o), res = checkEdit(o, eng, edit);
    return { allowed: res.allowed, reasons: res.reasons, rooms: res.changes.filter(function (c) { return c[1].length; }).map(function (c) {
      return { room: c[0].key, before: c[0].ids.length ? R.comfort(eng.scores(eng.group(c[0].ids)).max) : null, after: R.comfort(eng.scores(eng.group(c[1])).max) };
    }) };
  }
  function editApply(b) {
    if (typeof b.reason !== 'string' || !db.reasons[b.reason]) err(400, 'Choose a reason for this change');
    var o = hostel(b.hostel); unpublished(o); idle(o);
    var eng = engine(o), res = checkEdit(o, eng, b.edit);
    if (!res.allowed) err(409, "That move isn't possible");
    if (b.version !== undefined && b.version !== null && b.version !== o.draft.version) err(409, 'Someone changed this draft since you opened it. Look again.');
    res.changes.forEach(function (c) { c[0].ids = c[1]; c[0].edited = true; });
    o.draft.entries = o.draft.entries.filter(function (e) { return e.ids.length; });
    o.draft.version++;
    event('edit', { kind: b.edit[0], who: b.edit.slice(1).map(function (x) { return eng.row[x] === undefined ? x : eng.students[eng.row[x]].roll; }), reason: b.reason, note: String(b.note || '').slice(0, 300) }, o.id);
    return draft(o.id);
  }

  // ------------------------------------------------------------ matching

  /** What the product's solver minimises for a pair (Scorer.score under service.RULESET). */
  Engine.prototype.cost = function (a, b) {
    var g = a < b ? [a, b] : [b, a], k = g.join();
    if (this.costs[k] !== undefined) return this.costs[k];
    var s = this.cohort.score(g), sum = 0, self = this;
    if (!s.feasible) return (this.costs[k] = Infinity);
    var phi = function (x) { return X.PHI_SCALE * (x + X.SCORING.gamma * x * x); };
    for (var i = 0; i < 8; i++) {
      var r = self.sample(g, i);
      sum += r.feasible ? burden(r).reduce(function (t, x) { return t + phi(x); }, 0) : 2 * phi(15);
    }
    return (this.costs[k] = s.phi / 2 + sum / 16 + X.PHI_SCALE * R.WEIGHT * this.cohort.units(g) + X.RISK_PER_UNKNOWN * s.unknowns + (s.review ? X.REVIEW_PENALTY : 0));
  };
  var CHANNEL = G.TOPICS.map(function (t) { return t.channel; });
  function burden(r) {
    return r.tol.map(function (row, k) {
      var max = {}, sum = {}, out = 0;
      row.forEach(function (v, t) { var c = CHANNEL[t]; max[c] = Math.max(max[c] || 0, v); sum[c] = (sum[c] || 0) + v; out += r.change[k][t]; });
      return Object.keys(max).reduce(function (s, c) { return s + max[c] + X.SCORING.channel_rest_factor * (sum[c] - max[c]); }, out);
    });
  }

  /** The recorded solver run, or null when students, answers or rooms differ from it. */
  function replay(o, keep) {
    var rec = o.recorded;
    if (!rec || rec.inputs !== inputs(o)) return null;
    var same = o.draft && rec.entries.every(function (e, i) { var c = o.draft.entries[i]; return c && c.key === e.key && c.ids.slice().sort().join() === e.ids.slice().sort().join(); });
    if (keep && o.draft && !same) return null;
    var d = copy(rec);
    if (keep && o.draft) d.entries.forEach(function (e, i) { e.locked = o.draft.entries[i].locked; });
    return d;
  }

  /** Keep every room that still stands and re-fit the rest with a small search. Not the product's
      solver: it finds a good draft, not a proven best one, and the page says so. */
  function refit(o, keep) {
    if (o.rooms.some(function (r) { return r[1] !== 2; })) err(409, 'This demo only fills two-bed rooms. The installed product also places three to a room.');
    var t0 = Date.now(), eng = engine(o), old = (o.draft && keep ? o.draft : o.recorded || o.draft) || { entries: [], rows: {} }, rows = rowsOf(o);
    var numbers = {}; o.rooms.forEach(function (r) { numbers[r[0]] = 1; });
    var changed = function (i) { return old.rows[i] !== rows[i]; }, rooms = [], left = {}, dirty = [], used = {};
    eng.students.forEach(function (s, i) { left[i] = 1; });
    old.entries.forEach(function (e) {
      var g = eng.group(e.ids), stay = e.locked && keep && numbers[e.key] && g.length > 1 && eng.scores(g).feasible;
      if (!stay && (g.length !== 2 || eng.cost(g[0], g[1]) === Infinity || rooms.length >= o.rooms.length)) return;
      var x = { key: numbers[e.key] ? e.key : null, g: g, locked: !!stay, edited: e.edited && keep };
      if (x.key) used[x.key] = 1;
      g.forEach(function (i) { delete left[i]; });
      rooms.push(x);
      if (!stay && (x.edited || e.ids.some(changed))) dirty.push(x);
    });
    var open = Object.keys(left).map(Number), kept = rooms.length;
    // Pair up whoever has no room, cheapest pairs first; each student looks at up to 60 others.
    var pairs = [];
    open.forEach(function (a, i) { for (var j = i + 1; j < Math.min(open.length, i + 61); j++) { var c = eng.cost(a, open[j]); if (c < Infinity) pairs.push([c, a, open[j]]); } });
    pairs.sort(function (p, q) { return p[0] - q[0] || p[1] - q[1] || p[2] - q[2]; }).forEach(function (p) {
      if (!left[p[1]] || !left[p[2]] || rooms.length >= o.rooms.length) return;
      delete left[p[1]]; delete left[p[2]];
      var x = { key: null, g: [p[1], p[2]], locked: false }; rooms.push(x); dirty.push(x);
    });
    // Two left over who can't share: open one existing room for them if both halves work out.
    open = Object.keys(left).map(Number);
    while (open.length > 1 && rooms.length < o.rooms.length) {
      var a = open[0], best = null;
      for (var j = 1; j < open.length; j++) rooms.forEach(function (x) {
        if (x.locked || x.g.length !== 2) return;
        [[0, 1], [1, 0]].forEach(function (w) { var c = eng.cost(a, x.g[w[0]]) + eng.cost(open[j], x.g[w[1]]) - eng.cost(x.g[0], x.g[1]); if (c < Infinity && (!best || c < best[0])) best = [c, x, w, open[j]]; });
      });
      open.splice(0, 1);
      if (!best) continue;
      open.splice(open.indexOf(best[3]), 1); delete left[a]; delete left[best[3]];
      var y = { key: null, g: [best[3], best[1].g[best[2][1]]], locked: false };
      best[1].g = [a, best[1].g[best[2][0]]]; rooms.push(y); dirty.push(best[1], y);
    }
    // Trade roommates between a changed room and any other while both rooms together get better.
    while (dirty.length && Date.now() - t0 < 4000) {
      var r = dirty.shift(), top = null;
      if (r.g.length !== 2 || r.locked) continue;
      rooms.forEach(function (q) {
        if (q === r || q.locked || q.g.length !== 2) return;
        var was = eng.cost(r.g[0], r.g[1]) + eng.cost(q.g[0], q.g[1]);
        [[0, 1], [1, 0]].forEach(function (w) { var gain = was - eng.cost(r.g[0], q.g[w[0]]) - eng.cost(r.g[1], q.g[w[1]]); if (gain > 8 && (!top || gain > top[0])) top = [gain, q, w]; });
      });
      if (!top) continue;
      var q = top[1], pair = [r.g[1], q.g[top[2][1]]];
      r.g = [r.g[0], q.g[top[2][0]]]; q.g = pair; dirty.push(r, q);
    }
    var free = o.rooms.map(function (x) { return x[0]; }).filter(function (k) { return !used[k]; }), before = {};
    old.entries.forEach(function (e) { before[e.key] = eng.group(e.ids).join(); });
    var entries = rooms.map(function (x) {
      x.g.sort(function (m, n) { return m - n; });
      var key = x.key || free.shift();
      return { key: key, cap: 2, ids: x.g.map(function (i) { return eng.students[i].id; }), locked: x.locked, edited: !!x.edited && before[key] === x.g.join() };
    }).sort(function (p, q) { return by(p.key, q.key); });
    var reasons = {}, all = eng.students.map(function (_, i) { return i; });
    Object.keys(left).map(Number).forEach(function (i) {
      var fits = eng.cohort.rank(i, all.filter(function (k) { return k !== i; }));
      reasons[eng.students[i].id] = !fits.length ? 'firm' : fits.every(function (f) { return f.review; }) ? 'missing' : rooms.length >= o.rooms.length ? 'room' : 'packing';
    });
    var moved = entries.filter(function (e) { return before[e.key] !== eng.group(e.ids).join(); }).length;
    demo.tell('The lists or rooms changed, so this page re-fitted ' + moved + ' of ' + entries.length + ' rooms with a quick search and kept the rest. The installed product solves the whole hostel again.');
    return { entries: entries, reasons: reasons, seconds: Math.max(0.1, Math.round((Date.now() - t0) / 100) / 10), version: 0, approved: false, inputs: inputs(o), rows: rows, kept: kept };
  }

  function match(hid, keep) {
    var o = hostel(hid); unpublished(o);
    if (!keep && o.draft && o.draft.approved) o.draft.approved = false;
    var d = replay(o, keep), real = !!d, version = o.draft ? o.draft.version : 0;
    d = d || refit(o, keep);
    d.approved = false; d.version = version + 1;
    o.draft = d;
    event(keep ? 'rematch' : 'match', { seconds: d.seconds }, o.id);
    if (real) demo.tell('These rooms come from a real run of the matching on this fictional hostel. That run took ' + d.seconds + ' seconds.');
  }
  function startMatch(hid, keep) {
    var o = hostel(hid); unpublished(o);
    if (jobs[o.id] && jobs[o.id].running) err(409, 'Matching is already running for this hostel');
    if (o.students.length < 2 || !o.rooms.length) err(409, "Add this hostel's students (at least two) and rooms first");
    jobs[o.id] = { running: true, error: null };
    setTimeout(function () {
      var e = null;
      try { match(o.id, keep); } catch (x) { e = x && x.message || 'Matching stopped unexpectedly. Your last draft is unchanged.'; if (!x || x.status === undefined) setTimeout(function () { throw x; }); }
      jobs[o.id] = { running: false, error: e };
    }, FEW);
    return { running: true };
  }

  // ------------------------------------------------------------ lock, approve, publish

  function editable(o) {
    unpublished(o); idle(o); engine(o);
    if (!o.draft) err(409, 'there is no draft yet: run a placement job first');
  }
  function lock(b) {
    var o = hostel(b.hostel); editable(o);
    if (o.draft.approved) err(409, 'the draft is approved and frozen');
    entry(o, b.room).locked = !!b.locked;
    event(b.locked ? 'lock' : 'unlock', { room: b.room }, o.id);
    return { ok: true };
  }
  function approve(hid) {
    var o = hostel(hid); editable(o);
    if (o.draft.inputs !== inputs(o)) err(409, 'Answers or rooms changed after this draft. Match again first.');
    var eng = engine(o), es = o.draft.entries, bad = [];
    var check = function (label, wrong) { var k = es.filter(wrong).map(function (e) { return e.key; }); if (k.length) bad.push(label + ' (' + k.slice(0, 5).join(', ') + ')'); };
    check('Every room within capacity', function (e) { return e.ids.length > e.cap; });
    check('No room with a single student', function (e) { return e.ids.length < 2; });
    check('Every room feasible (no firm limit crossed)', function (e) { return !eng.scores(eng.group(e.ids)).feasible; });
    if (bad.length) err(409, 'Not ready to approve. Still failing: ' + bad.join('; '));
    o.draft.approved = true;
    event('approve', { rooms: es.length, placed: es.reduce(function (n, e) { return n + e.ids.length; }, 0) }, o.id);
    return draft(o.id);
  }
  function unapprove(hid) { var o = hostel(hid); editable(o); o.draft.approved = false; event('unapprove', {}, o.id); return draft(o.id); }
  function writeRoom(o, eng, key, ids, version) {
    var g = eng.group(ids), page = R.roomPage(eng.cohort, g, g.map(function (r) { return eng.students[r].name; }));
    var rec = { room: key, version: version, ids: g.map(function (r) { return eng.students[r].id; }), page: page };
    var i = o.published.map(function (p) { return p.room; }).indexOf(key);
    if (i >= 0) o.published[i] = rec; else { o.published.push(rec); o.published.sort(function (a, b) { return by(a.room, b.room); }); }
    rec.ids.forEach(function (x) { delete db.agreed[x]; });      // nobody has agreed to these rules yet
  }
  function publish(hid) {
    var o = hostel(hid); editable(o);
    if (!o.draft.approved || o.draft.inputs !== inputs(o)) err(409, 'Approve the current draft before publishing it');
    var eng = engine(o);
    o.draft.entries.forEach(function (e) { writeRoom(o, eng, e.key, e.ids, 1); });
    o.published_at = now();
    event('publish', { rooms: o.draft.entries.length }, o.id);
    return draft(o.id);
  }

  // ------------------------------------------------------------ after move-in

  function corrected(o) {
    var eng = engine(o), checks = {}, key = eng.key + JSON.stringify([db.checkins, o.published.map(function (p) { return p.ids; })]);
    db.checkins.forEach(function (c) { if (eng.row[c[0]] !== undefined) checks[c[0]] = c[1]; });
    if (fixed[o.id] && fixed[o.id].key === key) return fixed[o.id];
    var rows = eng.cohort.rows.map(function (r) { return Object.assign({}, r, { behaviour: r.behaviour.slice(), flex: r.flex.slice() }); });
    o.published.forEach(function (p) {
      if (p.ids.length !== 2) return;
      [[0, 1], [1, 0]].forEach(function (w) {
        var seen = (checks[p.ids[w[0]]] || {}).seen || {}, r = rows[eng.row[p.ids[w[1]]]];
        if (r) Object.keys(seen).forEach(function (k) {
          var v = seen[k], t = G.KEYS.indexOf(k);
          if (v === null) return;
          r.behaviour[t] = v; r.flex[t] = r.flex[t] === G.UNKNOWN || r.flex[t] < v ? v : Math.min(r.flex[t], v);
        });
      });
    });
    return (fixed[o.id] = { key: key, eng: eng, checks: checks, cohort: new R.Cohort(rows) });
  }
  function after(hid) {
    var o = hostel(hid), help = db.help.filter(function (x) { return !x.done_at && o.students.some(function (s) { return s.id === x.student_id; }); })
      .sort(function (a, b) { return b.urgent - a.urgent || by(a.at, b.at); }).map(function (x) { var s = find(x.student_id).s; return { id: x.id, text: x.text, urgent: x.urgent, at: x.at, name: s.name, roll: s.roll }; });
    if (!o.published_at) return { published: false, help: help, rooms: [], answered: 0, students: 0, movers: [] };
    var c = corrected(o), eng = c.eng, checks = c.checks, total = 0, movers = [], person = function (i) { return eng.students[eng.row[i]]; };
    var rooms = o.published.map(function (p) {
      var ids = p.ids.filter(person), mine = ids.map(function (i) { return checks[i]; }).filter(Boolean), says = function (k, v) { return mine.some(function (x) { return x[k] === v; }); };
      total += p.ids.length;
      ids.forEach(function (i) { if (checks[i] && checks[i].want === 'move') movers.push({ id: i, name: person(i).name, roll: person(i).roll, room: p.room }); });
      var why = [], changes = [], g = eng.group(p.ids);
      if (says('feeling', 'bad')) why.push("Someone says it's going badly");
      if (says('want', 'talk')) why.push('Someone asked to talk');
      if (says('want', 'move')) why.push('Someone asked to move');
      R.ASKS.forEach(function (a) { if (mine.some(function (x) { return x.asks && x.asks[a.key] === a.options.length - 1; })) why.push(R.RAISED[a.key]); });
      if (mine.length && g.length >= 2) {
        var s = c.cohort.score(g);
        if (!s.feasible) why.push("What's happening doesn't fit someone's limit");
        else {
          var old = {}, fresh = {}, keys = [];
          R.forStaff(p.page.rules).forEach(function (x) { old[x.topic] = x.text; keys.push(x.topic); });
          R.forStaff(R.rulesFor(s.norms, g.map(function (i) { return c.cohort.rows[i].behaviour; }))).forEach(function (x) { fresh[x.topic] = x.text; if (keys.indexOf(x.topic) < 0) keys.push(x.topic); });
          changes = keys.filter(function (k) { return old[k] !== fresh[k]; }).map(function (k) { return { label: G.TOPICS[G.KEYS.indexOf(k)].label, old: old[k] || 'No rule', new: fresh[k] || 'No rule' }; });
        }
      }
      if (changes.length && ids.filter(function (i) { return usable(person(i)); }).length === 1) changes = [{ label: 'House rules', old: 'Shown to the roommates only', new: 'An update is ready' }];
      if (changes.length && (says('want', 'rules') || says('feeling', 'bumpy') || says('feeling', 'bad'))) why.push('House rules could be updated');
      return { room: p.room, members: ids.map(function (i) { return person(i).name; }), answered: mine.length, size: p.ids.length,
        agreed: p.ids.filter(function (i) { return db.agreed[i] === p.version; }).length, attention: why, changes: changes };
    });
    return { published: true, help: help, rooms: rooms, answered: Object.keys(checks).length, students: total, movers: movers };
  }
  function newRules(b) {
    var o = hostel(b.hostel), p = o.published.filter(function (x) { return x.room === b.room; })[0] || err(404, 'No such room'), c = corrected(o), g = c.eng.group(p.ids);
    if (g.length < 2 || !c.cohort.score(g).feasible) err(409, 'No set of house rules fits this room now. Talk to them, or look for a swap.');
    writeRoom(o, Object.assign(Object.create(c.eng), { cohort: c.cohort }), p.room, p.ids, p.version + 1);
    event('new_rules', { room: p.room }, o.id);
    return after(o.id);
  }

  /** ops.swap_exchange: every swap that helps each asker, costs no one else and crosses no limit;
      then the set of non-overlapping ones that helps the most askers, then helps most. */
  function findSwaps(o) {
    var c = corrected(o), eng = c.eng, where = {}, groups = o.published.map(function (p, r) { p.ids.forEach(function (i) { where[eng.row[i]] = r; }); return eng.group(p.ids); });
    var asks = function (w) { return db.checkins.filter(function (x) { return eng.row[x[0]] !== undefined && w.indexOf(x[1].want) >= 0; }).map(function (x) { return eng.row[x[0]]; }).slice(0, 40); };
    var req = {}, pool, memo = {}, valid = [];
    asks(['move']).forEach(function (s) { req[s] = 1; });
    if (!Object.keys(req).length) return { c: c, found: [] };
    pool = Object.keys(req).map(Number).concat(asks(['rules', 'talk'])).filter(function (s) { return where[s] !== undefined; }).sort(function (a, b) { return a - b; });
    var base = {}; groups.forEach(function (g) { if (g.length > 1) c.cohort.score(g).burden.forEach(function (b, k) { base[g[k]] = b; }); });
    // s takes target's bed: the new group and what everyone in it gains, or null if a rule above breaks.
    var into = function (s, target) {
      var k = s + '>' + target;
      if (memo[k] !== undefined) return memo[k];
      var g = groups[where[target]].map(function (x) { return x === target ? s : x; }).sort(function (a, b) { return a - b; });
      if (g.length < 2) return (memo[k] = null);
      var sc = c.cohort.score(g), gain = 0;
      if (!sc.feasible) return (memo[k] = null);
      for (var i = 0; i < g.length; i++) { var d = base[g[i]] - sc.burden[i]; if (d < (g[i] === s && req[s] ? 0.5 : 0)) return (memo[k] = null); gain += d; }
      return (memo[k] = { g: g, gain: gain });
    };
    var add = function (cyc) {
      var rooms = cyc.map(function (s) { return where[s]; }), parts = [], gain = 0;
      if (!cyc.some(function (s) { return req[s]; }) || rooms.some(function (r, i) { return rooms.indexOf(r) !== i; })) return;
      for (var i = 0; i < cyc.length; i++) { var p = into(cyc[i], cyc[(i + 1) % cyc.length]); if (!p) return; parts.push(p); gain += p.gain; }
      valid.push({ movers: cyc, rooms: rooms, to: cyc.map(function (_, k) { return rooms[(k + 1) % cyc.length]; }), groups: parts.map(function (p) { return p.g; }),
        value: 1000 * cyc.filter(function (s) { return req[s]; }).length + Math.max(-999, Math.min(999, gain)) });   // leaving a broken room gains without end
    };
    for (var i = 0; i < pool.length; i++) for (var j = i + 1; j < pool.length; j++) {
      add([pool[i], pool[j]]);
      for (var k = j + 1; k < pool.length; k++) { add([pool[i], pool[j], pool[k]]); add([pool[i], pool[k], pool[j]]); }
    }
    valid.sort(function (a, b) { return b.value - a.value; });
    // Branch and bound: take or skip each swap, best first. What is left can help at most the askers whose
    // own swaps are still free, and gain at most the best free gain for each of them.
    valid.forEach(function (ex) { ex.asks = ex.movers.filter(function (s) { return req[s]; }); ex.extra = ex.value - 1000 * ex.asks.length; });
    var best = [], bestValue = 0, steps = 0;
    (function go(left, picked, value) {
      if (value > bestValue) { bestValue = value; best = picked.slice(); }
      while (left.length) {
        if (++steps > 60000) return;
        var most = {}, bound = value;
        left.forEach(function (ex) { ex.asks.forEach(function (s) { if (!(most[s] >= ex.extra)) most[s] = ex.extra; }); });
        Object.keys(most).forEach(function (s) { bound += 1000 + Math.max(0, most[s]); });
        if (bound <= bestValue) return;
        var ex = left[0];
        left = left.slice(1);
        go(left.filter(function (y) { return !y.rooms.some(function (r) { return ex.rooms.indexOf(r) >= 0; }); }), picked.concat(ex), value + ex.value);
      }
    })(valid, [], 0);
    return { c: c, found: best, value: bestValue };
  }
  function moves(o, eng, ex) {
    return ex.movers.map(function (s, k) { return { name: eng.students[s].name, roll: eng.students[s].roll, from: o.published[ex.rooms[k]].room, to: o.published[ex.to[k]].room }; });
  }
  function swaps(hid) { var o = hostel(hid), f = findSwaps(o); return { swaps: f.found.map(function (ex) { return { moves: moves(o, f.c.eng, ex) }; }) }; }
  function applySwap(b) {
    var o = hostel(b.hostel), f = findSwaps(o), key = function (m) { return m.map(function (x) { return x.roll + '>' + x.to; }).sort().join(); }, eng = f.c.eng;
    var ex = f.found.filter(function (x) { return Array.isArray(b.moves) && key(moves(o, eng, x)) === key(b.moves); })[0] || err(409, "That swap isn't available any more. Look again.");
    var said = moves(o, eng, ex).map(function (m) { return [m.roll, m.to]; }), as = Object.assign(Object.create(eng), { cohort: f.c.cohort }), clean = {};
    ex.to.forEach(function (r, k) {
      var p = o.published[r], ids = ex.groups[k].map(function (i) { return eng.students[i].id; });
      writeRoom(o, as, p.room, ids, p.version + 1);
      o.draft.entries.forEach(function (e) { if (e.key === p.room) e.ids = ids; });
      ids.forEach(function (i) { clean[i] = 1; });
    });
    db.checkins = db.checkins.filter(function (x) { return !clean[x[0]]; });
    event('swap', { moves: said.sort(function (a, c) { return by(a[0], c[0]); }) }, o.id);
    return after(o.id);
  }

  // ------------------------------------------------------------ lists

  var ALIAS = { roll: ['roll', 'roll no', 'roll number', 'roll_no', 'rollno', 'id', 'student id', 'registration number', 'reg no'], name: ['name', 'student name', 'full name', 'student'],
    hostel: ['hostel', 'block', 'hostel name', 'building'], room: ['room', 'room number', 'room no', 'number', 'room_id'], beds: ['beds', 'capacity', 'size', 'sharing'] };
  function parse(src, sep) {
    var rows = [[]], cell = '', quoted = false;
    for (var i = 0; i < src.length; i++) {
      var c = src[i];
      if (quoted) { if (c !== '"') cell += c; else if (src[i + 1] === '"') { cell += c; i++; } else quoted = false; }
      else if (c === '"' && !cell) quoted = true;
      else if (c === sep) { rows[rows.length - 1].push(cell); cell = ''; }
      else if (c === '\n') { rows[rows.length - 1].push(cell); cell = ''; rows.push([]); }
      else if (c !== '\r') cell += c;
    }
    rows[rows.length - 1].push(cell);
    return rows;
  }
  function table(src, need) {
    if (typeof src !== 'string' || !src.trim()) err(400, 'The file is empty');
    src = src.replace(/^[\ufeff\r\n]+/, '');
    var head = src.split(/\r?\n/)[0], sep = [',', ';', '\t'].reduce(function (a, b) { return head.split(b).length > head.split(a).length ? b : a; });
    var rows = parse(src, sep), names = rows[0].map(function (c) { return c.trim().toLowerCase(); }), at = {};
    Object.keys(ALIAS).forEach(function (k) { at[k] = names.findIndex(function (n) { return ALIAS[k].indexOf(n) >= 0; }); });
    var missing = need.filter(function (k) { return at[k] < 0; });
    if (missing.length) err(400, "Couldn't find a column for: " + missing.join(', ') + '. The first row should name the columns.');
    var out = [];
    rows.slice(1).forEach(function (r, n) { if (!r.some(function (c) { return c.trim(); })) return; var o = { line: n + 2 }; Object.keys(at).forEach(function (k) { o[k] = at[k] >= 0 && at[k] < r.length ? r[at[k]].split(/\s+/).filter(Boolean).join(' ') : ''; }); out.push(o); });
    if (out.length > 6000) err(400, 'At most 6000 rows at once');
    return out;
  }
  function importStudents(b) {
    var rows = table(b.text, ['roll', 'name']), seen = {}, bad = [], added = 0, updated = 0, known = {};
    rows.forEach(function (r) {
      r.hostel = r.hostel || String(b.hostel || '').trim();
      var key = r.roll.toLowerCase();
      if (!/^[A-Za-z0-9][A-Za-z0-9/_.-]{1,29}$/.test(r.roll)) bad.push('Row ' + r.line + ": '" + r.roll.slice(0, 30) + "' isn't a valid roll number");
      else if (seen[key]) bad.push('Row ' + r.line + ': roll number ' + r.roll + ' appears twice');
      else if (!r.name || r.name.length > 80) bad.push('Row ' + r.line + ': the name is missing or too long');
      else if (!r.hostel) bad.push('Row ' + r.line + ': no hostel. Add a hostel column or type one name for everyone');
      seen[key] = 1;
    });
    if (bad.length) err(400, 'Nothing was imported. Fix these rows and try again.', { problems: bad.slice(0, 20), more: Math.max(0, bad.length - 20) });
    db.hostels.forEach(function (h) { h.students.forEach(function (s) { known[s.roll.toLowerCase()] = { h: h, s: s }; }); });
    var named = function (n) { return db.hostels.filter(function (h) { return h.name.toLowerCase() === n.split(/\s+/).join(' ').toLowerCase(); })[0]; };
    rows.forEach(function (r) {         // all or nothing: refuse before anything changes
      text(r.hostel, 'Hostel', 60);
      var k = known[r.roll.toLowerCase()], h = named(r.hostel);
      if (k && k.h === h) return;
      if (k) unpublished(k.h);
      if (h) unpublished(h);
    });
    rows.forEach(function (r) {
      var h = hostelNamed(r.hostel), k = known[r.roll.toLowerCase()];
      if (k) {
        k.s.name = r.name; updated++;
        if (k.h !== h) { k.h.students.splice(k.h.students.indexOf(k.s), 1); dropFromDraft(k.h, k.s.id); h.students.push(k.s); h.students.sort(function (a, c) { return a.id - c.id; }); }
      } else { h.students.push({ id: db.nextId++, roll: r.roll, name: r.name, stage: 'invited', guardian: 'not_needed', rec: null, link: 0 }); added++; }
    });
    event('import_students', { added: added, updated: updated });
    return { added: added, updated: updated };
  }
  function setRooms(o, rooms) {
    unpublished(o);
    o.rooms = rooms.sort(function (a, b) { return by(a[0], b[0]); });
    var beds = rooms.reduce(function (n, r) { return n + r[1]; }, 0);
    event('set_rooms', { rooms: rooms.length, beds: beds }, o.id);
    return { rooms: rooms.length, beds: beds };
  }
  function importRooms(b) {
    var seen = {}, out = [], o = hostel(b.hostel);
    table(b.text, ['room']).forEach(function (r) {
      var beds = r.beds || '2';
      if (beds !== '2' && beds !== '3') err(400, 'Row ' + r.line + ': beds must be 2 or 3');
      if (seen[r.room.toLowerCase()] || !r.room || r.room.length > 20) err(400, 'Row ' + r.line + ": room '" + r.room.slice(0, 20) + "' is repeated or not valid");
      seen[r.room.toLowerCase()] = 1; out.push([r.room, +beds]);
    });
    return setRooms(o, out);
  }
  function makeRooms(b) {
    var o = hostel(b.hostel), prefix = String(b.prefix || '').trim(), first = b.first, n = b.count, beds = b.beds === undefined ? 2 : b.beds, out = [];
    if (![first, n, beds].every(Number.isInteger) || (beds !== 2 && beds !== 3) || n < 1 || n > 3000 || first < 0 || first > 99999 || prefix.length > 10) err(400, 'Give a first number, how many rooms (up to 3,000), and 2 or 3 beds');
    for (var i = 0, w = String(first + n - 1).length; i < n; i++) out.push([prefix + String(first + i).padStart(w, '0'), beds]);
    return setRooms(o, out);
  }
  function dropFromDraft(o, id) {
    if (!o.draft) return;
    o.draft.entries.forEach(function (e) { e.ids = e.ids.filter(function (i) { return i !== id; }); });
    o.draft.entries = o.draft.entries.filter(function (e) { return e.ids.length; });
  }
  function token(s) { return 'demo-' + ('0000' + s.id).slice(-4) + '-' + ('0' + s.link).slice(-2); }
  function students(q) {
    var hid = q.hostel ? num(q.hostel) : null, like = (q.q || '').slice(0, 80).toLowerCase(), out = [], at = q.offset === undefined ? 0 : num(q.offset), n = q.limit === undefined ? 100 : num(q.limit);
    db.hostels.forEach(function (h) {
      if (hid && h.id !== hid) return;
      h.students.forEach(function (s) {
        if (q.stage === 'guardian' ? s.guardian !== 'pending' || s.stage !== 'submitted' : q.stage && s.stage !== q.stage) return;
        if (like && s.name.toLowerCase().indexOf(like) < 0 && s.roll.toLowerCase().indexOf(like) < 0) return;
        out.push({ id: s.id, roll: s.roll, name: s.name, stage: s.stage, guardian: s.guardian, token: token(s), hostel: h.name });
      });
    });
    out.sort(function (a, b) { return by(a.roll, b.roll); });
    at = Math.max(0, at);
    return { total: out.length, students: out.slice(at, at + Math.max(1, Math.min(n, 500))) };
  }
  function studentAction(b) {
    var f = find(b.id), s = f.s, o = f.h;
    var forget = function () { s.rec = null; };
    if (b.action === 'guardian_ok') {
      if (s.guardian !== 'pending') err(409, 'No guardian permission is waiting for this student');
      s.guardian = 'confirmed';
    } else if (b.action === 'reopen') {
      unpublished(o);
      if (s.stage !== 'submitted' && s.stage !== 'opted_out') err(409, 'This survey is already open');
      s.stage = 'invited'; forget();        // no fictional student has a PIN, so the survey starts again
    } else if (b.action === 'new_link') { s.link++; if (s.stage === 'started') s.stage = 'invited'; }
    else if (b.action === 'erase') { s.stage = 'opted_out'; forget(); db.checkins = db.checkins.filter(function (c) { return c[0] !== s.id; });
      o.published.forEach(function (p) { var i = p.ids.indexOf(s.id); if (i >= 0) { p.page.promises[i] = []; p.page.shared = []; } }); }
    else if (b.action === 'remove') { unpublished(o); o.students.splice(o.students.indexOf(s), 1); dropFromDraft(o, s.id); db.help = db.help.filter(function (x) { return x.student_id !== s.id; }); }
    else err(400, 'Unknown action');
    event(b.action, { roll: s.roll }, o.id);
    return { ok: true };
  }

  // ------------------------------------------------------------ settings and records

  function overview() {
    return { settings: copy(db.settings), open_help: db.help.filter(function (x) { return !x.done_at; }).length,
      hostels: db.hostels.slice().sort(function (a, b) { return by(a.name, b.name); }).map(function (o) {
        var n = function (stage) { return o.students.filter(function (s) { return s.stage === stage; }).length; };
        return { id: o.id, name: o.name, students: o.students.length, invited: n('invited'), started: n('started'), submitted: n('submitted'), opted_out: n('opted_out'),
          guardian_pending: o.students.filter(function (s) { return s.guardian === 'pending' && s.stage === 'submitted'; }).length,
          rooms: o.rooms.length, beds: o.rooms.reduce(function (t, r) { return t + r[1]; }, 0),
          drafted: o.draft ? o.draft.entries.reduce(function (t, e) { return t + e.ids.length; }, 0) : 0, approved: !!(o.draft && o.draft.approved), published_at: o.published_at };
      }) };
  }
  function settings(b) {
    var cur = copy(db.settings);
    ['college', 'contact'].forEach(function (k) { if (k in b) cur[k] = text(b[k], k.charAt(0).toUpperCase() + k.slice(1), 80); });
    if ('food_rule' in b) cur.food_rule = String(b.food_rule || '').trim() ? text(b.food_rule, 'The food rule', 200) : '';
    ['closes', 'rooms_out', 'move_in'].forEach(function (k) {
      if (!(k in b)) return;
      if (!/^\d{4}-\d\d-\d\d$/.test(b[k]) || R.day(b[k], 0) !== b[k]) err(400, 'Dates look like 2027-07-15');
      cur[k] = b[k];
    });
    if ('stage' in b) { if (['setup', 'open', 'closed'].indexOf(b.stage) < 0) err(400, 'Unknown survey stage'); cur.stage = b.stage; }
    db.settings = cur;
    event('settings', copy(cur));
    return copy(cur);
  }
  function events() {
    return { events: db.events.slice(-100).reverse().map(function (e) { var h = db.hostels.filter(function (x) { return x.id === e.hostel_id; })[0]; return Object.assign(copy(e), { hostel: h ? h.name : null }); }) };
  }
  function helpDone(id) {
    var x = db.help.filter(function (y) { return y.id === num(id) && !y.done_at; })[0] || err(404, 'That message is already closed');
    x.done_at = now(); event('help_done', { id: x.id });
    return { ok: true };
  }
  function erase(b) {
    if (b.confirm !== 'ERASE') err(400, 'Type ERASE to confirm');
    var n = 0;
    db.hostels.forEach(function (o) {
      o.students.forEach(function (s) { if (!s.rec && s.stage !== 'started') return; if (s.rec) n++; s.rec = null; if (s.stage === 'submitted') s.stage = 'opted_out'; });
      if (o.draft) o.draft.reasons = {};
      o.recorded = null;
      o.published.forEach(function (p) { p.page.promises = p.page.promises.map(function () { return []; }); p.page.shared = []; });
    });
    db.checkins = []; db.help = [];
    event('erase_answers', { students: n });
    return { erased: n };
  }

  // ------------------------------------------------------------ files: shown, not saved

  function csv(rows) {
    return rows.map(function (r) { return r.map(function (c) { c = String(c); if (/^[=+\-@\t\r]/.test(c)) c = "'" + c; return /[",\r\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(','); }).join('\r\n') + '\r\n';
  }
  function fileText(name, q) {
    if (name === 'rooms.csv' && !draft(q.hostel).ready) err(409, "There's no draft to download yet");
    if (name === 'rooms.csv') return csv([['room', 'roll', 'name']].concat([].concat.apply([], draft(q.hostel).rooms.map(function (r) { return r.members.map(function (m) { return [r.room, m.roll, m.name]; }); }))));
    event('export_links');
    var all = [];
    db.hostels.forEach(function (h) { h.students.forEach(function (s) { if (q.waiting !== '1' || s.stage === 'invited' || s.stage === 'started') all.push([s.roll, s.name, h.name, BASE + '/s/' + token(s), s.stage]); }); });
    return csv([['roll', 'name', 'hostel', 'link', 'status']].concat(all.sort(function (a, b) { return by(a[0], b[0]); })));
  }
  function showFile(ref) {
    var bits = ref.slice(6).split('?'), q = {}, h = TR.h;
    (bits[1] || '').split('&').forEach(function (p) { var kv = p.split('='); if (kv[0]) q[kv[0]] = decodeURIComponent(kv[1] || ''); });
    var body = fileText(bits[0], q), lines = body.trim().split('\r\n');
    var d = h('dialog', { class: 'ask wide demo-file', 'aria-label': bits[0] }, h('h2', {}, bits[0]),
      h('div', { class: 'body' }, h('p', {}, 'The installed product saves this file to your computer. A demo page can’t, so here’s the start of it: ' + (lines.length - 1) + ' rows in all.'), h('pre', { tabindex: 0 }, lines.slice(0, 13).join('\n'))),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn', onclick: function () { d.close(); } }, 'Close')));
    d.addEventListener('close', function () { d.remove(); });
    document.body.appendChild(d); d.showModal();
  }
  if (document.addEventListener) document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#file-"]');
    if (a) { e.preventDefault(); e.stopPropagation(); showFile(a.getAttribute('href')); }
  }, true);

  // ------------------------------------------------------------ TR.STAFF

  var BASE = 'https://rooms.college.example';
  var GET = {
    me: function () { return { user: user, reasons: db.reasons, base: BASE }; }, overview: overview, events: events, students: students,
    rooms: function (q) { return { rooms: hostel(q.hostel).rooms.map(function (r) { return { room: r[0], beds: r[1] }; }) }; },
    draft: function (q) { return draft(q.hostel); }, room: function (q) { return room(q.hostel, q.room || ''); }, after: function (q) { return after(q.hostel); }, swaps: function (q) { return swaps(q.hostel); }
  };
  var POST = {
    logout: function () { user = null; return { ok: true }; },
    password: function () { err(409, 'This demo has one shared login, so the password stays as it is. In the installed product you change it here.'); },
    settings: settings, 'students/import': importStudents, 'students/action': studentAction, 'rooms/import': importRooms, 'rooms/make': makeRooms,
    match: function (b) { return startMatch(b.hostel, !!b.keep); }, 'edit/check': function (b) { return editCheck(b.hostel, b.edit); }, 'edit/apply': editApply, lock: lock,
    approve: function (b) { return approve(b.hostel); }, unapprove: function (b) { return unapprove(b.hostel); }, publish: function (b) { return publish(b.hostel); },
    'help/done': function (b) { return helpDone(b.id); }, rules: newRules, 'swaps/apply': applySwap, erase: erase
  };
  var ready = demo.json('college.json').then(open, function () { throw { status: 503, message: 'The fictional college didn’t load. Reload the page to try again.', data: {} }; });
  ready.catch(function () { /* every call says it */ });

  function run(routes, path, arg) {
    return ready.then(function () { return new Promise(function (ok) { setTimeout(ok, 40); }); }).then(function () {
      if (path === 'login') {
        if (String(arg.username).toLowerCase() !== 'demo' || arg.password !== 'demo-warden') err(401, 'In this demo, sign in as demo with the password demo-warden');
        user = 'demo'; return { user: user };
      }
      if (!user) err(401, 'Please sign in');
      if (!routes[path]) err(404, 'Not found');
      return copy(routes[path](arg));
    });
  }
  TR.STAFF = {
    get: function (path, params) { var q = {}; Object.keys(params || {}).forEach(function (k) { if (params[k] !== '' && params[k] != null) q[k] = String(params[k]); }); return run(GET, path, q); },
    post: function (path, body) { return run(POST, path, copy(body || {})); },
    url: function (path, params) { return '#file-' + path + '?' + Object.keys(params || {}).filter(function (k) { return params[k] !== '' && params[k] != null; }).map(function (k) { return k + '=' + encodeURIComponent(params[k]); }).join('&'); }
  };
  if (window.addEventListener) window.addEventListener('hashchange', function () { demo.tell(''); });
  demo.bar(['Reset', function () { location.reload(); }], '1,000 fictional students. Changes last until you reload');
})();
