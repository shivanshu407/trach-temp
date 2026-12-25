/* The student's whole journey in a real browser, against a running demo server.

     python -m trach.product --demo --port 8131
     node tests/e2e/student.js http://127.0.0.1:8131 [WIDTHxHEIGHT] [folder for screenshots]

   Signs in as the demo staff only to fetch unused links and to close the survey for a moment. */
'use strict';
const { chromium } = require('playwright');
const [base = 'http://127.0.0.1:8131', size = '360x640', shots] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number);
const problems = [];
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
    if (y > 0) problems.push(`needs ${y} px of scrolling: ${name}`);
  };
  const wide = async (p, name) => { if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) problems.push('sideways scroll on: ' + name); };
  /** Nothing to tap under 44 px, no words cut off or under 13 px. */
  const small = async (p, name) => { const bad = await p.evaluate(() => [...document.querySelectorAll('main button')].flatMap(b => { const r = b.getBoundingClientRect(), out = [];
    if (r.height < 43.5 || r.width < 43.5) out.push('small target'); if (b.scrollHeight > b.clientHeight + 2 && !b.matches('.side')) out.push('cut off'); if (parseFloat(getComputedStyle(b).fontSize) < 13) out.push('small words'); if (r.bottom > innerHeight + 1) out.push('below the screen');
    return out.map(x => x + ' "' + b.textContent.slice(0, 24) + '"'); }).concat([...document.querySelectorAll('.side strong,.tiles button,.four strong')].filter(e => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1).map(e => 'overflows "' + e.textContent.slice(0, 24) + '"'))); if (bad.length) problems.push([...new Set(bad)].join(', ') + ' on: ' + name); };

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

  // Welcome, who sees what, age and PIN
  const p = await open(link);
  await p.waitForSelector('.strike'); await fits(p, 'welcome'); await shot(p, 'welcome');
  check(await p.evaluate(async () => { const m = document.querySelector('link[rel=manifest]').href, r = await fetch(m), d = await r.json(), i = await Promise.all(d.icons.map(x => fetch(new URL(x.src, m)))); return r.ok && i.every(x => x.ok); }), 'the page can be added to a home screen');
  await p.click('.strike'); await p.waitForSelector('.tell'); await shot(p, 'consent', true); await wide(p, 'consent');
  await p.click('text=Okay, next'); await p.waitForSelector('#newpin'); await fits(p, 'pin');
  await p.click('text=Begin my day'); check(/18/.test(await text(p, '#toast')), 'consent asks for age first');
  await p.check('[name=adult][value="1"]'); await p.fill('#newpin', '4821'); await p.check('#agree'); await shot(p, 'pin-set');
  await p.click('text=Begin my day'); await p.waitForSelector('.steps');

  // The survey, with one step back, one spell offline and one reload on the way
  const seen = {}, KINDS = { duel: '.duel', saturday: '.tiles', interests: '.stamps.pick', limits: '.eight', bothers: '.four:not(.eight)', explain: '.bands', part: '.show', limit: '.steps[role=group]', habit: '.steps[role=radiogroup]', list: '.answers', review: '.review' };
  let done = false, steps = 0, backed = false, wasOffline = false, reloaded = false;
  const began = Date.now(), title = () => text(p, 'main h1');
  const settle = async () => { await p.waitForTimeout(80); await p.waitForFunction(() => TR.S.free()); };
  while (steps++ < 130 && !done) {
    await settle();
    const now = await title(), kind = await p.evaluate(k => Object.keys(k).find(x => document.querySelector(k[x])), KINDS);
    if (kind === 'review') { done = true; break; }
    await fits(p, kind + ': ' + now); await small(p, kind + ': ' + now);
    seen[kind] = (seen[kind] || 0) + 1;
    const max = { habit: 8, limit: 3, list: 3 }[kind] || 2;
    if (seen[kind] <= max && kind !== 'habit' && kind !== 'limit') await shot(p, kind);
    const o = await p.$$('.dock .steps button, .answers button, .four button, .stamps button, .tiles button');
    if (kind === 'habit') {
      if (seen.habit === 1) {
        await p.focus('.steps button'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight');
        check(await p.getAttribute('.steps button:nth-child(3)', 'aria-checked') === 'true', 'arrow keys choose an answer');
        const r = await (await p.$('.obj')).boundingBox(); await p.mouse.move(r.x + r.width / 2, r.y + r.height * .3); await p.mouse.down(); await p.mouse.move(r.x + r.width * .3, r.y + r.height * .62, { steps: 5 }); await p.mouse.up();
        check(await p.getAttribute('.steps button:nth-child(3)', 'aria-checked') !== 'true', 'dragging the object changes the answer');
      }
      if (seen.habit === 3 && !backed) { backed = true; await p.click('.back'); await settle(); check(await title() !== now, 'back goes to the question before'); continue; }
      await o[Math.min(seen.habit % 3 + 1, o.length - 1)].click(); if (seen.habit <= max) await shot(p, kind); await p.click('.row .strike');
    } else if (kind === 'limit') {
      await o[1].click(); check(await p.isDisabled('.row .strike') || seen.limit > 1, 'a limit takes two taps'); await o[Math.min(2, o.length - 1)].click();
      if (seen.limit === 1) check(await p.getAttribute('.steps button:last-child', 'class') === 'no' && /not okay/.test(await p.getAttribute('.steps button:last-child', 'aria-label')), 'past the limit is marked, and said, as a no');
      if (seen.limit <= max) await shot(p, kind); await p.click('.row .strike');
    } else if (kind === 'explain' || kind === 'part') await p.click('.dock .strike');
    else if (kind === 'bothers') { await o[0].click(); await o[o.length - 1].click(); }
    else if (kind === 'limits') { const k = +(await text(p, '.dock .strike')).match(/of (\d)/)[1]; for (let i = 0; i < k; i++) await o[i].click(); await p.click('.dock .strike'); }
    else if (kind === 'interests' || kind === 'saturday') { await o[1].click(); await o[3].click(); if (seen[kind] === 1) await shot(p, kind + '-picked'); await p.click('.dock .strike'); }
    else if (kind === 'list') await o[Math.min(steps % 3, o.length - 1)].click();
    else {
      if (seen.duel === 5 && !wasOffline) {
        wasOffline = true; await p.context().setOffline(true); await o[0].click(); await p.waitForTimeout(2300);
        await p.context().setOffline(false); check(await p.isVisible('.duel') && await title() !== now, 'picks keep working offline'); continue;
      }
      if (seen.duel === 9 && !reloaded) { reloaded = true; await p.reload(); await p.waitForSelector('.duel'); check(await title() === now, 'a reload returns to the same card'); continue; }
      if (seen.duel === 10) {
        const r = await (await p.$('.duel')).boundingBox(), y = r.y + r.height / 2; await p.mouse.move(r.x + r.width / 2, y); await p.mouse.down(); await p.mouse.move(r.x + r.width * .9, y, { steps: 5 }); await shot(p, 'duel-drag'); await p.mouse.up(); await settle();
        check(await title() !== now && await p.evaluate(() => Object.values(JSON.parse(localStorage.getItem(TR.API.key)).p.cards).pop()) === 3, 'dragging the match right picks the right side, totally'); continue;
      }
      await o[(steps * 7) % 4].click();
    }
  }
  check(done, `the survey ends (${steps} screens, ${Math.round((Date.now() - began) / 1000)} s)`);
  check(['habit', 'limit', 'explain', 'bothers', 'interests', 'duel', 'saturday', 'part'].every(k => seen[k]), 'every kind of question came up');

  // Check, change one line, send
  await wide(p, 'review'); await shot(p, 'review', true);
  await p.click('.sheets summary'); await shot(p, 'review-open'); await p.click('.sheets details[open] button');
  await p.waitForSelector('.steps'); check(await p.isVisible('.steps [aria-checked=true]'), 'a line reopens with its old answer');
  await p.click('.back'); await p.waitForSelector('.review');
  await p.context().setOffline(true); await p.click('text=Send and open my report'); await p.waitForSelector('#toast:not([hidden])'); check(await p.isVisible('.review'), 'sending while offline keeps everything'); await p.context().setOffline(false);
  await p.click('text=Send and open my report'); await p.waitForSelector('.report .face'); await p.waitForTimeout(1500); await shot(p, 'label');
  check((await p.$$('.dials li')).length === 6 && (await p.$$('.flips li')).length >= 1 && (await p.$$('.band .stamps li')).length >= 3, 'the report is complete');
  await wide(p, 'report'); await shot(p, 'report', true);
  await p.click('.tear >> text=Share my label'); await p.waitForSelector('dialog img'); await p.waitForFunction(() => document.querySelector('dialog img').complete); check(await p.evaluate(() => document.querySelector('dialog img').naturalWidth) === 1080, 'the label picture is drawn');
  await shot(p, 'picture'); await p.click('dialog .quiet');
  await p.click('#tabs >> text=My room'); check(/Rooms are out/.test(await title()), 'the room page says when rooms are out'); await shot(p, 'room-not-yet', true);
  check(await p.evaluate(() => Object.keys(localStorage).length) === 0, 'no answers stay on the phone after sending');

  // Another phone needs the PIN
  const q = await open(link);
  await q.waitForSelector('#pin'); await fits(q, 'locked'); await shot(q, 'pin'); await q.fill('#pin', '1111'); await q.click('.strike'); await q.waitForSelector('#toast:not([hidden])');
  check(await q.isVisible('#pin'), 'a wrong PIN stays locked');
  await q.fill('#pin', '4821'); await q.click('.strike'); await q.waitForSelector('.report .face'); check(true, 'the right PIN opens the report');

  // Saying no, and changing one's mind
  const r = await open(spare);
  await r.click('.strike'); await r.click('text=No thanks'); await r.waitForSelector('text=Changed my mind'); await shot(r, 'opted-out', true);
  await r.click('text=Changed my mind'); await r.click('text=Okay, next'); await r.waitForSelector('#newpin'); check(true, 'a student who said no can still join');

  // Survey closed
  const third = of('invited', 'Godavari').filter(u => u !== link && u !== spare)[0];
  await api('POST', 'settings', { stage: 'closed' });
  try { const c = await open(third || spare); await c.waitForSelector('main h1'); check(/closed/.test(await text(c, 'main h1')) || !third, 'a closed survey says so'); await shot(c, 'closed'); }
  finally { await api('POST', 'settings', { stage: 'open' }); }
  const bad = await open(base + '/s/notarealtoken123'); await bad.waitForSelector('main h1');
  check(/doesn’t work/.test(await text(bad, 'main h1')), 'a wrong link says so'); await shot(bad, 'bad-link');

  // Three weeks in: room, rules, check-in, help
  let m = null;
  for (const u of of('submitted', 'Narmada').slice(0, 40)) {
    m = await open(u); await m.waitForSelector('.door'); if (await m.$('.moods')) break; await m.context().close(); m = null;
  }
  check(m, 'a student who has not checked in was found');
  if (m) {
    await wide(m, 'room'); await shot(m, 'room', true); check((await m.$$('.talk li')).length === 8, 'every room gets the first-night list');
    if (await m.$('text=I’m good with these')) { await m.click('text=I’m good with these'); await m.waitForSelector('text=/said yes/'); check(true, 'house rules can be agreed'); }
    await m.check('[name=feeling][value=fine]'); await m.check('[name=want][value=nothing]');
    await m.click('.check .strike'); await m.waitForSelector('text=you’ve checked in'); check(true, 'the check-in is sent');
    await m.click('summary'); await m.fill('#help', 'The tube light flickers.'); await shot(m, 'help'); await m.click('details .strike');
    await m.waitForFunction(() => /Sent to/.test(document.getElementById('toast').textContent)); check(true, 'a help message is sent');
  }
  await browser.close();
  if (problems.length) { console.error('\n' + problems.length + ' problem(s):\n' + problems.join('\n')); process.exit(1); }
  console.log('all good at ' + size);
})().catch(e => { console.error(problems.join('\n')); console.error(e); process.exit(1); });
