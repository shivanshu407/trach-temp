/* The staff console's shell: signing in, moving between views, and the parts every view shares. */
(function () {
  'use strict';
  var h = TR.h, O = (TR.office = { views: {}, me: null, ov: null, hostel: null });
  var app = document.getElementById('app'), main, leave = null, visit = 0;

  var ICON = {
    overview: '<path d="M3 11 12 4l9 7M6 9v11h12V9"/>',
    students: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.4-4 2.8-6 6.5-6s6.1 2 6.5 6M16 5.2a3.2 3.2 0 0 1 0 5.9M18 14.5c2 .8 3.2 2.6 3.5 5.5"/>',
    rooms: '<path d="M6 21V3h12v18M3 21h18"/><path d="M14.5 11.5v1.5"/>',
    matching: '<path d="M3 19v-9M21 19v-9M3 16h7M14 16h7M3 12.5h4.5q2.5 0 2.5 3.5M21 12.5h-4.5q-2.5 0-2.5 3.5"/>',
    after: '<path d="M4 5h16v11h-8l-5 4v-4H4z"/><path d="M8.5 10.5l2.5 2.2 4.5-4.2"/>',
    settings: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    back: '<path d="M15 5l-7 7 7 7"/>', close: '<path d="M6 6l12 12M18 6 6 18"/>', go: '<path d="M4 12h15M13 6l6 6-6 6"/>'
  };
  O.icon = function (name) {
    return TR.art('<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      ICON[name] + '</svg>').firstChild;
  };

  // ------------------------------------------------------------ words and numbers

  O.n = function (x) { return Number(x).toLocaleString('en-IN'); };
  O.count = function (x, one, many) { return O.n(x) + ' ' + (x === 1 ? one : many || one + 's'); };
  O.and = function (list) { return list.length < 2 ? list.join('') : list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1]; };
  O.today = function () { var d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  O.addDays = function (iso, n) { var d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  O.when = function (iso) {
    var d = new Date(iso), local = new Date(d - d.getTimezoneOffset() * 6e4).toISOString();
    return (local.slice(0, 10) === O.today() ? 'Today' : TR.day(local)) + ', ' + local.slice(11, 16);
  };

  // ------------------------------------------------------------ talking to the server

  function call(promise, quiet) {
    return promise.catch(function (e) {
      if (!e || e.status === undefined) throw e;
      if (e.status === 0) e.message = "Can't reach the server. Check your connection and try again.";
      if (e.status === 401 && !quiet) signIn('You were signed out. Please sign in again.');
      throw e;
    });
  }
  O.get = function (path, params) { return call(TR.STAFF.get(path, params)); };
  O.post = function (path, body) { return call(TR.STAFF.post(path, body)); };
  function known(e) { if (!e || e.status === undefined) throw e; return e.message; }

  O.say = function (text) { document.getElementById('say').textContent = text; };
  var hide;
  O.toast = function (text) {
    var t = document.getElementById('toast');
    t.textContent = text; t.hidden = false; O.say(text);
    clearTimeout(hide);
    hide = setTimeout(function () { t.hidden = true; }, 5000);
  };

  // ------------------------------------------------------------ shared parts

  /** A button that runs ``act`` (returning a promise), shows it is working, and prints any problem beside itself. */
  O.button = function (label, act, cls, attrs) {
    var note = h('p', { class: 'problem', role: 'alert', hidden: true });
    var b = h('button', Object.assign({ type: 'button', class: cls || 'btn', onclick: function () {
      note.hidden = true;
      var p = act(b);
      if (!p || !p.then) return;
      b.disabled = true; b.setAttribute('aria-busy', 'true');
      var done = function () { b.disabled = false; b.removeAttribute('aria-busy'); };
      p.then(done, function (e) { done(); note.textContent = known(e); note.hidden = false; });
    } }, attrs || {}), label);
    var box = h('span', { class: 'act' }, b, note);
    box.button = b;
    return box;
  };

  /** A form whose submit runs ``act``; problems appear above its buttons. */
  O.form = function (attrs, act, fields, buttons) {
    var note = h('div', { class: 'problem', role: 'alert', hidden: true });
    var f = h('form', Object.assign({ novalidate: true, onsubmit: function (ev) {
      ev.preventDefault();
      note.hidden = true;
      var p = act(f), go = f.querySelector('[type=submit]');
      if (!p || !p.then) return;
      go.disabled = true; go.setAttribute('aria-busy', 'true');
      var done = function () { go.disabled = false; go.removeAttribute('aria-busy'); };
      p.then(done, function (e) { done(); f.problem([known(e)].concat(e.data.problems || []), e.data.more); });
    } }, attrs), fields, note, h('div', { class: 'row' }, buttons));
    f.problem = function (lines, more) {
      TR.fill(note, [h('p', {}, lines[0]), lines.length > 1 && h('ul', {}, lines.slice(1).map(function (x) { return h('li', {}, x); })),
        more ? h('p', {}, 'And ' + O.count(more, 'more row') + '.') : null]);
      note.hidden = false;
      note.scrollIntoView({ block: 'nearest' });
    };
    return f;
  };
  O.submit = function (label, cls) { return h('button', { type: 'submit', class: cls || 'btn' }, label); };

  var ids = 0;
  /** A labelled input. ``el`` is the control; ``hint`` is optional help under the label. */
  O.field = function (label, el, hint) {
    el.id = el.id || 'f' + (++ids);
    if (hint) el.setAttribute('aria-describedby', el.id + 'h');
    return h('div', { class: 'fld' }, h('label', { for: el.id }, label), hint && h('p', { class: 'hint', id: el.id + 'h' }, hint), el);
  };
  O.select = function (options, value, onchange, attrs) {
    var s = h('select', Object.assign({ onchange: function () { onchange && onchange(s.value); } }, attrs || {}), options.map(function (o) {
      return h('option', { value: String(o[0]) }, o[1]);
    }));
    s.value = String(value);
    return s;
  };
  O.radios = function (name, options, value, onchange) {
    return h('div', { class: 'radios' }, options.map(function (o) {
      return h('label', { class: 'radio' }, h('input', { type: 'radio', name: name, value: o[0], checked: o[0] === value,
        onchange: function () { onchange && onchange(o[0]); } }), h('span', {}, h('b', {}, o[1]), o[2] && h('small', {}, o[2])));
    }));
  };

  /** A question in the middle of the page. ``act`` returns a promise; the box closes when it succeeds. */
  O.ask = function (opt) {
    var d = h('dialog', { class: 'ask' + (opt.wide ? ' wide' : ''), 'aria-label': opt.title });
    var shut = function () { d.close(); };
    var yes = opt.yes && O.button(opt.yes, function () {
      var p = opt.act();
      return p && p.then(function (r) { shut(); return r; });
    }, opt.danger ? 'btn danger' : 'btn');
    TR.add(d, [h('h2', {}, opt.title), h('div', { class: 'body' }, opt.body),
      yes && h('div', { class: 'row' }, yes, h('button', { type: 'button', class: 'btn plain', onclick: shut }, opt.no || 'Go back'))]);
    d.addEventListener('close', function () { d.remove(); });
    document.body.appendChild(d);
    d.showModal();
    d.shut = shut;
    return d;
  };

  /** Page title with the hostel being worked on, when there is a choice of hostels. */
  O.head = function (title, withHostel, extra) {
    var one = O.ov && O.ov.hostels.length === 1;
    return h('header', { class: 'head' }, h('h1', {}, title), withHostel && O.ov.hostels.length > 0 && (one ? h('p', { class: 'at' }, O.ov.hostels[0].name) :
      O.select(O.ov.hostels.map(function (x) { return [x.id, x.name]; }), O.hostel, function (v) { O.setHostel(+v); O.go(); }, { class: 'at', 'aria-label': 'Hostel' })),
      extra && h('div', { class: 'extra' }, extra));
  };
  O.setHostel = function (id) { O.hostel = id; try { sessionStorage.setItem('trach:hostel', id); } catch (e) { /* private mode */ } };
  O.here = function () { return O.ov.hostels.filter(function (x) { return x.id === O.hostel; })[0]; };
  O.empty = function (title, text, action) { return h('div', { class: 'empty' }, h('h2', {}, title), h('p', {}, text), action); };
  O.comfort = function (c) { return h('span', { class: 'comfort ' + c.key }, c.label); };
  O.plate = function (room) { return h('span', { class: 'plate' }, room); };
  O.filters = function (label, options, value, onchange) {
    var box = h('div', { class: 'filters', role: 'group', 'aria-label': label });
    TR.fill(box, options.filter(function (o) { return o[2] || o[3]; }).map(function (o) {
      return h('button', { type: 'button', 'aria-pressed': String(o[0] === value), onclick: function (ev) {
        Array.prototype.forEach.call(box.children, function (c) { c.setAttribute('aria-pressed', String(c === ev.currentTarget)); });
        onchange(o[0]);
      } }, o[4] ? h('span', { class: o[4] }, o[1]) : o[1], h('i', {}, O.n(o[2])));
    }));
    return box;
  };

  /** A list with a detail beside it. On a phone the detail takes the page and Back returns to the list. */
  O.split = function (list, rest) {
    var pane = h('section', { class: 'pane', tabindex: '-1', 'aria-label': 'Details' }), top = 0, pushed = false, from = null;
    var narrow = function () { return !matchMedia('(min-width:1080px)').matches; };
    var box = h('div', { class: 'split' }, h('div', { class: 'list' }, list), pane);
    var idle = function () { TR.fill(pane, h('div', { class: 'rest' }, rest)); };
    var api = {
      el: box, pane: pane, open: false,
      show: function (kids, keep) {
        TR.fill(pane, [h('button', { type: 'button', class: 'shut', onclick: function () { api.close(); }, 'aria-label': 'Close details' }, O.icon(narrow() ? 'back' : 'close'),
          h('span', {}, narrow() ? 'Back to the list' : 'Close')), kids]);
        if (!api.open) {
          from = document.activeElement; top = window.scrollY;
          if (narrow()) { history.pushState({ pane: 1 }, ''); pushed = true; }
        }
        api.open = true;
        document.body.classList.add('pane-open');
        box.classList.add('open');
        if (!keep) { pane.scrollTop = 0; if (narrow()) window.scrollTo(0, 0); pane.focus({ preventScroll: true }); }
      },
      close: function (byBack) {
        if (!api.open) return;
        api.open = false;
        if (pushed && !byBack) history.back();
        pushed = false;
        box.classList.remove('open');
        document.body.classList.remove('pane-open');
        idle();
        if (narrow()) window.scrollTo(0, top);
        if (api.onclose) api.onclose();
        if (from && from.isConnected) from.focus({ preventScroll: true });
      }
    };
    idle();
    O.split.now = api;
    return api;
  };
  window.addEventListener('popstate', function () { var p = O.split.now; if (p && p.open) p.close(true); });

  // ------------------------------------------------------------ the shell

  var NAV = [['overview', 'Overview'], ['students', 'Students'], ['rooms', 'Rooms'], ['matching', 'Matching'], ['after', 'After move-in'], ['settings', 'Settings']];

  function shell() {
    main = h('main', { id: 'main', tabindex: '-1' });
    document.body.className = 'in';
    TR.fill(app, [
      h('button', { type: 'button', class: 'skip', onclick: function () { main.focus(); } }, 'Skip to the page'),
      h('div', { class: 'rail' },
        h('div', { class: 'wall' }, h('p', { class: 'college' }), h('p', { class: 'office' }, 'Hostel office')),
        h('nav', { 'aria-label': 'Main' }, NAV.map(function (n) {
          return h('a', { href: '#' + n[0], 'data-view': n[0] }, O.icon(n[0]), n[0] === 'after' ? h('span', {}, h('span', { class: 'long' }, 'After '), h('span', { class: 'low' }, 'move-in')) : h('span', {}, n[1]));
        })),
        h('div', { class: 'foot' },
          h('p', {}, "You won't find anyone's answers here. Students are honest because only they can read them."),
          h('button', { type: 'button', class: 'out', onclick: signOut }, 'Sign out'))),
      main]);
  }
  function signOut() {
    TR.STAFF.post('logout').catch(function () {}).then(function () { signIn('You are signed out.'); });
  }

  O.load = function () {
    return O.get('overview').then(function (ov) {
      O.ov = ov;
      var saved = O.hostel;
      try { saved = saved || +sessionStorage.getItem('trach:hostel'); } catch (e) { /* private mode */ }
      O.hostel = ov.hostels.some(function (x) { return x.id === saved; }) ? saved : (ov.hostels[0] || {}).id || null;
      var c = document.querySelector('.college');
      if (c) c.textContent = ov.settings.college;
      var a = document.querySelector('[data-view=after]'), dot = a && a.querySelector('.dot');
      if (dot) dot.remove();
      if (a && ov.open_help) a.appendChild(h('span', { class: 'dot', title: O.count(ov.open_help, 'open message') }, O.n(ov.open_help)));
      return ov;
    });
  };

  /** Show a view (default: the current one, again). Fresh numbers are fetched each time. */
  O.go = function (name) {
    if (name && location.hash !== '#' + name) { location.hash = name; return; }
    var view = O.views[location.hash.slice(1)] ? location.hash.slice(1) : 'overview', mine = ++visit;
    if (!main || !main.isConnected) shell();
    if (leave) { leave(); leave = null; }
    O.split.now = null;
    document.body.classList.remove('pane-open');
    Array.prototype.forEach.call(document.querySelectorAll('nav a'), function (a) {
      if (a.dataset.view === view) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    document.title = NAV.filter(function (n) { return n[0] === view; })[0][1] + ' | Hostel office';
    main.classList.add('wait');
    var alive = function () { return mine === visit; };
    O.load().then(function () {
      if (!alive()) return;
      var box = h('div', { class: 'view ' + view });
      return Promise.resolve(O.views[view](box, alive)).then(function (bye) {
        if (!alive()) { if (typeof bye === 'function') bye(); return; }
        main.classList.remove('wait');
        TR.fill(main, box);
        window.scrollTo(0, 0);
        main.focus({ preventScroll: true });
        if (typeof bye === 'function') leave = bye;
      });
    }).catch(function (e) {
      if (!alive() || e && e.status === 401) return;
      main.classList.remove('wait');
      TR.fill(main, O.empty("This page didn't load", known(e), h('button', { type: 'button', class: 'btn', onclick: function () { O.go(); } }, 'Try again')));
    });
  };
  /** Link that opens a view, optionally for one hostel. */
  O.link = function (label, view, cls, hostel, before) {
    return h('a', { href: '#' + view, class: cls || 'link', onclick: function (ev) {
      if (hostel) O.setHostel(hostel);
      if (before) before();
      if (location.hash === '#' + view) { ev.preventDefault(); O.go(); }
    } }, label);
  };

  // ------------------------------------------------------------ signing in

  function signIn(message) {
    visit++;
    if (leave) { leave(); leave = null; }
    O.me = null; main = null; O.hostel = null;
    Array.prototype.forEach.call(document.querySelectorAll('dialog'), function (d) { d.close(); });
    document.body.className = 'door';
    document.title = 'Sign in | Hostel office';
    var user = h('input', { type: 'text', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', required: true });
    var pass = h('input', { type: 'password', autocomplete: 'current-password', required: true });
    var f = O.form({ class: 'signin' }, function () {
      if (!user.value.trim() || !pass.value) { f.problem(['Type your username and password.']); return null; }
      return call(TR.STAFF.post('login', { username: user.value.trim(), password: pass.value }), true).then(begin);
    }, [h('h1', {}, 'Hostel office'), h('p', { class: 'lead', role: 'status' }, message || 'Sign in to look after students and rooms.'),
      O.field('Username', user), O.field('Password', pass)], O.submit('Sign in'));
    TR.fill(app, h('main', { class: 'gate' }, f, h('p', { class: 'forgot' }, "Forgot the password? The person who set Trach up for your college can reset it.")));
    user.focus();
  }
  O.signIn = signIn;
  function begin() {
    return call(TR.STAFF.get('me'), true).then(function (me) { O.me = me; O.go(); });
  }
  O.start = function () {
    window.addEventListener('hashchange', function () { if (O.me) O.go(); });
    begin().catch(function (e) {
      if (e && e.status === 401) signIn();
      else TR.fill(app, h('main', { class: 'gate' }, O.empty("The hostel office didn't open", known(e),
        h('button', { type: 'button', class: 'btn', onclick: function () { location.reload(); } }, 'Try again'))));
    });
  };
})();
