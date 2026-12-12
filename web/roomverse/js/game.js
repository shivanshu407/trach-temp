/* SV.game v3 — trach-temp's survey + matching engine, ported to a plain classic script (no DOM).
   Sources (trach-temp, read-only reference):
     trach/model.py                firm_mask (the one definition of a firm limit), topic kinds/levels
     trach/instrument/adaptive.py  Session: story order, branching, firm-limit budget, consistency checks,
                                   undo by log replay, reopen, chapter(), remaining_seconds(), responses()
     trach/instrument/bws.py       relabel (numpy-exact seeded permutation), rank/known_order/tiers/tiebreak
     trach/instrument/profile.py   summary_fields / summary_text
     trach/scoring.py              negotiation scoring (robust_samples = 0), unknown imputation, channels, phi
     trach/candidates.py           exhaustive group scoring
     trach/explain.py              fit_card, agreement_draft, explain_infeasible
   Rules kept from the repo: firm limits are hard constraints; no identity inputs; deterministic
   (the only randomness is bws.relabel, seeded from the session's stored seed, numpy-identical).
   Requires js/data.js (SV.DATA v3). */
(function () {
  'use strict';
  var SV = (window.SV = window.SV || {});
  var D = SV.DATA, X = D.TRACH;

  /* ================================================================== *
   * model.py
   * ================================================================== */
  var UNKNOWN = X.UNKNOWN;
  var TOPICS = X.TOPICS, T = TOPICS.length;
  var KEYS = TOPICS.map(function (t) { return t.key; });
  var TOPIC_INDEX = {};
  KEYS.forEach(function (k, i) { TOPIC_INDEX[k] = i; });
  var INTENSITY = TOPICS.map(function (t) { return t.kind === 'intensity'; });
  var N_LEVELS = TOPICS.map(function (t) { return t.levels.length; });
  var CHANNELS = X.CHANNELS;
  var CHANNEL_IDX = TOPICS.map(function (t) { return CHANNELS.indexOf(t.channel); });
  var SUM = TOPICS.map(function (t) { return t.aggregate === 'sum'; });
  var PER_MONTH = TOPICS.map(function (t) { return t.per_month && t.per_month.length ? t.per_month : null; });

  /** model.firm_mask for one student row: true where the student has a firm limit.
      intensity: some roommate level is "not OK" (acc below the top level).
      shared:    some setting is out of reach from the ideal (tolerated distance < max(beh, top-beh)). */
  function firmMask(behaviour, acc) {
    var out = [];
    for (var t = 0; t < T; t++) {
      var top = N_LEVELS[t] - 1, b = behaviour[t], a = acc[t];
      if (INTENSITY[t]) out.push(a < top);
      else out.push(b !== UNKNOWN && a < Math.max(b, top - b));
    }
    return out;
  }
  /** adaptive.is_firm: the scalar form of firm_mask for one topic (b may be undefined = not answered). */
  function isFirm(t, b, acc) {
    if (b === undefined || b === null) b = UNKNOWN;
    var beh = [], ac = [];
    for (var i = 0; i < T; i++) { beh.push(i === t ? b : 0); ac.push(i === t ? acc : N_LEVELS[i] - 1); }
    return firmMask(beh, ac)[t];
  }

  /* ================================================================== *
   * numpy-identical seeded permutation (SeedSequence -> PCG64 -> Generator.permutation)
   * used only by bws.relabel(design, seed) = np.random.default_rng([seed, 7919])
   * ================================================================== */
  function mul32(a, b) { return Math.imul(a, b) >>> 0; }
  function seedSequence(words) {
    var INIT_A = 0x43b0d7e5, MULT_A = 0x931e8875, MIX_L = 0xca01f9dd, MIX_R = 0x4973f715;
    var hc = INIT_A;
    function hashmix(v) { v = (v ^ hc) >>> 0; hc = mul32(hc, MULT_A); v = mul32(v, hc); return (v ^ (v >>> 16)) >>> 0; }
    function mix(x, y) { var r = (mul32(MIX_L, x) - mul32(MIX_R, y)) >>> 0; return (r ^ (r >>> 16)) >>> 0; }
    var pool = [0, 0, 0, 0], s, d;
    for (var i = 0; i < 4; i++) pool[i] = hashmix(i < words.length ? words[i] : 0);
    for (s = 0; s < 4; s++) for (d = 0; d < 4; d++) if (s !== d) pool[d] = mix(pool[d], hashmix(pool[s]));
    for (s = 4; s < words.length; s++) for (d = 0; d < 4; d++) pool[d] = mix(pool[d], hashmix(words[s]));
    return function generate(n) {
      var h = 0x8b51f9dd, out = [];
      for (var j = 0; j < n; j++) {
        var v = (pool[j % 4] ^ h) >>> 0; h = mul32(h, 0x58f38ded); v = mul32(v, h); out.push((v ^ (v >>> 16)) >>> 0);
      }
      return out;
    };
  }
  var BI = typeof BigInt === 'function' ? BigInt : null;
  function pcg64(gen) {
    var M128 = (BI(1) << BI(128)) - BI(1), M64 = (BI(1) << BI(64)) - BI(1);
    var MULT = BI('0x2360ED051FC65DA44385DF649FCCF645');
    var w = gen(8);
    function u64(i) { return (BI(w[2 * i + 1]) << BI(32)) | BI(w[2 * i]); }
    var seed = (u64(0) << BI(64)) | u64(1), initseq = (u64(2) << BI(64)) | u64(3);
    var state = BI(0), inc = ((initseq << BI(1)) | BI(1)) & M128;
    function step() { state = (state * MULT + inc) & M128; }
    step(); state = (state + seed) & M128; step();
    var has32 = false, buf = 0;
    function next64() {
      step();
      var rot = Number(state >> BI(122)), x = ((state >> BI(64)) ^ state) & M64;
      return rot ? ((x >> BI(rot)) | (x << BI(64 - rot))) & M64 : x;
    }
    return { next32: function () {
      if (has32) { has32 = false; return buf; }
      var v = next64(); has32 = true; buf = Number(v >> BI(32)); return Number(v & BI(0xffffffff));
    } };
  }
  function npInterval(r, max) {
    if (max === 0) return 0;
    var m = max; m |= m >>> 1; m |= m >>> 2; m |= m >>> 4; m |= m >>> 8; m |= m >>> 16;
    var v;
    do { v = (r.next32() & m) >>> 0; } while (v > max);
    return v;
  }
  function npShuffle(r, a) {
    for (var i = a.length - 1; i > 0; i--) { var j = npInterval(r, i), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function seedWords(seed) {
    var out = [], x = BI(seed);
    if (x === BI(0)) return [0];
    while (x > BI(0)) { out.push(Number(x & BI(0xffffffff))); x >>= BI(32); }
    return out;
  }
  function range(n) { var a = []; for (var i = 0; i < n; i++) a.push(i); return a; }
  function validSeed(seed) { return typeof seed === 'number' && Number.isSafeInteger(seed) && seed >= 0; }

  /* ================================================================== *
   * bws.py (runtime parts)
   * ================================================================== */
  var DEFAULT_DESIGN = X.DEFAULT_DESIGN, TIER_QUOTA = X.TIER_QUOTA, BLOCK_SIZE = X.BLOCK_SIZE;
  function relabel(design, seed, nItems) {
    if (seed === null || seed === undefined) return design.map(function (b) { return b.slice(); });
    if (!BI) throw new Error('BigInt is required for a seeded best-worst design');
    var r = pcg64(seedSequence(seedWords(seed).concat([7919])));
    var perm = npShuffle(r, range(nItems || X.N_ITEMS));
    var blocks = design.map(function (b) { return npShuffle(r, b.slice()).map(function (i) { return perm[i]; }); });
    var order = npShuffle(r, range(blocks.length));
    return order.map(function (o) { return blocks[o]; });
  }
  function zeros(n) { var a = []; for (var i = 0; i < n; i++) a.push(0); return a; }
  function matrix(n, v) { var m = []; for (var i = 0; i < n; i++) { var r = []; for (var j = 0; j < n; j++) r.push(v); m.push(r); } return m; }
  function impliedWins(design, choices, n) {
    var w = matrix(n, 0);
    for (var s = 0; s < Math.min(design.length, choices.length); s++) {
      var b = design[s], best = choices[s][0], worst = choices[s][1];
      b.forEach(function (x) {
        if (x !== best) w[best][x] += 1;
        if (x !== worst && x !== best) w[x][worst] += 1;
      });
    }
    return w;
  }
  function knownOrder(wins) {
    var n = wins.length, c = matrix(n, false), i, j, k;
    for (i = 0; i < n; i++) for (j = 0; j < n; j++) c[i][j] = wins[i][j] > wins[j][i];
    for (k = 0; k < n; k++) {
      var colk = c.map(function (row) { return row[k]; }), rowk = c[k].slice();
      for (i = 0; i < n; i++) for (j = 0; j < n; j++) c[i][j] = c[i][j] || (colk[i] && rowk[j]);
    }
    var out = matrix(n, false);
    for (i = 0; i < n; i++) for (j = 0; j < n; j++) out[i][j] = c[i][j] && !c[j][i];
    return out;
  }
  function bwsCounts(design, choices, n) {
    var best = zeros(n), worst = zeros(n), shown = zeros(n);
    for (var s = 0; s < Math.min(design.length, choices.length); s++) {
      best[choices[s][0]] += 1; worst[choices[s][1]] += 1;
      design[s].forEach(function (x) { shown[x] += 1; });
    }
    return { best: best, worst: worst, shown: shown };
  }
  function bwsRank(core, coreChoices, extra, extraChoices, hint, n) {
    var cnt = bwsCounts(core, coreChoices, n);
    var score = cnt.best.map(function (b, i) { return b - cnt.worst[i]; });
    var wins = impliedWins(core.concat(extra || []), coreChoices.concat(extraChoices || []), n);
    var known = knownOrder(wins);
    var h = hint || zeros(n);
    var prio = range(n).sort(function (a, b) {
      return (score[b] - score[a]) || (cnt.best[b] - cnt.best[a]) || (h[b] - h[a]) || (a - b);
    });
    var left = prio.slice(), order = [];
    while (left.length) {
      for (var x = 0; x < left.length; x++) {
        var i = left[x], blocked = false;
        for (var y = 0; y < left.length; y++) { var j = left[y]; if (j !== i && known[j][i]) { blocked = true; break; } }
        if (!blocked) { order.push(i); left.splice(x, 1); break; }
      }
    }
    return { score: score, best: cnt.best, worst: cnt.worst, shown: cnt.shown, wins: wins, known: known, order: order };
  }
  function ambiguousAt(known, items, k) {
    if (k <= 0 || k >= items.length) return [];
    var n = items.length, out = [];
    for (var i = 0; i < n; i++) {
      var above = 0, below = 0;
      for (var j = 0; j < n; j++) {
        if (known[items[j]][items[i]]) above++;
        if (known[items[i]][items[j]]) below++;
      }
      var surelyIn = (n - 1 - below) <= k - 1, surelyOut = above >= k;
      if (!(surelyIn || surelyOut)) out.push(items[i]);
    }
    return out;
  }
  function boundaries(nFirm, nFree, quota) {
    var k4 = Math.max(0, quota[0] - nFirm);
    return [k4, k4 + quota[1]].filter(function (k) { return k > 0 && k < nFree; });
  }
  function tiebreakBlock(res, firm, quota, blockSize) {
    var free = res.order.filter(function (i) { return !firm[i]; });
    var nFirm = firm.filter(Boolean).length;
    var bs = boundaries(nFirm, free.length, quota);
    for (var q = 0; q < bs.length; q++) {
      var k = bs[q], amb = ambiguousAt(res.known, free, k);
      if (amb.length >= 2) {
        var pos = {};
        free.forEach(function (t, p) { pos[t] = p; });
        amb.sort(function (a, b) { return (Math.abs(pos[a] + 0.5 - k) - Math.abs(pos[b] + 0.5 - k)) || (pos[a] - pos[b]); });
        return amb.slice(0, blockSize).sort(function (a, b) { return pos[a] - pos[b]; });
      }
    }
    return null;
  }
  function tiers(order, firm, quota) {
    var w = order.map(function () { return 1; });
    firm.forEach(function (f, t) { if (f) w[t] = 4; });
    var free = order.filter(function (i) { return !firm[i]; });
    var k4 = Math.max(0, quota[0] - firm.filter(Boolean).length);
    free.forEach(function (t, p) { w[t] = p < k4 ? 4 : (p < k4 + quota[1] ? 2 : 1); });
    return w;
  }

  /* ================================================================== *
   * items.py — item builders (all wording from SV.DATA.TRACH, verbatim)
   * ================================================================== */
  var CONTENT = X.CONTENT, SECONDS = X.SECONDS, STORY = X.STORY, STORY_ORDER = X.STORY_ORDER, CHAPTERS = X.CHAPTERS;
  var NOT_SURE = null, NOT_SURE_LABEL = X.NOT_SURE_LABEL;
  function opt(value, label) { return { value: value, label: label }; }
  function item(id, kind, prompt, options, topic, scene, seconds, meta) {
    return { id: id, kind: kind, prompt: prompt, options: options || [], topic: topic === undefined ? null : topic,
      scene: scene || '', seconds: seconds || 0, meta: meta || {} };
  }
  function behaviourItem(key) {
    var c = CONTENT[key];
    var opts = c.behaviour_opts.map(function (s, i) { return opt(i, s); });
    opts.push(TOPICS[TOPIC_INDEX[key]].kind === 'shared' ? opt(NOT_SURE, 'No preference / not sure') : opt(NOT_SURE, NOT_SURE_LABEL));
    return item('beh:' + key, 'behaviour', c.behaviour_q, opts, key, c.scene, SECONDS.behaviour);
  }
  function toleranceItem(key) {
    var c = CONTENT[key], t = TOPICS[TOPIC_INDEX[key]];
    if (t.kind === 'shared') {
      var o = c.shared_tol_opts.map(function (s, d) { return opt(d + 1, s); });
      o.push(opt(NOT_SURE, NOT_SURE_LABEL));
      return item('tol:' + key, 'tolerance', c.tolerance_q, o, key, '', SECONDS.tolerance_shared, { input: 'single' });
    }
    var opts = c.ruler.map(function (s, i) { return opt(i, s); });
    opts.push(opt(NOT_SURE, NOT_SURE_LABEL));
    return item('tol:' + key, 'tolerance', c.tolerance_q, opts, key, '', SECONDS.tolerance,
      { input: 'two_handle_ruler', handles: ['Fine up to', 'OK up to'], bands: ['fine', 'I\'d rather not, but OK', 'not OK for me'],
        value: '(fine_up_to, ok_up_to); ok_up_to = last level means no firm limit' });
  }
  function flexItem(key, behaviour, norm) {
    var c = CONTENT[key];
    var opts = [opt(behaviour, 'Not reliably – I\'d stay at \'' + c.behaviour_opts[behaviour] + '\'')];
    for (var lv = behaviour - 1; lv >= 0; lv--) opts.push(opt(lv, 'Yes – I could reliably ' + c.flex_opts[lv]));
    opts.push(opt(NOT_SURE, NOT_SURE_LABEL));
    return item('flex:' + key, 'flex', c.flex_q.replace('{norm}', c.norm_phrase[norm]), opts, key, '', SECONDS.flex,
      { behaviour: behaviour, norm: norm });
  }
  function bwsItem(id, block, tiebreak) {
    return item(id, 'bws', tiebreak ? X.BWS_TIEBREAK_PROMPT : X.BWS_PROMPT,
      block.map(function (k) { return opt(k, X.BWS_LABELS[k]); }), null, '', SECONDS.bws,
      { block: block.slice(), value: '(most_key, least_key)' });
  }
  function firmResolveItem(firm, budget) {
    var prompt = 'You\'ve marked something as \'not OK for me\' in ' + firm.length + ' topics. To keep good matches ' +
      'possible, pick the ' + budget + ' that matter most. For the others we\'ll record ' +
      '\'I\'d rather not, but OK\' – they still count, just not as a hard limit.';
    return item('firm_resolve', 'firm_resolve', prompt, firm.map(function (k) { return opt(k, TOPICS[TOPIC_INDEX[k]].label); }),
      null, '', SECONDS.firm_resolve, { firm: firm.slice(), budget: budget });
  }
  function confirmItem(check, text, edits) {
    var opts = [opt('keep', 'Yes, that\'s right')].concat(edits.map(function (e) { return opt('edit:' + e[0], e[1]); }));
    return item('confirm:' + check, 'confirm', text, opts, null, '', SECONDS.confirm,
      { check: check, edits: edits.map(function (e) { return e[0]; }) });
  }
  function sociabilityItem() {
    return item('sociability', 'sociability', X.SOCIABILITY_Q, X.SOCIABILITY_OPTS.map(function (s, i) { return opt(i, s); }),
      null, '', SECONDS.sociability);
  }
  function conflictItem() {
    return item('conflict_style', 'conflict_style', X.CONFLICT_Q,
      X.CONFLICT_OPTS.map(function (s, i) { return opt(i, s); }).concat([opt(NOT_SURE, NOT_SURE_LABEL)]),
      null, '', SECONDS.conflict_style);
  }
  function interestsItem() {
    return item('interests', 'interests', X.INTERESTS_Q, X.INTERESTS.map(function (k) { return opt(k, k); }),
      null, '', SECONDS.interests, { input: 'multi', value: 'iterable of keys' });
  }

  /* ================================================================== *
   * adaptive.py — Session
   * ================================================================== */
  var PRIORS = X.DEFAULT_PRIORS;           // no cohort in the browser: the design prior
  var FIRM_BUDGET = X.FIRM_BUDGET, MAX_TIEBREAK = X.MAX_TIEBREAK, SLEEP_MIN_HOURS = X.SLEEP_MIN_HOURS;
  var MAX_PROMPTS_PER_CHECK = X.MAX_PROMPTS_PER_CHECK, EDITABLE = X.EDITABLE;
  var LIGHTS_OFF_HOUR = X.LIGHTS_OFF_HOUR, ALARM_HOUR = X.ALARM_HOUR;
  var EXPECTED_FLEX_RATE = X.EXPECTED_FLEX_RATE, EXPECTED_TIEBREAK = X.EXPECTED_TIEBREAK;
  var CHAPTER_OF = {};
  STORY.forEach(function (ch, i) { ch[1].forEach(function (k) { CHAPTER_OF[k] = i; }); });

  function isInt(v) { return typeof v === 'number' && Number.isInteger(v); }
  function isNotSure(v) { return v === null || v === undefined; }
  function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function pyInt(v) {            // Python int(): numbers truncate, numeric strings parse, anything else fails
    if (typeof v === 'number' && isFinite(v)) return Math.trunc(v);
    if (typeof v === 'boolean') return v ? 1 : 0;
    if (typeof v === 'string' && /^\s*[+-]?\d+\s*$/.test(v)) return parseInt(v, 10);
    throw new TypeError('not an integer: ' + JSON.stringify(v));
  }
  function round3(x) { return Number(x.toFixed(3)); }
  function sleepHours(late, alarm) { return ALARM_HOUR[alarm] + 24.0 - LIGHTS_OFF_HOUR[late]; }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function clock(h) {            // adaptive._clock
    h = ((h % 24) + 24) % 24;
    return pad2(Math.floor(h)) + ':' + pad2(pyRoundHalfEven((h % 1) * 60));
  }
  function pyRoundHalfEven(x) {
    var f = Math.floor(x), d = x - f;
    if (d > 0.5) return f + 1;
    if (d < 0.5) return f;
    return f % 2 === 0 ? f : f + 1;
  }
  function taps(it, value) {
    if (it.kind === 'bws') return 2;
    if (it.kind === 'tolerance' && !isNotSure(value) && it.meta.input === 'two_handle_ruler') {
      var L = it.options.length - 2;
      return 2 + (value[1] < L ? 1 : 0);
    }
    if (it.kind === 'firm_resolve' || it.kind === 'interests') {
      var n = isInt(value) ? value.toString(2).split('').filter(function (c) { return c === '1'; }).length : toArray(value).length;
      return n + 1;
    }
    return 1;
  }
  function toArray(v) {
    if (Array.isArray(v)) return v.slice();
    if (v && typeof v === 'object' && typeof v[Symbol.iterator] === 'function') return Array.from(v);
    if (typeof v === 'string') return v.split('');
    throw new TypeError('expected a list: ' + JSON.stringify(v));
  }

  /** new Session(saved?)  saved = a previous session.log (replayed deterministically), or {seed}.
      seed: a non-negative integer for the per-session BWS relabelling (null = the frozen design,
      exactly like the reference's Session(seed=None)). Store the log to resume. */
  function Session(saved) {
    saved = saved && typeof saved === 'object' ? saved : {};
    var seed = validSeed(saved.seed) ? saved.seed : null;
    this._reset(seed);
    this.undos = isInt(saved.undos) && saved.undos > 0 ? saved.undos : 0;
    this.replayError = null;
    var entries = Array.isArray(saved.answers) ? saved.answers : [];
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      try {
        if (!Array.isArray(e) || typeof e[0] !== 'string') throw new Error('bad log entry');
        this.next();
        this.answer(e[0], e[1]);
      } catch (err) {
        this.replayError = { index: i, message: String(err && err.message || err) };
        break;
      }
    }
  }
  Session.prototype._reset = function (seed) {
    this.seed = seed;
    this.priors = PRIORS;
    this.firmBudget = FIRM_BUDGET;
    this.maxTiebreak = MAX_TIEBREAK;
    this.tierQuota = TIER_QUOTA;
    this.design = relabel(DEFAULT_DESIGN, seed, T);
    this.beh = {};
    this.tol = {};
    this.flex = {};
    this.bwsCore = this.design.map(function () { return null; });
    this.bwsExtra = [];
    this.bwsDone = false;
    this.sociability = null;
    this.conflict = null;
    this.conflictAnswered = false;
    this.interests = null;
    this.pending = [];
    this.asked = {};
    this._log = [];
    this.flags = [];
    this.prompted = {};
    this.kept = {};
    this.nItems = 0;
    this.seconds = 0;
    this.taps = 0;
    this._current = null;
    this._reopened = false;
    this.inReview = false;
  };
  Object.defineProperty(Session.prototype, 'log', { get: function () {
    return { format: 'roomverse-session', instrument: X.INSTRUMENT_VERSION, seed: this.seed,
      answers: clone(this._log), undos: this.undos };
  } });
  Object.defineProperty(Session.prototype, 'complete', { get: function () { return this.next() === null; } });
  Object.defineProperty(Session.prototype, 'reopened', { get: function () { return this._reopened; } });

  // ------------------------------------------------------------ flow
  Session.prototype.next = function () {
    if (this._current === null) {
      this._current = this._computeNext();
      if (this._current !== null) this.asked[this._current.id] = this._current;
      else this.inReview = true;
    }
    return this._current;
  };
  Session.prototype.nextItem = Session.prototype.next;

  Session.prototype.reopen = function (itemId) {
    if (itemId === null || itemId === undefined) {
      if (this._reopened) { this._reopened = false; this._current = null; }
      return this.next();
    }
    if (!this._reopened && !this.complete) throw new Error('finish the open screens before reopening an earlier one');
    var it = has(this.asked, itemId) ? this.asked[itemId] : null;
    if (!it || EDITABLE.indexOf(it.kind) < 0) throw new Error(JSON.stringify(itemId) + ' is not an earlier editable item');
    if (it.kind === 'flex' && !(this.flexRelevant(TOPIC_INDEX[it.topic]) && has(this.flex, it.topic)))
      throw new Error(JSON.stringify(itemId) + ' no longer applies');
    if (it.kind === 'tolerance' && !INTENSITY[TOPIC_INDEX[it.topic]] && this.beh[it.topic] === UNKNOWN)
      throw new Error(JSON.stringify(itemId) + ' no longer applies');
    this._current = it; this._reopened = true;
    return it;
  };

  Session.prototype.undo = function () {
    if (!this._log.length) throw new Error('nothing to undo');
    var keep = this._log.slice(0, -1), undos = this.undos + 1;
    var fresh = new Session({ seed: this.seed, answers: keep });
    for (var k in fresh) if (has(fresh, k)) this[k] = fresh[k];
    this.undos = undos;
    return this.next();
  };

  Session.prototype.topicFinished = function (key) {
    var t = TOPIC_INDEX[key];
    if (!has(this.beh, key)) return false;
    if (!has(this.tol, key) && !(!INTENSITY[t] && this.beh[key] === UNKNOWN)) return false;
    return !(this.flexRelevant(t) && !has(this.flex, key));
  };

  /** {index, name, fraction}: index into CHAPTERS (4 = bedtime, 5 = complete). Progress only. */
  Session.prototype.chapter = function () {
    var self = this, r = this._chapter();
    return { index: r[0], name: r[0] < CHAPTERS.length ? CHAPTERS[r[0]] : 'complete', fraction: r[1],
      chapters: CHAPTERS.slice(), done: STORY_ORDER.filter(function (k) { return self.topicFinished(k); }).length };
  };
  Session.prototype._chapter = function () {
    for (var i = 0; i < STORY.length; i++) {
      var ks = STORY[i][1], self = this;
      if (!ks.every(function (k) { return self.topicFinished(k); })) {
        var done = 0;
        ks.forEach(function (k) {
          if (self.topicFinished(k)) done += 1;
          else {
            var exp = 2 + (INTENSITY[TOPIC_INDEX[k]] ? EXPECTED_FLEX_RATE : 0);
            done += Math.min(0.9, ((has(self.beh, k) ? 1 : 0) + (has(self.tol, k) ? 1 : 0) + (has(self.flex, k) ? 1 : 0)) / exp);
          }
        });
        return [i, round3(done / ks.length)];
      }
    }
    if (this.firmTopics().length > this.firmBudget) return [STORY.length - 1, 0.95];
    if (this.complete && !this._reopened) return [STORY.length + 1, 1.0];
    var d = this.bwsCore.filter(function (c) { return c !== null; }).length + this.bwsExtra.length +
      (this.sociability !== null ? 1 : 0) + (this.conflictAnswered ? 1 : 0) + (this.interests !== null ? 1 : 0);
    var total = this.bwsCore.length + EXPECTED_TIEBREAK + 3;
    return [STORY.length, round3(Math.min(d / total, 0.95))];
  };

  Session.prototype.remainingSeconds = function (review) {
    var S = SECONDS, self = this;
    var rem = review === false ? 0.0 : X.REVIEW_SECONDS;
    STORY_ORDER.forEach(function (k) {
      if (self.topicFinished(k)) return;
      var t = TOPIC_INDEX[k];
      rem += has(self.beh, k) ? 0 : S.behaviour;
      if (!has(self.tol, k)) rem += INTENSITY[t] ? S.tolerance : S.tolerance_shared;
      if (INTENSITY[t] && !has(self.flex, k)) rem += EXPECTED_FLEX_RATE * S.flex;
    });
    if (this.firmTopics().length > this.firmBudget) rem += S.firm_resolve;
    rem += this.bwsCore.filter(function (c) { return c === null; }).length * S.bws;
    if (!this.bwsDone) rem += Math.min(EXPECTED_TIEBREAK, this.maxTiebreak - this.bwsExtra.length) * S.bws;
    rem += (this.sociability === null ? 1 : 0) * S.sociability;
    rem += (!this.conflictAnswered ? 1 : 0) * S.conflict_style;
    rem += (this.interests === null ? 1 : 0) * S.interests;
    var cur = this.next();
    rem += this.pending.filter(function (p) { return p.kind === 'confirm'; }).length * S.confirm;
    if (cur !== null && cur.kind === 'confirm') rem += S.confirm;
    return rem;
  };
  Session.prototype.remaining_seconds = Session.prototype.remainingSeconds;

  Session.prototype._computeNext = function () {
    while (this.pending.length) {
      var it = this.pending.shift();
      if (it.kind !== 'confirm' || this._checkOpen(it.meta.check)) return it;
    }
    for (var s = 0; s < STORY_ORDER.length; s++) {
      var k = STORY_ORDER[s], t = TOPIC_INDEX[k];
      if (!has(this.beh, k)) return behaviourItem(k);
      if (!has(this.tol, k) && !(!INTENSITY[t] && this.beh[k] === UNKNOWN)) return toleranceItem(k);
      if (this.flexRelevant(t) && !has(this.flex, k))
        return flexItem(k, this.beh[k], Math.max(this.priors.tau[t], this.beh[k] - 1));
    }
    var firm = this.firmTopics();
    if (firm.length > this.firmBudget) return firmResolveItem(firm, this.firmBudget);
    for (var i = 0; i < this.bwsCore.length; i++)
      if (this.bwsCore[i] === null) return bwsItem('bws:' + i, this.design[i].map(function (x) { return KEYS[x]; }));
    if (!this.bwsDone) {
      if (this.bwsExtra.length < this.maxTiebreak) {
        var block = tiebreakBlock(this._bwsRank(), this._firmMask(), this.tierQuota, BLOCK_SIZE);
        if (block !== null) return bwsItem('bws_tb:' + this.bwsExtra.length, block.map(function (x) { return KEYS[x]; }), true);
      }
      this.bwsDone = true;
    }
    if (this.sociability === null) return sociabilityItem();
    if (!this.conflictAnswered) return conflictItem();
    if (this.interests === null) return interestsItem();
    return null;
  };

  Session.prototype.flexRelevant = function (t) {
    var b = has(this.beh, KEYS[t]) ? this.beh[KEYS[t]] : UNKNOWN;
    return INTENSITY[t] && b !== UNKNOWN && b > this.priors.tau[t];
  };
  Session.prototype.firmTopics = function () {
    var out = [];
    for (var t = 0; t < T; t++) {
      var k = KEYS[t], v = this.tol[k];
      if (v === undefined || v === null) continue;
      if (isFirm(t, has(this.beh, k) ? this.beh[k] : UNKNOWN, v[1])) out.push(k);
    }
    return out;
  };
  Session.prototype._firmMask = function () {
    var firm = this.firmTopics();
    return KEYS.map(function (k) { return firm.indexOf(k) >= 0; });
  };
  Session.prototype._hint = function () {
    var h = zeros(T);
    for (var t = 0; t < T; t++) {
      var v = this.tol[KEYS[t]];
      if (INTENSITY[t] && v !== undefined && v !== null) h[t] = 1.0 - v[0] / (N_LEVELS[t] - 1);
    }
    return h;
  };
  Session.prototype._bwsRank = function () {
    var core = [], cc = [];
    for (var i = 0; i < this.design.length; i++) if (this.bwsCore[i] !== null) { core.push(this.design[i]); cc.push(this.bwsCore[i]); }
    return bwsRank(core, cc, this.bwsExtra.map(function (e) { return e[0]; }), this.bwsExtra.map(function (e) { return e[1]; }), this._hint(), T);
  };

  // ------------------------------------------------------------ answers
  Session.prototype.answer = function (itemId, value) {
    var cur = this._current, it;
    if (cur !== null && cur.id === itemId) it = cur;
    else if (has(this.asked, itemId) && EDITABLE.indexOf(this.asked[itemId].kind) >= 0) it = this.asked[itemId];
    else throw new Error(JSON.stringify(itemId) + ' is not the current item and not an editable earlier one');
    if (value === undefined) value = null;
    this['_on_' + it.kind](it, value);
    this._log.push([itemId, clone(value)]);
    this.nItems += 1;
    this.seconds += it.seconds;
    this.taps += taps(it, value);
    this._current = null;
    this._reopened = false;
  };
  Session.prototype._on_behaviour = function (it, value) {
    var t = TOPIC_INDEX[it.topic];
    if (!isNotSure(value) && !(isInt(value) && value >= 0 && value < N_LEVELS[t]))
      throw new Error('behaviour level out of range: ' + JSON.stringify(value));
    var nw = isNotSure(value) ? UNKNOWN : value;
    var old = has(this.beh, it.topic) ? this.beh[it.topic] : null;
    this.beh[it.topic] = nw;
    if (old !== null && old !== nw && has(this.flex, it.topic)) delete this.flex[it.topic];
    this._runChecks(it.topic);
  };
  Session.prototype._on_tolerance = function (it, value) {
    var t = TOPIC_INDEX[it.topic], L = N_LEVELS[t] - 1;
    if (isNotSure(value)) this.tol[it.topic] = null;
    else if (INTENSITY[t]) {
      var arr = toArray(value);
      if (arr.length !== 2) throw new Error('need (fine_up_to, ok_up_to): ' + JSON.stringify(value));
      var p = pyInt(arr[0]), a = pyInt(arr[1]);
      if (!(0 <= p && p <= a && a <= L)) throw new Error('need 0 <= fine_up_to <= ok_up_to <= ' + L + ': ' + JSON.stringify(value));
      this.tol[it.topic] = [p, a];
    } else {
      var d = pyInt(value);
      if ([1, 2, 3].indexOf(d) < 0) throw new Error('shared-topic tolerance is a distance 1..3: ' + JSON.stringify(value));
      this.tol[it.topic] = [0, d >= 3 ? L : d];
    }
    this._runChecks(it.topic);
  };
  Session.prototype._on_firm_resolve = function (it, value) {
    var keep = toArray(value), firm = it.meta.firm, self = this;
    if (keep.length > this.firmBudget || !keep.every(function (k) { return firm.indexOf(k) >= 0; }))
      throw new Error('choose at most ' + this.firmBudget + ' of ' + JSON.stringify(firm));
    firm.forEach(function (k) {
      if (keep.indexOf(k) < 0) {
        self.tol[k] = [self.tol[k][0], N_LEVELS[TOPIC_INDEX[k]] - 1];
        self.flags.push('firm_downgraded:' + k);
      }
    });
  };
  Session.prototype._on_bws = function (it, value) {
    var v = toArray(value), most = v[0], least = v[1], block = it.meta.block;
    if (v.length !== 2 || block.indexOf(most) < 0 || block.indexOf(least) < 0 || most === least)
      throw new Error('most/least must be two different topics of ' + JSON.stringify(block));
    var choice = [TOPIC_INDEX[most], TOPIC_INDEX[least]];
    var parts = it.id.split(':');
    if (parts[0] === 'bws') this.bwsCore[parseInt(parts[1], 10)] = choice;
    else this.bwsExtra.push([block.map(function (k) { return TOPIC_INDEX[k]; }), choice]);
  };
  Session.prototype._on_flex = function (it, value) {
    var b = this.beh[it.topic];
    if (!isNotSure(value) && !(isInt(value) && value >= 0 && value <= b))
      throw new Error('flexibility must be a level between 0 and own behaviour ' + b + ': ' + JSON.stringify(value));
    this.flex[it.topic] = isNotSure(value) ? null : value;
  };
  Session.prototype._on_confirm = function (it, value) {
    var check = it.meta.check;
    if (value === 'keep') {
      this.kept[JSON.stringify([check, this._signature(check)])] = true;
      this.flags.push('confirmed:' + check);
      return;
    }
    if (!(typeof value === 'string' && value.slice(0, 5) === 'edit:' && it.meta.edits.indexOf(value.slice(5)) >= 0))
      throw new Error('confirm answer must be \'keep\' or one of ' + JSON.stringify(it.meta.edits) + ': ' + JSON.stringify(value));
    var parts = value.slice(5).split(':');
    this.pending.unshift(parts[0] === 'beh' ? behaviourItem(parts[1]) : toleranceItem(parts[1]));
  };
  Session.prototype._on_sociability = function (it, value) {
    var v = pyInt(value);
    if (!(0 <= v && v <= 4)) throw new Error('sociability is 0..4');
    this.sociability = v;
  };
  Session.prototype._on_conflict_style = function (it, value) {
    if (!isNotSure(value) && [0, 1, 2].indexOf(pyInt(value)) < 0) throw new Error('conflict style is 0..2 or None');
    this.conflict = isNotSure(value) ? null : pyInt(value);
    this.conflictAnswered = true;
  };
  Session.prototype._on_interests = function (it, value) {
    var mask;
    if (isInt(value)) mask = value;
    else {
      var keys = toArray(value), unknown = keys.filter(function (k) { return X.INTERESTS.indexOf(k) < 0; });
      if (unknown.length) throw new Error('unknown interests ' + JSON.stringify(unknown));
      mask = 0;
      keys.filter(function (k, i) { return keys.indexOf(k) === i; }).forEach(function (k) { mask += 1 << X.INTERESTS.indexOf(k); });
    }
    if (!(0 <= mask && mask < (1 << X.INTERESTS.length))) throw new Error('interest mask out of range');
    this.interests = mask;
  };

  // ------------------------------------------------------------ consistency checks
  Session.prototype._signature = function (check) {
    var g = function (o, k) { return has(o, k) ? o[k] : null; };
    if (check === 'sleep') return [g(this.beh, 'late_activity'), g(this.beh, 'early_alarm')];
    var key = check.split(':')[1];
    return [g(this.beh, key), g(this.tol, key)];
  };
  Session.prototype._inconsistent = function (check) {
    if (check === 'sleep') {
      var late = has(this.beh, 'late_activity') ? this.beh.late_activity : UNKNOWN;
      var alarm = has(this.beh, 'early_alarm') ? this.beh.early_alarm : UNKNOWN;
      return late !== UNKNOWN && alarm !== UNKNOWN && sleepHours(late, alarm) < SLEEP_MIN_HOURS;
    }
    var key = check.split(':')[1];
    var b = has(this.beh, key) ? this.beh[key] : UNKNOWN, v = this.tol[key];
    return b !== UNKNOWN && v !== undefined && v !== null && v[1] < b;
  };
  Session.prototype._checkOpen = function (check) {
    return this._inconsistent(check) && !has(this.kept, JSON.stringify([check, this._signature(check)]));
  };
  Session.prototype._runChecks = function (key) {
    var checks = [], self = this;
    if (key === 'late_activity' || key === 'early_alarm') checks.push('sleep');
    if (INTENSITY[TOPIC_INDEX[key]]) checks.push('own_vs_tol:' + key);
    checks.forEach(function (check) {
      if (self._checkOpen(check) && (self.prompted[check] || 0) < MAX_PROMPTS_PER_CHECK &&
          !self.pending.some(function (p) { return p.id === 'confirm:' + check; })) {
        self.prompted[check] = (self.prompted[check] || 0) + 1;
        self.pending.unshift(self._confirm(check));
      }
    });
  };
  Session.prototype._confirm = function (check) {
    if (check === 'sleep') {
      var late = this.beh.late_activity, alarm = this.beh.early_alarm;
      var text = 'Just checking: lights off around ' + clock(LIGHTS_OFF_HOUR[late]) + ' and a first alarm ' +
        'around ' + clock(ALARM_HOUR[alarm]) + ' leave about ' + sleepHours(late, alarm).toFixed(1) + ' hours of ' +
        'sleep on a normal weekday. Is that right?';
      return confirmItem(check, text, [['beh:late_activity', 'Change my lights-off time'], ['beh:early_alarm', 'Change my alarm time']]);
    }
    var key = check.split(':')[1], c = CONTENT[key], b = this.beh[key], a = this.tol[key][1];
    var txt = 'You said you usually: \'' + c.behaviour_opts[b] + '\'. You also said a roommate at ' +
      '\'' + c.ruler[a + 1] + '\' or beyond would be not OK for you. That\'s allowed - plenty of people ' +
      'want a calmer room than they keep themselves. Just checking it\'s what you meant.';
    return confirmItem(check, txt, [['tol:' + key, 'Change what I\'m OK with'], ['beh:' + key, 'Change what I usually do']]);
  };

  // ------------------------------------------------------------ result
  /** Engine-ready answers (adaptive.Responses as plain arrays). Requires a complete session. */
  Session.prototype.responses = function () {
    if (!this.complete) throw new Error('session not complete (next: ' + this.next().id + ')');
    var self = this;
    var beh = KEYS.map(function (k) { return self.beh[k]; });
    var pref = zeros(T), acc = zeros(T), flex = beh.slice(), flexAsked = KEYS.map(function () { return false; });
    var answered = flexAsked.slice(), flags = this.flags.slice();
    for (var t = 0; t < T; t++) {
      var k = KEYS[t], L = N_LEVELS[t] - 1, v = this.tol[k];
      answered[t] = v !== undefined && v !== null;
      if (!INTENSITY[t]) { pref[t] = 0; acc[t] = answered[t] ? v[1] : L; continue; }
      if (!answered[t]) {
        pref[t] = Math.min(L, Math.max(this.priors.pref_typical[t], Math.max(beh[t], 0)));
        acc[t] = L;
        flags.push('tolerance_not_sure:' + k);
      } else { pref[t] = v[0]; acc[t] = v[1]; }
      if (beh[t] !== UNKNOWN && has(this.flex, k)) {
        flexAsked[t] = true;
        var f = this.flex[k];
        flex[t] = f === null ? beh[t] : Math.min(f, beh[t]);
      }
    }
    var firm = firmMask(beh, acc);
    var res = this._bwsRank();
    var weight = tiers(res.order, firm, this.tierQuota);
    if (this.conflict === null) flags.push('conflict_style_not_sure');
    return { behaviour: beh, flex: flex, pref: pref, acc: acc, weight: weight, flex_asked: flexAsked,
      pref_answered: answered, sociability: this.sociability, interests: this.interests,
      conflict_style: this.conflict === null ? 1 : this.conflict, bws_order: res.order, flags: flags,
      n_items: this.nItems, seconds: this.seconds, taps: this.taps, version: X.INSTRUMENT_VERSION,
      minutes: (this.seconds + X.FIXED_SECONDS) / 60.0 };
  };

  /* ================================================================== *
   * profile.py — completion summary ("Here's what we understood")
   * ================================================================== */
  var SUB_ROLES = ['ideal', 'firm', 'promise', 'shared'];
  function summaryFields(r) {
    var out = [];
    STORY_ORDER.forEach(function (k) {
      var t = TOPIC_INDEX[k], c = CONTENT[k], topic = TOPICS[t];
      var b = r.behaviour[t], p = r.pref[t], a = r.acc[t], L = N_LEVELS[t] - 1;
      var line = function (iid, text, role) { return { item_id: iid, text: text, role: role, topic: k, label: topic.label }; };
      out.push(line('beh:' + k, b === UNKNOWN ? 'you weren\'t sure – that\'s fine' : c.self_phrase[b], 'self'));
      if (!INTENSITY[t]) {
        if (b !== UNKNOWN) out.push(line('tol:' + k, a >= 3 ? 'you can live with any setting' :
          'you can live with up to ' + a + ' step' + (a > 1 ? 's' : '') + ' from your setting', 'shared'));
        return;
      }
      if (p < L) out.push(line('tol:' + k, 'your ideal room rule: ' + c.norm_phrase[p], 'ideal'));
      if (a < L) out.push(line('tol:' + k, 'firm limit – the loosest rule you can accept: ' + c.norm_phrase[a], 'firm'));
      if (r.flex_asked[t] && b !== UNKNOWN) {
        var f = r.flex[t];
        out.push(line('flex:' + k, f < b ? 'your promise if the room agrees: "I could reliably ' + c.flex_opts[f] + '"' :
          'you\'d rather not change this', 'promise'));
      }
    });
    var top = r.bws_order.filter(function (t) { return r.weight[t] === 4; }).map(function (t) { return TOPICS[t].label.toLowerCase(); });
    if (top.length) out.push({ item_id: null, text: top.join('; '), role: 'importance', topic: null, label: 'Matters most to you' });
    out.push({ item_id: 'sociability', text: X.SOCIABILITY_OPTS[r.sociability].toLowerCase(), role: 'profile', topic: null, label: 'Free time' });
    out.push({ item_id: 'conflict_style', text: X.CONFLICT_OPTS[r.conflict_style].toLowerCase() +
      (r.flags.indexOf('conflict_style_not_sure') >= 0 ? ' (you weren\'t sure)' : ''), role: 'profile', topic: null,
      label: 'If something bothers you' });
    var picked = X.INTERESTS.filter(function (k, i) { return (r.interests >> i) & 1; });
    out.push({ item_id: 'interests', text: picked.length ? picked.join(', ') : '–', role: 'profile', topic: null,
      label: 'Happy to talk about' });
    return out;
  }
  function summaryText(r) {
    var lines = ['Here\'s what we understood:'];
    summaryFields(r).forEach(function (f) {
      lines.push(SUB_ROLES.indexOf(f.role) >= 0 ? '    ' + f.text : '- ' + f.label + ': ' + f.text);
    });
    lines.push('These become the starting point for your room\'s agreement. Tap any line to change it.');
    return lines.join('\n');
  }
  /** Completion summary fields, or null while the session is still open. */
  Session.prototype.summary = function () { return this.complete ? summaryFields(this.responses()) : null; };
  Session.prototype.summaryText = function () { return this.complete ? summaryText(this.responses()) : null; };

  /* ================================================================== *
   * Profiles (one Cohort row) + RV3 share codes
   * ================================================================== */
  /** profileOf(session, name) -> compact profile, or null while the session is open.
      {v:3, name, behaviour[8], flex[8], pref[8], acc[8], weight[8], sociability, interests, conflictStyle,
       conflictNotSure} — exactly the engine's Cohort row (topic order = TOPICS). No identity fields. */
  function profileOf(session, name) {
    if (!session || !session.complete) return null;
    var r = session.responses();
    return { v: 3, name: typeof name === 'string' ? name : '', behaviour: r.behaviour.slice(), flex: r.flex.slice(),
      pref: r.pref.slice(), acc: r.acc.slice(), weight: r.weight.slice(), sociability: r.sociability,
      interests: r.interests, conflictStyle: r.conflict_style,
      conflictNotSure: r.flags.indexOf('conflict_style_not_sure') >= 0 };
  }
  /** Cohort.validate rules for one row; returns a clean copy or null. */
  function cleanProfile(p) {
    if (!p || typeof p !== 'object') return null;
    var fields = ['behaviour', 'flex', 'pref', 'acc', 'weight'], out = { v: 3, name: typeof p.name === 'string' ? p.name : '' };
    for (var f = 0; f < fields.length; f++) {
      var a = p[fields[f]];
      if (!Array.isArray(a) || a.length !== T || !a.every(isInt)) return null;
      out[fields[f]] = a.slice();
    }
    for (var t = 0; t < T; t++) {
      var L = N_LEVELS[t] - 1, b = out.behaviour[t], fx = out.flex[t];
      if (b < UNKNOWN || b > L) return null;
      if (b === UNKNOWN ? fx !== UNKNOWN : (fx < 0 || fx > b)) return null;
      if (out.pref[t] < 0 || out.pref[t] > L || out.acc[t] < 0 || out.acc[t] > L) return null;
      if (INTENSITY[t] && out.pref[t] > out.acc[t]) return null;
      if ([1, 2, 4].indexOf(out.weight[t]) < 0) return null;
    }
    if (!isInt(p.sociability) || p.sociability < 0 || p.sociability > 4) return null;
    if (!isInt(p.interests) || p.interests < 0 || p.interests >= (1 << X.INTERESTS.length)) return null;
    if (!isInt(p.conflictStyle) || p.conflictStyle < 0 || p.conflictStyle > 2) return null;
    out.sociability = p.sociability; out.interests = p.interests; out.conflictStyle = p.conflictStyle;
    out.conflictNotSure = !!p.conflictNotSure;
    return out;
  }
  var B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  function b64enc(bytes) {
    var s = '', i;
    for (i = 0; i + 2 < bytes.length; i += 3) {
      var n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
      s += B64[n >> 18 & 63] + B64[n >> 12 & 63] + B64[n >> 6 & 63] + B64[n & 63];
    }
    var r = bytes.length - i;
    if (r === 1) { var a = bytes[i] << 16; s += B64[a >> 18 & 63] + B64[a >> 12 & 63]; }
    else if (r === 2) { var b = (bytes[i] << 16) | (bytes[i + 1] << 8); s += B64[b >> 18 & 63] + B64[b >> 12 & 63] + B64[b >> 6 & 63]; }
    return s;
  }
  function b64dec(s) {
    if (s.length % 4 === 1) return null;
    var out = [], buf = 0, bits = 0;
    for (var i = 0; i < s.length; i++) {
      var v = B64.indexOf(s[i]);
      if (v < 0) return null;
      buf = ((buf << 6) | v) & 0xffffff; bits += 6;
      if (bits >= 8) { bits -= 8; out.push((buf >> bits) & 255); }
    }
    if (bits && (buf & ((1 << bits) - 1))) return null;
    return out;
  }
  function utf8enc(str) {
    var out = [];
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
        var d = str.charCodeAt(i + 1);
        if (d >= 0xdc00 && d <= 0xdfff) { c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00); i++; } else c = 0xfffd;
      } else if (c >= 0xd800 && c <= 0xdfff) c = 0xfffd;
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | c >> 6, 0x80 | c & 63);
      else if (c < 0x10000) out.push(0xe0 | c >> 12, 0x80 | c >> 6 & 63, 0x80 | c & 63);
      else out.push(0xf0 | c >> 18, 0x80 | c >> 12 & 63, 0x80 | c >> 6 & 63, 0x80 | c & 63);
    }
    return out;
  }
  function utf8dec(b) {
    var s = '', i = 0;
    while (i < b.length) {
      var c = b[i++], n = 0, cp;
      if (c < 0x80) { s += String.fromCharCode(c); continue; }
      if (c >= 0xc2 && c < 0xe0) { n = 1; cp = c & 31; }
      else if (c >= 0xe0 && c < 0xf0) { n = 2; cp = c & 15; }
      else if (c >= 0xf0 && c < 0xf5) { n = 3; cp = c & 7; }
      else return null;
      if (i + n > b.length) return null;
      for (var k = 0; k < n; k++) { var x = b[i++]; if ((x & 0xc0) !== 0x80) return null; cp = (cp << 6) | (x & 63); }
      if ((n === 2 && cp < 0x800) || (n === 3 && (cp < 0x10000 || cp > 0x10ffff)) || (cp >= 0xd800 && cp <= 0xdfff)) return null;
      if (cp >= 0x10000) { cp -= 0x10000; s += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 1023)); }
      else s += String.fromCharCode(cp);
    }
    return s;
  }
  function fletcher(bytes) {
    var a = 0, b = 0;
    for (var i = 0; i < bytes.length; i++) { a = (a + bytes[i]) % 255; b = (b + a) % 255; }
    return [b, a];
  }
  var WCODE = { 1: 0, 2: 1, 4: 2 }, WDEC = [1, 2, 4];
  /** 'RV3-' + base64url( [3][T] per topic: [(beh+1)<<4 | (flex+1)] [pref | acc<<3 | wcode<<6]
      [soc | conflict<<3 | notSure<<5] [interests hi][lo] [nameLen][UTF-8 name ≤255 B] [fletcher16] ).
      Returns null for an invalid profile. */
  function encode(profile) {
    var p = cleanProfile(profile);
    if (!p) return null;
    var bytes = [3, T];
    for (var t = 0; t < T; t++) {
      bytes.push(((p.behaviour[t] + 1) << 4) | (p.flex[t] + 1));
      bytes.push(p.pref[t] | (p.acc[t] << 3) | (WCODE[p.weight[t]] << 6));
    }
    bytes.push(p.sociability | (p.conflictStyle << 3) | ((p.conflictNotSure ? 1 : 0) << 5));
    bytes.push(p.interests >> 8, p.interests & 255);
    var nb = utf8enc(p.name);
    if (nb.length > 255) { var cut = 255; while (cut > 0 && (nb[cut] & 0xc0) === 0x80) cut--; nb = nb.slice(0, cut); }
    bytes.push(nb.length);
    bytes = bytes.concat(nb);
    return 'RV3-' + b64enc(bytes.concat(fletcher(bytes)));
  }
  function decode(code) {
    try {
      if (typeof code !== 'string') return null;
      var m = code.replace(/\s+/g, '').match(/RV3-([A-Za-z0-9_-]+)/i);
      if (!m) return null;
      var bytes = b64dec(m[1]);
      if (!bytes || bytes.length < 2 + 2 * T + 4 + 2) return null;
      var body = bytes.slice(0, -2), ck = fletcher(body);
      if (ck[0] !== bytes[bytes.length - 2] || ck[1] !== bytes[bytes.length - 1]) return null;
      if (body[0] !== 3 || body[1] !== T) return null;
      var p = { v: 3, behaviour: [], flex: [], pref: [], acc: [], weight: [] }, i = 2;
      for (var t = 0; t < T; t++) {
        var x = body[i++], y = body[i++];
        if ((y >> 6) > 2) return null;
        p.behaviour.push((x >> 4) - 1); p.flex.push((x & 15) - 1);
        p.pref.push(y & 7); p.acc.push((y >> 3) & 7); p.weight.push(WDEC[y >> 6]);
      }
      var s = body[i++];
      if (s >> 6) return null;
      p.sociability = s & 7; p.conflictStyle = (s >> 3) & 3; p.conflictNotSure = !!((s >> 5) & 1);
      p.interests = (body[i] << 8) | body[i + 1]; i += 2;
      var nl = body[i++];
      if (i + nl !== body.length) return null;
      var name = utf8dec(body.slice(i));
      if (name === null) return null;
      p.name = name;
      var c = cleanProfile(p);
      return c && encode(c) === 'RV3-' + m[1] ? c : null;
    } catch (e) {
      return null;
    }
  }

  /* ================================================================== *
   * scoring.py — Scorer (robust_samples = 0)
   * ================================================================== */
  var CFG = X.SCORING, INF = Infinity, INT32_MAX = X.INF_COST;
  function cohortOf(profiles) {
    var rows = [];
    for (var i = 0; i < profiles.length; i++) {
      var p = cleanProfile(profiles[i]);
      if (!p) throw new Error('profile ' + i + ' is not a valid profile');
      rows.push(p);
    }
    return rows;
  }
  function quantileIndex(n, q, method) {   // numpy 'higher' / 'lower'
    var v = (n - 1) * q;
    return method === 'higher' ? Math.ceil(v) : Math.floor(v);
  }
  /** scoring.Scorer over a cohort (array of clean profiles). */
  function Scorer(rows) {
    this.rows = rows;
    var cons = zeros(T), optm = zeros(T);
    for (var t = 0; t < T; t++) {
      var known = rows.map(function (r) { return r.behaviour[t]; }).filter(function (b) { return b !== UNKNOWN; })
        .sort(function (a, b) { return a - b; });
      if (known.length) {
        cons[t] = known[quantileIndex(known.length, 0.8, 'higher')];
        optm[t] = known[quantileIndex(known.length, 0.2, 'lower')];
      }
    }
    this.cons = cons; this.opt = optm;
    this.unk = rows.map(function (r) { return r.behaviour.map(function (b) { return b === UNKNOWN; }); });
    var fill = function (rep) { return rows.map(function (r) { return r.behaviour.map(function (b, t) { return b === UNKNOWN ? rep[t] : b; }); }); };
    this.behCons = fill(cons); this.behOpt = fill(optm);
    var self = this;
    this.flexCons = rows.map(function (r, i) { return r.flex.map(function (f, t) { return self.unk[i][t] ? self.behCons[i][t] : f; }); });
    this.flexOpt = rows.map(function (r, i) { return r.flex.map(function (f, t) { return self.unk[i][t] ? self.behOpt[i][t] : f; }); });
  }
  function othersMax(a) {
    if (a.length === 2) return [a[1], a[0]];
    if (a.length === 3) return [Math.max(a[1], a[2]), Math.max(a[0], a[2]), Math.max(a[0], a[1])];
    throw new Error('rooms of 2 or 3 only');
  }
  function othersSumLevel(levels, perMonth) {
    var f = levels.map(function (l) { return perMonth[l]; });
    var tot = f.reduce(function (s, x) { return s + x; }, 0);
    return f.map(function (fi) {
      var v = levels.length > 1 ? tot - fi : fi, i = 0;
      while (i < perMonth.length && perMonth[i] < v) i++;     // searchsorted side="left"
      return Math.min(i, perMonth.length - 1);
    });
  }
  /** _negotiate for one topic: {ok, norm, change[g], tol[g]} (cheapest feasible norm, lowest on ties). */
  Scorer.prototype.negotiateTopic = function (idx, t, beh, flex) {
    var rows = this.rows, unk = this.unk, g = idx.length;
    var p = idx.map(function (s) { return rows[s].pref[t]; }), a = idx.map(function (s) { return rows[s].acc[t]; });
    var w = idx.map(function (s) { return rows[s].weight[t]; }), b = idx.map(function (s) { return beh[s][t]; });
    var best = INF, bchg = zeros(g), btol = zeros(g), bn = -1, n, k;
    if (INTENSITY[t]) {
      var f = idx.map(function (s) { return flex[s][t]; });
      for (n = 0; n < N_LEVELS[t]; n++) {
        var adopted = b.map(function (x) { return Math.min(x, n); });
        var e = SUM[t] && g === 3 ? othersSumLevel(adopted, PER_MONTH[t]) : othersMax(adopted);
        var allOk = true, tot = 0, chg = [], tc = [];
        for (k = 0; k < g; k++) {
          var need = b[k] > n, ok = !need || f[k] <= n;
          tc.push(e[k] <= p[k] ? 0 : w[k] * (e[k] - p[k]));
          ok = ok && e[k] <= a[k];
          chg.push(need ? b[k] - n : 0);
          if (!ok) allOk = false;
          tot += chg[k] + tc[k];
        }
        if (allOk && tot < best) { best = tot; bchg = chg; btol = tc; bn = n; }
      }
    } else {
      var wild = idx.map(function (s) { return unk[s][t]; });
      for (n = 0; n < N_LEVELS[t]; n++) {
        var ok2 = true, tot2 = 0, tc2 = [];
        for (k = 0; k < g; k++) {
          var dev = Math.abs(n - b[k]);
          tc2.push(wild[k] ? 0 : w[k] * dev);
          if (!(wild[k] || dev <= a[k])) ok2 = false;
          tot2 += tc2[k];
        }
        if (ok2 && tot2 < best) { best = tot2; bchg = zeros(g); btol = tc2; bn = n; }
      }
    }
    return { ok: isFinite(best), norm: bn, change: bchg, tol: btol };
  };
  Scorer.prototype.negotiate = function (idx, beh, flex) {
    var feasible = true, norms = [], change = idx.map(function () { return zeros(T); }), tol = idx.map(function () { return zeros(T); });
    for (var t = 0; t < T; t++) {
      var r = this.negotiateTopic(idx, t, beh, flex);
      feasible = feasible && r.ok;
      norms.push(r.norm);
      for (var k = 0; k < idx.length; k++) { change[k][t] = r.change[k]; tol[k][t] = r.tol[k]; }
    }
    return { feasible: feasible, norms: norms, change: change, tol: tol };
  };
  function channelCosts(tolRow, rest) {
    return CHANNELS.map(function (ch, c) {
      var sel = [];
      for (var t = 0; t < T; t++) if (CHANNEL_IDX[t] === c) sel.push(tolRow[t]);
      var mx = Math.max.apply(null, sel), sum = sel.reduce(function (s, x) { return s + x; }, 0);
      return mx + rest * (sum - mx);
    });
  }
  function burdenOf(tol, change) {
    return tol.map(function (tr, k) {
      var cc = channelCosts(tr, CFG.channel_rest_factor).reduce(function (s, x) { return s + x; }, 0);   // channel weights = 1
      return CFG.change_weight * change[k].reduce(function (s, x) { return s + x; }, 0) + cc;
    });
  }
  function isolation(soc) {
    var d01 = Math.abs(soc[0] - soc[1]), d02 = Math.abs(soc[0] - soc[2]), d12 = Math.abs(soc[1] - soc[2]);
    var P = X.ISOLATION_PENALTY;
    return [(d12 <= 1 && d01 >= 3 && d02 >= 3) ? P : 0, (d02 <= 1 && d01 >= 3 && d12 >= 3) ? P : 0,
      (d01 <= 1 && d02 >= 3 && d12 >= 3) ? P : 0];
  }
  function phiOf(b) { return X.PHI_SCALE * (b + CFG.gamma * b * b); }
  /** Scorer.score for one group of row indices (2 or 3). */
  Scorer.prototype.score = function (idx) {
    var self = this;
    var r = this.negotiate(idx, this.behCons, this.flexCons);
    var unknowns = 0;
    idx.forEach(function (s) { self.unk[s].forEach(function (u) { if (u) unknowns++; }); });
    var review = false, feasible = r.feasible, norms = r.norms, change = r.change, tol = r.tol;
    if (!r.feasible && unknowns > 0) {
      var o = this.negotiate(idx, this.behOpt, this.flexOpt);
      if (o.feasible) { review = true; feasible = true; norms = o.norms; change = o.change; tol = o.tol; }
    }
    var burden = burdenOf(tol, change);
    if (CFG.isolation && idx.length === 3) {
      var iso = isolation(idx.map(function (s) { return self.rows[s].sociability; }));
      burden = burden.map(function (b, k) { return b + CFG.isolation_weight * iso[k]; });
    }
    var base = burden.reduce(function (s, b) { return s + phiOf(b); }, 0);
    var cost = base + X.RISK_PER_UNKNOWN * unknowns + X.REVIEW_PENALTY * (review ? 1 : 0);
    return { idx: idx.slice(), feasible: feasible, review: review, cost: feasible ? pyRoundHalfEven(cost) : INT32_MAX,
      phi: feasible ? base : INF, burden: burden.map(function (b) { return feasible ? b : INF; }), norms: norms,
      change: change, tol: tol, unknowns: unknowns };
  };
  function combinations(n, g) {
    var out = [];
    (function rec(start, acc) {
      if (acc.length === g) { out.push(acc.slice()); return; }
      for (var i = start; i < n; i++) { acc.push(i); rec(i + 1, acc); acc.pop(); }
    })(0, []);
    return out;
  }
  /** candidates.exhaustive: every feasible group of each size (small cohorts only). */
  Scorer.prototype.exhaustive = function (sizes) {
    var self = this;
    return (sizes || [2, 3]).map(function (g) {
      return combinations(self.rows.length, g).map(function (idx) { return self.score(idx); }).filter(function (s) { return s.feasible; });
    });
  };

  /* ---------- public matching API (profiles = array of RV3 profiles; cohort = the same array
     unless opts.cohort is given, exactly like building a trach Cohort from them) ---------- */
  function scorerFor(profiles, opts) {
    var cohort = opts && Array.isArray(opts.cohort) ? opts.cohort : profiles;
    var rows = cohortOf(cohort), idx;
    if (cohort === profiles) idx = range(profiles.length);
    else if (opts && Array.isArray(opts.indices) && opts.indices.length === profiles.length) idx = opts.indices.slice();
    else idx = profiles.map(function (p) {
      var i = cohort.indexOf(p);
      if (i < 0) throw new Error('every profile must be in opts.cohort');
      return i;
    });
    if (!idx.every(function (i) { return isInt(i) && i >= 0 && i < rows.length; }) ||
        idx.some(function (i, k) { return idx.indexOf(i) !== k; })) throw new Error('bad group indices');
    return { scorer: new Scorer(rows), idx: idx, rows: rows };
  }
  // Display id = the profile's name; an empty name falls back to its position in the cohort.
  function names(rows, idx) { return idx.map(function (s) { return rows[s].name || 'Student ' + (s + 1); }); }
  /** scoreGroup(profiles[2|3], opts?) -> negotiated room: feasible (false past any firm limit),
      review (feasible only if unknown answers are benign), cost (solver objective), phi (convex burden
      total), burden per person, chosen norm per topic, changes, tolerance costs, unknown answers. */
  function scoreGroup(profiles, opts) {
    try {
      if (!Array.isArray(profiles) || profiles.length < 2 || profiles.length > 3) throw new Error('rooms of 2 or 3 only');
      var s = scorerFor(profiles, opts), gs = s.scorer.score(s.idx), nm = names(s.rows, s.idx);
      var normsBy = {}, normLabels = {};
      KEYS.forEach(function (k, t) { normsBy[k] = gs.norms[t]; normLabels[k] = gs.norms[t] >= 0 ? TOPICS[t].levels[gs.norms[t]] : null; });
      var unknownAnswers = [];
      s.idx.forEach(function (r, k) { KEYS.forEach(function (key, t) { if (s.scorer.unk[r][t]) unknownAnswers.push({ name: nm[k], topic: key }); }); });
      return { names: nm, feasible: gs.feasible, review: gs.review,
        status: gs.review ? 'needs staff review (unknown answers)' : (gs.feasible ? 'feasible' : 'INFEASIBLE'),
        cost: gs.cost, phi: gs.phi, burden: gs.burden, norms: normsBy, normLabels: normLabels, normLevels: gs.norms,
        change: gs.change, tol: gs.tol, unknowns: gs.unknowns, unknownAnswers: unknownAnswers, scoring: CFG.version };
    } catch (e) {
      return { error: String(e && e.message || e), feasible: false };
    }
  }

  /* ================================================================== *
   * explain.py
   * ================================================================== */
  function fitCard(profiles, opts) {
    var s = scorerFor(profiles, opts), sc = s.scorer, gs = sc.score(s.idx), nm = names(s.rows, s.idx), g = s.idx.length;
    var aligned = [], commitments = [], adapts = [], talk = [];
    TOPICS.forEach(function (topic, t) {
      var norm = gs.norms[t], normLabel = norm >= 0 ? topic.levels[norm] : '?';
      var changes = [], tols = [];
      for (var k = 0; k < g; k++) {
        if (gs.change[k][t] > 0) changes.push([nm[k], gs.change[k][t]]);
        if (gs.tol[k][t] > 0) tols.push([nm[k], gs.tol[k][t]]);
      }
      if (!changes.length && !tols.length) { aligned.push(topic.label); return; }
      changes.forEach(function (c) { commitments.push(c[0] + ' commits to \'' + topic.label + '\': ' + normLabel + ' (moves ' + c[1] + ' level(s))'); });
      tols.forEach(function (c) { adapts.push(c[0] + ' accepts a less-preferred \'' + topic.label + '\' (' + normLabel + ')'); });
      if (changes.length && tols.length) talk.push(topic.label);
    });
    var styles = {}, avoiders = 0, burdenPer = {};
    s.idx.forEach(function (r, k) {
      styles[nm[k]] = X.STYLE[String(s.rows[r].conflictStyle)];
      if (s.rows[r].conflictStyle === 2) avoiders++;
      burdenPer[nm[k]] = isFinite(gs.burden[k]) ? Math.round(gs.burden[k] * 10) / 10 : gs.burden[k];
    });
    return {
      students: nm,
      status: gs.review ? 'needs staff review (unknown answers)' : (gs.feasible ? 'feasible' : 'INFEASIBLE'),
      aligned: aligned, commitments: commitments, adaptations: adapts, talk_about_first: talk,
      burden_per_student: burdenPer, unknown_answers: gs.unknowns, how_they_raise_issues: styles,
      early_check_in: avoiders >= 1 && talk.length ? 'prioritise week-2 check-in' : 'standard',
      note: 'Rule-based comparison of stated answers; not a prediction of conduct.'
    };
  }
  function agreementDraft(profiles, opts) {
    var s = scorerFor(profiles, opts), gs = s.scorer.score(s.idx), lines = [];
    TOPICS.forEach(function (topic, t) {
      var n = gs.norms[t];
      if (n >= 0) lines.push(topic.kind === 'shared' ? topic.label + ': ' + topic.levels[n] + ' by default'
        : topic.label + ': at most \'' + topic.levels[n] + '\'');
    });
    lines.push('If something isn\'t working: say it within a week, privately, and revisit this together.');
    return lines;
  }
  function argmax(a) { var j = 0; for (var i = 1; i < a.length; i++) if (a[i] > a[j]) j = i; return j; }
  function argmin(a) { var j = 0; for (var i = 1; i < a.length; i++) if (a[i] < a[j]) j = i; return j; }
  function explainInfeasible(profiles, opts) {
    var s = scorerFor(profiles, opts), sc = s.scorer, group = s.idx, ids = names(s.rows, group), out = [];
    TOPICS.forEach(function (topic, t) {
      if (sc.negotiateTopic(group, t, sc.behCons, sc.flexCons).ok) return;
      var lv = topic.levels;
      var unk = ids.filter(function (_, k) { return sc.unk[group[k]][t]; });
      var note = unk.length ? ' (' + unk.join(', ') + ' didn\'t answer this; assumed a typical-to-high level)' : '';
      if (!INTENSITY[t]) {
        var ideal = group.map(function (r) { return sc.behCons[r][t]; }), band = group.map(function (r) { return s.rows[r].acc[t]; });
        var lo = ideal.map(function (x, k) { return x - band[k]; }), hi = ideal.map(function (x, k) { return x + band[k]; });
        var j0 = argmax(lo), k0 = argmin(hi);
        out.push('\'' + topic.label + '\': ' + ids[j0] + ' needs at least \'' + lv[Math.max(lo[j0], 0)] + '\' and ' + ids[k0] +
          ' at most \'' + lv[Math.min(hi[k0], N_LEVELS[t] - 1)] + '\' - no single setting works for both' + note);
        return;
      }
      var b = group.map(function (r) { return sc.behCons[r][t]; }), f = group.map(function (r) { return sc.flexCons[r][t]; });
      var a = group.map(function (r) { return s.rows[r].acc[t]; });
      var floor = Math.max.apply(null, f), found = false;
      for (var j = 0; j < group.length; j++) {
        if (a[j] >= N_LEVELS[t] - 1) continue;
        var others = range(group.length).filter(function (k) { return k !== j; });
        var adopted = b.map(function (x) { return Math.min(x, Math.max(floor, a[j])); });
        if (SUM[t] && group.length === 3) {
          var e = othersSumLevel(adopted, PER_MONTH[t])[j];
          var who = others.map(function (k) { return ids[k]; }).join(' and ');
          if (e > a[j]) {
            out.push(ids[j] + '\'s firm limit on \'' + topic.label + '\' is \'' + lv[a[j]] + '\'; together ' + who +
              ' come to at least \'' + lv[e] + '\' even after their committed changes' + note);
            found = true;
          }
        } else {
          var worst = others[0];
          others.forEach(function (k) { if (f[k] > f[worst]) worst = k; });
          if (f[worst] > a[j]) {
            var can = f[worst] >= b[worst] ? 'can\'t change this' : 'has only committed to \'' + lv[f[worst]] + '\'';
            out.push(ids[j] + '\'s firm limit on \'' + topic.label + '\' is \'' + lv[a[j]] + '\'; ' + ids[worst] +
              ' is usually \'' + lv[b[worst]] + '\' and ' + can + note);
            found = true;
          }
        }
        if (!found && f[j] > a[j] && others.some(function (k) { return b[k] > a[j]; })) {
          out.push('\'' + topic.label + '\': house rules bind everyone - ' + ids[j] + '\'s limit for others is ' +
            '\'' + lv[a[j]] + '\' but ' + ids[j] + ' has only committed to \'' + lv[f[j]] + '\' themselves' + note);
          found = true;
        }
      }
      if (!found) out.push('\'' + topic.label + '\': no house rule works for ' + ids.join(', ') + note);
    });
    return out;
  }

  /* ================================================================== *
   * bestRooms — exhaustive optimal partition (small groups only)
   * ================================================================== */
  /** bestRooms(profiles, roomSize 2|3) for up to 9 profiles. Only feasible rooms are ever formed
      (a firm limit is never crossed); the partition places as many students as possible, then
      minimises the summed room cost (phi + unknown-answer risk + review penalty, the solver's
      objective), then prefers the lexicographically smallest assignment (deterministic).
      Students who fit no feasible room are listed in `unplaced`. */
  function bestRooms(profiles, roomSize) {
    try {
      if (!Array.isArray(profiles) || profiles.length > 9) throw new Error('bestRooms takes up to 9 profiles');
      if (roomSize !== 2 && roomSize !== 3) throw new Error('roomSize must be 2 or 3');
      var rows = cohortOf(profiles), sc = new Scorer(rows), n = rows.length;
      var groups = sc.exhaustive([roomSize])[0];
      var byFirst = {};
      groups.forEach(function (gs) { (byFirst[gs.idx[0]] = byFirst[gs.idx[0]] || []).push(gs); });
      var memo = {};
      function better(x, y) {                 // x better than y ?
        if (!y) return true;
        if (x.placed !== y.placed) return x.placed > y.placed;
        if (x.cost !== y.cost) return x.cost < y.cost;
        return x.key < y.key;
      }
      function solve(mask) {
        if (mask === (1 << n) - 1) return { placed: 0, cost: 0, rooms: [], key: '' };
        if (has(memo, mask)) return memo[mask];
        var i = 0;
        while (mask & (1 << i)) i++;
        var rest = solve(mask | (1 << i));
        var best = { placed: rest.placed, cost: rest.cost, rooms: rest.rooms, key: 'u' + i + '|' + rest.key };
        (byFirst[i] || []).forEach(function (gs) {
          var m = mask, free = gs.idx.every(function (x) { return !(m & (1 << x)); });
          if (!free) return;
          gs.idx.forEach(function (x) { m |= 1 << x; });
          var sub = solve(m);
          var cand = { placed: sub.placed + gs.idx.length, cost: sub.cost + gs.cost, rooms: [gs].concat(sub.rooms),
            key: 'r' + gs.idx.join(',') + '|' + sub.key };
          if (better(cand, best)) best = cand;
        });
        memo[mask] = best;
        return best;
      }
      var sol = solve(0), placed = {};
      var nm = rows.map(function (r, i) { return r.name || 'Student ' + (i + 1); });
      var rooms = sol.rooms.map(function (gs) {
        gs.idx.forEach(function (x) { placed[x] = true; });
        var sub = gs.idx.map(function (x) { return profiles[x]; });
        var opts = { cohort: profiles, indices: gs.idx };
        return { members: gs.idx.map(function (x) { return nm[x]; }), indices: gs.idx.slice(), cost: gs.cost, phi: gs.phi,
          review: gs.review, burden: gs.burden, norms: gs.norms, unknowns: gs.unknowns,
          fitCard: fitCard(sub, opts), agreement: agreementDraft(sub, opts) };
      });
      var unplaced = range(n).filter(function (i) { return !placed[i]; });
      return { roomSize: roomSize, rooms: rooms, unplaced: unplaced.map(function (i) { return nm[i]; }), unplacedIndices: unplaced,
        allPlaced: unplaced.length === n % roomSize && rooms.length === Math.floor(n / roomSize),
        totalCost: sol.cost, totalPhi: rooms.reduce(function (s, r) { return s + r.phi; }, 0),
        feasibleGroups: groups.length };
    } catch (e) {
      return { error: String(e && e.message || e), rooms: [], unplaced: [] };
    }
  }

  /* ================================================================== *
   * Room-Verse extras (content-neutral): persona, progress XP, badges, scene glue
   * ================================================================== */
  var AXES = ['night', 'social', 'tidy', 'share'];
  function levelPos(t, b) { return b === UNKNOWN ? null : (b / (N_LEVELS[t] - 1)) * 2 - 1; }
  /** Habit-mix axes in -1..1 from behaviour levels + sociability (describes, never rates). */
  function axes(profile) {
    var p = profile instanceof Session ? (profile.complete ? profileOf(profile, '') : null) : cleanProfile(profile);
    var out = { night: 0, social: 0, tidy: 0, share: 0 };
    if (!p) return out;
    var spec = [['night', 'late_activity', 1], ['night', 'early_alarm', -0.6], ['social', 'guests', 1],
      ['social', 'in_room_audio', 0.6], ['tidy', 'clutter', -1], ['share', 'borrowing', 1]];
    var sum = { night: 0, social: 0, tidy: 0, share: 0 }, tot = { night: 0, social: 0, tidy: 0, share: 0 };
    spec.forEach(function (e) {
      var t = TOPIC_INDEX[e[1]], v = levelPos(t, p.behaviour[t]);
      if (v === null) return;
      sum[e[0]] += e[2] * v; tot[e[0]] += Math.abs(e[2]);
    });
    sum.social += (p.sociability / 4) * 2 - 1; tot.social += 1;
    AXES.forEach(function (k) { out[k] = tot[k] ? Math.round(Math.max(-1, Math.min(1, sum[k] / tot[k])) * 100) / 100 : 0; });
    return out;
  }
  function persona(profile) {
    var ax = axes(profile), best = D.personas[0], bestScore = -Infinity;
    D.personas.forEach(function (ps) {
      var s = 0;
      AXES.forEach(function (k) { s += ((ax[k] >= 0 ? 1 : -1) === ps.match[k] ? 10 : 0) + ax[k] * ps.match[k]; });
      if (s > bestScore) { bestScore = s; best = ps; }
    });
    return best;
  }
  /** Progress facts (never an answer's value; "notSure" counts honest "Not sure" answers). */
  function progress(session) {
    var log = session._log, seen = {}, notSure = 0, edits = 0;
    log.forEach(function (e) {
      if (e[1] === null) notSure++;
      if (has(seen, e[0])) edits++;
      if (typeof e[1] === 'string' && e[1].slice(0, 5) === 'edit:') edits++;
      seen[e[0]] = true;
    });
    var ch = session._chapter();
    var topicsDone = STORY_ORDER.filter(function (k) { return session.topicFinished(k); }).length;
    var bwsCore = session.bwsCore.filter(function (c) { return c !== null; }).length;
    var profileDone = (session.sociability !== null ? 1 : 0) + (session.conflictAnswered ? 1 : 0) + (session.interests !== null ? 1 : 0);
    return { answered: log.length, notSure: notSure, edits: edits, topicsDone: topicsDone,
      chaptersDone: Math.min(ch[0], CHAPTERS.length), bwsCore: bwsCore, profileDone: profileDone, complete: session.complete };
  }
  function xp(session) {
    var p = progress(session), R = D.XP_RULES;
    return R.topic * p.topicsDone + R.chapter * p.chaptersDone + R.bwsCore * p.bwsCore + R.profile * p.profileDone;
  }
  function rank(x) {
    x = typeof x === 'number' && isFinite(x) ? x : 0;
    var R = D.RANKS, i = 0;
    for (var k = 0; k < R.length; k++) if (x >= R[k].min) i = k;
    var nx = R[i + 1] || null;
    return { name: R[i].name, min: R[i].min, index: i, next: nx ? { name: nx.name, min: nx.min } : null,
      nextMin: nx ? nx.min : null, progress: nx ? Math.max(0, Math.min(1, (x - R[i].min) / (nx.min - R[i].min))) : 1 };
  }
  function earnedBadges(session) {
    var p = progress(session);
    return D.BADGES.filter(function (b) { try { return !!b.test(p); } catch (e) { return false; } });
  }

  // ---- scene glue
  var TOPIC_ZONE = D.TOPIC_ZONE, CHAPTER_TIME = D.CHAPTER_TIME, ROOM_MAP = D.ROOM_MAP;
  function applyLevel(room, key, level) {
    var m = ROOM_MAP[key];
    if (!m || !isInt(level) || level < 0) return;
    for (var k in m) if (has(m, k) && m[k][level] !== undefined) room[k] = m[k][level];
  }
  /** Room keys of the scene API from the answered behaviour levels (defaults where unknown). */
  function roomState(session) {
    var room = clone(D.ROOM_DEFAULTS);
    if (session && session.beh) KEYS.forEach(function (k) { if (has(session.beh, k)) applyLevel(room, k, session.beh[k]); });
    return room;
  }
  function zoneOf(it) {
    if (!it) return 'overview';
    if (it.topic) return TOPIC_ZONE[it.topic] || 'overview';
    if (it.kind === 'confirm') {
      var c = it.meta.check;
      return c === 'sleep' ? TOPIC_ZONE.late_activity : TOPIC_ZONE[c.split(':')[1]] || 'overview';
    }
    return it.kind === 'bws' ? TOPIC_ZONE.bws : TOPIC_ZONE.profile;
  }
  function chapterOfItem(it) {
    if (!it) return null;
    if (it.topic) return CHAPTERS[CHAPTER_OF[it.topic]];
    if (it.kind === 'confirm') {
      var c = it.meta.check;
      return c === 'sleep' ? 'night' : CHAPTERS[CHAPTER_OF[c.split(':')[1]]];
    }
    if (it.kind === 'firm_resolve') return 'night';
    return 'bedtime';
  }
  function hhmm(h) { h = ((h % 24) + 24) % 24; var m = Math.round(h * 60) % 1440; return pad2(Math.floor(m / 60)) + ':' + pad2(m % 60); }
  /** view(session, item?, pendingValue?) -> {room, zone, highlight, caption, clock, chapter, timeOfDay}.
      item defaults to session.next(); pendingValue previews an unlocked behaviour / promise level. */
  function view(session, it, pendingValue) {
    if (it === undefined) it = session ? session.next() : null;
    var room = roomState(session);
    if (it && pendingValue !== undefined && (it.kind === 'behaviour' || it.kind === 'flex') && isInt(pendingValue))
      applyLevel(room, it.topic, pendingValue);
    var chapter = chapterOfItem(it);
    var tod = chapter ? CHAPTER_TIME[chapter] : 21;
    var late = it && it.kind === 'behaviour' && it.topic === 'late_activity' && isInt(pendingValue) ? pendingValue
      : (session && has(session.beh, 'late_activity') ? session.beh.late_activity : UNKNOWN);
    room.timeOfDay = tod;
    room.mainLight = chapter === 'bedtime' ? false : chapter === 'night' ? late >= 3 : true;
    var zone = zoneOf(it);
    var caption = it && it.topic ? CONTENT[it.topic].scene : chapter ? chapter.charAt(0).toUpperCase() + chapter.slice(1) : 'Complete';
    return { room: room, zone: zone, highlight: zone === 'overview' ? null : zone, caption: caption,
      clock: hhmm(tod), chapter: chapter || 'complete', timeOfDay: tod };
  }

  SV.game = {
    version: 3, source: X.source, INSTRUMENT_VERSION: X.INSTRUMENT_VERSION, TRACH: X,
    TOPICS: TOPICS, KEYS: KEYS, CHAPTERS: CHAPTERS, STORY: STORY, INTRO: X.INTRO, UNKNOWN: UNKNOWN,
    // survey
    Session: Session,
    // scene glue
    topicZone: TOPIC_ZONE, chapterTime: CHAPTER_TIME, roomState: roomState, view: view, zoneOf: zoneOf,
    // matching
    profileOf: profileOf, encode: encode, decode: decode, scoreGroup: scoreGroup, fitCard: fitCard,
    agreementDraft: agreementDraft, explainInfeasible: explainInfeasible, bestRooms: bestRooms,
    firmMask: firmMask, isFirm: isFirm, validProfile: cleanProfile,
    // content-neutral extras
    persona: persona, axes: axes, progress: progress, xp: xp, rank: rank, earnedBadges: earnedBadges,
    PERSONAS: D.personas, BADGES: D.BADGES, RANKS: D.RANKS,
    // internals exposed for tests / tooling
    _internal: { relabel: relabel, bwsRank: bwsRank, tiers: tiers, tiebreakBlock: tiebreakBlock, Scorer: Scorer,
      cohortOf: cohortOf, summaryFields: summaryFields, summaryText: summaryText }
  };
})();
