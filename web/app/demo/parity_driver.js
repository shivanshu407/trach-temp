#!/usr/bin/env node
/* Runs the demo's browser code under node for tests/test_demo_parity.py: a JSON job on stdin, JSON out.
     {"decks": [{cards, quests, ms, behaviour}]}            -> [{score, report}]
     {"college": <college.json>, "calls": [[method, path, args]]} -> [answer | {"!": status, message, data}]
       args may hold {"$": [call number, key, ...]}, filled in from an earlier answer.
     {"friends": <friends.json>, "surveys": [{answers, cards, quests, ms}]} -> [state]
       with "saved": <what a browser kept from an earlier visit>, the state it opens on comes first. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const APP = path.join(__dirname, '..'), job = JSON.parse(fs.readFileSync(0, 'utf8'));

const ctx = { console, setTimeout: (f, ms) => setTimeout(f, Math.min(ms || 0, 1)), clearTimeout, URL, location: { hash: '' }, document: {}, addEventListener() {} };
ctx.window = ctx; vm.createContext(ctx);
const load = f => vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f });
load(path.join(APP, 'shared', 'survey-data.js'));
load(path.join(APP, '..', 'roomverse', 'js', 'game.js'));
load(path.join(__dirname, 'persona-data.js'));
load(path.join(__dirname, 'persona.js'));
const TR = ctx.TR;
TR.demo = { bar() {}, tell() {}, read: () => job.saved || null, write() {}, json: () => Promise.resolve(JSON.parse(JSON.stringify(job.college || job.friends))),
  fail: (status, message, extra) => Promise.reject({ status, message, data: extra || {} }) };
const pause = ms => new Promise(ok => setTimeout(ok, ms));

(async () => {
  let out = [];
  if (job.decks) out = job.decks.map(d => { const s = TR.persona.scoreDeck(d.cards, d.quests, d.ms); return { score: s, report: TR.persona.buildReport(s, d.behaviour) }; });
  else if (job.college) {
    load(path.join(__dirname, 'staff-api.js'));
    const fill = v => v && v.$ ? v.$.slice(1).reduce((o, k) => o[k], out[v.$[0]]) : Array.isArray(v) ? v.map(fill)
      : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fill(x)])) : v;
    for (const [method, p, args] of job.calls) {
      out.push(await TR.STAFF[method](p, fill(args)).catch(e => { if (!e || e.status === undefined) throw e; return { '!': e.status, message: e.message, data: e.data }; }));
      if (p === 'match') for (let i = 0; i < 2000 && (await TR.STAFF.get('draft', args)).running; i++) await pause(5);
    }
  } else {
    load(path.join(__dirname, 'student-api.js'));
    if (job.saved) out.push(await TR.API.state());
    for (const s of job.surveys) {
      await TR.API.consent(false); await TR.API.consent(true, true, '1234');
      out.push(await TR.API.submit(s));
    }
  }
  process.stdout.write(JSON.stringify(out));
})().catch(e => { console.error(e); process.exit(1); });
