/* The strip every demo page carries, and storage that may not exist. */
(function () {
  'use strict';
  var h = TR.h, strip = h('div', { class: 'demo-strip', role: 'region', 'aria-label': 'Demo' }), note = null;
  document.body.insertBefore(strip, document.body.firstChild);

  /** action: [label, function] or null. */
  function bar(action, says) {
    TR.fill(strip, [h('a', { href: 'index.html' }, 'Demo start'), h('span', {}, says || 'Everyone here is fictional'),
      action ? h('button', { type: 'button', onclick: action[1] }, action[0]) : null]);
  }
  /** One line about what is real and what is not. Replaces the last one; '' removes it. */
  function tell(text) {
    if (note) { note.remove(); note = null; }
    if (!text) return fit();
    note = h('div', { class: 'demo-note', role: 'status' }, h('p', {}, text), h('button', { type: 'button', onclick: function () { tell(''); } }, 'OK'));
    strip.insertAdjacentElement('afterend', note);
    fit();
  }
  /** Screens that fill the phone leave room for the strip and the line, so their button stays in view. */
  function fit() { document.body.style.setProperty('--above', strip.offsetHeight + (note ? note.offsetHeight : 0) + 'px'); }
  addEventListener('resize', fit);
  var KEY = 'trach-demo-student';
  TR.demo = {
    bar: bar, tell: tell,
    read: function () { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } },
    write: function (o) { try { if (o) localStorage.setItem(KEY, JSON.stringify(o)); else localStorage.removeItem(KEY); } catch (e) { /* kept in memory only */ } },
    json: function (name) { return fetch(name).then(function (r) { if (!r.ok) throw new Error(name); return r.json(); }); },
    fail: function (status, message, extra) { return Promise.reject({ status: status, message: message, data: Object.assign({ error: message }, extra || {}) }); }
  };
  bar();
})();
