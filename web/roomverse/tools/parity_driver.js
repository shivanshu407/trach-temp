#!/usr/bin/env node
/* Parity driver for tests/test_roomverse_parity.py: runs the browser engine (../js/data.js +
   ../js/game.js, loaded in a vm sandbox with a bare `window`) on seeded inputs and prints JSON.

     node parity_driver.js sessions <n> <seed>   random respondents, every event recorded
     node parity_driver.js scores <n> <seed>     seeded cohorts: every pair/triple scored + explained,
                                                 bestRooms for room sizes 2 and 3, share-code round trips
   Deterministic: all randomness comes from the seed argument. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');

function loadEngine() {
  const ctx = { console }; ctx.window = ctx; vm.createContext(ctx);
  for (const f of ['data.js', 'game.js']) {
    const file = path.join(__dirname, '..', 'js', f);
    vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { filename: file });
  }
  return ctx.SV;
}
const SV = loadEngine(), G = SV.game;
const plain = x => JSON.parse(JSON.stringify(x, (k, v) => (v === Infinity ? 'inf' : v)));

function rng(seed) {                    // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const ri = (r, n) => Math.floor(r() * n);
const pick = (r, a) => a[ri(r, a.length)];

function answerFor(r, it) {
  const vals = it.options.map(o => o.value);
  switch (it.kind) {
    case 'behaviour': case 'flex': case 'conflict_style':
      return r() < 0.85 ? pick(r, vals.filter(v => v !== null)) : pick(r, vals);
    case 'confirm': case 'sociability': return pick(r, vals);
    case 'tolerance':
      if (r() < 0.1) return null;
      if (it.meta.input === 'single') return pick(r, [1, 2, 3]);
      { const L = it.options.length - 2, a = r() < 0.5 ? L : ri(r, L + 1); return [ri(r, a + 1), a]; }
    case 'firm_resolve': {
      const out = [], k = ri(r, it.meta.budget + 1);
      while (out.length < k) { const x = pick(r, it.meta.firm); if (!out.includes(x)) out.push(x); }
      return out;
    }
    case 'bws': { const b = it.meta.block, m = pick(r, b); let l; do { l = pick(r, b); } while (l === m); return [m, l]; }
    case 'interests': return vals.filter(() => r() < 0.25);
  }
  throw new Error('unknown item kind ' + it.kind);
}

function respondent(caseSeed) {
  const r = rng(caseSeed * 7 + 1);
  const seed = r() < 0.2 ? null : ri(r, 1e9);
  const s = new G.Session({ seed });
  const ev = [], snap = () => ({ chapter: s.chapter(), remaining: s.remainingSeconds(), complete: s.complete });
  let edits = 0;
  for (let step = 0; step < 200; step++) {
    const it = s.next();
    if (it === null) {
      if (edits < 3 && r() < 0.6) {          // reopen an earlier item from the summary and change it
        edits++;
        const id = pick(r, Object.keys(s.asked));
        try { ev.push({ op: 'reopen', id, item: s.reopen(id), ...snap() }); }
        catch (e) { ev.push({ op: 'reopen', id, error: true }); continue; }
        const cur = s.next(), v = answerFor(r, cur);
        s.answer(cur.id, v);
        ev.push({ op: 'answer', id: cur.id, value: v, ...snap() });
        continue;
      }
      break;
    }
    ev.push({ op: 'next', item: it, ...snap() });
    if (s.log.answers.length && r() < 0.06) { ev.push({ op: 'undo', item: s.undo(), ...snap() }); continue; }
    const v = answerFor(r, it);
    s.answer(it.id, v);
    ev.push({ op: 'answer', id: it.id, value: v, ...snap() });
  }
  const resp = s.complete ? s.responses() : null;
  const replay = new G.Session(JSON.parse(JSON.stringify(s.log)));
  return { seed, events: ev, responses: resp, summary: s.summaryText(),
    replay_ok: replay.replayError === null && JSON.stringify(replay.responses()) === JSON.stringify(resp),
    profile: G.profileOf(s, 'R' + caseSeed) };
}

const NL = G.TOPICS.map(t => t.levels.length), INT = G.TOPICS.map(t => t.kind === 'intensity');
function synthProfile(r, name) {      // any valid Cohort row; mild limits so feasible rooms exist
  const p = { v: 3, name, behaviour: [], flex: [], pref: [], acc: [], weight: [], sociability: ri(r, 5),
    interests: ri(r, 1024), conflictStyle: ri(r, 3), conflictNotSure: r() < 0.1 };
  for (let t = 0; t < NL.length; t++) {
    const L = NL[t] - 1, b = r() < 0.12 ? -1 : ri(r, NL[t]);
    p.behaviour.push(b); p.flex.push(b < 0 ? -1 : (r() < 0.5 ? b : ri(r, b + 1)));
    if (INT[t]) { const a = r() < 0.7 ? L : ri(r, L + 1); p.acc.push(a); p.pref.push(ri(r, a + 1)); }
    else { p.pref.push(0); p.acc.push(r() < 0.5 ? L : 1 + ri(r, 2)); }
    p.weight.push([1, 2, 4][ri(r, 3)]);
  }
  return p;
}
function combos(n, g) {
  const out = [];
  (function rec(s, acc) { if (acc.length === g) { out.push(acc.slice()); return; }
    for (let i = s; i < n; i++) { acc.push(i); rec(i + 1, acc); acc.pop(); } })(0, []);
  return out;
}
const NAMES = ['Miles', 'Gwen 🕷️🎧', 'Zoë — 日本語', '👨‍👩‍👧‍👦', '', 'Hobie', 'Pav', 'Peni', 'Noir'];
function scores(n, seed) {
  const r = rng(seed), cohorts = [];
  for (let k = 0; k < n; k++) {
    const size = 5 + ri(r, 3);                                    // 5..7 students
    const members = [];
    for (let i = 0; i < size; i++) members.push(synthProfile(r, NAMES[(k + i) % NAMES.length] + (i ? ' ' + i : '')));
    if (k % 2) members[1] = Object.assign({}, members[0], { name: 'Twin' });     // identical answers
    const groups = [];
    for (const g of [2, 3]) for (const idx of combos(size, g)) {
      const sub = idx.map(i => members[i]), opts = { cohort: members, indices: idx };
      const sg = G.scoreGroup(sub, opts);
      groups.push({ idx, feasible: sg.feasible, review: sg.review, cost: sg.cost, burden: plain(sg.burden),
        norms: sg.normLevels, fit: plain(G.fitCard(sub, opts)), agreement: G.agreementDraft(sub, opts),
        explain: G.explainInfeasible(sub, opts) });
    }
    const best = {};
    for (const g of [2, 3]) { const b = G.bestRooms(members, g); best[g] = { rooms: b.rooms.map(x => x.indices), unplaced: b.unplacedIndices, cost: b.totalCost }; }
    const codes = members.map(p => { const c = G.encode(p); return { code: c, decoded: G.decode(c) }; });
    cohorts.push({ members, groups, best, codes,
      garbage: ['garbage', '', 'RV3-', 'RV3-AAAA', codes[0].code.slice(0, -2) + 'zz'].map(x => G.decode(x)) });
  }
  return cohorts;
}

const [mode, n, seed] = [process.argv[2], +process.argv[3] || 10, +process.argv[4] || 1];
let out;
if (mode === 'sessions') { out = []; for (let i = 0; i < n; i++) out.push(respondent(seed * 1000 + i)); }
else if (mode === 'scores') out = scores(n, seed);
else { console.error('usage: node parity_driver.js sessions|scores <n> <seed>'); process.exit(2); }
process.stdout.write(JSON.stringify(out));
