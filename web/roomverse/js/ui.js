/* Into the Room-Verse — UI layer v3 (SV.ui). Boots the app.
   One survey screen at a time from SV.game.Session (Trach's instrument), told as a comic-book day
   in the 3D room: chapter title cards, time-of-day lighting and camera focus via SV.game.view,
   scene captions, neutral sound effects. Progress-only XP and badges; no answer is ever judged.
   All user / decoded text goes in through textContent; innerHTML only carries constant SVG. */
(function () {
  'use strict';
  var SV = window.SV = window.SV || {};

  /* ------------------------------------------------------------------ helpers */
  function $(id) { return document.getElementById(id); }
  var app = $('app');
  var reduceMQ = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  function reduced() { return !!reduceMQ.matches; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function later(fn, ms) { return window.setTimeout(fn, ms); }
  function warn(e) { try { console.warn('[ui]', e && e.message ? e.message : e); } catch (_) { /* ignore */ } }
  function same(a, b) { try { return JSON.stringify(a) === JSON.stringify(b); } catch (e) { return false; } }

  function el(tag, props) {
    var e = document.createElement(tag);
    if (props) {
      Object.keys(props).forEach(function (k) {
        var v = props[k];
        if (v == null || v === false) return;
        if (k === 'class') e.className = v;
        else if (k === 'text') e.textContent = v;
        else if (k === 'style') Object.keys(v).forEach(function (s) { e.style.setProperty(s, v[s]); });
        else if (k.slice(0, 2) === 'on' && typeof v === 'function') e.addEventListener(k.slice(2), v);
        else if (k === 'checked' || k === 'value' || k === 'disabled' || k === 'readOnly') e[k] = v;
        else e.setAttribute(k, v === true ? '' : String(v));
      });
    }
    for (var i = 2; i < arguments.length; i++) append(e, arguments[i]);
    return e;
  }
  function append(parent, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { append(parent, x); }); return; }
    parent.appendChild(typeof c === 'object' && c.nodeType ? c : document.createTextNode(String(c)));
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }
  function fmt(s, vars) { return String(s).replace(/\{(\w+)\}/g, function (_, k) { return vars && vars[k] != null ? vars[k] : ''; }); }

  /* ------------------------------------------------------------------ strings (Trach's student-app wording) */
  var T = {
    welcomeTitle: 'Let’s set up your room',
    welcomeBody: 'A short walk through a normal day in the hostel: what you usually do, and what you could live with from a roommate.',
    intro: 'There are no right answers here. Your answers become the starting point for your room’s house rules. If you describe a tidier or quieter version of yourself, you’ll be matched with someone who expects that person – so describe a normal week, not a good one.',
    welcomeTime: 'About {n} minutes. You can go back at any point.',
    nameLabel: 'What should your roommates call you?',
    nameHint: 'Optional. Your answers stay on this device.',
    start: 'Start', next: 'Next', back: 'Back', backToSummary: 'Back to your house rules',
    times: ['Morning', 'Afternoon', 'Evening', 'Night', 'Bedtime'],
    chapterTitles: ['Getting up', 'Around the room', 'Friends and noise', 'Lights out', 'Before you sleep'],
    timeLeft: 'About {n} min left', timeLeftShort: 'Under a minute left',
    editing: 'Changing an answer', roomReady: 'Your room is ready',
    rulerHow: 'Tap the last one that’s fine for you.',
    rulerHowOk: 'Anything here that’s not OK at all? Tap “OK up to”, then the last one you could live with.',
    rulerHowOkActive: 'Now tap the last one you could live with. Everything after it becomes “not OK”.',
    handleFine: 'Fine up to', handleOk: 'OK up to', noLimit: 'No limit', notSet: 'Not set',
    bandFine: 'Fine', bandOk: 'Rather not, but OK', bandNo: 'Not OK for me',
    rulerStart: 'Nothing chosen yet.',
    rulerAllFine: 'All of these are fine with you. No firm limit.',
    rulerNoLimit: 'Fine up to {fine}. Anything beyond that is OK. No firm limit.',
    rulerLimit: 'Fine up to {fine}, OK up to {ok}, not OK beyond that.',
    rulerLimitNoFine: 'OK up to {ok}, not OK beyond that.',
    rulerFirm: 'That’s a firm limit. You can have up to {n}.',
    rulerNeedFine: 'Tap the last one that’s fine for you first, or choose “Not sure”.',
    rulerSliderFine: 'Fine up to', rulerSliderOk: 'OK up to. The last level is no limit.',
    bwsHow: 'Choose one of each, on two different cards.', most: 'Most', least: 'Least',
    mostAria: 'Bothers me most: {x}', leastAria: 'Bothers me least: {x}',
    bwsNeed: 'Pick one “most” and one “least” (two different cards).',
    promiseNote: 'Promises show up in your room agreement, in your own words. Only say yes if you could keep it in a normal week.',
    confirmTitle: 'Just checking',
    firmTitle: 'Choose your {n} firm limits',
    firmWhy: 'Each firm limit rules out some roommates. With too many, there may be nobody left who fits, so everyone gets the same number.',
    firmStaff: 'Have a medical or other genuine need? The hostel office handles that separately, and it doesn’t use up your firm limits.',
    firmCount: '{k} of {n} chosen', firmMax: 'You can keep up to {n}. Untick one first.', firmLimitTag: 'Counts as a firm limit',
    revealTitle: 'Your house rules', revealIntro: 'Here’s what we understood. Tap any line to change it.',
    cardTitle: 'My house rules', aboutYou: 'About you', details: 'Details', firmTag: 'firm limit',
    revealFoot: 'These become the starting point for your room’s agreement. Nobody sees a score or a type, because there isn’t one.',
    change: 'Change', notEditable: 'Comes from your “bothers me most” picks'
  };
  var NCH = 5;

  /* ------------------------------------------------------------------ icons (ink-style inline SVG) */
  var ICONS = {
    moon: '<path d="M20 14.6A8.2 8.2 0 1 1 9.4 4a6.6 6.6 0 0 0 10.6 10.6z"/>',
    sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2v2.6M12 19.4V22M2 12h2.6M19.4 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/>',
    bolt: '<path d="M13.5 2L4.5 13.6h6.6L10 22l9.5-12h-6.8z"/>',
    fan: '<circle cx="12" cy="12" r="1.9"/><path d="M12 10.1C11 6 12.4 2.6 15.2 3c2.6.4 2.2 4.6-3.2 7.1zM13.7 12.9c3.4 1.3 5.6 4.3 4 6.4-1.6 2-5-.6-5.3-6.3zM10.3 12.9c-3.6.4-6.9-1.2-6.5-3.8.5-2.6 4.6-1.9 6.5 3.8z"/>',
    music: '<path d="M9 18V5.5l11-2.2V16"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/><path d="M9 9.2l11-2.2"/>',
    headphones: '<path d="M3.5 18v-5.5a8.5 8.5 0 0 1 17 0V18"/><path d="M20.5 15v3.5a2 2 0 0 1-2 2H17v-6.5h3.5zM3.5 15v3.5a2 2 0 0 0 2 2H7v-6.5H3.5z"/>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V2.5H6.5A2.5 2.5 0 0 0 4 5v14.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5M8.5 7h7M8.5 10.5h5"/>',
    plug: '<path d="M9 2v5.5M15 2v5.5M6 7.5h12v4a6 6 0 0 1-12 0z"/><path d="M12 17.5V22"/>',
    lock: '<rect x="4.5" y="10.5" width="15" height="11" rx="2"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5M12 15v2.5"/>',
    broom: '<path d="M20 2.5l-7.3 9"/><path d="M9.6 9.7l4.6 4.3C12.4 18.4 8.6 21 3 21.5c.6-5 2.6-9.3 6.6-11.8z"/><path d="M6.4 17.6l2.4-2.2M9.2 19.6l1.6-2"/>',
    sock: '<path d="M8.5 2.5h7.5v9.2l3.2 3.3a3.6 3.6 0 0 1-5.1 5.1L8.5 14.5z"/><path d="M8.5 6.5H16"/>',
    fridge: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M5 9.5h14M8.6 5v2.2M8.6 12.5v3.5"/>',
    door: '<path d="M5 21.5V3h10.5v18.5M3 21.5h18"/><path d="M15.5 4.2l3.5 1.3v16"/><path d="M12.6 12.5v.01"/>',
    users: '<circle cx="9" cy="7.5" r="3.8"/><path d="M2 21v-1.6A4.6 4.6 0 0 1 6.6 15h4.8a4.6 4.6 0 0 1 4.6 4.4V21"/><path d="M15.6 3.9a3.8 3.8 0 0 1 0 7.2M22 21v-1.6a4.6 4.6 0 0 0-3.2-4.3"/>',
    user: '<circle cx="12" cy="7.5" r="4"/><path d="M4 21.5v-1.8A4.8 4.8 0 0 1 8.8 15h6.4a4.8 4.8 0 0 1 4.8 4.7v1.8"/>',
    clock: '<circle cx="12" cy="12" r="9.2"/><path d="M12 6.8V12l3.4 2.2"/>',
    bell: '<path d="M18 8.5a6 6 0 0 0-12 0c0 6.8-3 8.8-3 8.8h18s-3-2-3-8.8z"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
    heart: '<path d="M12 21s-8.5-5.1-8.5-11.2A4.6 4.6 0 0 1 12 7.1a4.6 4.6 0 0 1 8.5 2.7C20.5 15.9 12 21 12 21z"/>',
    shield: '<path d="M12 22s8-3.8 8-10.2V5.2L12 2 4 5.2v6.6C4 18.2 12 22 12 22z"/><path d="M8.6 12l2.4 2.4 4.4-4.6"/>',
    star: '<path d="M12 2.4l3 6.2 6.8 1-4.9 4.8 1.2 6.8L12 18l-6.1 3.2 1.2-6.8-4.9-4.8 6.8-1z"/>',
    check: '<path d="M4 12.6l5 5L20 6.6"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/>',
    key: '<circle cx="8" cy="15" r="4.5"/><path d="M11.2 11.8L20 3M16.5 6.5l2.5 2.5M14 9l2 2"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5"/>',
    volume: '<path d="M4 9.5h3.6L12.5 5v14l-4.9-4.5H4z"/><path d="M16 8.6a4.8 4.8 0 0 1 0 6.8M18.8 5.8a8.8 8.8 0 0 1 0 12.4"/>',
    mute: '<path d="M4 9.5h3.6L12.5 5v14l-4.9-4.5H4z"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5"/>',
    web: '<path d="M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9L4.9 19.1"/><path d="M12 6.5l3.9 1.6 1.6 3.9-1.6 3.9-3.9 1.6-3.9-1.6L6.5 12l1.6-3.9z"/>'
  };
  function icon(name, cls) {
    var span = document.createElement('span');
    var body = Object.prototype.hasOwnProperty.call(ICONS, name) ? ICONS[name] : ICONS.star;
    span.innerHTML = '<svg class="ico' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + body + '</svg>';
    return span.firstChild;
  }
  var TOPIC_ICON = { late_activity: 'moon', early_alarm: 'bell', in_room_audio: 'music', guests: 'door', clutter: 'sock', late_talk: 'moon', borrowing: 'plug', fan_ac: 'fan', food: 'fridge' };
  var ZONE_TOPIC = { alarm: 'early_alarm', floor: 'clutter', charger: 'borrowing', fridge: 'food', door: 'guests', speaker: 'in_room_audio', lamp: 'late_activity', bedA: 'late_activity', fan: 'fan_ac', ac: 'fan_ac' };

  /* ------------------------------------------------------------------ palette */
  var PAL = SV.PALETTE || { ink: '#0e0a1f', ink2: '#1c1438', ink3: '#2a2052', paper: '#fff8ec', white: '#ffffff', magenta: '#ff2bd6', cyan: '#00e5ff', yellow: '#ffe11a', red: '#ff1f3d', blue: '#2f5bff' };
  function syncPalette() {
    var root = document.documentElement.style;
    ['ink', 'ink2', 'ink3', 'paper', 'white', 'magenta', 'cyan', 'yellow', 'red', 'blue'].forEach(function (k) { if (PAL[k]) root.setProperty('--' + k, PAL[k]); });
  }

  /* ------------------------------------------------------------------ game access (guarded) */
  var G = SV.game || null;
  function safe(fn, fallback) { try { var r = fn(); return r === undefined ? fallback : r; } catch (e) { warn(e); return fallback; } }
  function call(name) {
    var args = Array.prototype.slice.call(arguments, 1);
    if (!G || typeof G[name] !== 'function') return undefined;
    try { return G[name].apply(G, args); } catch (e) { warn(e); return undefined; }
  }
  var session = null;
  function newSeed() {
    try { var a = new Uint32Array(1); window.crypto.getRandomValues(a); return a[0]; } catch (e) { return Math.floor(Math.random() * 4294967295); }
  }
  // saved = a previous session.log ({format, seed, answers, undos}); a fresh session gets its seed once, here.
  function newSession(saved) {
    var arg = saved && typeof saved === 'object' && (Array.isArray(saved.answers) || Array.isArray(saved)) ? saved : { seed: newSeed() };
    try { return new G.Session(arg); }
    catch (e) { warn(e); try { return new G.Session({ seed: newSeed() }); } catch (e2) { warn(e2); return null; } }
  }
  function rawLog() { return safe(function () { return typeof session.log === 'function' ? session.log() : session.log; }, null); }
  function sNext() {
    if (!session) return null;
    try { return (typeof session.next === 'function' ? session.next() : session.next_item()) || null; } catch (e) { warn(e); return null; }
  }
  function sComplete() {
    if (!session) return false;
    try { return typeof session.complete === 'function' ? !!session.complete() : !!session.complete; } catch (e) { return false; }
  }
  function sLog() {
    if (!session) return [];
    var l = rawLog();
    if (l && !Array.isArray(l) && Array.isArray(l.answers)) l = l.answers;
    if (!Array.isArray(l)) return [];
    return l.map(function (e) { return Array.isArray(e) ? { id: e[0], value: e[1] } : { id: e.id || e.item_id, value: e.value }; });
  }
  function sChapter() {
    var c = safe(function () { return session.chapter(); }, null);
    if (Array.isArray(c)) return { index: +c[0] || 0, fraction: +c[1] || 0 };
    if (c && typeof c === 'object') return { index: +c.index || 0, fraction: c.chapterFraction != null ? +c.chapterFraction : (+c.fraction || 0), name: c.name };
    return { index: 0, fraction: 0 };
  }
  function sRemaining() {
    return safe(function () { return typeof session.remainingSeconds === 'function' ? session.remainingSeconds() : session.remaining_seconds(); }, 0) || 0;
  }
  function sEditing() {
    if (!session) return false;
    var r = safe(function () { return typeof session.reopened === 'function' ? session.reopened() : session.reopened; }, undefined);
    if (typeof r === 'boolean') return r;
    var e = safe(function () { return session.editing; }, undefined);
    return typeof e === 'boolean' ? e : ui.editing;
  }
  function prevOf(item) {
    if (!item) return { has: false };
    if (item.has_previous !== undefined) return { has: !!item.has_previous, value: item.previous };
    if (item.previous !== undefined) return { has: true, value: item.previous };
    var log = sLog();
    for (var i = log.length - 1; i >= 0; i--) if (log[i].id === item.id) return { has: true, value: log[i].value };
    return { has: false };
  }

  /* ------------------------------------------------------------------ scene guard */
  var sceneOK = false;
  function scene(fn) {
    if (!sceneOK) return undefined;
    var args = Array.prototype.slice.call(arguments, 1);
    try { var s = SV.scene; if (s && typeof s[fn] === 'function') return s[fn].apply(s, args); }
    catch (e) { warn('scene.' + fn + ': ' + (e && e.message)); }
    return undefined;
  }
  function applyRoom(room) {
    if (!room || typeof room !== 'object') return;
    if (sceneOK && SV.scene && typeof SV.scene.setMany === 'function') scene('setMany', room);
    else Object.keys(room).forEach(function (k) { scene('set', k, room[k]); });
  }

  /* ------------------------------------------------------------------ state + persistence */
  var KEY = 'roomverse.v3';
  var state = { v: 3, name: '', started: false, muted: false, codes: '', size: 2 };
  var ui = { item: null, pending: undefined, lastChapter: -1, busy: false, editing: false, primary: null, back: null, saveT: 0, seenBadges: null, lastTick: 0, replayArmed: false };

  function persistObj() { return { v: 3, name: state.name, started: state.started, muted: state.muted, codes: state.codes, size: state.size, log: session ? JSON.parse(JSON.stringify(rawLog() || null)) : null }; }
  function saveNow() { try { window.localStorage.setItem(KEY, JSON.stringify(persistObj())); } catch (e) { /* storage blocked */ } }
  function save() { window.clearTimeout(ui.saveT); ui.saveT = later(saveNow, 80); }
  function sanitize(src) {
    var out = {};
    if (!src || typeof src !== 'object' || src.v !== 3) return null;
    out.name = typeof src.name === 'string' ? src.name.slice(0, 24) : '';
    out.started = !!src.started; out.muted = !!src.muted;
    out.codes = typeof src.codes === 'string' ? src.codes.slice(0, 4000) : '';
    out.size = src.size === 3 ? 3 : 2;
    out.log = src.log && typeof src.log === 'object' && !Array.isArray(src.log) && Array.isArray(src.log.answers) ? src.log : null;
    return out;
  }
  function load() { try { var raw = window.localStorage.getItem(KEY); return raw ? sanitize(JSON.parse(raw)) : null; } catch (e) { return null; } }

  /* ------------------------------------------------------------------ WebAudio SFX (neutral) */
  var Sfx = {
    ctx: null, out: null, noise: null,
    unlock: function () {
      if (this.ctx) { if (this.ctx.state === 'suspended') { try { this.ctx.resume(); } catch (e) { } } return; }
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
        this.out = this.ctx.createGain(); this.out.gain.value = 0.42; this.out.connect(this.ctx.destination);
        var len = Math.floor(this.ctx.sampleRate * 0.6), buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = buf.getChannelData(0);
        for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this.noise = buf;
      } catch (e) { this.ctx = null; }
    },
    play: function (name) {
      if (state.muted || !this.ctx || !this[name + '_']) return;
      try { if (this.ctx.state === 'suspended') this.ctx.resume(); this[name + '_'](this.ctx, this.ctx.currentTime + 0.01); } catch (e) { }
    },
    env: function (g, t, a, peak, dur) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); },
    osc: function (c, type, f0, f1, t, dur, peak) {
      var o = c.createOscillator(), g = c.createGain(); o.type = type;
      o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      this.env(g, t, 0.008, peak, dur); o.connect(g); g.connect(this.out); o.start(t); o.stop(t + dur + 0.05);
    },
    hiss: function (c, t, dur, peak, type, f0, f1, q) {
      var s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = this.noise; f.type = type; f.Q.value = q || 1;
      f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
      this.env(g, t, Math.min(0.05, dur / 3), peak, dur); s.connect(f); f.connect(g); g.connect(this.out); s.start(t); s.stop(t + dur + 0.05);
    },
    thwip_: function (c, t) { this.hiss(c, t, 0.2, 0.6, 'bandpass', 4200, 700, 4); this.osc(c, 'sine', 1700, 320, t, 0.13, 0.15); },
    pop_: function (c, t) { this.osc(c, 'sine', 720, 190, t, 0.1, 0.4); },
    tick_: function (c, t) { this.osc(c, 'square', 1900, 1500, t, 0.025, 0.04); },
    whoosh_: function (c, t) { this.hiss(c, t, 0.42, 0.38, 'bandpass', 300, 2600, 1.4); },
    slam_: function (c, t) { this.osc(c, 'sine', 150, 38, t, 0.42, 0.8); this.hiss(c, t, 0.16, 0.5, 'highpass', 1800, 900, 0.7); },
    lock_: function (c, t) { this.osc(c, 'square', 520, 520, t, 0.05, 0.05); this.osc(c, 'square', 780, 780, t + 0.06, 0.08, 0.05); },     // neutral "ka-chunk"
    page_: function (c, t) { this.osc(c, 'triangle', 1800, 600, t, 0.05, 0.05); this.hiss(c, t, 0.12, 0.12, 'highpass', 3000, 1500, 0.8); },
    chapter_: function (c, t) { this.hiss(c, t, 0.35, 0.3, 'bandpass', 400, 2400, 1.2); [392, 523, 659].forEach(function (f, i) { Sfx.osc(c, 'triangle', f, f, t + 0.12 + i * 0.09, 0.22, 0.07); }); },
    badge_: function (c, t) { [784, 988, 1175, 1568].forEach(function (f, i) { Sfx.osc(c, 'triangle', f, f, t + i * 0.09, 0.2, 0.08); }); },
    alarm_: function (c, t) { // twin-bell trill in four bursts
      for (var b = 0; b < 4; b++) {
        var s = t + b * 0.56, o = c.createOscillator(), g = c.createGain(); o.type = 'square';
        for (var j = 0; j < 14; j++) o.frequency.setValueAtTime(j % 2 ? 1318.5 : 1046.5, s + j * 0.028);
        g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.07, s + 0.015); g.gain.setValueAtTime(0.07, s + 0.36); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.4);
        o.connect(g); g.connect(this.out); o.start(s); o.stop(s + 0.42);
      }
    }
  };
  function sfx(n) { Sfx.play(n); }

  /* ------------------------------------------------------------------ refs */
  var page = $('page'), scroller = $('panelScroll'), primaryBtn = $('primaryBtn'), backBtn = $('backBtn');

  /* ------------------------------------------------------------------ FX */
  function glitchFx(ms) {
    if (reduced()) return;
    scene('glitch', ms || 280);
    var g = $('glitchLayer');
    g.classList.remove('on'); void g.offsetWidth; g.classList.add('on');
    later(function () { g.classList.remove('on'); }, 340);
  }
  function announce(msg) { var l = $('live'); l.textContent = ''; later(function () { l.textContent = msg; }, 40); }
  function toast(kicker, title, desc, ic, color) {
    var t = el('div', { class: 'toast', style: { '--tc': color || PAL.yellow } },
      el('span', { class: 'tile-ico', 'aria-hidden': 'true', style: { display: 'grid', 'place-items': 'center', border: '3px solid ' + PAL.ink, 'border-radius': '50%', flex: 'none' } }, icon(ic || 'star')),
      el('div', null, el('b', { text: kicker }), el('strong', { text: title }), desc ? el('span', { class: 't-d', text: desc }) : null));
    var host = $('toasts');
    host.appendChild(t);
    while (host.children.length > 2) host.removeChild(host.firstChild);
    later(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 3700);
  }
  function stageBurst(text, color) {
    var host = $('ovBursts');
    var b = el('div', { class: 'burst', style: { left: (32 + Math.random() * 36) + '%', top: (30 + Math.random() * 30) + '%', '--bc': color || PAL.yellow } },
      el('span', { class: 'burst-star' }), el('span', { class: 'burst-txt', text: text }));
    host.appendChild(b);
    later(function () { if (b.parentNode) b.parentNode.removeChild(b); }, 1350);
  }
  /** Onomatopoeia: a 3D pop when the scene is up, a 2D burst over the stage otherwise. */
  function pop(text, zone, color) {
    if (sceneOK) scene('pop', text, zone || 'overview', { color: color || PAL.yellow });
    else stageBurst(text, color);
  }
  function chapterCard(i) {
    var host = $('ovChapter'); clear(host);
    host.appendChild(el('div', { class: 'chapter-card' },
      el('span', { class: 'chapter-num', text: 'Chapter ' + (i + 1) }),
      el('span', { class: 'chapter-time', text: T.times[i] }),
      el('span', { class: 'chapter-title', text: T.chapterTitles[i] })));
    window.clearTimeout(chapterCard.t);
    chapterCard.t = later(function () { clear(host); }, 2050);
  }

  /* ------------------------------------------------------------------ progress-only XP, rank, badges */
  var RANKS = [{ min: 0, name: 'Spider-Rookie' }, { min: 600, name: 'Thwip Trainee' }, { min: 1500, name: 'Rooftop Runner' }, { min: 2700, name: 'Block Web-Head' }, { min: 3600, name: 'Room-Verse Legend' }];
  function xpNow() {
    var x = call('xp', session);
    if (typeof x !== 'number') x = call('xpFor', session);
    if (typeof x !== 'number' || !isFinite(x)) x = sLog().length * 100 + (sComplete() ? 500 : 0);
    return Math.max(0, Math.round(x));
  }
  function rankNow(xp) {
    var r = call('rank', xp);
    if (r && r.name) return { name: r.name, progress: clamp(+r.progress || 0, 0, 1) };
    var cur = RANKS[0], nx = null;
    for (var i = 0; i < RANKS.length; i++) if (xp >= RANKS[i].min) { cur = RANKS[i]; nx = RANKS[i + 1] || null; }
    return { name: cur.name, progress: nx ? (xp - cur.min) / (nx.min - cur.min) : 1 };
  }
  function badgesNow() {
    var b = call('badges', session);
    if (!Array.isArray(b)) b = call('earnedBadges', session);
    if (Array.isArray(b)) return b.filter(function (x) { return x && x.id; });
    var ch = sComplete() ? NCH : sChapter().index, out = [];
    T.times.forEach(function (nm, i) { if (ch > i) out.push({ id: 'ch' + i, name: nm + ' done', desc: 'Chapter ' + (i + 1) + ': ' + T.chapterTitles[i], icon: ['sun', 'broom', 'music', 'moon', 'key'][i] }); });
    return out;
  }
  function checkBadges(quiet) {
    var now = badgesNow();
    if (!ui.seenBadges) { ui.seenBadges = {}; now.forEach(function (b) { ui.seenBadges[b.id] = 1; }); return; }
    now.forEach(function (b, i) {
      if (ui.seenBadges[b.id]) return;
      ui.seenBadges[b.id] = 1;
      if (!quiet) later(function () { toast('Badge unlocked', b.name, b.desc || '', b.icon || 'star', PAL.cyan); sfx('badge'); }, 700 + i * 600);
    });
  }

  /* ------------------------------------------------------------------ HUD */
  function updateHud() {
    $('hudName').textContent = (state.name || '').trim() || 'Into the Room-Verse';
    var xp = xpNow(), r = rankNow(xp);
    $('hudRank').textContent = r.name + ' · ' + xp.toLocaleString('en-US') + ' XP';
    $('xpFill').style.width = Math.round(r.progress * 100) + '%';
    var xb = $('xpBar'); xb.setAttribute('aria-valuenow', String(Math.round(r.progress * 100))); xb.setAttribute('aria-valuetext', r.name + ', ' + xp + ' XP');
    var done = sComplete() && !sEditing(), editing = sEditing();
    var c = sChapter(), ch = clamp(c.index, 0, NCH - 1);
    var secs = sRemaining(), left = secs < 60 ? T.timeLeftShort : fmt(T.timeLeft, { n: Math.max(1, Math.round(secs / 60)) });
    var chap = $('hudChapter'), lf = $('hudLeft');
    chap.textContent = editing ? T.editing : done ? T.roomReady : T.chapterTitles[ch];
    lf.textContent = editing || done ? '' : T.times[ch] + '. ' + left;
    var track = $('track'); clear(track);
    track.setAttribute('aria-label', done ? 'Your day: done' : 'Your day: ' + T.times[ch] + ', ' + T.chapterTitles[ch] + '. ' + left);
    T.times.forEach(function (name, i) {
      var fill = done || i < c.index ? 1 : i === c.index ? clamp(c.fraction, 0, 1) : 0;
      track.appendChild(el('li', { class: i === ch && !done ? 'now' : '' },
        el('span', { class: 'bar', 'aria-hidden': 'true' }, el('span', { class: 'fill', style: { width: Math.round(fill * 100) + '%' } })),
        el('span', { class: 'seg-label', 'aria-hidden': 'true' }, i === 0 ? icon('sun') : null, name, i === NCH - 1 ? icon('moon') : null)));
    });
    var m = $('muteBtn'); clear(m); m.appendChild(icon(state.muted ? 'mute' : 'volume'));
    m.setAttribute('aria-pressed', state.muted ? 'true' : 'false'); m.title = state.muted ? 'Sound off' : 'Sound on';
  }

  /* ------------------------------------------------------------------ bar (Back + primary) */
  function setPrimary(label, fn, enabled) {
    ui.primary = fn;
    primaryBtn.firstChild.textContent = label;
    primaryBtn.disabled = enabled === false;
  }
  function setBack(label, fn) {
    ui.back = fn;
    backBtn.hidden = !fn;
    if (fn) backBtn.firstChild.textContent = label || T.back;
    backBtn.removeAttribute('aria-label');
  }
  function primary() { if (ui.primary && !primaryBtn.disabled) ui.primary(); else if (primaryBtn.disabled) { primaryBtn.classList.remove('nudge'); void primaryBtn.offsetWidth; primaryBtn.classList.add('nudge'); } }

  /* ------------------------------------------------------------------ stage overlay */
  function setCaption(text, clock) {
    var cap = $('ovCap');
    if (!text && !clock) { cap.hidden = true; return; }
    var changed = $('ovScene').textContent !== (text || '') || $('ovClock').textContent !== (clock || '');
    $('ovScene').textContent = text || '';
    $('ovClock').textContent = clock || '';
    $('ovClock').hidden = !clock;
    cap.hidden = false;
    if (changed && !reduced()) { cap.classList.remove('fresh'); void cap.offsetWidth; cap.classList.add('fresh'); }
  }
  function setView(zone) {
    scene('focus', zone);
    scene('highlight', zone === 'overview' ? null : zone);
    Array.prototype.forEach.call($('views').children, function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-zone') === zone ? 'true' : 'false'); });
  }
  function clearViews() { Array.prototype.forEach.call($('views').children, function (b) { b.setAttribute('aria-pressed', 'false'); }); }
  function syncStage(item, pending, focus) {
    var v = call('view', session, item, pending);
    if (!v) v = { room: null, zone: 'overview', caption: item && item.scene || '', clock: '' };
    applyRoom(v.room);
    if (focus) { scene('focus', v.zone || 'overview'); scene('highlight', v.zone && v.zone !== 'overview' ? v.zone : null); clearViews(); }
    setCaption(v.caption || (item && item.scene) || '', v.clock || '');
    return v;
  }
  function testAlarm() {
    Sfx.unlock();
    scene('set', 'alarmMode', 'sound');
    scene('ring');
    var st = $('stage');
    st.classList.remove('ring-sound', 'ring-vibe'); void st.offsetWidth; st.classList.add('ring-sound');
    later(function () { st.classList.remove('ring-sound', 'ring-vibe'); }, 2300);
    sfx('alarm');
    try { if (navigator.vibrate) navigator.vibrate([380, 160, 380, 160, 380]); } catch (e) { /* ignore */ }
    if (!sceneOK) stageBurst('BRRRING!', PAL.magenta);
  }

  /* ------------------------------------------------------------------ rendering */
  function paint(nodes, fx, focusSel) {
    clear(page);
    append(page, nodes);
    page.classList.remove('fx-turn', 'fx-back', 'fx-glitch');
    if (fx && !reduced()) { void page.offsetWidth; page.classList.add(fx === 'glitch' ? 'fx-glitch' : fx === 'back' ? 'fx-back' : 'fx-turn'); }
    scroller.scrollTop = 0;
    var target = page.querySelector(focusSel || 'h1, h2');
    if (target && fx) { target.setAttribute('tabindex', '-1'); try { target.focus({ preventScroll: true }); } catch (e) { target.focus(); } }
  }
  function render(dir) {
    if (!session) { renderBroken(); return; }
    if (!state.started) { renderIntro(dir); return; }
    var item = sNext();
    if (item) renderItem(item, dir);
    else renderDone(dir);
    updateHud();
    save();
  }
  function renderBroken() {
    app.dataset.view = 'intro';
    paint([el('h1', { class: 'mis', text: 'This issue didn’t print' }), el('p', { text: 'The survey engine couldn’t load. Try reloading the page.' })], null);
    setPrimary('Reload', function () { location.reload(); }, true); setBack(null);
  }

  // ---- intro
  function renderIntro(dir) {
    app.dataset.view = 'intro';
    scene('setMode', 'intro'); scene('focus', 'overview'); scene('highlight', null);
    applyRoom({ timeOfDay: 21, mainLight: true });
    setCaption('', ''); $('ringBtn').hidden = true;
    var resumable = sLog().length > 0;
    var nameIn = el('input', { class: 'text-input', id: 'heroName', type: 'text', maxlength: '24', autocomplete: 'nickname', spellcheck: 'false', placeholder: 'e.g. Ananya, Rohan, Sam', 'aria-describedby': 'nameHint' });
    nameIn.value = state.name || '';
    nameIn.addEventListener('input', function () { state.name = nameIn.value.trim().slice(0, 24); updateHud(); save(); });
    var minutes = Math.max(1, Math.round(sRemaining() / 60)) || 6;
    function begin() {
      Sfx.unlock();
      state.name = nameIn.value.trim().slice(0, 24);
      state.started = true;
      sfx('thwip');
      glitchFx(300);
      render(1);
    }
    var startOver = el('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, el('span', { text: 'Start over' }));
    startOver.addEventListener('click', function () {
      if (!ui.replayArmed) { ui.replayArmed = true; startOver.classList.add('armed'); startOver.firstChild.textContent = 'Sure? Tap again to wipe'; later(function () { ui.replayArmed = false; startOver.classList.remove('armed'); startOver.firstChild.textContent = 'Start over'; }, 4000); return; }
      ui.replayArmed = false; session = newSession(); ui.lastChapter = -1; ui.seenBadges = null; checkBadges(true); saveNow(); render();
    });
    paint([
      el('p', { class: 'caption', text: 'Meanwhile, in a dorm room across the multiverse…' }),
      el('h1', { class: 'mis intro-title', text: T.welcomeTitle }),
      el('p', { class: 'intro-lead', text: T.welcomeBody }),
      el('div', { class: 'bubble' }, el('p', { text: (G && typeof G.INTRO === 'string' && G.INTRO) || T.intro })),
      el('div', { class: 'field' },
        el('label', { class: 'field-label', for: 'heroName', text: T.nameLabel }), nameIn,
        el('p', { class: 'field-hint', id: 'nameHint', text: T.nameHint })),
      resumable ? el('div', { class: 'resume' },
        el('p', null, el('b', { text: 'Pick up where you left off?' })),
        el('p', { text: sLog().length + ' answers saved on this device.' }), startOver) : null,
      el('p', { class: 'note', text: fmt(T.welcomeTime, { n: minutes }) }),
      el('ol', { class: 'howto' },
        how('1', 'Walk through one day', 'Morning to bedtime, one topic at a time: what you usually do, and what you could live with.'),
        how('2', 'Watch the room follow', 'The 3D room changes light and focus with the story. It never judges an answer.'),
        how('3', 'Get your house rules', 'An editable card, plus a code to match with roommates.')),
      el('p', { class: 'keys-hint', text: 'Keyboard: Enter or → to continue, ← to go back, Esc to cancel an edit.' })
    ], dir ? 'turn' : null);
    setPrimary(resumable ? 'Continue' : T.start, begin, true);
    setBack(null);
    updateHud();
  }
  function how(n, t, d) { return el('li', { class: 'how' }, el('span', { class: 'how-n', text: n }), el('b', { text: t }), el('span', { text: d })); }

  // ---- one survey screen
  function renderItem(item, dir) {
    app.dataset.view = 'item';
    ui.item = item; ui.pending = undefined; ui.busy = false;
    scene('setMode', 'explore');
    var editing = sEditing();
    var c = sChapter();
    var chapterChanged = !editing && c.index > ui.lastChapter && c.index < NCH;
    if (chapterChanged) {
      if (ui.lastChapter >= 0) checkBadges(false);
      ui.lastChapter = c.index;
      chapterCard(clamp(c.index, 0, NCH - 1));
      glitchFx(320); sfx('chapter');
      announce('Chapter ' + (c.index + 1) + ': ' + T.times[clamp(c.index, 0, NCH - 1)] + '. ' + T.chapterTitles[clamp(c.index, 0, NCH - 1)]);
    } else if (dir) sfx('page');
    var prev = prevOf(item);
    syncStage(item, prev.has ? prev.value : undefined, true);
    $('ringBtn').hidden = item.topic !== 'early_alarm';

    var kind = item.kind, input = item.meta && item.meta.input;
    var body;
    if (kind === 'tolerance' && input === 'two_handle_ruler') body = renderRuler(item, prev);
    else if (kind === 'bws') body = renderBWS(item, prev);
    else if (kind === 'firm_resolve') body = renderFirm(item, prev);
    else if (kind === 'interests' || input === 'multi') body = renderMulti(item, prev);
    else body = renderSingle(item, prev);
    paint([head(item, editing)].concat(body), chapterChanged ? 'glitch' : dir < 0 ? 'back' : dir ? 'turn' : null, '#q');

    // Back = take back the last answer; while editing from the card, Back returns to it.
    if (editing) { setBack('House rules', cancelEdit); backBtn.setAttribute('aria-label', T.backToSummary); }
    else setBack(T.back, undo);
  }
  function head(item, editing) {
    var kids = [];
    var row = el('div', { class: 'kicker-row' });
    if (item.topic) {
      row.appendChild(el('span', { class: 'topic-tag' }, icon(TOPIC_ICON[item.topic] || 'star'), topicLabel(item.topic)));
    }
    if (editing) row.appendChild(el('span', { class: 'edit-tag', text: T.editing }));
    if (row.firstChild) kids.push(row);
    if (item.scene) kids.push(el('p', { class: 'sr-only scene-sr', text: item.scene }));
    if (item.kind === 'confirm' && !/^just checking/i.test(item.prompt || '')) kids.push(el('p', { class: 'caption', text: T.confirmTitle }));
    if (item.kind === 'firm_resolve') kids.push(el('p', { class: 'caption', text: fmt(T.firmTitle, { n: budgetOf(item) }) }));
    kids.push(el('div', { class: 'bubble q-bubble' + (item.kind === 'confirm' ? ' q-gentle' : '') }, el('h2', { id: 'q', text: item.prompt || '' })));
    return el('div', { class: 'q-head' }, kids);
  }
  function topicLabel(key) {
    var t = G && Array.isArray(G.TOPICS) ? G.TOPICS.filter(function (x) { return (x.key || x[0]) === key; })[0] : null;
    if (t) return t.label || t[1];
    return String(key).replace(/_/g, ' ');
  }
  function budgetOf(item) { return (item.meta && (item.meta.budget || item.meta.firm_budget)) || item.budget || 3; }

  // live preview of the room while choosing (never a judgement)
  function preview(item, value) {
    ui.pending = value;
    syncStage(item, value, false);
  }
  function submit(item, value) {
    if (ui.busy) return;
    ui.busy = true;
    var before = { xp: xpNow() };
    try { session.answer(item.id, value); }
    catch (e) { ui.busy = false; warn(e); var m = page.querySelector('.inline-msg'); if (m) m.textContent = 'That didn’t go through. Please try again.'; return; }
    sfx('lock');
    var v = call('view', session, item, value);
    pop(['NOTED!', 'THWIP!', 'GOT IT!', 'CLICK!'][sLog().length % 4], v && v.zone, [PAL.yellow, PAL.cyan, PAL.magenta][sLog().length % 3]);
    var gain = xpNow() - before.xp;
    if (gain > 0) xpFloat('+' + gain + ' XP');
    if (sComplete() && !sEditing()) ui.editing = false;
    saveNow();
    checkBadges(false);
    render(1);
  }
  function xpFloat(text) {
    var bar = $('xpBar'), r = bar.getBoundingClientRect(), ar = app.getBoundingClientRect();
    var f = el('div', { class: 'toast', style: { position: 'absolute', left: Math.max(8, r.left - ar.left) + 'px', top: (r.bottom - ar.top + 6) + 'px', width: 'auto', padding: '4px 10px 2px', 'z-index': '50', 'pointer-events': 'none', '--tc': PAL.magenta, animation: reduced() ? 'rmFade 1.2s linear both' : 'toastIn 1.3s steps(1) both' } },
      el('strong', { text: text }));
    app.appendChild(f);
    later(function () { if (f.parentNode) f.parentNode.removeChild(f); }, 1350);
  }
  function undo() {
    if (!session) return;
    if (!sLog().length) { state.started = false; save(); glitchFx(200); render(-1); return; }
    try { session.undo(); } catch (e) { warn(e); return; }
    sfx('page');
    ui.lastChapter = Math.min(ui.lastChapter, sChapter().index);
    saveNow();
    render(-1);
  }
  function cancelEdit() {
    try { session.reopen(null); } catch (e) { warn(e); if (typeof session.cancelEdit === 'function') session.cancelEdit(); }
    ui.editing = false;
    sfx('whoosh');
    render(-1);
  }
  function reopen(id) {
    if (!id) return;
    try { session.reopen(id); ui.editing = true; }
    catch (e) { warn(e); toast('Can’t change that here', 'That line no longer applies.', '', 'x', PAL.red); return; }
    Sfx.unlock(); sfx('thwip'); glitchFx(200);
    render(1);
  }

  // single choice: equal-weight options; "Not sure" after a gap, never a default. Tap = answer (Trach).
  function renderSingle(item, prev) {
    var note = item.kind === 'flex' ? el('p', { class: 'note', text: T.promiseNote }) : null;
    var msg = el('p', { class: 'inline-msg', role: 'alert' });
    var list = el('div', { class: 'opts', role: 'group', 'aria-labelledby': 'q' });
    var buttons = [];
    var opts = item.options || [];
    opts.forEach(function (o) {
      if (o.value === null) list.appendChild(el('div', { class: 'opts-gap', 'aria-hidden': 'true' }));
      var was = prev.has && same(prev.value, o.value);
      var b = el('button', { type: 'button', class: 'opt' + (was ? ' was' : ''), 'aria-pressed': was ? 'true' : 'false' },
        el('span', { class: 'opt-label' }, o.label, o.firm ? el('span', { class: 'opt-note', text: T.firmLimitTag }) : null),
        el('span', { class: 'tick', 'aria-hidden': 'true' }, icon('check')));
      b.addEventListener('click', function () {
        if (ui.busy) return;
        buttons.forEach(function (x) { x.classList.remove('chosen', 'was'); x.setAttribute('aria-pressed', 'false'); });
        b.classList.add('chosen'); b.setAttribute('aria-pressed', 'true');
        preview(item, o.value);
        sfx('pop');
        setPrimary(T.next, function () { submit(item, o.value); }, true);
        later(function () { if (ui.item === item) submit(item, o.value); }, reduced() ? 120 : 420);
      });
      b.addEventListener('focus', function () { if (!ui.busy) preview(item, o.value); });
      buttons.push(b);
      list.appendChild(b);
    });
    setPrimary(T.next, prev.has ? function () { submit(item, prev.value); } : null, prev.has);
    return [note, list, msg];
  }

  // Two-handle traffic-light ruler. Rows are tap / drag targets; two visually hidden native
  // ranges carry the same state for keyboards and screen readers (as in Trach's app).
  function renderRuler(item, prev) {
    var lv = (item.options || []).filter(function (o) { return o.value !== null; }).map(function (o) { return o.label; });
    var notSure = (item.options || []).filter(function (o) { return o.value === null; })[0];
    var L = lv.length - 1;
    var fine = prev.has && Array.isArray(prev.value) ? prev.value[0] : null;
    var ok = prev.has && Array.isArray(prev.value) ? prev.value[1] : L;
    var active = 'fine';
    var msg = el('p', { class: 'inline-msg', role: 'alert' });
    var how = el('p', { class: 'note' });
    var live = el('p', { class: 'readback', 'aria-live': 'polite' });
    var firmNote = el('p', { class: 'note firm-note' });
    function chip(which) {
      return el('button', { type: 'button', class: 'handle', 'data-h': which, 'aria-hidden': 'true', tabindex: '-1', onclick: function () { active = which; draw(); sfx('tick'); } },
        el('span', { class: 'handle-name' }, el('i'), which === 'fine' ? T.handleFine : T.handleOk), el('span', { class: 'handle-val' }));
    }
    var chips = { fine: chip('fine'), ok: chip('ok') };
    function range(which, label) {
      var r = el('input', { type: 'range', min: '0', max: String(L), step: '1', class: 'sr-only', 'aria-label': label });
      r.addEventListener('focus', function () { active = which; draw(); });
      r.addEventListener('blur', function () { draw(); });
      r.addEventListener('input', function () { set(which, Number(r.value)); });
      return r;
    }
    var ranges = { fine: range('fine', T.rulerSliderFine), ok: range('ok', T.rulerSliderOk) };
    var rows = lv.map(function (label, i) {
      return el('div', { class: 'lvl', 'data-i': String(i) },
        el('span', { class: 'lvl-knob k-fine', text: 'F' }), el('span', { class: 'lvl-knob k-ok', text: 'OK' }),
        el('span', { class: 'lvl-label', text: label }), el('span', { class: 'lvl-band' }));
    });
    var ruler = el('div', { class: 'ruler', 'aria-hidden': 'true' }, rows);
    // tap or drag
    var dragging = false;
    function rowAt(y) {
      for (var i = 0; i < rows.length; i++) { var r = rows[i].getBoundingClientRect(); if (y < r.bottom) return i; }
      return rows.length - 1;
    }
    ruler.addEventListener('pointerdown', function (e) {
      dragging = true; try { ruler.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      set(active, rowAt(e.clientY)); sfx('tick');
    });
    ruler.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      var i = rowAt(e.clientY), cur = active === 'fine' ? fine : ok;
      if (i !== cur) { set(active, i); var now = Date.now(); if (now - ui.lastTick > 70) { ui.lastTick = now; sfx('tick'); } }
    });
    function endDrag() { dragging = false; }
    ruler.addEventListener('pointerup', endDrag); ruler.addEventListener('pointercancel', endDrag);

    function set(which, i) {
      msg.textContent = '';
      i = clamp(i, 0, L);
      if (which === 'fine') { fine = i; if (ok < fine) ok = fine; } else { ok = i; if (fine !== null && fine > ok) fine = ok; }
      draw(true);
      preview(item, [fine === null ? 0 : fine, ok]);
      setPrimary(T.next, next, true);
    }
    function sentence() {
      if (fine === null && ok === L) return T.rulerStart;
      if (fine === null) return fmt(T.rulerLimitNoFine, { ok: lv[ok] });
      if (ok === L) return fine === L ? T.rulerAllFine : fmt(T.rulerNoLimit, { fine: lv[fine] });
      return fmt(T.rulerLimit, { fine: lv[fine], ok: lv[ok] });
    }
    function draw(changed) {
      rows.forEach(function (r, i) {
        var band = i > ok ? 'no' : fine !== null && i <= fine ? 'fine' : fine !== null ? 'ok' : '';
        r.className = 'lvl' + (band ? ' b-' + band : '') + (fine === i ? ' at-fine' : '') + (ok === i && ok < L ? ' at-ok' : '') + ((active === 'fine' ? fine : ok) === i ? ' cur' : '');
        r.lastChild.textContent = band ? { fine: T.bandFine, ok: T.bandOk, no: T.bandNo }[band] : '';
      });
      chips.fine.lastChild.textContent = fine === null ? T.notSet : lv[fine];
      chips.ok.lastChild.textContent = ok === L ? T.noLimit : lv[ok];
      ['fine', 'ok'].forEach(function (w) {
        chips[w].classList.toggle('active', active === w);
        chips[w].classList.toggle('kb', document.activeElement === ranges[w]);
      });
      ranges.fine.value = String(fine === null ? 0 : fine);
      ranges.fine.setAttribute('aria-valuetext', fine === null ? T.notSet : lv[fine]);
      ranges.ok.value = String(ok);
      ranges.ok.setAttribute('aria-valuetext', ok === L ? T.noLimit : lv[ok]);
      how.textContent = fine === null && active === 'fine' ? T.rulerHow : active === 'ok' ? T.rulerHowOkActive : ok === L ? T.rulerHowOk : '';
      live.textContent = sentence();
      firmNote.textContent = ok < L ? fmt(T.rulerFirm, { n: (item.meta && item.meta.firm_budget) || 3 }) : '';
      if (changed && !reduced()) { live.classList.remove('pulse'); void live.offsetWidth; live.classList.add('pulse'); }
      if (fine !== null && active === 'fine' && changed) { /* after "fine", suggest the second handle without forcing it */ }
    }
    function next() {
      if (fine === null) { msg.textContent = T.rulerNeedFine; sfx('tick'); return; }
      submit(item, [fine, ok]);
    }
    draw();
    setPrimary(T.next, next, true);
    var ns = null;
    if (notSure) {
      var was = prev.has && prev.value === null;
      ns = el('button', { type: 'button', class: 'opt' + (was ? ' was' : ''), 'aria-pressed': was ? 'true' : 'false', onclick: function () {
        ns.classList.add('chosen'); ns.setAttribute('aria-pressed', 'true'); preview(item, null); sfx('pop');
        later(function () { if (ui.item === item) submit(item, null); }, reduced() ? 120 : 380);
      } }, el('span', { class: 'opt-label', text: notSure.label }), el('span', { class: 'tick', 'aria-hidden': 'true' }, icon('check')));
    }
    return [how, el('div', { class: 'handles' }, chips.fine, chips.ok), el('div', { class: 'ruler-ranges' }, ranges.fine, ranges.ok), ruler, live, firmNote,
      ns ? el('div', { class: 'opts' }, el('div', { class: 'opts-gap', 'aria-hidden': 'true' }), ns) : null, msg];
  }

  // Best-worst: one "most" and one "least", on two different cards.
  function renderBWS(item, prev) {
    var most = prev.has && Array.isArray(prev.value) ? prev.value[0] : null;
    var least = prev.has && Array.isArray(prev.value) ? prev.value[1] : null;
    var msg = el('p', { class: 'inline-msg', role: 'alert' });
    var radios = [];
    var name = 'bws_' + String(item.id).replace(/[^a-z0-9]/gi, '_');
    var cards = (item.options || []).map(function (o) {
      function pick(kind) {
        var r = el('input', { type: 'radio', name: name + '_' + kind, value: String(o.value), 'aria-label': fmt(kind === 'most' ? T.mostAria : T.leastAria, { x: o.label }) });
        r.addEventListener('change', function () {
          if (kind === 'most') { most = o.value; if (least === most) least = null; } else { least = o.value; if (most === least) most = null; }
          msg.textContent = ''; sfx('pop'); sync();
        });
        radios.push([kind, o.value, r]);
        return el('label', { class: 'pick' }, r, el('span', { class: 'pick-face' }, el('span', { class: 'tick', 'aria-hidden': 'true' }, icon('check')), kind === 'most' ? T.most : T.least));
      }
      return el('div', { class: 'card-row' }, pick('most'), el('span', { class: 'card-label', text: o.label }), pick('least'));
    });
    function sync() {
      radios.forEach(function (x) { x[2].checked = (x[0] === 'most' ? most : least) === x[1]; x[2].parentNode.classList.toggle('on', x[2].checked); });
      setPrimary(T.next, function () {
        if (most == null || least == null) { msg.textContent = T.bwsNeed; return; }
        submit(item, [most, least]);
      }, true);
    }
    sync();
    return [el('p', { class: 'note', text: T.bwsHow }), el('div', { class: 'cards' }, cards), msg];
  }

  function checkList(item, max, prevList, chipStyle) {
    var chosen = {};
    (Array.isArray(prevList) ? prevList : []).forEach(function (v) { chosen[v] = 1; });
    var count = el('p', { class: 'note', 'aria-live': 'polite' });
    var msg = el('p', { class: 'inline-msg', role: 'alert' });
    function size() { return Object.keys(chosen).length; }
    var boxes = (item.options || []).map(function (o) {
      var cb = el('input', { type: 'checkbox', value: String(o.value) });
      cb.checked = !!chosen[o.value];
      var lab = el('label', { class: chipStyle ? 'chip' : 'opt opt-check' }, cb,
        el('span', { class: 'box', 'aria-hidden': 'true' }, icon('check')), el('span', { class: 'opt-label', text: o.label }));
      cb.addEventListener('change', function () {
        msg.textContent = '';
        if (cb.checked && max && size() >= max) { cb.checked = false; msg.textContent = fmt(T.firmMax, { n: max }); sfx('tick'); return; }
        if (cb.checked) chosen[o.value] = 1; else delete chosen[o.value];
        sfx('pop'); sync();
      });
      return lab;
    });
    function sync() {
      boxes.forEach(function (b) { b.classList.toggle('on', b.querySelector('input').checked); });
      if (max) count.textContent = fmt(T.firmCount, { k: size(), n: max });
    }
    sync();
    return { chosen: chosen, count: count, msg: msg, boxes: boxes };
  }
  function renderFirm(item, prev) {
    var n = budgetOf(item);
    var c = checkList(item, n, prev.has ? prev.value : null, false);
    setPrimary(T.next, function () { submit(item, (item.options || []).map(function (o) { return o.value; }).filter(function (v) { return c.chosen[v]; })); }, true);
    return [el('p', { class: 'note', text: T.firmWhy }), el('div', { class: 'opts', role: 'group', 'aria-labelledby': 'q' }, c.boxes), c.count, c.msg, el('p', { class: 'note', text: T.firmStaff })];
  }
  function renderMulti(item, prev) {
    var c = checkList(item, 0, prev.has ? prev.value : null, true);
    setPrimary(T.next, function () { submit(item, (item.options || []).map(function (o) { return o.value; }).filter(function (v) { return c.chosen[v]; })); }, true);
    return [el('div', { class: 'chips', role: 'group', 'aria-labelledby': 'q' }, c.boxes), c.msg];
  }

  /* ------------------------------------------------------------------ completion: house rules + extras */
  function summaryFields() {
    var s = safe(function () { return session.summary(); }, []);
    if (s && Array.isArray(s.fields)) s = s.fields;
    return Array.isArray(s) ? s : [];
  }
  function renderDone(dir) {
    app.dataset.view = 'done';
    ui.item = null; ui.editing = false;
    var firstReveal = ui.lastChapter < NCH;
    if (firstReveal) {
      ui.lastChapter = NCH;
      checkBadges(false);
      sfx('slam'); glitchFx(320);
      later(function () { pop('ROOM KEY!', 'overview', PAL.yellow); }, 300);
      announce('All done. ' + T.revealTitle);
    } else if (dir) sfx('page');
    scene('setMode', 'explore');
    syncStage(null, undefined, true);
    setCaption('Bedtime. Your room is ready.', (call('view', session, null) || {}).clock || '');
    $('ringBtn').hidden = true;

    var fields = summaryFields();
    var groups = [], about = [], most = null;
    fields.forEach(function (f) {
      if (f.topic) {
        var g = groups.filter(function (x) { return x.topic === f.topic; })[0];
        if (!g) { g = { topic: f.topic, label: f.label, main: null, details: [] }; groups.push(g); }
        if (f.role === 'self') g.main = f; else g.details.push(f);
      } else if (f.role === 'importance') most = f;
      else about.push(f);
    });
    function line(f, text, cls) {
      var id = f.item_id || f.field_id || null;
      var editable = f.editable !== undefined ? !!f.editable && !!id : !!id;
      if (!editable) return el('li', null, el('div', { class: 'rule-line fixed' }, el('span', { text: text }), el('span', { class: 'fixed-note', text: T.notEditable })));
      return el('li', null, el('button', { type: 'button', class: 'rule-line' + (cls ? ' ' + cls : ''), onclick: function () { reopen(id); } },
        el('span', { class: 'rule-text' }, el('span', { class: 'sr-only', text: T.change + ': ' }), text),
        el('span', { class: 'rule-edit', 'aria-hidden': 'true' }, icon('edit'))));
    }
    function topicBlock(g) {
      var firm = g.details.some(function (d) { return d.role === 'firm'; });
      return el('div', { class: 'rule' },
        el('h3', { class: 'rule-head' }, icon(TOPIC_ICON[g.topic] || 'star'), g.label, firm ? el('span', { class: 'firm-tag', text: T.firmTag }) : null),
        el('ul', null, g.main ? line(g.main, g.main.text) : null),
        g.details.length ? el('details', { class: 'rule-more' }, el('summary', { text: T.details }),
          el('ul', null, g.details.map(function (d) { return line(d, d.text, 'sub' + (d.role === 'firm' ? ' firm' : '')); }))) : null);
    }
    var today = safe(function () { return new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); }, '');
    var who = (state.name || '').trim();
    var card = el('section', { class: 'rules-card' + (firstReveal && !reduced() ? ' reveal' : ''), 'aria-labelledby': 'cardTitle' },
      el('div', { class: 'card-top' },
        el('span', { class: 'room-key', 'aria-hidden': 'true' }, icon('key')),
        el('div', null, el('h2', { id: 'cardTitle', class: 'card-title', text: T.cardTitle }), el('p', { class: 'card-sub', text: (who ? who + '. ' : '') + today }))),
      groups.map(topicBlock),
      most ? el('div', { class: 'rule' }, el('ul', null, line(most, most.label + ': ' + most.text))) : null,
      about.length ? el('div', { class: 'rule' }, el('h3', { class: 'rule-head', text: T.aboutYou }), el('ul', null, about.map(function (f) { return line(f, f.label + ': ' + f.text); }))) : null);

    var me = myProfile();
    var code = safe(function () { return G.encode(me); }, '') || '';
    var codeBox = el('input', { class: 'code-box', id: 'codeBox', readOnly: true, value: code, 'aria-label': 'Your share code', spellcheck: 'false' });
    codeBox.addEventListener('focus', function () { try { codeBox.select(); } catch (e) { } });
    var copyMsg = el('p', { class: 'copy-msg', role: 'status', 'aria-live': 'polite' });
    function copyCode() { copyText(code, codeBox, copyMsg, 'Copied! Send it to the people you’d like to room with.'); }

    var codesIn = el('textarea', { class: 'text-input', id: 'codesIn', rows: '3', spellcheck: 'false', placeholder: 'RV3-…  (one code per line)', 'aria-describedby': 'codesHelp' });
    codesIn.value = state.codes || '';
    codesIn.addEventListener('input', function () { state.codes = codesIn.value.slice(0, 4000); save(); });
    var sizeSet = el('fieldset', { class: 'size-pick' }, el('legend', { text: 'With 3 or more codes, suggest rooms of:' }),
      [2, 3].map(function (n) {
        var r = el('input', { type: 'radio', name: 'roomSize', value: String(n), checked: state.size === n });
        r.addEventListener('change', function () { state.size = n; save(); });
        return el('label', { class: 'chip' + (state.size === n ? ' on' : '') }, r, el('span', { text: n + ' people' }));
      }));
    sizeSet.addEventListener('change', function () { Array.prototype.forEach.call(sizeSet.querySelectorAll('.chip'), function (c) { c.classList.toggle('on', c.querySelector('input').checked); }); });
    var matchErr = el('p', { class: 'inline-msg', role: 'alert' });
    var report = el('section', { class: 'report', id: 'report', 'aria-live': 'polite', hidden: true });
    var matchBtn = el('button', { class: 'btn btn-go', type: 'button', onclick: function () { doMatch(codesIn.value, matchErr, report); } }, el('span', { text: 'Match!' }));

    var startOver = el('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, el('span', { text: 'Start over' }));
    startOver.addEventListener('click', function () {
      if (!ui.replayArmed) { ui.replayArmed = true; startOver.classList.add('armed'); startOver.firstChild.textContent = 'Sure? Tap again to wipe'; later(function () { ui.replayArmed = false; startOver.classList.remove('armed'); startOver.firstChild.textContent = 'Start over'; }, 4000); return; }
      ui.replayArmed = false;
      session = newSession(); state.started = false; state.codes = ''; ui.lastChapter = -1; ui.seenBadges = null; checkBadges(true);
      saveNow(); glitchFx(300); render(-1);
    });

    paint([
      el('p', { class: 'caption', text: 'And so, the day is done…' }),
      el('h1', { class: 'mis', text: T.revealTitle }),
      el('p', { class: 'intro-lead', text: T.revealIntro }),
      card,
      el('p', { class: 'note card-foot', text: T.revealFoot }),
      el('section', { class: 'side-panel', 'aria-labelledby': 'shareT' },
        el('h3', { id: 'shareT', text: 'Your share code' }),
        el('p', { class: 'note', text: 'Send it to the people you’d like to room with. They paste it into their own Room-Verse.' }),
        el('div', { class: 'code-row' }, codeBox, el('button', { class: 'btn btn-cyan', type: 'button', onclick: copyCode }, el('span', { text: 'Copy' }))), copyMsg),
      el('section', { class: 'side-panel', 'aria-labelledby': 'matchT', style: { 'box-shadow': '6px 6px 0 ' + PAL.yellow } },
        el('h3', { id: 'matchT', text: 'Match with roommates' }),
        el('p', { class: 'note', id: 'codesHelp', text: 'Paste 1 or 2 codes to check a room with you in it. Paste 3 or more to get suggested rooms for everyone.' }),
        codesIn, sizeSet, matchErr, el('div', { class: 'row-actions' }, matchBtn)),
      report,
      el('h2', { class: 'mis sec-title', text: 'Just for fun' }),
      personaCard(me),
      el('div', { class: 'row-actions' }, startOver)
    ], dir ? (firstReveal ? 'glitch' : 'turn') : null);
    setPrimary('Copy my code', copyCode, !!code);
    setBack(null);
    if (state.codes && /RV\d?-/.test(state.codes) && ui.autoMatch) { ui.autoMatch = false; doMatch(state.codes, matchErr, report, true); }
  }
  function myProfile() {
    var p = call('profileOf', session, (state.name || '').trim());
    if (!p) p = { name: (state.name || '').trim(), log: sLog() };
    return p;
  }
  function copyText(text, box, msgEl, okMsg) {
    function ok() { msgEl.textContent = okMsg; sfx('thwip'); pop('COPIED!', 'overview', PAL.cyan); }
    function fallback() {
      try { box.focus(); box.select(); box.setSelectionRange(0, String(text).length); } catch (e) { }
      var did = false;
      try { did = document.execCommand && document.execCommand('copy'); } catch (e) { did = false; }
      if (did) ok(); else msgEl.textContent = 'Copy was blocked here, so the code is selected. Press Ctrl+C (or long-press → Copy).';
    }
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') navigator.clipboard.writeText(String(text)).then(ok, fallback);
      else fallback();
    } catch (e) { fallback(); }
  }

  function personaCard(me) {
    var per = call('persona', session) || call('persona', me) || { name: 'Room-Verse Regular', blurb: 'One normal week, described honestly.' };
    var xp = xpNow(), r = rankNow(xp), badges = badgesNow();
    var inner = el('div', { class: 'tcard-in' },
      el('div', { class: 'tcard-top' }, el('span', { text: 'Room-Verse · fan card' }), el('b', { text: 'No.' + (sLog().length || 0) })),
      el('h3', { class: 'tcard-name', text: (state.name || '').trim() || 'Anonymous Spider' }),
      el('div', { class: 'tcard-art', 'aria-hidden': 'true' },
        el('span', { class: 'art-ico' }, icon('web')),
        el('span', { class: 'art-rank', text: r.name }), el('span', { class: 'art-xp', text: xp.toLocaleString('en-US') + ' XP' })),
      el('p', { class: 'tcard-persona', text: String(per.name || '') }),
      per.blurb ? el('p', { class: 'tcard-blurb', text: String(per.blurb) }) : null,
      el('h4', { text: 'Progress badges · ' + badges.length }),
      badges.length ? el('ul', { class: 'badges' }, badges.map(function (b) { return el('li', { class: 'badge', title: b.desc || '' }, icon(b.icon || 'star'), el('span', { text: b.name })); }))
        : el('p', { class: 'tcard-fine', text: 'Badges come from finishing chapters.' }),
      el('p', { class: 'tcard-fine', text: 'Only you see this card. XP and badges count progress, never answers, and play no part in matching.' }));
    return el('article', { class: 'tcard', 'aria-label': 'Your fan card' }, inner);
  }

  /* ------------------------------------------------------------------ matching */
  function nameOf(p, i) { var n = p && typeof p.name === 'string' && p.name.trim(); return n ? n.slice(0, 24) : (i === 0 ? 'You' : 'Roommate ' + (i + 1)); }
  function doMatch(raw, errEl, report, quiet) {
    errEl.textContent = '';
    var codes = String(raw || '').split(/[\s,;]+/).filter(function (x) { return x.length > 4; });
    if (!codes.length) { errEl.textContent = 'Paste at least one roommate’s code first.'; if (!quiet) sfx('tick'); return; }
    var me = myProfile(), mine = safe(function () { return G.encode(me); }, '');
    var profiles = [me], bad = 0, seen = {};
    codes.forEach(function (c) {
      if (c === mine || seen[c]) return;
      seen[c] = 1;
      var p = safe(function () { return G.decode(c); }, null);
      if (p && typeof p === 'object') profiles.push(p); else bad++;
    });
    if (profiles.length < 2) { errEl.textContent = bad ? 'That code isn’t from this universe. Check you copied the whole thing.' : 'That’s your own code. Paste a roommate’s code.'; if (!quiet) sfx('tick'); return; }
    if (bad) errEl.textContent = bad + ' code' + (bad > 1 ? 's weren’t' : ' wasn’t') + ' recognised and ' + (bad > 1 ? 'were' : 'was') + ' skipped.';
    state.codes = raw; save();
    clear(report); report.hidden = false;
    var names = profiles.map(nameOf);
    if (profiles.length <= 3) renderFit(report, profiles, names);
    else renderRooms(report, profiles, names);
    if (!quiet) {
      sfx('slam'); glitchFx(220);
      later(function () { try { report.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' }); } catch (e) { report.scrollIntoView(); } }, 60);
    }
  }
  function listOrNote(items, emptyText) {
    items = Array.isArray(items) ? items : [];
    if (!items.length) return el('p', { class: 'fine', text: emptyText });
    return el('ul', { class: 'plain' }, items.map(function (x) { return el('li', { text: String(x) }); }));
  }
  function fitStatus(fit) {
    var status = String((fit && fit.status) || '');
    var feasible = fit && typeof fit.feasible === 'boolean' ? fit.feasible : /^feasible/i.test(status);
    var review = /review/i.test(status) || !!(fit && fit.review);
    return { feasible: feasible && !review, review: review, text: review ? 'Needs a check' : feasible ? 'This room can work' : 'No house rule fits yet', color: review ? PAL.magenta : feasible ? PAL.blue : PAL.red };
  }
  function renderFit(report, profiles, names) {
    var fit = call('fitCard', profiles) || {};
    var draft = call('agreementDraft', profiles) || [];
    var st = fitStatus(fit);
    var why = st.feasible ? [] : (call('explainInfeasible', profiles) || []);
    var who = el('p', { class: 'report-who' });
    names.forEach(function (n, i) { if (i) who.appendChild(el('span', { text: '+' })); who.appendChild(document.createTextNode(n)); });
    var styles = fit.how_they_raise_issues && typeof fit.how_they_raise_issues === 'object' ? Object.keys(fit.how_they_raise_issues).map(function (k) { return k + ' ' + fit.how_they_raise_issues[k]; }) : [];
    append(report, [
      el('p', { class: 'caption', text: 'Room check' }),
      who,
      el('div', null, el('h3', { class: 'status-slam', style: { '--sc': st.color }, text: st.text })),
      !st.feasible && why.length ? [el('h4', { text: 'Why it doesn’t fit yet' }), listOrNote(why, '')] : null,
      el('h4', { text: 'Already in sync' }), listOrNote(fit.aligned, 'Nothing lines up exactly yet – that’s what the agreement is for.'),
      el('h4', { text: 'Who adjusts' }), listOrNote([].concat(fit.commitments || [], fit.adaptations || []), 'Nobody has to change anything.'),
      fit.talk_about_first && fit.talk_about_first.length ? [el('h4', { text: 'Talk about first' }), listOrNote(fit.talk_about_first, '')] : null,
      styles.length ? [el('h4', { text: 'How you each raise things' }), listOrNote(styles, '')] : null,
      draft.length ? [el('h4', { text: 'Your draft agreement' }), el('ol', { class: 'pact' }, draft.map(function (t) { return el('li', { text: String(t) }); })),
        el('p', { class: 'pact-sign', 'aria-hidden': 'true' }, names.map(function (n) { return el('span', { text: 'x ' + n }); }))] : null,
      el('p', { class: 'fine', text: String(fit.note || 'Rule-based comparison of stated answers; not a prediction of conduct.') })
    ]);
    announce(st.text + '.');
  }
  function renderRooms(report, profiles, names) {
    var size = state.size === 3 ? 3 : 2;
    var res = call('bestRooms', profiles, size);
    var rooms = Array.isArray(res) ? res : res && Array.isArray(res.rooms) ? res.rooms : [];
    var unplaced = res && Array.isArray(res.unplaced) ? res.unplaced : [];
    function memberNames(r) {
      var m = r.members || r.names || r.students || r.group || [];
      return m.map(function (x) { return typeof x === 'number' ? names[x] || ('Student ' + (x + 1)) : typeof x === 'object' && x ? nameOf(x, 1) : String(x); });
    }
    append(report, [
      el('p', { class: 'caption', text: 'Suggested rooms · ' + profiles.length + ' people' }),
      el('div', null, el('h3', { class: 'status-slam', style: { '--sc': PAL.blue }, text: rooms.length + ' room' + (rooms.length === 1 ? '' : 's') + ' of ' + size })),
      rooms.length ? el('div', { class: 'rooms' }, rooms.map(function (r, i) {
        var st = r.review ? fitStatus({ status: 'review', feasible: true }) : fitStatus(r.fitCard || { feasible: true });
        var agree = r.agreement || r.draft || r.agreementDraft || [];
        return el('section', { class: 'room-card' },
          el('h5', null, 'Room ' + (i + 1), st ? el('small', { text: st.text }) : null),
          el('p', { class: 'members', text: memberNames(r).join(' + ') }),
          agree.length ? el('ol', { class: 'pact' }, agree.slice(0, 6).map(function (t) { return el('li', { text: String(t) }); })) : null);
      })) : el('p', { class: 'fine', text: 'No rooms could be formed from these codes.' }),
      unplaced.length ? [el('h4', { text: 'Not placed yet' }), listOrNote(unplaced.map(function (x) { return typeof x === 'number' ? names[x] : typeof x === 'object' ? nameOf(x, 1) : String(x); }), '')] : null,
      el('p', { class: 'fine', text: 'Suggestions from stated answers only. The hostel office makes the final placement.' })
    ]);
    announce(rooms.length + ' suggested rooms.');
  }

  /* ------------------------------------------------------------------ 3D picks */
  function onPick(zone) {
    if (!state.started) return;
    if (sComplete() && !sEditing()) {
      var topic = (G && G.ZONE_TOPIC && G.ZONE_TOPIC[zone]) || ZONE_TOPIC[zone];
      if (topic) { reopen('beh:' + topic); return; }
    }
    pop('!', zone, PAL.yellow);
  }

  /* ------------------------------------------------------------------ wiring */
  function wire() {
    function unlock() { Sfx.unlock(); }
    document.addEventListener('pointerdown', unlock, true);
    document.addEventListener('keydown', unlock, true);
    primaryBtn.addEventListener('click', primary);
    backBtn.addEventListener('click', function () { if (ui.back) ui.back(); });
    $('muteBtn').addEventListener('click', function () { state.muted = !state.muted; updateHud(); save(); if (!state.muted) sfx('pop'); });
    $('ringBtn').addEventListener('click', testAlarm);
    Array.prototype.forEach.call($('views').children, function (b) {
      b.addEventListener('click', function () { setView(b.getAttribute('data-zone')); sfx('whoosh'); });
    });
    document.addEventListener('keydown', function (e) {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
      var t = e.target || {}, tag = (t.tagName || '').toLowerCase(), type = (t.type || '').toLowerCase();
      if (e.key === 'Escape') {
        if (sEditing()) { e.preventDefault(); cancelEdit(); return; }
        var open = page.querySelector('details[open]'); if (open) { open.open = false; return; }
        return;
      }
      var inPanel = $('panel').contains(t) || t === document.body || t === document.documentElement;
      if (!inPanel) return;
      if (e.key === 'Enter') {
        if (tag === 'textarea' || tag === 'button' || tag === 'a' || tag === 'summary' || type === 'checkbox' || type === 'radio') return;
        if (tag === 'input' && t.id !== 'heroName' && type !== 'range') return;
        e.preventDefault(); primary();
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        e.preventDefault();
        if (e.key === 'ArrowRight') primary(); else if (ui.back) ui.back();
      }
    });
  }

  /* ------------------------------------------------------------------ scene init (guarded) */
  function webglAvailable() {
    try {
      var c = document.createElement('canvas');
      var gl = window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl'));
      if (!gl) return false;
      var lose = gl.getExtension && gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
      return true;
    } catch (e) { return false; }
  }
  function initScene() {
    var canvas = $('room');
    if (typeof window.THREE === 'undefined' || !SV.scene || typeof SV.scene.init !== 'function' || !webglAvailable()) { fallbackStage(); return; }
    try {
      var ok = SV.scene.init(canvas, { onPick: function (z) { try { onPick(z); } catch (e) { warn(e); } } });
      sceneOK = ok !== false;
    } catch (e) { warn(e); sceneOK = false; }
    if (!sceneOK) fallbackStage();
  }
  function fallbackStage() { app.classList.add('no-webgl'); $('ovOffline').hidden = false; }

  /* ------------------------------------------------------------------ boot */
  var started = false;
  function start(hotData) {
    if (started) return; started = true;
    syncPalette();
    wire();
    if (!G || typeof G.Session !== 'function') { initScene(); app.dataset.view = 'intro'; renderBroken(); return; }
    var hot = sanitize(hotData), saved = hot || load();
    if (saved) { state.name = saved.name; state.started = saved.started; state.muted = saved.muted; state.codes = saved.codes; state.size = saved.size; }
    session = newSession(saved ? saved.log : null);
    if (!hot) state.started = false;           // a normal visit opens on the intro (with "Continue")
    else if (sComplete()) ui.lastChapter = NCH;
    ui.autoMatch = !!hot;
    checkBadges(true);
    var rerr = safe(function () { return session && session.replayError; }, null);
    if (rerr) later(function () { toast('Heads up', 'Some saved answers couldn\u2019t be restored', 'You can answer those screens again.', 'clock', PAL.magenta); }, 900);
    if (hot) ui.lastChapter = sComplete() ? NCH : sChapter().index;
    initScene();
    var h = window.claude && window.claude.hot;
    if (h && typeof h.snapshot === 'function') { try { h.snapshot(persistObj); } catch (e) { warn(e); } }
    render();
  }

  SV.ui = {
    get session() { return session; },
    get state() { return state; },
    render: render,
    ring: testAlarm
  };

  var hot = window.claude && window.claude.hot;
  if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});
})();
