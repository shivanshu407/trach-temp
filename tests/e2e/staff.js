/* The warden's whole journey in a real browser, against the fictional demo college.

     python -m trach.product --demo --port 8132
     node tests/e2e/staff.js http://127.0.0.1:8132 [folder for screenshots]

   Exits non-zero if a step fails or the page logs an error. It changes the demo's data. */
'use strict';
const { chromium } = require('playwright');
const assert = require('assert');
const base = (process.argv[2] || 'http://127.0.0.1:8000').replace(/\/$/, ''), shots = process.argv[3];
const run = Date.now().toString(36).toUpperCase(), HOSTEL = 'Kaveri Hostel ' + run, N = 12;
const VIEWS = ['overview', 'students', 'rooms', 'matching', 'after', 'settings'];

(async () => {
  const browser = await chromium.launch(), errors = [];
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  let signedOut = true, expect = 0;
  page.on('pageerror', e => errors.push('page: ' + e.message));
  page.on('console', m => {
    if (m.type() !== 'error') return;
    // A browser logs every refused request. Only the refusals this script provokes are allowed.
    if (/status of 401/.test(m.text()) && signedOut) return;
    if (/status of 400/.test(m.text()) && expect-- > 0) return;
    errors.push('console: ' + m.text());
  });
  let n = 0;
  const step = async (name, f) => { await f(); console.log('ok  ' + name); if (shots) await page.screenshot({ path: `${shots}/${String(++n).padStart(2, '0')}-${name.replace(/\W+/g, '-')}.png` }); };
  const button = name => page.getByRole('button', { name, exact: true });
  const open = async view => {
    await page.click(`nav a[data-view=${view}]`);
    await page.waitForSelector(`.view.${view}`);
    await page.waitForSelector('main:not(.wait)');
  };
  const toast = text => page.waitForFunction(t => { const e = document.getElementById('toast'); return !e.hidden && e.textContent.includes(t); }, text);
  const signIn = async () => { await page.getByLabel('Username').fill('demo'); await page.getByLabel('Password').fill('demo-warden'); await button('Sign in').click(); await page.waitForSelector('.view.overview'); };

  try {
    await step('wrong password is explained', async () => {
      await page.goto(base + '/staff');
      await page.getByLabel('Username').fill('demo'); await page.getByLabel('Password').fill('not-the-password'); await button('Sign in').click();
      await page.getByText("don't match").waitFor();
    });
    await step('sign in', async () => { await signIn(); signedOut = false; });

    const list = (bad) => 'Roll no\tStudent name\tHostel\n' + Array.from({ length: N }, (_, i) => [bad && i === 2 ? '?' : `T${run}-${i + 1}`, `Test${String.fromCharCode(65 + i)} Student`, HOSTEL].join('\t')).join('\n');
    await step('import shows the bad row, then works', async () => {
      await open('students');
      await button('Import students').click();
      await page.getByLabel('Or paste').fill(list(true));
      expect = 1;
      await button('Import').click();
      await page.getByText("Row 4: '?' isn't a valid roll number").waitFor();
      await page.getByLabel('Or paste').fill(list(false));
      await button('Import').click();
      await toast(N + ' students added');
    });
    await step('find, filter and look after one student', async () => {
      await page.waitForSelector('main:not(.wait) .people button');
      await page.getByLabel('Hostel', { exact: true }).selectOption({ label: HOSTEL });
      await page.waitForFunction(k => document.querySelector('.found').textContent === k + ' students', N);
      await page.getByLabel('Search students').fill('TestC');
      await page.waitForFunction(() => document.querySelectorAll('.people button').length === 1);
      await page.click('.people button');
      const link = await page.locator('.copy input').inputValue();
      await page.getByText('Make a new link').first().click();
      await button('Make a new link').click();
      await toast('New link ready');
      await page.waitForFunction(old => { const i = document.querySelector('.copy input'); return i && i.value !== old; }, link);
    });
    await step('survey links download', async () => {
      await button('Get survey links').click();
      const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /still to answer/ }).click()]);
      assert(/links/.test(file.suggestedFilename()));
      await page.waitForSelector('dialog', { state: 'detached' });
    });

    await step('add two floors of rooms', async () => {
      await open('rooms');
      await page.getByLabel('Hostel', { exact: true }).selectOption({ label: HOSTEL });
      await page.getByText('No rooms').or(page.locator('.tally')).first().waitFor();
      await page.waitForFunction(k => [...document.querySelectorAll('.tally b')].some(b => b.textContent === String(k)), N);
      await page.getByLabel('Letters before').fill('K-');
      await page.getByLabel('How many rooms').fill('3');
      await page.locator('.sum').getByText('6 more beds needed').waitFor();
      await button('Add another floor or block').click();
      await page.getByText('K-201 to K-203').waitFor();
      await button('Save these rooms').click();
      await toast('Saved 6 rooms with 12 beds');
      await page.waitForSelector('.tally .fine');
      // The page shows the rooms it holds, floor by floor, and folds away the form that would replace them.
      assert.deepEqual(await page.locator('.corridor summary b').allTextContents(), ['K-101 to K-103', 'K-201 to K-203']);
      await page.locator('.corridor summary').first().click();
      assert.deepEqual(await page.locator('.corridor[open] .plate').allTextContents(), ['K-101', 'K-102', 'K-103']);
      assert(!await button('Save these rooms').isVisible());
    });
    await step('match in the background', async () => {
      await open('matching');
      await button('Match now').click();
      await page.waitForSelector('.rooms-list button', { timeout: 90000 });
      assert.equal(await page.locator('.rooms-list button').count(), N / 2);
      // The bar's parts add up to every room in the hostel.
      const parts = await page.locator('.fits i').evaluateAll(l => l.map(i => +i.style.flexGrow));
      assert.equal(parts.reduce((a, b) => a + b, 0), N / 2);
    });
    await step('room detail, lock and unlock', async () => {
      await page.click('.rooms-list button');
      await page.getByText('Worth talking about early', { exact: true }).waitFor();
      assert.equal(await page.getByText('House rules', { exact: true }).count(), 0);      // nobody here answered, so there are none to show
      await button('Lock this room').click();
      await page.locator('.rooms-list .locked').first().waitFor();
      await button('Unlock').click();
      await page.locator('.rooms-list .locked').first().waitFor({ state: 'detached' });
    });
    await step('checked swap', async () => {
      const mate = (await page.locator('.rooms-list li:nth-child(2) .who span').first().textContent()).replace('no answers', '').trim();
      await page.click('.members .btn');
      await button('Suggest swaps').click();
      await page.locator('.hits button, .hits .hint').first().waitFor();
      await page.getByLabel('Swap with, or move to').fill(mate);
      await page.locator('.hits button').first().click();
      await page.getByRole('columnheader', { name: 'After' }).waitFor();
      await button('Swap them').click();
      await page.getByText('Pick a reason. It goes').waitFor();
      await page.getByLabel('Reason').selectOption('student_request');
      await button('Swap them').click();
      await toast('Swapped');
      assert.equal(await page.getByRole('button', { name: /^Changed by you/ }).locator('i').textContent(), '2');
    });
    await step('new rooms make the draft stale, matching again clears it', async () => {
      await open('rooms');
      await page.getByText('Change the room list').click();
      await page.getByLabel('Letters before').fill('K-'); await page.getByLabel('How many rooms').fill('7');
      await button('Save these rooms').click();
      await button('Replace the list').click();
      await toast('Saved 7 rooms');
      await open('matching');
      await page.getByText('Something changed after this draft').waitFor();
      await button('Match again').first().click();
      await page.getByLabel('Start from scratch').check();
      await page.locator('dialog').getByRole('button', { name: 'Match again' }).click();
      await toast('Matching is done');
      await page.waitForSelector('.rooms-list button');
      assert.equal(await page.locator('.stale').count(), 0);
    });
    await step('approve, undo, approve', async () => {
      await button('Approve').click(); await button('Undo approval').click();
      await button('Approve').click(); await button('Publish').waitFor();
    });
    await step('publish after confirming', async () => {
      await button('Publish').click();
      await page.getByText("This can't be undone").waitFor();
      await button('Publish now').click();
      await page.getByText('Published on').waitFor();
      const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Download list' }).click()]);
      assert(/rooms/.test(file.suggestedFilename()));
    });

    await step('a room whose students answered shows its house rules', async () => {
      await open('matching');
      const other = page.getByLabel('Hostel', { exact: true }).locator('option', { hasText: 'Narmada' });
      if (!await other.count()) return;
      const mine = await page.getByLabel('Hostel', { exact: true }).inputValue();
      await page.getByLabel('Hostel', { exact: true }).selectOption(await other.getAttribute('value'));
      await page.getByRole('button', { name: /^Easy fit/ }).click();
      await page.locator('.rooms-list button').first().click();
      await page.getByText('House rules', { exact: true }).waitFor();
      assert(await page.locator('.rules li').count() > 0);
      await page.getByText('topics need no compromise').waitFor();
      await page.getByLabel('Hostel', { exact: true }).selectOption(mine);
      await page.waitForFunction(k => document.querySelectorAll('.rooms-list button').length === k, N / 2);
    });

    await step('after move-in: messages, rules, swaps', async () => {
      await open('after');
      await page.getByText('6 rooms').first().waitFor();
      const other = page.getByLabel('Hostel', { exact: true }).locator('option', { hasText: 'Narmada' });
      if (!await other.count()) return;
      await page.getByLabel('Hostel', { exact: true }).selectOption(await other.getAttribute('value'));
      await page.getByRole('button', { name: /^Rules could change/ }).click();
      await page.click('.after-list button');
      await button('Send the new rules').click();
      await toast('New rules sent');
      const done = button('Mark done');
      if (await done.count()) { await done.first().click(); await toast('Marked done'); }
      const swap = button('Make this swap');
      await page.waitForFunction(() => !/Looking for swaps/.test(document.body.textContent));
      if (await swap.count()) { await swap.first().click(); await button('Make the swap').click(); await toast('Swap made'); }
    });
    await step('settings save and the log reads in words', async () => {
      await open('settings');
      const rule = 'Dry snacks only. ' + run, food = page.getByLabel('Food rule for every room');
      await food.fill(rule);
      await button('Save settings').click(); await toast('Settings saved');
      await open('overview'); await open('settings');
      assert.equal(await food.inputValue(), rule);
      await page.getByText('Published 6 rooms').first().waitFor();
      await button('Erase all answers').click();
      await page.getByText('Type ERASE in capitals').waitFor();        // checked, never confirmed here
    });
    for (const [w, h] of [[1280, 800], [360, 740]]) {
      await step(`every view fits at ${w} pixels`, async () => {
        await page.setViewportSize({ width: w, height: h });
        for (const v of VIEWS) {
          await open(v);
          const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
          assert(over <= 0, `${v} is ${over}px too wide at ${w}`);
        }
      });
    }
    await step('on a phone, Back closes a detail', async () => {
      await open('students');
      await page.click('.people button');
      await page.waitForSelector('.split.open');
      await page.goBack();
      await page.waitForSelector('.split:not(.open) .people');
      assert(page.url().endsWith('#students'));
    });
    await step('sign out', async () => {
      signedOut = true;
      await open('settings'); await button('Sign out').click(); await page.getByText('You are signed out').waitFor();
    });
    assert.deepEqual(errors, []);
    console.log('All good.');
  } catch (e) {
    console.error('FAILED: ' + e.message + (errors.length ? '\n' + errors.join('\n') : ''));
    if (shots) await page.screenshot({ path: shots + '/failed.png' });
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
