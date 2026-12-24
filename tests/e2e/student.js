/* The student's whole journey in a real browser, against a running demo server.

     python -m trach.product --demo --port 8131
     node tests/e2e/student.js http://127.0.0.1:8131 [WIDTHxHEIGHT] [folder for screenshots]

   Signs in as the demo staff only to fetch unused links and to close the survey for a moment. */
'use strict';
const { chromium } = require('playwright');
const [base = 'http://127.0.0.1:8131', size = '360x640', shots] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number);
const problems = [], tall = [];
const check = (ok, what) => { console.log((ok ? 'ok    ' : 'FAIL  ') + what); if (!ok) problems.push(what); };

(async () => {
  const browser = await chromium.launch();
  const open = async (url, opt) => {
    const page = await (await browser.newContext({ viewport: { width, height }, ...opt })).newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', e => problems.push('script error: ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/status of 40[1349]|ERR_INTERNET/.test(m.text())) problems.push('console: ' + m.text()); });
    await page.goto(url);
    return page;
  };
  let n = 0;
  const shot = async (p, name, full) => { if (shots) { await p.waitForTimeout(420); await p.screenshot({ path: `${shots}/${size}-${String(n++).padStart(2, '0')}-${name}.png`, fullPage: !!full }); } };
  const text = (p, sel) => p.textContent(sel).then(t => t.trim());
  const fits = async (p, name) => {
    const [y, x] = await p.evaluate(() => [document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth]);
    if (x > 0) problems.push('sideways scroll on: ' + name);
    if (y > 0) tall.push([name.slice(0, 46), y]);
  };

  const staff = await open(base + '/healthz');
  const api = (method, path, body) => staff.evaluate(async ([m, u, b]) => {
    const r = await fetch(u, { method: m, headers: { 'Content-Type': 'application/json' }, body: b ? JSON.stringify(b) : undefined });
    return { status: r.status, text: await r.text() };
  }, [method, '/api/staff/' + path, body]);
  check((await api('POST', 'login', { username: 'demo', password: 'demo-warden' })).status === 200, 'demo staff can sign in');
  const all = (await api('GET', 'links.csv')).text.trim().split('\r\n').slice(1).map(r => r.split(',').slice(-4));
  const of = (stage, hostel) => all.filter(r => r[3].trim() === stage && (!hostel || r[1].startsWith(hostel))).map(r => base + new URL(r[2]).pathname);
  const [link, spare] = of('invited', 'Godavari');

  if (!spare) throw new Error('no unused links left: restart the demo server');

  // Welcome and consent
  const p = await open(link);
  await p.waitForSelector('.btn'); await fits(p, 'welcome'); await shot(p, 'welcome');
  await p.click('.btn'); await shot(p, 'consent', true); await fits(p, 'consent');
  await p.click('text=Begin my day'); check(/18/.test(await text(p, '#toast')), 'consent asks for age first');
  await p.check('[name=adult][value="1"]'); await p.fill('#newpin', '4821'); await p.check('#agree');
  await p.click('text=Begin my day'); await p.waitForSelector('.opt');

  // The survey, with one step back, one spell offline and one reload on the way
  const seen = {}; let done = false, steps = 0, backed = false, wasOffline = false, reloaded = false;
  const settle = () => p.waitForTimeout(200);
  while (steps++ < 130 && !done) {
    await settle();
    const title = await text(p, 'main h1');
    if (title.startsWith('Does this sound')) { done = true; break; }
    if (title.startsWith('That’s your room')) { await fits(p, title); await shot(p, 'halfway'); await p.click('.btn'); continue; }
    const kind = await p.evaluate(() => { const q = s => document.querySelector(s);
      const t = q('.ask') ? q('.ask').textContent : '';
      return q('.two') ? 'card' : q('.picks') ? 'saturday' : q('.chips') ? 'interests' : /pick the \d/.test(t) ? 'limits' : /Tap the one that/.test(t) ? 'most-least' : /be fine with/.test(t) ? 'fine' : /live with\?/.test(t) ? 'most' : 'single'; });
    await fits(p, kind + ': ' + title);
    seen[kind] = (seen[kind] || 0) + 1;
    if (seen[kind] <= 2) await shot(p, kind);
    const o = await p.$$(kind === 'card' ? '.side button' : 'main .opt:not([disabled])');
    if (kind === 'single' && seen.single === 3 && !backed) {
      backed = true; await p.click('.back'); await settle();
      check(await text(p, 'main h1') !== title, 'back goes to the question before'); continue;
    }
    if (kind === 'card' && seen.card === 5 && !wasOffline) {
      wasOffline = true; await p.context().setOffline(true); await o[0].click(); await p.waitForTimeout(2300);
      await p.context().setOffline(false); check(await p.isVisible('.two'), 'picks keep working offline'); continue;
    }
    if (kind === 'card' && seen.card === 9 && !reloaded) {
      reloaded = true; await p.reload(); await p.waitForSelector('.two'); check(await text(p, 'main h1') === title, 'a reload returns to the same card'); continue;
    }
    if (kind === 'most-least') { await o[0].click(); await o[o.length - 1].click(); }
    else if (kind === 'limits') { const k = +title.match(/pick the (\d)/)[1]; for (let i = 0; i < k; i++) await o[i].click(); await p.click('main .btn'); }
    else if (kind === 'interests' || kind === 'saturday') { await o[1].click(); await o[3].click(); await p.click('main .btn'); }
    else if (kind === 'card') await o[(steps * 7) % 4].click();
    else await o[Math.min(kind === 'most' ? 1 : steps % 3 + 1, o.length - 1)].click();
  }
  check(done, `the survey ends (${steps} screens)`);

  // Check, change one line, send
  await fits(p, 'review'); await shot(p, 'review');
  await p.click('.sent summary'); await shot(p, 'review-open'); await p.click('.sent details[open] button');
  await p.waitForSelector('.opt'); check(await p.isVisible('.back'), 'a line can be reopened and left with back');
  await p.click('.back'); await p.waitForSelector('text=Does this sound');
  await p.click('text=Send and open my report'); await p.waitForSelector('.hero');
  check((await p.$$('.dial')).length === 6 && (await p.$$('.flip li')).length === 3 && (await p.$$('.paths li')).length >= 3, 'the report is complete');
  await fits(p, 'report'); tall.pop(); await shot(p, 'report', true);
  await p.click('text=Save my card'); await p.waitForSelector('dialog img'); check((await p.getAttribute('dialog img', 'src')).length > 20000, 'the card picture is drawn');
  await shot(p, 'card-picture'); await p.click('dialog .link');
  await p.click('text=My room'); check(/Rooms are out/.test(await text(p, 'main h1')), 'the room page says when rooms are out'); await shot(p, 'room-not-yet', true);
  check(await p.evaluate(() => Object.keys(localStorage).length) === 0, 'no answers stay on the phone after sending');

  // Another phone needs the PIN
  const q = await open(link);
  await q.waitForSelector('#pin'); await shot(q, 'pin'); await q.fill('#pin', '1111'); await q.click('.btn'); await q.waitForSelector('#toast:not([hidden])');
  check(await q.isVisible('#pin'), 'a wrong PIN stays locked');
  await q.fill('#pin', '4821'); await q.click('.btn'); await q.waitForSelector('.hero'); check(true, 'the right PIN opens the report');

  // Saying no, and changing one's mind
  const r = await open(spare);
  await r.click('.btn'); await r.click('text=No thanks'); await r.waitForSelector('text=Changed my mind'); await shot(r, 'opted-out');
  await r.click('text=Changed my mind'); check(await r.isVisible('#newpin'), 'a student who said no can still join');

  // Survey closed
  const third = of('invited', 'Godavari').filter(u => u !== link && u !== spare)[0];
  await api('POST', 'settings', { stage: 'closed' });
  try { const c = await open(third || spare); await c.waitForSelector('main h1'); check(/closed/.test(await text(c, 'main h1')) || !third, 'a closed survey says so'); await shot(c, 'closed'); }
  finally { await api('POST', 'settings', { stage: 'open' }); }
  const bad = await open(base + '/s/notarealtoken123'); await bad.waitForSelector('main h1');
  check(/doesn't work/.test(await text(bad, 'main h1')), 'a wrong link says so'); await shot(bad, 'bad-link');

  // Three weeks in: room, rules, check-in, help
  let m = null;
  for (const u of of('submitted', 'Narmada').slice(0, 40)) {
    m = await open(u); await m.waitForSelector('.key'); if (await m.$('.moods')) break; await m.context().close(); m = null;
  }
  check(m, 'a student who has not checked in was found');
  if (m) {
    await fits(m, 'room'); tall.pop(); await shot(m, 'room', true);
    if (await m.$('text=I’m good with these')) { await m.click('text=I’m good with these'); await m.waitForSelector('text=/said yes/'); check(true, 'house rules can be agreed'); }
    await m.check('[name=feeling][value=fine]'); await m.check('[name=want][value=nothing]');
    await m.click('.form:has(.moods) .btn'); await m.waitForSelector('text=you’ve checked in'); check(true, 'the check-in is sent');
    await m.click('summary'); await m.fill('#help', 'The tube light flickers.'); await shot(m, 'help'); await m.click('details .btn');
    await m.waitForFunction(() => /Sent to/.test(document.getElementById('toast').textContent)); check(true, 'a help message is sent');
  }
  if (tall.length) console.log('needs scrolling (px): ' + JSON.stringify(tall));
  await browser.close();
  if (problems.length) { console.error('\n' + problems.length + ' problem(s):\n' + problems.join('\n')); process.exit(1); }
  console.log('all good at ' + size);
})().catch(e => { console.error(e); process.exit(1); });
