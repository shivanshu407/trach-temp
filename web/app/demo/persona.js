/* Browser port of what the product's server computes, for the demo only (no server there).
   TR.persona   trach/persona/score.py + report.py
   TR.rooms     trach/chemistry.py + trach/product/pages.py, on top of the engine port (SV.game)
   tests/test_demo_parity.py compares every function here with the Python original. */
(function () {
  'use strict';
  var TR = (window.TR = window.TR || {}), P = TR.PERSONA, G = window.SV.game, X = G.TRACH;
  var KEYS = P.traits.map(function (t) { return t.key; });
  var MATCH = P.traits.filter(function (t) { return t.matching; }).map(function (t) { return t.key; });
  var CARDS = Object.keys(P.keys);
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function range(n) { var a = []; for (var i = 0; i < n; i++) a.push(i); return a; }

  /** Python's round(x, 4): the exact decimal value decides, and exact ties go to the even digit. */
  function round4(x) {
    var s = Math.abs(x).toFixed(24), cut = s.length - 20, rest = s.slice(cut), n = parseInt(s.slice(0, cut).replace('.', ''), 10);
    if (rest > '5' + '0'.repeat(19) || (rest === '5' + '0'.repeat(19) && n % 2)) n++;
    return n ? (x < 0 ? -n : n) / 1e4 : 0;
  }

  // ------------------------------------------------------------------ score.py

  function validateDeck(cards, quests) {
    if (!cards || typeof cards !== 'object' || Array.isArray(cards) || !Object.keys(cards).every(function (k) { return has(P.keys, k); })) throw new Error('unknown card in the deck answers');
    Object.keys(cards).forEach(function (k) { var v = cards[k]; if (v !== null && !(Number.isInteger(v) && v >= 0 && v <= 3)) throw new Error('a card answer is 0, 1, 2 or 3'); });
    if (!Array.isArray(quests) || quests.length > TR.DECK.quests.length) throw new Error('too many Saturday picks');
    quests.forEach(function (q) {
      if (!Array.isArray(q) || q.length > TR.DECK.picks || q.some(function (x, i) { return P.types.indexOf(x) < 0 || q.indexOf(x) !== i; })) throw new Error('pick up to ' + TR.DECK.picks + ' different activities per Saturday');
    });
  }
  function median(a) { var b = a.slice().sort(function (x, y) { return x - y; }), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; }

  /** score_deck: {traits, types, confidence, answered, row}; row = what the matcher may read. */
  function scoreDeck(cards, quests, ms) {
    validateDeck(cards, quests);
    var sums = {}, n = {}, values = [], traits = {}, types = {};
    KEYS.forEach(function (k) { sums[k] = 0; n[k] = 0; });
    CARDS.forEach(function (id) {
      var v = cards[id];
      if (v === null || v === undefined) return;
      var t = P.keys[id][0];
      sums[t] += P.rules.thirds[v] * (P.keys[id][1] === 'right' ? 1 : -1); n[t]++; values.push(v);
    });
    KEYS.forEach(function (k) { traits[k] = sums[k] ? round4(sums[k] / (3 * n[k])) : 0; });
    P.types.forEach(function (t) { types[t] = quests.filter(function (q) { return q.indexOf(t) >= 0; }).length; });
    var conf = values.length / CARDS.length;
    var most = Math.max.apply(null, [0, 1, 2, 3].map(function (v) { return values.filter(function (x) { return x === v; }).length; }));
    if (values.length && most >= P.rules.sameSpot * CARDS.length) conf *= P.rules.low;
    var times = (ms || []).filter(function (m) { return typeof m === 'number' && m >= 0; });
    if (times.length >= Math.floor(CARDS.length / 2) && median(times) < P.rules.fastMs) conf *= P.rules.low;
    conf = round4(conf);
    return { traits: traits, types: types, confidence: conf, answered: values.length, row: MATCH.map(function (k) { return traits[k] * conf; }) };
  }

  function footprint(behaviour) {
    return P.footprint.map(function (f) {
      var lv = f[2].map(function (k) { return G.KEYS.indexOf(k); }).filter(function (t) { return behaviour[t] !== G.UNKNOWN; })
        .map(function (t) { return round4(4 * behaviour[t] / (G.TOPICS[t].levels.length - 1)); });
      return { key: f[0], label: f[1], level: lv.length ? Math.floor(Math.max.apply(null, lv) + 0.5) : null };
    });
  }

  // ------------------------------------------------------------------ report.py

  var CLEAR = 0.25, N_POINTS = 3;
  function buildReport(deck, behaviour) {
    var tr = deck.traits;
    var clearly = function (k) { return Math.abs(tr[k]) >= CLEAR; };
    var top = range(KEYS.length).sort(function (a, b) { return Math.abs(tr[KEYS[b]]) - Math.abs(tr[KEYS[a]]) || a - b; }).map(function (i) { return KEYS[i]; }).filter(clearly).slice(0, N_POINTS);
    var pole = function (k) { return P.poles[k][tr[k] > 0 ? '+' : '-']; };
    var say = function (what, keys) { return keys.length ? keys.map(function (k) { return pole(k)[what]; }) : [P.balanced[what]]; };
    var picked = range(P.types.length).sort(function (a, b) { return deck.types[P.types[b]] - deck.types[P.types[a]] || a - b; })
      .map(function (i) { return P.types[i]; }).filter(function (t) { return deck.types[t] > 0; }).slice(0, 3);
    var paths = [];
    picked.forEach(function (c, i) { paths = paths.concat(P.typeInfo[c].paths.filter(function (p) { return paths.indexOf(p) < 0; }).slice(0, 3 - i)); });
    return {
      persona: P.personas[['steer', 'close', 'energy'].map(function (k) { return tr[k] > 0 ? '+' : '-'; }).join('')],
      traits: P.traits.map(function (t) {
        var s = tr[t.key], clear = Math.abs(s) >= CLEAR;
        return { key: t.key, label: t.label, minus: t.minus, plus: t.plus, score: s, side: clear ? (s > 0 ? t.plus : t.minus) : 'A bit of both',
          text: clear ? pole(t.key).strength : P.poles[t.key]['0'] };
      }),
      strengths: say('strength', top), watch: say('watch', top), tips: say('tip', top),
      easy: say('easy', top.slice(0, 2)), need: say('need', ['close', 'voice'].filter(clearly)),
      footprint: behaviour ? footprint(behaviour).map(function (f) { f.word = f.level === null ? 'not sure' : P.footprintWords[f.level]; return f; }) : [],
      footprint_note: P.footprintNote,
      careers: { types: picked.map(function (c) { return { code: c, name: P.typeInfo[c].name, line: P.typeInfo[c].line }; }), paths: paths,
        tries: picked.slice(0, 2).map(function (c) { return P.typeInfo[c].try_; }), note: P.careerNote },
      note: P.reportNote
    };
  }
  TR.persona = { scoreDeck: scoreDeck, buildReport: buildReport, footprint: footprint };

  // ------------------------------------------------------------------ chemistry.py

  var WEIGHTS = { steer: 1.0, close: 1.25, voice: 0.5, interests: 0.75 }, PRODUCT_WEIGHT = P.rules.chemistry, COMMON_FULL = 3.0;
  var N_INT = X.INTERESTS.length, T = G.TOPICS.length;
  var INTENSITY = G.TOPICS.map(function (t) { return t.kind === 'intensity'; }), TOP = G.TOPICS.map(function (t) { return t.levels.length - 1; });

  /** rows: engine profiles ({behaviour, flex, pref, acc, weight, sociability, interests, conflictStyle, traits[3]}). */
  function Cohort(rows) {
    this.rows = rows;
    this.scorer = new G._internal.Scorer(rows);
    this.bits = range(N_INT).map(function (k) {
      var n = 0; rows.forEach(function (r) { n += (r.interests >> k) & 1; });
      return Math.min(COMMON_FULL, Math.max(0.5, -Math.log2(Math.max(n / Math.max(1, rows.length), 1e-3))));
    });
  }
  Cohort.prototype.score = function (g) { return this.scorer.score(g); };
  Cohort.prototype.parts = function (g) {
    var out = { steer: 0, close: 0, voice: 0, interests: 0 }, n = 0;
    for (var a = 0; a < g.length; a++) for (var b = a + 1; b < g.length; b++) {
      var p = this.rows[g[a]], q = this.rows[g[b]], x = p.traits, y = q.traits, both = p.interests & q.interests, common = 0;
      for (var k = 0; k < N_INT; k++) if ((both >> k) & 1) common += this.bits[k];
      out.steer += Math.pow(x[0] + y[0], 2) / 4; out.close += Math.pow(x[1] - y[1], 2) / 4;
      out.voice += Math.max(0, -x[2]) * Math.max(0, -y[2]); out.interests += 1 - Math.min(1, common / COMMON_FULL); n++;
    }
    Object.keys(out).forEach(function (k) { out[k] /= n; });
    return out;
  };
  Cohort.prototype.units = function (g) { var p = this.parts(g); return Object.keys(WEIGHTS).reduce(function (s, k) { return s + WEIGHTS[k] * p[k]; }, 0); };
  Cohort.prototype.shared = function (g) {
    var rows = this.rows, bits = this.bits, m = g.reduce(function (s, i) { return s & rows[i].interests; }, -1);
    return range(N_INT).filter(function (k) { return (m >> k) & 1; }).sort(function (a, b) { return bits[b] - bits[a] || a - b; }).map(function (k) { return X.INTERESTS[k]; });
  };

  /** Everyone in ``pool`` who can share a room with ``me``, best first. A firm limit is never crossed:
      the engine marks such a pair infeasible and it is left out here. */
  Cohort.prototype.rank = function (me, pool) {
    var self = this;
    return pool.map(function (o) {
      var g = [me, o].sort(function (a, b) { return a - b; }), s = self.score(g);
      return s.feasible ? { row: o, review: s.review, cost: s.cost + X.PHI_SCALE * PRODUCT_WEIGHT * self.units(g) } : null;
    }).filter(Boolean).sort(function (a, b) { return a.cost - b.cost || a.row - b.row; });
  };

  // ------------------------------------------------------------------ pages.py

  function up(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function firstName(n) { var w = n.split(/\s+/).filter(Boolean); return w.filter(function (x) { return x.length > 1 && x.slice(-1) !== '.'; })[0] || w[0] || n; }
  /** House rules or topics without the ones only the roommates may read (pages.for_staff). */
  function forStaff(rows) { return rows.filter(function (r) { return r.topic !== 'food'; }); }
  function rulesFor(norms, habits) {
    var out = [];
    G.TOPICS.forEach(function (t, i) {
      var n = norms[i];
      if (n < 0 || habits.every(function (b) { return b[i] === G.UNKNOWN; }) || (INTENSITY[i] && n >= TOP[i])) return;
      out.push({ topic: t.key, text: INTENSITY[i] ? up(X.CONTENT[t.key].norm_phrase[n]) : 'Fan or AC ' + P.fanWords[n] + ' at night, unless you both agree to change it' });
    });
    return out;
  }
  function maxOver(m, t) { return Math.max.apply(null, m.map(function (r) { return r[t]; })); }
  function roomPage(cohort, g, names) {
    var gs = cohort.score(g);
    if (!gs.feasible) throw new Error("a room that crosses a firm limit can't be published");
    var touched = range(T).filter(function (t) { return maxOver(gs.change, t) > 0 || maxOver(gs.tol, t) > 0; });
    var heat = function (t) { return maxOver(gs.tol, t) + maxOver(gs.change, t); };
    var talk = touched.slice().sort(function (a, b) { return heat(b) - heat(a) || a - b; }).map(function (t) { return G.KEYS[t]; });
    return { names: names.map(firstName), rules: rulesFor(gs.norms, g.map(function (i) { return cohort.rows[i].behaviour; })),
      promises: g.map(function (_, k) { return range(T).filter(function (t) { return gs.change[k][t] > 0; }).map(function (t) { return 'You said you could ' + X.CONTENT[G.KEYS[t]].flex_opts[gs.norms[t]]; }); }),
      shared: cohort.shared(g), talk: (talk.length ? talk : ['guests', 'late_activity']).slice(0, 3).map(function (k) { return { topic: k, question: P.starters[k] }; }) };
  }
  function comfort(b) {
    if (b === null) return { key: 'blocked', label: "Doesn't work" };
    return b <= 2.5 ? { key: 'easy', label: 'Easy fit' } : b <= 6 ? { key: 'some', label: 'Some give and take' } : { key: 'care', label: 'Needs a conversation' };
  }
  /** For staff, so daily habits only: a line on personality would describe both people named beside it. */
  function whyLines(cohort, g) {
    var gs = cohort.score(g), calm = range(T).filter(function (t) { return !maxOver(gs.change, t) && !maxOver(gs.tol, t); }).length;
    return [{ label: 'Daily habits', text: calm + ' of ' + T + ' topics need no compromise' }];
  }
  var FIRST_NIGHT = ['Whose bed is okay to sit on?', 'One alarm or a few snoozes?', 'When someone calls home, does the other step out, or is earphones enough?',
    'Who sweeps, and on which day?', 'Who has the key when one of you is out?', 'Shared things like soap or a kettle, if allowed: split the cost or keep separate?',
    'What changes in exam week?', 'If something bothers one of us, how do we say it?'];
  var ASKS = [{ key: 'listen', question: 'Do you two listen to each other?', options: ['Mostly', 'Sometimes', 'Not much'] },
    { key: 'smells', question: 'Smells in the room', options: ['No problem', 'Now and then', 'Often'] }];
  var RAISED = { listen: "Talking things over isn't working yet", smells: 'Smells in the room came up' };
  function officeNote(contact) {
    return "Need something a survey can't sort out, like a stricter food rule or a room without smoke? Tell " + contact +
      ". You don't have to say why. They'll know you asked, but not what you answered here.";
  }
  function checkinTopics(page) {
    var keys = page.talk.map(function (x) { return x.topic; }).concat(['late_activity', 'clutter', 'guests', 'in_room_audio']);
    return keys.filter(function (k, i) { return keys.indexOf(k) === i && INTENSITY[G.KEYS.indexOf(k)]; }).slice(0, 4)
      .map(function (k) { return { topic: k, label: G.TOPICS[G.KEYS.indexOf(k)].label, options: X.CONTENT[k].ruler.slice() }; });
  }

  // ------------------------------------------------------------------ recorded students (demo/record.py)

  var ORDER = ['behaviour', 'flex', 'pref', 'acc', 'weight'];
  /** Digits (five answers per topic, then two), interest mask, three traits x 10,000 -> engine profile. */
  function unpack(r) {
    var d = r[0], end = 5 * G.TOPICS.length, out = { sociability: +d[end], conflictStyle: +d[end + 1], interests: r[1], traits: r.slice(2, 5).map(function (x) { return x / 1e4; }) };
    ORDER.forEach(function (k, i) { out[k] = d.slice(i * G.TOPICS.length, (i + 1) * G.TOPICS.length).split('').map(function (c) { return +c - (i < 2 ? 1 : 0); }); });
    return out;
  }
  function iso(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  /** A date (YYYY-MM-DD) moved by whole days; without a date, today. */
  function day(from, days) { var p = from ? from.split('-') : null, d = p ? new Date(+p[0], +p[1] - 1, +p[2]) : new Date(); d.setDate(d.getDate() + (days || 0)); return iso(d); }

  TR.rooms = { Cohort: Cohort, rulesFor: rulesFor, forStaff: forStaff, roomPage: roomPage, comfort: comfort, whyLines: whyLines, checkinTopics: checkinTopics,
    FIRST_NIGHT: FIRST_NIGHT, ASKS: ASKS, RAISED: RAISED, officeNote: officeNote,
    firstName: firstName, unpack: unpack, day: day, WEIGHT: PRODUCT_WEIGHT };
})();
