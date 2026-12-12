/* SV.scene v2 (alias window.Room) — "Into the Room-Verse" shared double dorm.
   three.js r128 (global THREE), classic script, no addons.
   Spider-Verse comic print: stepped toon shading, constant-width ink hulls, own post pass
   (depth ink edges, Ben-Day halftone, hatching, CMY misregistration, grain, vignette, glitch),
   object motion "on twos" (12 fps), 3D onomatopoeia pops.
   Room API, zones, framings and state domains follow Dorm Dimension (see CONTRACT2.md).
   Mobile: geometry merged per builder (one vertex-coloured toon mesh + one ink hull), DPR caps,
   adaptive quality governor, offscreen/hidden pause, context loss handling. */
(function () {
  'use strict';
  if (typeof window === 'undefined') return;
  var SV = (window.SV = window.SV || {});

  // ------------------------------------------------------------------ constants
  var ZONES = ['overview', 'fan', 'ac', 'window', 'charger', 'alarm', 'deskA', 'deskB', 'bedA', 'bedB',
    'speaker', 'door', 'fridge', 'floor', 'lamp', 'divider'];
  var DEFAULTS = {
    fanSpeed: 2, acTemp: 24, windowOpen: false, timeOfDay: 21, mainLight: true, lamp: 0.6,
    lightTone: 'warm', charger: 'shared', devices: 2, alarmTime: '07:00', snooze: 1,
    alarmMode: 'sound', music: 3, headphones: true, guests: 1, tidiness: 6, shareFood: true,
    divider: false, doorSign: 'none', plants: 1, studyMode: false
  };
  var ENUMS = {
    lightTone: ['warm', 'cool', 'rgb'], charger: ['mine', 'shared', 'ask'],
    alarmMode: ['sound', 'vibrate', 'light'], doorSign: ['none', 'dnd', 'sleeping', 'welcome']
  };
  var NUMS = {
    fanSpeed: [0, 5, 1], acTemp: [16, 30, 0.5], timeOfDay: [0, 24, 0], lamp: [0, 1, 0], devices: [0, 6, 1],
    snooze: [0, 5, 1], music: [0, 10, 0], guests: [0, 4, 1], tidiness: [0, 10, 0], plants: [0, 3, 1]
  };
  var BOOLS = { windowOpen: 1, mainLight: 1, headphones: 1, shareFood: 1, divider: 1, studyMode: 1 };

  var P = SV.PALETTE || {
    ink: '#0e0a1f', ink2: '#1c1438', ink3: '#2a2052', paper: '#fff8ec', white: '#ffffff',
    magenta: '#ff2bd6', cyan: '#00e5ff', yellow: '#ffe11a', red: '#ff1f3d', blue: '#2f5bff'
  };
  var INK = P.ink, MAG = P.magenta, CYAN = P.cyan, YEL = P.yellow, PAPER = P.paper, RED = P.red, BLUE = P.blue;

  // camera framings (Dorm Dimension): target, azimuth deg (0 front, + camera right), elevation deg, distance
  var FRAMES = {
    overview: { t: [0, 1.0, 0.15], az: -6, el: 30, d: 10.2 },
    fan: { t: [0, 2.45, 0.3], az: 0, el: 20, d: 4.2 },
    ac: { t: [0, 2.55, -2.3], az: 0, el: 16, d: 3.6 },
    window: { t: [0, 1.6, -2.4], az: 10, el: 16, d: 4.4 },
    charger: { t: [0, 0.72, -2.2], az: 0, el: 38, d: 2.6 },
    alarm: { t: [-2.62, 0.6, 1.3], az: 30, el: 32, d: 2.3 },
    deskA: { t: [-2.3, 1.0, -2.1], az: 16, el: 28, d: 3.6 },
    deskB: { t: [2.3, 1.0, -2.1], az: -16, el: 28, d: 3.6 },
    bedA: { t: [-2.45, 0.55, 0.05], az: 32, el: 36, d: 4.6 },
    bedB: { t: [2.45, 0.55, -0.1], az: -32, el: 36, d: 4.6 },
    speaker: { t: [-2.0, 0.95, -2.2], az: 10, el: 22, d: 2.2 },
    door: { t: [2.95, 1.1, 1.95], az: -45, el: 18, d: 4.0 },
    fridge: { t: [2.65, 0.5, 1.25], az: -42, el: 26, d: 3.0 },
    floor: { t: [0, 0.15, 0.6], az: 0, el: 55, d: 6.2 },
    lamp: { t: [-2.62, 1.0, -2.2], az: 12, el: 26, d: 2.3 },
    divider: { t: [0, 1.3, 0.0], az: 0, el: 26, d: 8.4 }
  };
  var ANCHOR = {
    overview: [0, 2.2, 0.5], fan: [0, 2.3, 0.3], ac: [0.1, 2.95, -2.2], window: [0, 1.9, -2.2],
    charger: [0, 1.0, -2.1], alarm: [-2.6, 0.98, 1.3], deskA: [-2.35, 1.25, -2.0], deskB: [2.35, 1.25, -2.0],
    bedA: [-2.5, 1.05, 0], bedB: [2.5, 1.05, -0.1], speaker: [-1.98, 1.32, -2.2], door: [2.8, 1.75, 1.95],
    fridge: [2.6, 1.2, 1.24], floor: [0, 0.7, 0.6], lamp: [-2.6, 1.45, -2.15], divider: [0, 2.0, 0.4]
  };
  var ZCOL = { fan: CYAN, ac: CYAN, window: CYAN, charger: MAG, alarm: YEL, deskA: YEL, deskB: YEL, bedA: BLUE,
    bedB: BLUE, speaker: MAG, door: MAG, fridge: RED, floor: RED, lamp: YEL, divider: MAG };

  function mixHex(a, b, t) { var c = new THREE.Color(a); c.lerp(new THREE.Color(b), t); return '#' + c.getHexString(); }
  // default Room-Verse palette (deep ink / indigo night room); setPalette() may repaint these keys
  var PAL_DEF = {
    wall: P.ink3, wall2: '#23296a', floor: P.ink2, trim: INK,
    bedA: MAG, bedB: CYAN, rug: RED, accent: YEL
  };
  var D2R = Math.PI / 180;

  // ------------------------------------------------------------------ module state
  var state = {}, pal = {};
  copyInto(state, DEFAULTS); copyInto(pal, PAL_DEF);
  var ready = false, lost = false, offscreen = false;
  var renderer = null, scene = null, camera = null, world = null, fx = null, rt = null;
  var postScene = null, postCam = null, postMat = null, canvasEl = null, raycaster = null, ndc = null;
  var gradTex = null, viewMat = null, VC = {}, FIXED = {};
  var outlineMats = {}, geoCache = {}, texList = [], vcGeos = [], refs = {};
  var infoMats = [];
  var pickCbs = [], hoverCb = null;
  var reduced = false, isTouch = false, hasDepth = false;
  var time = 0, lastT = 0, stepIdx = -1, rafId = 0;
  var lights = {};
  var pops = [], timers = [], lastAutoPop = -10, bursts = [];
  var ringState = null, ringGlow = 0, glitchState = null, shakeState = null;
  var highlightZone = null, hoverZone = null, focusZone = 'overview', FAN_C = null;
  var paletteDirty = false;
  var fanSt = { omega: 0, angle: 0 }, sashY = 0, todCur = 21;
  var cam = null, cur = null, tween = null, mode = 'explore', modeW = { intro: 0, result: 0 };
  var pointers = {}, pCount = 0, multi = false, pinchD = 0, lastInteract = 0, swayAmt = 0, lastHover = 0;
  var cssW = 1, cssH = 1, dprBase = 1;
  var gov = { level: 0, lock: null, ema: 16, slowT: 0, fastT: 0, scale: 1 };
  var stats = { calls: 0, triangles: 0 };
  var errCount = 0;
  var TMP = null, C = {};
  var api = {
    init: init, set: set, setMany: setMany, get: get, setPalette: setPalette, focus: focus,
    highlight: highlight, onPick: onPick, pop: pop, ring: ring, glitch: glitch,
    burst: burst, setMode: setMode, screenPos: screenPos, zones: ZONES.slice(),
    stats: function () { return { calls: stats.calls, triangles: stats.triangles, quality: gov.level, scale: gov.scale, frameMs: Math.round(gov.ema * 10) / 10 }; },
    setMarkers: function () { }   // v1 compatibility no-op
  };
  SV.scene = api;
  window.Room = api;

  // ------------------------------------------------------------------ utils
  function copyInto(dst, src) { for (var k in src) if (Object.prototype.hasOwnProperty.call(src, k)) dst[k] = src[k]; return dst; }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function sstep(e0, e1, x) { var t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); }
  function noop() { }
  function nowS() { return ((window.performance && performance.now) ? performance.now() : Date.now()) / 1000; }
  function q12(t) { return Math.floor(t * 12) / 12; }
  function hashf(n) { var s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
  function hashStr(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) | 0; var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function easeInOut(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function easeOutBack(t) { var c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }
  function isHex(s) { return typeof s === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s); }
  function trap(t, a, b, c, d) { if (t <= a || t >= d) return 0; if (t < b) return sstep(a, b, t); if (t <= c) return 1; return 1 - sstep(c, d, t); }
  function bump(t, c, w) { return sstep(0, 1, 1 - Math.abs(t - c) / w); }
  function logErr(e) { errCount++; if (errCount < 6 && window.console) console.error('[SV.scene]', e); }
  function rgba(hex, a) { var c = new THREE.Color(hex); return 'rgba(' + Math.round(c.r * 255) + ',' + Math.round(c.g * 255) + ',' + Math.round(c.b * 255) + ',' + a + ')'; }

  // ------------------------------------------------------------------ geometry helpers
  function mapc(c, half, r) { var s = c < 0 ? -1 : 1; return Math.abs(c) > 0.4 ? s * half : s * (half - r); }
  function rbox(w, h, d, r) {
    r = r || 0;
    var key = 'rb' + w.toFixed(4) + '_' + h.toFixed(4) + '_' + d.toFixed(4) + '_' + r.toFixed(4);
    if (geoCache[key]) return geoCache[key];
    r = Math.min(r, w * 0.45, h * 0.45, d * 0.45);
    var g;
    if (r < 0.002) g = new THREE.BoxGeometry(w, h, d);
    else {
      g = new THREE.BoxGeometry(1, 1, 1, 3, 3, 3);
      var p = g.attributes.position, n = g.attributes.normal, hw = w / 2, hh = h / 2, hd = d / 2;
      for (var i = 0; i < p.count; i++) {
        var x = mapc(p.getX(i), hw, r), y = mapc(p.getY(i), hh, r), z = mapc(p.getZ(i), hd, r);
        var ix = clamp(x, -hw + r, hw - r), iy = clamp(y, -hh + r, hh - r), iz = clamp(z, -hd + r, hd - r);
        var dx = x - ix, dy = y - iy, dz = z - iz, l = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (l > 1e-7) { dx /= l; dy /= l; dz /= l; p.setXYZ(i, ix + dx * r, iy + dy * r, iz + dz * r); n.setXYZ(i, dx, dy, dz); }
        else p.setXYZ(i, x, y, z);
      }
    }
    geoCache[key] = g; return g;
  }
  function cyl(rt, rb, h, seg, open) {
    var key = 'cy' + rt + '_' + rb + '_' + h + '_' + (seg || 12) + (open ? 'o' : '');
    if (!geoCache[key]) geoCache[key] = new THREE.CylinderGeometry(rt, rb, h, seg || 12, 1, !!open);
    return geoCache[key];
  }
  function sph(r, ws, hs) {
    var key = 'sp' + r + '_' + (ws || 12) + '_' + (hs || 8);
    if (!geoCache[key]) geoCache[key] = new THREE.SphereGeometry(r, ws || 12, hs || 8);
    return geoCache[key];
  }
  function plane(w, h) {
    var key = 'pl' + w + '_' + h;
    if (!geoCache[key]) geoCache[key] = new THREE.PlaneGeometry(w, h);
    return geoCache[key];
  }
  function circle() { if (!geoCache.circ) geoCache.circ = new THREE.CircleGeometry(1, 28); return geoCache.circ; }
  function mat4(p, r, s) {
    var m = new THREE.Matrix4(), q = new THREE.Quaternion();
    if (r) { if (r.isQuaternion) q.copy(r); else q.setFromEuler(new THREE.Euler(r[0] || 0, r[1] || 0, r[2] || 0, r[3] || 'XYZ')); }
    m.compose(new THREE.Vector3(p ? p[0] : 0, p ? p[1] : 0, p ? p[2] : 0), q, new THREE.Vector3(s ? s[0] : 1, s ? s[1] : 1, s ? s[2] : 1));
    return m;
  }
  // merge [{g, m, key?, uv?}] into one indexed geometry; optional uv (own or world-planar) and vertex colours
  function mergeParts(parts, smoothN, wantUV, wantCol) {
    var nv = 0, ni = 0, i, j, g;
    for (i = 0; i < parts.length; i++) { g = parts[i].g; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    var pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3);
    var uvs = wantUV ? new Float32Array(nv * 2) : null, cols = wantCol ? new Float32Array(nv * 3) : null;
    var idx = nv > 65000 ? new Uint32Array(ni) : new Uint16Array(ni);
    var vo = 0, io = 0, v = TMP.mv, n = TMP.mn, nm = TMP.nm, ranges = [];
    for (i = 0; i < parts.length; i++) {
      var pt = parts[i]; g = pt.g;
      var m = pt.m, pa = g.attributes.position, na = g.attributes.normal, ua = g.attributes.uv, U = pt.uv;
      nm.getNormalMatrix(m);
      var cc = wantCol ? new THREE.Color(colorFor(pt.key)) : null;
      for (j = 0; j < pa.count; j++) {
        v.fromBufferAttribute(pa, j).applyMatrix4(m);
        var o3 = (vo + j) * 3;
        pos[o3] = v.x; pos[o3 + 1] = v.y; pos[o3 + 2] = v.z;
        if (na) n.fromBufferAttribute(na, j).applyMatrix3(nm).normalize(); else n.set(0, 1, 0);
        nor[o3] = n.x; nor[o3 + 1] = n.y; nor[o3 + 2] = n.z;
        if (uvs) {
          var o2 = (vo + j) * 2;
          if (U && U.mode) {
            var a = U.mode === 'xy' ? v.x : (U.mode === 'zy' ? v.z : v.x), b = U.mode === 'xz' ? -v.z : v.y;
            uvs[o2] = (a * (U.su || 1)) + (U.ou || 0); uvs[o2 + 1] = (b * (U.sv || 1)) + (U.ov || 0);
          } else { uvs[o2] = ua ? ua.getX(j) : 0; uvs[o2 + 1] = ua ? ua.getY(j) : 0; }
        }
        if (cols) { cols[o3] = cc.r; cols[o3 + 1] = cc.g; cols[o3 + 2] = cc.b; }
      }
      if (wantCol) ranges.push([vo, pa.count, pt.key]);
      if (g.index) { var ia = g.index.array, ic = g.index.count; for (j = 0; j < ic; j++) idx[io + j] = ia[j] + vo; io += ic; }
      else { for (j = 0; j < pa.count; j++) idx[io + j] = vo + j; io += pa.count; }
      vo += pa.count;
    }
    if (smoothN) smoothNormals(pos, nor, nv);
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    if (uvs) geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    if (cols) { geo.setAttribute('color', new THREE.BufferAttribute(cols, 3)); geo.userData.ranges = ranges; vcGeos.push(geo); }
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingSphere(); geo.computeBoundingBox();
    return geo;
  }
  function smoothNormals(pos, nor, nv) {
    var map = {}, keys = new Array(nv), i, k, a;
    for (i = 0; i < nv; i++) {
      k = Math.round(pos[i * 3] * 400) + '_' + Math.round(pos[i * 3 + 1] * 400) + '_' + Math.round(pos[i * 3 + 2] * 400);
      keys[i] = k; a = map[k] || (map[k] = [0, 0, 0]);
      a[0] += nor[i * 3]; a[1] += nor[i * 3 + 1]; a[2] += nor[i * 3 + 2];
    }
    for (i = 0; i < nv; i++) {
      a = map[keys[i]]; var l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
      if (l < 1e-5) continue;
      nor[i * 3] = a[0] / l; nor[i * 3 + 1] = a[1] / l; nor[i * 3 + 2] = a[2] / l;
    }
  }

  // ------------------------------------------------------------------ colours / materials
  var DERIVED = {
    bedA2: function () { return mixHex(pal.bedA, '#ffffff', 0.55); },
    bedB2: function () { return mixHex(pal.bedB, '#ffffff', 0.55); },
    floor2: function () { return mixHex(pal.floor, '#ffffff', 0.16); },
    rug2: function () { return mixHex(pal.rug, pal.floor, 0.5); },
    curtain2: function () { return mixHex(pal.accent, '#ffffff', 0.35); },
    shadow: function () { return mixHex(pal.floor, INK, 0.55); }
  };
  function buildFixed() {
    var wood = mixHex(mixHex(YEL, RED, 0.42), INK, 0.18);
    FIXED = {
      white: PAPER, paper2: mixHex(PAPER, YEL, 0.2), wood: wood, woodD: mixHex(wood, INK, 0.4),
      metal: mixHex(PAPER, BLUE, 0.3), dark: P.ink2, green: mixHex(CYAN, YEL, 0.5), green2: mixHex(mixHex(CYAN, YEL, 0.5), INK, 0.4),
      pot: mixHex(RED, YEL, 0.35), can: RED, card: mixHex(mixHex(YEL, PAPER, 0.4), RED, 0.15),
      glowScreen: mixHex(CYAN, PAPER, 0.35), ledG: mixHex(CYAN, YEL, 0.5), glowW: mixHex(PAPER, YEL, 0.3),
      sl0: MAG, sl1: CYAN, sl2: YEL, sl3: RED, ink: INK, mag: MAG, cyan: CYAN, yel: YEL, blue: BLUE, red: RED
    };
  }
  function colorFor(k) {
    var base = String(k).replace(/DS$/, '');
    if (pal[base]) return pal[base];
    if (DERIVED[base]) return DERIVED[base]();
    if (FIXED[base]) return FIXED[base];
    return '#ff00ff';
  }
  var FLAT = { glowScreen: 1, ledG: 1, glowW: 1, sl0: 1, sl1: 1, sl2: 1, sl3: 1 };
  var NO_OL = { shadow: 1, glass: 1, curtain2DS: 1, accentDS: 1 };
  function repaintVC() {
    var c = new THREE.Color();
    for (var i = 0; i < vcGeos.length; i++) {
      var g = vcGeos[i], a = g.attributes.color, arr = a.array, R = g.userData.ranges;
      for (var r = 0; r < R.length; r++) {
        c.set(colorFor(R[r][2]));
        for (var j = R[r][0]; j < R[r][0] + R[r][1]; j++) { arr[j * 3] = c.r; arr[j * 3 + 1] = c.g; arr[j * 3 + 2] = c.b; }
      }
      a.needsUpdate = true;
    }
  }
  var OL_VS = [
    'uniform float uThick; uniform vec2 uRes; uniform float uDpr;',
    'void main(){',
    '  vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
    '  vec3 vn = normalMatrix * normal;',
    '  vec2 d = (projectionMatrix * vec4(vn, 0.0)).xy * uRes;',
    '  float l = length(d); d = l > 1e-6 ? d / l : vec2(0.0);',
    '  clip.xy += d * (uThick * uDpr * 2.0 / uRes) * clip.w;',
    '  gl_Position = clip;', '}'].join('\n');
  var OL_FS = 'uniform vec3 uColor; void main(){ gl_FragColor = vec4(uColor, 1.0); }';
  var olShared = { res: { value: null }, dpr: { value: 1 }, base: 2.8 };
  function outlineMat(zone) {
    var k = zone || '_';
    if (outlineMats[k]) return outlineMats[k];
    var m = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(INK) }, uThick: { value: olShared.base }, uRes: olShared.res, uDpr: olShared.dpr },
      vertexShader: OL_VS, fragmentShader: OL_FS, side: THREE.BackSide
    });
    outlineMats[k] = m; return m;
  }

  // ------------------------------------------------------------------ Builder: parts → 1 vc toon mesh (+ds, flat, textured) + 1 ink hull
  function Builder(zone, parent) {
    this.zone = zone || null;
    this.group = new THREE.Group();
    if (zone) this.group.userData.zone = zone;
    (parent || world).add(this.group);
    this.toon = []; this.ds = []; this.flat = []; this.spec = {}; this.specOrder = []; this.ol = []; this.base = null; this.marks = null;
  }
  // record the end of an item so done() can expose prefix draw ranges (show the first k items with one draw call)
  Builder.prototype.mark = function () { (this.marks = this.marks || []).push({ toon: this.toon.length, ol: this.ol.length }); return this; };
  Builder.prototype.at = function (x, y, z, ry) { this.base = mat4([x, y, z], [0, ry || 0, 0]); return this; };
  Builder.prototype.add = function (geo, mk, o) {
    o = o || {};
    var m = mat4(o.p, o.r, o.s);
    if (this.base) m.premultiply(this.base);
    var part = { g: geo, m: m, key: mk, uv: o.uv };
    var olOK = o.ol !== false;
    if (typeof mk === 'object') {           // custom material bucket (textures)
      var id = mk.uuid;
      if (!this.spec[id]) { this.spec[id] = { mat: mk, parts: [] }; this.specOrder.push(id); }
      this.spec[id].parts.push(part);
      if (o.ol !== true) olOK = olOK && !mk.transparent;
    } else if (mk === 'glass') {
      if (!this.spec.glass) { this.spec.glass = { mat: VC.glass, parts: [] }; this.specOrder.push('glass'); }
      this.spec.glass.parts.push(part); olOK = false;
    } else if (FLAT[mk]) { this.flat.push(part); olOK = olOK && mk !== 'glowScreen'; }
    else if (/DS$/.test(mk)) this.ds.push(part);
    else this.toon.push(part);
    if (olOK && !NO_OL[mk]) this.ol.push(part);
    return this;
  };
  Builder.prototype.box = function (x0, x1, y0, y1, z0, z1, mk, r, o) {
    var oo = { p: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2] };
    if (o) { oo.ol = o.ol; oo.r = o.r; oo.uv = o.uv; }
    return this.add(rbox(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), r || 0), mk, oo);
  };
  Builder.prototype.rod = function (a, b, r, mk, o) {
    var dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = dir.length(); dir.normalize();
    var q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    var oo = { p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], r: q, s: [1, len, 1] };
    if (o) oo.ol = o.ol;
    return this.add(cyl(r, r, 1, 8), mk, oo);
  };
  Builder.prototype.shadow = function (x, z, rx, rz, y) {
    return this.add(circle(), 'shadow', { p: [x, y || 0.006, z], r: [-Math.PI / 2, 0, 0], s: [rx, rz, 1], ol: false });
  };
  function idxCount(parts, n) { var c = 0; for (var i = 0; i < n; i++) { var g = parts[i].g; c += g.index ? g.index.count : g.attributes.position.count; } return c; }
  Builder.prototype.done = function () {
    var mesh, self = this;
    if (this.marks) this.group.userData.ranges = this.marks.map(function (mk) { return { toon: idxCount(self.toon, mk.toon), ol: idxCount(self.ol, mk.ol) }; });
    if (this.toon.length) { mesh = new THREE.Mesh(mergeParts(this.toon, false, false, true), VC.toon); this.group.add(mesh); this.group.userData.toonMesh = mesh; }
    if (this.ds.length) { mesh = new THREE.Mesh(mergeParts(this.ds, false, false, true), VC.toonDS); this.group.add(mesh); }
    if (this.flat.length) { mesh = new THREE.Mesh(mergeParts(this.flat, false, false, true), VC.flat); this.group.add(mesh); }
    for (var i = 0; i < this.specOrder.length; i++) {
      var s = this.spec[this.specOrder[i]];
      mesh = new THREE.Mesh(mergeParts(s.parts, false, true, false), s.mat);
      if (s.mat.transparent) { mesh.raycast = noop; mesh.renderOrder = 2; }
      this.group.add(mesh);
    }
    if (this.ol.length) {
      var om = new THREE.Mesh(mergeParts(this.ol, true, false, false), outlineMat(this.zone));
      om.raycast = noop; om.userData.hull = true; this.group.add(om); this.group.userData.hullMesh = om;
    }
    this.toon = this.ds = this.flat = this.spec = this.ol = null;
    return this.group;
  };

  // ------------------------------------------------------------------ canvas textures
  var BANG = '"Bangers", Impact, "Arial Black", sans-serif';
  var MARK = '"Permanent Marker", Bangers, "Comic Sans MS", cursive';
  function canvasTex(w, h, draw, flags) {
    flags = flags || {};
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var ctx = c.getContext('2d');
    var tex = new THREE.CanvasTexture(c);
    if (flags.nearest) { tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.generateMipmaps = false; }
    else if (flags.mip) { tex.anisotropy = 4; }
    else { tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false; }
    if (flags.repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    var o = { c: c, ctx: ctx, tex: tex, w: w, h: h, palette: !!flags.palette, text: flags.text !== false };
    o.redraw = function () {
      try { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.clearRect(0, 0, w, h); draw(ctx, w, h); }
      catch (e) { logErr(e); }
      tex.needsUpdate = true;
    };
    o.redraw(); texList.push(o);
    return o;
  }
  function redrawAll(paletteOnly) { for (var i = 0; i < texList.length; i++) if (!paletteOnly || texList[i].palette) texList[i].redraw(); }
  function rrect(x, X, Y, W, H, R) {
    x.beginPath(); x.moveTo(X + R, Y); x.lineTo(X + W - R, Y); x.quadraticCurveTo(X + W, Y, X + W, Y + R);
    x.lineTo(X + W, Y + H - R); x.quadraticCurveTo(X + W, Y + H, X + W - R, Y + H); x.lineTo(X + R, Y + H);
    x.quadraticCurveTo(X, Y + H, X, Y + H - R); x.lineTo(X, Y + R); x.quadraticCurveTo(X, Y, X + R, Y); x.closePath();
  }
  function inkText(x, txt, X, Y, size, fill, font, stroke) {
    x.font = size + 'px ' + (font || BANG); x.lineJoin = 'round';
    x.lineWidth = stroke || Math.max(3, size * 0.14); x.strokeStyle = INK; x.strokeText(txt, X, Y);
    x.fillStyle = fill; x.fillText(txt, X, Y);
  }
  function fitFont(x, txt, size, maxW, font) {
    x.font = size + 'px ' + (font || BANG);
    while (x.measureText(txt).width > maxW && size > 10) { size -= 2; x.font = size + 'px ' + (font || BANG); }
    return size;
  }
  function halftone(g, x0, y0, w, h, cell, ang, color, fn) {
    g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.clip(); g.fillStyle = color;
    var ca = Math.cos(ang), sa = Math.sin(ang), diag = Math.sqrt(w * w + h * h) / 2 + cell, cx = x0 + w / 2, cy = y0 + h / 2;
    for (var i = -diag; i < diag; i += cell) for (var j = -diag; j < diag; j += cell) {
      var px = cx + i * ca - j * sa, py = cy + i * sa + j * ca;
      if (px < x0 - cell || px > x0 + w + cell || py < y0 - cell || py > y0 + h + cell) continue;
      var r = fn((px - x0) / w, (py - y0) / h) * cell * 0.5;
      if (r > 0.35) { g.beginPath(); g.arc(px, py, r, 0, 6.2832); g.fill(); }
    }
    g.restore();
  }
  function starPath(g, cx, cy, r1, r2, n, rot, seed) {
    var r = seed ? rng(seed) : null; g.beginPath();
    for (var i = 0; i < n * 2; i++) {
      var a = rot + i * Math.PI / n, rr = (i % 2 ? r2 : r1) * (r ? 0.85 + r() * 0.3 : 1);
      if (i) g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); else g.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    g.closePath();
  }
  // original doodle spider: chubby bug, curly legs, googly eyes (not any film emblem)
  function drawSpider(g, cx, cy, s, color) {
    g.save(); g.translate(cx, cy); g.fillStyle = color; g.strokeStyle = color; g.lineCap = 'round'; g.lineJoin = 'round';
    g.lineWidth = s * 0.055;
    var legs = [[-0.12, -0.34, -0.3, -0.5, -0.2], [-0.02, -0.42, -0.06, -0.56, 0.06], [0.08, -0.42, 0.18, -0.52, 0.32], [0.16, -0.32, 0.36, -0.42, 0.5]];
    for (var sd = -1; sd <= 1; sd += 2) for (var i = 0; i < 4; i++) {
      var L = legs[i]; g.beginPath(); g.moveTo(0, L[0] * s); g.quadraticCurveTo(-sd * L[1] * s, L[2] * s, -sd * L[3] * s, L[4] * s); g.stroke();
      g.beginPath(); g.arc(-sd * L[3] * s, L[4] * s, s * 0.035, 0, 6.2832); g.fill();
    }
    g.beginPath(); g.arc(0, s * 0.08, s * 0.24, 0, 6.2832); g.fill();
    g.beginPath(); g.arc(0, -s * 0.2, s * 0.13, 0, 6.2832); g.fill();
    if (s >= 60) {
      g.fillStyle = '#ffffff';
      g.beginPath(); g.arc(-s * 0.055, -s * 0.22, s * 0.05, 0, 6.2832); g.fill();
      g.beginPath(); g.arc(s * 0.06, -s * 0.21, s * 0.06, 0, 6.2832); g.fill();
      g.fillStyle = INK;
      g.beginPath(); g.arc(-s * 0.045, -s * 0.21, s * 0.022, 0, 6.2832); g.fill();
      g.beginPath(); g.arc(s * 0.075, -s * 0.2, s * 0.026, 0, 6.2832); g.fill();
      g.strokeStyle = '#ffffff'; g.lineWidth = s * 0.02; g.beginPath(); g.arc(0, -s * 0.15, s * 0.04, 0.3, 2.8); g.stroke();
    }
    g.restore();
  }
  function drawWeb(g, cx, cy, rx, ry, spokes, rings, color, lw) {
    g.save(); g.strokeStyle = color; g.lineWidth = lw; g.lineCap = 'round';
    for (var i = 0; i < spokes; i++) { var a = i * 6.2832 / spokes; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry); g.stroke(); }
    for (var k = 1; k <= rings; k++) {
      var f = k / rings; g.beginPath();
      for (var j = 0; j <= spokes; j++) {
        var b = j * 6.2832 / spokes, x = cx + Math.cos(b) * rx * f, y = cy + Math.sin(b) * ry * f;
        if (!j) g.moveTo(x, y);
        else { var pm = (j - 0.5) * 6.2832 / spokes; g.quadraticCurveTo(cx + Math.cos(pm) * rx * f * 0.82, cy + Math.sin(pm) * ry * f * 0.82, x, y); }
      }
      g.stroke();
    }
    g.restore();
  }
  function dotField(x, w, h, col, step, maxR, dir) {
    x.fillStyle = col;
    for (var gy = 0; gy < h + step; gy += step) for (var gx = 0; gx < w + step; gx += step) {
      var px = gx + ((gy / step) % 2) * step * 0.5;
      var f = dir === 'x' ? px / w : (dir === 'y' ? gy / h : (px / w + gy / h) / 2);
      var r = maxR * clamp(f, 0, 1);
      if (r < 0.4) continue;
      x.beginPath(); x.arc(px, gy, r, 0, Math.PI * 2); x.fill();
    }
  }
  function blobPath(x, cx, cy, r, R, n) {
    var pts = [], i;
    for (i = 0; i < n; i++) { var a = i / n * Math.PI * 2, rr = r * (0.65 + R() * 0.6); pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); }
    x.beginPath(); x.moveTo((pts[0][0] + pts[n - 1][0]) / 2, (pts[0][1] + pts[n - 1][1]) / 2);
    for (i = 0; i < n; i++) { var p = pts[i], q = pts[(i + 1) % n]; x.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); }
    x.closePath();
  }

  // painted cinder-block wall with graffiti drips + tags; base colour from the palette
  function drawWall(x, w, h, baseKey, seed, tags) {
    var r = rng(seed), base = pal[baseKey], ppm = w / 6.4;
    var lum = new THREE.Color(base); var L = lum.r * 0.3 + lum.g * 0.59 + lum.b * 0.11;
    var light = L > 0.5;
    x.fillStyle = base; x.fillRect(0, 0, w, h);
    var gr = x.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, light ? 'rgba(255,255,255,0.25)' : rgba(BLUE, 0.18)); gr.addColorStop(1, rgba(INK, light ? 0.18 : 0.45));
    x.fillStyle = gr; x.fillRect(0, 0, w, h);
    var bw = 0.4 * ppm, bh = 0.2 * ppm, line = mixHex(base, INK, light ? 0.28 : 0.55);
    for (var row = 0; row * bh < h + bh; row++) {
      var y = h - row * bh, off = (row % 2) * bw / 2;
      x.fillStyle = line; x.fillRect(0, y - 2, w, 3);
      for (var xx = -off; xx < w; xx += bw) x.fillRect(xx - 1, y - bh, 3, bh);
    }
    halftone(x, 0, h * 0.55, w, h * 0.45, 9, 0.5, rgba(light ? mixHex(base, INK, 0.5) : INK, light ? 0.5 : 0.7), function (u, v) { return Math.pow(v, 1.4) * 0.95; });
    halftone(x, 0, 0, w, h * 0.3, 10, 0.3, rgba(light ? '#ffffff' : BLUE, 0.3), function (u, v) { return (1 - v) * 0.6; });
    var sy = h - 1.05 * ppm;
    x.fillStyle = MAG; x.fillRect(0, sy - 0.06 * ppm, w, 0.06 * ppm);
    x.fillStyle = MAG;
    for (var i = 0; i < 26; i++) {
      var dx = r() * w, len = 0.45 * ppm * (0.2 + r() * r()), dw = 3 + r() * 5;
      x.fillRect(dx - dw / 2, sy - 4, dw, len); x.beginPath(); x.arc(dx, sy - 4 + len, dw * 0.75, 0, 6.2832); x.fill();
    }
    x.fillStyle = CYAN; x.fillRect(0, sy + 0.03 * ppm, w, 0.022 * ppm);
    (tags || []).forEach(function (t) {
      var tx = t.x * w, ty = t.y * h;
      if (t.spray) {
        x.fillStyle = t.color;
        for (var k = 0; k < 90; k++) { var a = r() * 6.28, d = Math.pow(r(), 2) * t.size; x.globalAlpha = 0.4 + r() * 0.6; x.beginPath(); x.arc(tx + Math.cos(a) * d, ty + Math.sin(a) * d, 1 + r() * 3, 0, 6.28); x.fill(); }
        x.globalAlpha = 1; return;
      }
      if (t.star) { x.save(); x.lineWidth = 5; x.strokeStyle = t.color; starPath(x, tx, ty, t.size, t.size * 0.45, 5, -1.57); x.stroke(); x.restore(); return; }
      if (t.web) { drawWeb(x, tx, ty, t.size, t.size, 7, 5, rgba(light ? INK : PAPER, 0.3), 2.5); return; }
      if (t.spider) { drawSpider(x, tx, ty, t.size, t.color); return; }
      x.save(); x.translate(tx, ty); x.rotate(t.rot || 0); x.textAlign = 'center'; x.textBaseline = 'middle';
      inkText(x, t.text, 0, 0, t.size, t.color, MARK, t.size * 0.16); x.restore();
    });
  }
  function drawFloor(x, w, h) {
    var a = pal.floor, b = DERIVED.floor2(), n = 16, s = w / n, r = rng(5);
    for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) { x.fillStyle = (i + j) % 2 ? a : b; x.fillRect(i * s, j * s, s, s); }
    halftone(x, 0, 0, w, h, 8, 0.785, rgba(BLUE, 0.16), function (u, v) { return 0.35 + 0.25 * Math.sin(u * 37.7) * Math.sin(v * 37.7); });
    x.strokeStyle = rgba(INK, 0.6); x.lineWidth = 2;
    for (var k = 0; k <= n; k++) { x.beginPath(); x.moveTo(k * s, 0); x.lineTo(k * s, h); x.stroke(); x.beginPath(); x.moveTo(0, k * s); x.lineTo(w, k * s); x.stroke(); }
    x.strokeStyle = 'rgba(255,255,255,0.1)';
    for (k = 0; k < 30; k++) { var px = r() * w, py = r() * h; x.beginPath(); x.moveTo(px, py); x.lineTo(px + r() * 30 - 15, py + r() * 10); x.stroke(); }
  }
  function drawRug(x, w, h) {
    x.fillStyle = DERIVED.rug2(); x.fillRect(0, 0, w, h);
    rrect(x, 14, 14, w - 28, h - 28, 30); x.fillStyle = pal.rug; x.fill();
    x.save(); rrect(x, 14, 14, w - 28, h - 28, 30); x.clip();
    halftone(x, 0, 0, w, h, 12, 0.4, rgba(mixHex(pal.rug, INK, 0.45), 0.6), function (u, v) { return Math.hypot(u - 0.5, v - 0.5) * 1.6; });
    drawWeb(x, w / 2, h / 2, w * 0.48, h * 0.5, 12, 6, INK, 6);
    x.restore();
    x.lineWidth = 10; x.strokeStyle = INK; rrect(x, 14, 14, w - 28, h - 28, 30); x.stroke();
    x.lineWidth = 4; x.strokeStyle = pal.accent; rrect(x, 26, 26, w - 52, h - 52, 22); x.stroke();
  }
  function drawCeiling(x, w, h) {
    var base = mixHex(pal.wall, '#ffffff', 0.12);
    x.fillStyle = base; x.fillRect(0, 0, w, h);
    var fx = w * 0.5, fy = h * (1 - (0.3 + 2.5) / 5);
    halftone(x, 0, 0, w, h, 10, 0.4, rgba(BLUE, 0.4), function (u, v) { var d = Math.hypot(u * w - fx, v * h - fy) / (w * 0.6); return Math.max(0.12, 1 - d) * 0.9; });
    x.strokeStyle = rgba(INK, 0.45); x.lineWidth = 3;
    for (var X = 0; X < w; X += w / 5) { x.beginPath(); x.moveTo(X, 0); x.lineTo(X, h); x.stroke(); }
    for (var Y = 0; Y < h; Y += h / 4) { x.beginPath(); x.moveTo(0, Y); x.lineTo(w, Y); x.stroke(); }
  }
  function drawPosterSpider(x, w, h) {
    x.fillStyle = PAPER; x.fillRect(0, 0, w, h);
    halftone(x, 0, 0, w, h, 12, 0.26, RED, function (u, v) { return 0.15 + v * 0.8; });
    starPath(x, w / 2, h * 0.44, w * 0.45, w * 0.3, 14, 0, 7); x.fillStyle = YEL; x.fill();
    drawSpider(x, w / 2 - 5, h * 0.45 + 4, w * 0.58, CYAN); drawSpider(x, w / 2 + 5, h * 0.45 - 4, w * 0.58, MAG); drawSpider(x, w / 2, h * 0.45, w * 0.58, INK);
    x.fillStyle = INK; x.fillRect(0, h * 0.82, w, h * 0.18);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    inkText(x, 'THWIP!', w / 2, h * 0.91, fitFont(x, 'THWIP!', 80, w - 40), YEL);
    x.strokeStyle = INK; x.lineWidth = 14; x.strokeRect(7, 7, w - 14, h - 14);
  }
  function drawPosterPow(x, w, h) {
    x.fillStyle = CYAN; x.fillRect(0, 0, w, h);
    halftone(x, 0, 0, w, h, 14, 0.6, BLUE, function (u, v) { return Math.hypot(u - 0.5, v - 0.5) * 1.5; });
    starPath(x, w / 2, h / 2, w * 0.47, w * 0.24, 12, 0.2, 3); x.fillStyle = MAG; x.fill(); x.lineWidth = 8; x.strokeStyle = INK; x.stroke();
    starPath(x, w / 2, h / 2, w * 0.33, w * 0.19, 10, 0.5, 4); x.fillStyle = YEL; x.fill();
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.save(); x.translate(w / 2, h / 2); x.rotate(-0.12); inkText(x, 'POW!', 0, 6, w * 0.28, PAPER); x.restore();
    x.strokeStyle = INK; x.lineWidth = 14; x.strokeRect(7, 7, w - 14, h - 14);
  }
  // abstract graffiti-sticker poster (shapes only), palette-reactive
  function drawPosterGraffiti(x, w, h, seed) {
    var R = rng(seed), cols = [pal.bedA, pal.bedB, pal.accent, YEL, MAG, CYAN], dark = seed % 2 === 1, i;
    x.fillStyle = dark ? P.ink2 : PAPER; x.fillRect(0, 0, w, h);
    dotField(x, w, h, dark ? cols[1] : cols[0], 12, 4.5, 'xy');
    for (i = 0; i < 3; i++) {
      var bx = w * (0.25 + R() * 0.5), by = h * (0.25 + R() * 0.5), br = Math.min(w, h) * (0.16 + R() * 0.16);
      blobPath(x, bx + 6, by + 6, br, R, 9); x.fillStyle = INK; x.fill();
      blobPath(x, bx, by, br, R, 9); x.fillStyle = cols[(seed + i) % cols.length]; x.fill(); x.lineWidth = 4; x.strokeStyle = INK; x.stroke();
    }
    if (dark) drawSpider(x, w * 0.5, h * 0.5, Math.min(w, h) * 0.5, INK);
    x.beginPath(); var zx = w * 0.12, zy = h * 0.3; x.moveTo(zx, zy);
    for (i = 1; i < 7; i++) x.lineTo(zx + i * w * 0.13, zy + (i % 2 ? 1 : -1) * h * 0.08 + i * h * 0.05);
    x.strokeStyle = INK; x.lineWidth = 12; x.stroke(); x.strokeStyle = dark ? YEL : CYAN; x.lineWidth = 6; x.stroke();
    x.lineWidth = 10; x.strokeStyle = '#ffffff'; x.strokeRect(5, 5, w - 10, h - 10);
    x.lineWidth = 3; x.strokeStyle = INK; x.strokeRect(10, 10, w - 20, h - 20);
  }
  var SEG = { '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg', '-': 'g' };
  function seg7(x, ch, X, Y, W, H, t, on, off) {
    var s = SEG[ch] || '', h2 = H / 2;
    var R = { a: [X + t * 0.7, Y, W - t * 1.4, t], d: [X + t * 0.7, Y + H - t, W - t * 1.4, t], g: [X + t * 0.7, Y + h2 - t / 2, W - t * 1.4, t],
      b: [X + W - t, Y + t * 0.7, t, h2 - t], c: [X + W - t, Y + h2 + t * 0.3, t, h2 - t], e: [X, Y + h2 + t * 0.3, t, h2 - t], f: [X, Y + t * 0.7, t, h2 - t] };
    for (var k in R) { if (!Object.prototype.hasOwnProperty.call(R, k)) continue; x.fillStyle = s.indexOf(k) >= 0 ? on : off; var r = R[k]; x.fillRect(r[0], r[1], r[2], r[3]); }
  }
  function drawClock(x, w, h) {
    var flash = ringState && ringState.mode === 'sound' && (stepIdx % 2 === 0), warm = ringState && ringState.mode === 'light';
    x.fillStyle = flash ? '#3a0a1a' : (warm ? '#2a1606' : P.ink); x.fillRect(0, 0, w, h);
    var on = flash ? '#ffffff' : (warm ? YEL : RED), off = rgba(RED, 0.1), s = state.alarmTime;
    var dw = 40, dh = 74, t = 9, y = 34;
    seg7(x, s.charAt(0), 22, y, dw, dh, t, on, off); seg7(x, s.charAt(1), 72, y, dw, dh, t, on, off);
    x.fillStyle = on; x.fillRect(123, y + 18, 9, 9); x.fillRect(123, y + 48, 9, 9);
    seg7(x, s.charAt(3), 144, y, dw, dh, t, on, off); seg7(x, s.charAt(4), 194, y, dw, dh, t, on, off);
    x.textBaseline = 'top'; x.textAlign = 'left'; x.font = '22px ' + BANG; x.fillStyle = CYAN; x.fillText('ALARM', 12, 6);
    x.textAlign = 'right'; x.fillStyle = YEL;
    x.fillText(state.alarmMode === 'sound' ? 'RING' : (state.alarmMode === 'vibrate' ? 'BUZZ' : 'GLOW'), w - 12, 6);
  }
  function drawAC(x, w, h) {
    var tC = state.acTemp; x.fillStyle = P.ink; x.fillRect(0, 0, w, h);
    var colr = tC < 22 ? CYAN : (tC > 27 ? mixHex(RED, YEL, 0.4) : mixHex(CYAN, YEL, 0.5));
    var n = Math.round(tC), s = (n < 10 ? '0' : '') + n;
    seg7(x, s.charAt(0), 14, 10, 26, 44, 6, colr, 'rgba(200,255,220,0.07)'); seg7(x, s.charAt(1), 46, 10, 26, 44, 6, colr, 'rgba(200,255,220,0.07)');
    x.strokeStyle = colr; x.lineWidth = 3; x.beginPath(); x.arc(84, 16, 5, 0, Math.PI * 2); x.stroke();
    x.fillStyle = colr; x.textBaseline = 'top'; x.textAlign = 'left'; x.font = '30px ' + BANG; x.fillText('C', 92, 20);
  }
  function drawSnooze(x, w, h) {
    x.save(); x.translate(w / 2, h / 2); x.rotate(-0.15);
    starPath(x, 0, 0, 60, 50, 12, 0); x.fillStyle = CYAN; x.fill(); x.lineWidth = 5; x.strokeStyle = INK; x.stroke();
    x.textAlign = 'center'; x.textBaseline = 'middle';
    inkText(x, 'x' + state.snooze, 0, -4, 54, YEL); inkText(x, 'SNOOZE', 0, 34, 17, '#ffffff', BANG, 4);
    x.restore();
  }
  function drawNote(x, w, h) {
    x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(10, 12, w - 14, h - 14);
    x.fillStyle = YEL; x.fillRect(4, 4, w - 14, h - 14); x.fillStyle = mixHex(YEL, RED, 0.15); x.fillRect(4, 4, w - 14, 16);
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = INK;
    x.font = '30px ' + MARK; x.fillText('ASK', w / 2 - 4, h * 0.42); x.font = '26px ' + MARK; x.fillText('FIRST!', w / 2 - 4, h * 0.7);
  }
  function drawSign(x, w, h) {
    var m = state.doorSign, bg = m === 'dnd' ? MAG : (m === 'sleeping' ? P.ink3 : YEL);
    rrect(x, 10, 10, w - 20, h - 20, 26); x.fillStyle = bg; x.fill(); x.lineWidth = 8; x.strokeStyle = INK; x.stroke();
    x.save(); rrect(x, 10, 10, w - 20, h - 20, 26); x.clip(); x.globalAlpha = 0.25; dotField(x, w, h, m === 'sleeping' ? CYAN : '#ffffff', 14, 5, 'y'); x.globalAlpha = 1; x.restore();
    x.save(); x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(w / 2, 62, 34, 0, Math.PI * 2); x.fill(); x.restore();
    x.lineWidth = 6; x.strokeStyle = INK; x.beginPath(); x.arc(w / 2, 62, 34, 0, Math.PI * 2); x.stroke();
    x.textAlign = 'center'; x.textBaseline = 'middle';
    if (m === 'dnd') {
      inkText(x, 'DO NOT', w / 2, 160, fitFont(x, 'DO NOT', 64, w - 50), '#ffffff'); inkText(x, 'DISTURB', w / 2, 230, fitFont(x, 'DISTURB', 64, w - 40), YEL);
      inkText(x, 'shh!', w / 2, 305, 40, '#ffffff', MARK, 6);
    } else if (m === 'sleeping') {
      x.fillStyle = YEL; x.beginPath(); x.arc(w / 2 - 40, 150, 34, 0, Math.PI * 2); x.fill();
      x.fillStyle = P.ink3; x.beginPath(); x.arc(w / 2 - 24, 140, 30, 0, Math.PI * 2); x.fill();
      inkText(x, 'SLEEPING', w / 2, 235, fitFont(x, 'SLEEPING', 64, w - 40), CYAN); inkText(x, 'zzz...', w / 2 + 20, 305, 42, '#ffffff', MARK, 6);
    } else {
      inkText(x, 'WELCOME!', w / 2, 175, fitFont(x, 'WELCOME!', 64, w - 40), MAG); inkText(x, 'come in', w / 2, 250, 42, '#ffffff', MARK, 7);
      inkText(x, 'knock first', w / 2, 310, 26, CYAN, MARK, 6);
    }
  }
  function drawFridge(x, w, h) {
    x.textAlign = 'center'; x.textBaseline = 'middle';
    if (state.shareFood) {
      starPath(x, w / 2, h / 2, w * 0.48, h * 0.36, 14, 0, 11); x.fillStyle = pal.accent; x.fill(); x.lineWidth = 6; x.strokeStyle = INK; x.stroke();
      inkText(x, 'SHARED', w / 2, h * 0.44, fitFont(x, 'SHARED', 60, w - 70), '#ffffff'); inkText(x, 'help yourself', w / 2, h * 0.74, 20, '#ffffff', MARK, 5);
    } else {
      rrect(x, 6, 10, w / 2 - 10, h - 20, 16); x.fillStyle = pal.bedA; x.fill(); x.lineWidth = 6; x.strokeStyle = INK; x.stroke();
      rrect(x, w / 2 + 4, 10, w / 2 - 10, h - 20, 16); x.fillStyle = pal.bedB; x.fill(); x.stroke();
      inkText(x, 'A', w * 0.25, h * 0.45, 64, '#ffffff'); inkText(x, 'B', w * 0.75, h * 0.45, 64, '#ffffff');
      inkText(x, 'mine', w * 0.25, h * 0.8, 20, YEL, MARK, 5); inkText(x, 'yours', w * 0.75, h * 0.8, 20, YEL, MARK, 5);
    }
  }
  function makePopTexture(text, color, seed) {
    var S = 512, c = document.createElement('canvas'); c.width = S; c.height = S;
    var x = c.getContext('2d'), R = rng(seed), cx = S / 2, cy = S / 2, n = 15 + Math.floor(R() * 5), pts = [], i;
    for (i = 0; i < n * 2; i++) {
      var a = (i / (n * 2)) * Math.PI * 2 + (R() - 0.5) * 0.14, rr = (i % 2 === 0) ? (0.9 + R() * 0.12) : (0.6 + R() * 0.1);
      pts.push([Math.cos(a) * rr * 232, Math.sin(a) * rr * 186]);
    }
    function path(ox, oy) { x.beginPath(); for (var j = 0; j < pts.length; j++) { if (j === 0) x.moveTo(cx + ox + pts[j][0], cy + oy + pts[j][1]); else x.lineTo(cx + ox + pts[j][0], cy + oy + pts[j][1]); } x.closePath(); }
    x.lineJoin = 'round'; x.lineCap = 'round';
    path(16, 14); x.fillStyle = INK; x.fill();
    path(0, 0); x.fillStyle = PAPER; x.fill();
    x.save(); path(0, 0); x.clip(); x.fillStyle = color; x.globalAlpha = 0.5;
    for (var gy = 0; gy < S; gy += 14) for (var gx = 0; gx < S; gx += 14) {
      var px = gx + ((gy / 14) % 2) * 7, dd = Math.sqrt((px - cx) * (px - cx) + (gy - cy) * (gy - cy) * 1.5) / 240;
      x.beginPath(); x.arc(px, gy, 0.8 + dd * dd * 6.5, 0, Math.PI * 2); x.fill();
    }
    x.restore();
    path(0, 0); x.lineWidth = 10; x.strokeStyle = INK; x.stroke();
    var size = 150; x.font = size + 'px ' + BANG;
    while (x.measureText(text).width > 350 && size > 36) { size -= 6; x.font = size + 'px ' + BANG; }
    x.save(); x.translate(cx, cy + size * 0.05); x.rotate(-0.07 + (R() - 0.5) * 0.1);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = CYAN; x.fillText(text, -11, -9); x.fillStyle = MAG; x.fillText(text, 12, 11);
    x.lineWidth = Math.max(8, size * 0.12); x.strokeStyle = INK; x.strokeText(text, 0, 0);
    x.fillStyle = color; x.fillText(text, 0, 0); x.restore();
    var tex = new THREE.CanvasTexture(c); tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false;
    return tex;
  }
  function spriteTex(w, h, draw) { return canvasTex(w, h, draw, { text: false }).tex; }
  function skylineTex(seed, minH, maxH, wmin, wmax, win) {
    return canvasTex(1024, 512, function (g, w, h) {
      var r = rng(seed); g.imageSmoothingEnabled = false; g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
      var x = 0;
      while (x < w) {
        var bw = Math.round(wmin + r() * (wmax - wmin)), bh = Math.round(h * (minH + r() * (maxH - minH))), top = h - bh;
        g.fillStyle = 'rgb(255,0,0)'; g.fillRect(x, top, bw, bh);
        var f = r();
        if (f < 0.25) { g.fillRect(x + bw * 0.2, top - 14, bw * 0.6, 14); g.fillRect(x + bw * 0.35, top - 26, bw * 0.3, 12); }
        else if (f < 0.4) g.fillRect(x + bw / 2 - 1, top - 40, 3, 40);
        else if (f < 0.55) { g.fillRect(x + bw * 0.6, top - 22, 18, 16); g.beginPath(); g.moveTo(x + bw * 0.6 - 2, top - 22); g.lineTo(x + bw * 0.6 + 9, top - 32); g.lineTo(x + bw * 0.6 + 20, top - 22); g.fill(); }
        else if (f < 0.65) { g.beginPath(); g.moveTo(x, top); g.lineTo(x + bw / 2, top - bw * 0.5); g.lineTo(x + bw, top); g.fill(); }
        for (var yy = top + 8; yy < h - win[1]; yy += win[1] + win[3]) for (var xx = x + 5; xx < x + bw - win[0] - 3; xx += win[0] + win[2]) {
          var id = 1 + Math.floor(r() * 254), c = r(), b = c < 0.62 ? 0 : (c < 0.84 ? 128 : 255);
          g.fillStyle = 'rgb(255,' + id + ',' + b + ')'; g.fillRect(xx, yy, win[0], win[1]);
        }
        x += bw + Math.round(r() * 6);
      }
    }, { nearest: true, text: false }).tex;
  }
  function loadFonts() {
    try {
      if (!document.fonts || !document.fonts.load) return;
      var all = Promise.all([document.fonts.load('64px Bangers'), document.fonts.load('40px "Permanent Marker"')]);
      var to = new Promise(function (res) { setTimeout(res, 3500); });
      Promise.race([all, to]).then(function () { if (ready) redrawText(); }, function () { if (ready) redrawText(); });
      if (document.fonts.ready && document.fonts.ready.then) document.fonts.ready.then(function () { if (ready) redrawText(); }, noop);
    } catch (e) { logErr(e); }
  }
  function redrawText() { for (var i = 0; i < texList.length; i++) if (texList[i].text) texList[i].redraw(); }

  // ------------------------------------------------------------------ camera-facing streak quads (wind / cold / warm)
  function Streaks(max, color, opacity) {
    this.max = max;
    var pos = new Float32Array(max * 12), idx = new Uint16Array(max * 6);
    for (var i = 0; i < max; i++) { var v = i * 4, o = i * 6; idx[o] = v; idx[o + 1] = v + 1; idx[o + 2] = v + 2; idx[o + 3] = v + 2; idx[o + 4] = v + 1; idx[o + 5] = v + 3; }
    this.geo = new THREE.BufferGeometry(); this.attr = new THREE.BufferAttribute(pos, 3); this.attr.setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('position', this.attr); this.geo.setIndex(new THREE.BufferAttribute(idx, 1)); this.geo.setDrawRange(0, 0);
    this.mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color), transparent: true, opacity: opacity, depthWrite: false, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(this.geo, this.mat); this.mesh.frustumCulled = false; this.mesh.raycast = noop; this.mesh.renderOrder = 5; this.mesh.visible = false;
    this.n = 0; fx.add(this.mesh);
  }
  Streaks.prototype.begin = function () { this.n = 0; };
  Streaks.prototype.seg = function (ax, ay, az, bx, by, bz, w) {
    if (this.n >= this.max) return;
    var d = TMP.sd.set(bx - ax, by - ay, bz - az), vw = TMP.sv.set(camera.position.x - ax, camera.position.y - ay, camera.position.z - az);
    var s = TMP.ss.crossVectors(d, vw), l = s.length(); if (l < 1e-6) return;
    s.multiplyScalar(w * 0.5 / l);
    var a = this.attr.array, o = this.n * 12;
    a[o] = ax + s.x; a[o + 1] = ay + s.y; a[o + 2] = az + s.z; a[o + 3] = ax - s.x; a[o + 4] = ay - s.y; a[o + 5] = az - s.z;
    a[o + 6] = bx + s.x; a[o + 7] = by + s.y; a[o + 8] = bz + s.z; a[o + 9] = bx - s.x; a[o + 10] = by - s.y; a[o + 11] = bz - s.z;
    this.n++;
  };
  Streaks.prototype.end = function () { this.attr.needsUpdate = true; this.geo.setDrawRange(0, this.n * 6); this.mesh.visible = this.n > 0; };

  // ------------------------------------------------------------------ window view: layered parallax skyline + sky, contained in the window hole
  var VIEW_VS = 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
  var VIEW_FS = [
    'uniform sampler2D tN; uniform sampler2D tM; uniform sampler2D tF;',
    'uniform float uNight; uniform float uDay; uniform float uLit; uniform float uTime; uniform float uSunY; uniform float uGlow;',
    'uniform vec3 uHor; uniform vec3 uZen; uniform vec3 uSun; uniform vec3 uBN; uniform vec3 uBM; uniform vec3 uBF;',
    'uniform vec3 uYel; uniform vec3 uCy; uniform vec3 uMag; uniform vec3 uPaper; uniform vec3 uInk;',
    'varying vec3 vW;',
    'float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }',
    'vec4 lay(sampler2D t, float u, float v){ if (u < 0.0 || u > 1.0 || v < 0.0 || v > 1.0) return vec4(0.0); return texture2D(t, vec2(u, v)); }',
    'vec3 bld(vec4 s, vec3 base, float b){',
    '  vec3 c = base;',
    '  if (s.g > 0.002) {',
    '    if (s.g < uLit) { vec3 wc = s.b < 0.3 ? uYel : (s.b < 0.7 ? uCy : uMag); c = mix(base, wc, b); }',
    '    else c = mix(base, uPaper, 0.12 * uDay);',
    '  }',
    '  return c;',
    '}',
    'void main(){',
    '  vec3 rd = normalize(vW - cameraPosition);',
    '  float iz = 1.0 / max(0.12, -rd.z);',
    '  vec2 par = clamp(rd.xy * iz, vec2(-2.5), vec2(2.5));',
    '  float wu = (vW.x + 0.75) / 1.5, wv = (vW.y - 1.0) / 1.3;',
    '  vec2 sp = vec2(wu * 1.5 + par.x * 0.45, wv * 1.3 - par.y * 0.3);',
    '  float sv = clamp(wv - par.y * 0.2, 0.0, 1.0);',
    '  vec3 sky = mix(uHor, uZen, smoothstep(0.08, 0.95, sv));',
    '  float dd = length(fract(sp * 13.0) - 0.5); float rad = (1.0 - sv) * 0.48;',
    '  sky = mix(sky, mix(uHor, uMag, 0.45), (1.0 - smoothstep(rad - 0.06, rad + 0.06, dd)) * 0.5 * (1.0 - sv));',
    '  vec2 sg = sp * 9.0; vec2 si = floor(sg); float sh = h21(si); vec2 so = fract(sg) - 0.5 - (vec2(h21(si + 1.3), h21(si + 2.7)) - 0.5) * 0.6;',
    '  float star = step(0.88, sh) * (1.0 - smoothstep(0.04, 0.12, length(so)));',
    '  float tw = 0.6 + 0.4 * sin(floor(uTime * 12.0) / 12.0 * 3.0 + sh * 40.0);',
    '  sky = mix(sky, uPaper, star * tw * uNight * smoothstep(0.3, 0.7, sv));',
    '  vec2 mc = vec2(1.08, uSunY * 1.3); float mr = mix(0.17, 0.24, uDay); float md = length(sp - mc);',
    '  float halo = 1.0 - smoothstep(mr, mr * 3.0, md);',
    '  float hd = length(fract(sp * 22.0) - 0.5);',
    '  sky = mix(sky, mix(uSun, uPaper, 0.3), halo * (1.0 - smoothstep(halo * 0.45 - 0.05, halo * 0.45 + 0.05, hd)) * (0.35 + 0.35 * uDay));',
    '  if (md < mr) {',
    '    float cres = smoothstep(mr * 0.8, mr * 1.02, length(sp - mc - vec2(mr * 0.5, mr * 0.25)));',
    '    float lit = mix(cres, 1.0, max(uDay, 1.0 - uNight));',
    '    float md2 = length(fract(sp * 40.0) - 0.5);',
    '    vec3 shade = mix(sky, uSun, (1.0 - smoothstep(0.2, 0.32, md2)) * 0.35);',
    '    sky = mix(sky, mix(shade, uSun, lit), 1.0 - smoothstep(mr - 0.015, mr, md));',
    '  }',
    '  vec3 c = sky;',
    '  vec4 f = lay(tF, (vW.x + par.x * 18.0) / 30.0 + 0.5, (wv + par.y * 0.06 - 0.12) / 0.89);',
    '  if (f.r > 0.5) c = bld(f, uBF, 0.5);',
    '  vec4 m = lay(tM, (vW.x + par.x * 7.0) / 14.0 + 0.5, (wv + par.y * 0.04 + 0.02) / 0.89);',
    '  if (m.r > 0.5) c = bld(m, uBM, 0.8);',
    '  vec4 n = lay(tN, (vW.x + par.x * 2.5) / 7.0 + 0.5, wv + par.y * 0.02 + 0.24);',
    '  if (n.r > 0.5) {',
    '    vec4 nu = lay(tN, (vW.x + par.x * 2.5) / 7.0 + 0.5, wv + par.y * 0.02 + 0.235);',
    '    c = bld(n, uBN, 1.0) + uMag * (nu.r < 0.5 ? 0.45 : 0.0) * (0.4 + 0.6 * uNight);',
    '  }',
    '  c += uYel * uGlow * 0.35 * (1.0 - wv);',
    '  gl_FragColor = vec4(c, 1.0);',
    '}'].join('\n');

  // ------------------------------------------------------------------ post pass
  var POST_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  var POST_FS = [
    'precision highp float;',
    'uniform sampler2D tColor; uniform sampler2D tDepth;',
    'uniform vec2 uRes; uniform float uDpr; uniform float uTime; uniform float uSeed; uniform float uGlitch;',
    'uniform float uInvert; uniform float uFade; uniform float uCheap;',
    'uniform float uAberr; uniform float uHasDepth; uniform float uNear; uniform float uFar;',
    'uniform vec3 uInk; uniform vec3 uPaper; uniform vec3 uMag; uniform vec3 uCyan;',
    'varying vec2 vUv;',
    'float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }',
    'float lin(float z){ float n = z * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - n * (uFar - uNear)); }',
    'float dAt(vec2 uv){ return lin(texture2D(tDepth, uv).x); }',
    'void main(){',
    '  vec2 uv = vUv; float g = uGlitch;',
    '  if (g > 0.001) {',
    '    float rows = 14.0 + floor(30.0 * h21(vec2(uSeed, 3.1)));',
    '    float band = floor(uv.y * rows);',
    '    if (h21(vec2(band, uSeed)) < 0.45 * g) uv.x += (h21(vec2(band, uSeed + 1.7)) - 0.5) * 0.16 * g;',
    '  }',
    '  vec2 c = uv - 0.5; float e2 = dot(c, c);',
    '  vec2 px = 1.0 / uRes;',
    '  vec3 col;',
    '  if (uCheap > 0.5) { col = texture2D(tColor, uv).rgb; }',
    '  else {',
    '    vec2 ab = c * (uAberr * (0.35 + e2 * 3.5) + 0.035 * g) + vec2(1.4, -0.9) * px * uDpr;',
    '    col.r = texture2D(tColor, uv + ab).r; col.g = texture2D(tColor, uv).g; col.b = texture2D(tColor, uv - ab).b;',
    '  }',
    '  float L = dot(col, vec3(0.299, 0.587, 0.114));',
    '  vec2 fc = gl_FragCoord.xy / uDpr;',
    '  float cs = 5.0;',
    '  float a = 0.5236; mat2 R = mat2(cos(a), -sin(a), sin(a), cos(a));',
    '  float d = length(fract(R * fc / cs) - 0.5);',
    '  float dark = clamp((0.8 - L) / 0.62, 0.0, 1.0);',
    '  float rad = min(0.46, 0.5 * sqrt(dark));',
    '  float dot1 = 1.0 - smoothstep(rad - 0.08, rad + 0.08, d);',
    '  vec3 sat = clamp(mix(vec3(L), col, 1.35), 0.0, 1.0);',
    '  col = mix(col, sat * 0.42 + uInk * 0.2, dot1 * 0.75 * step(0.03, dark));',
    '  float bright = clamp((L - 0.66) / 0.34, 0.0, 1.0);',
    '  float d2 = length(fract(R * R * fc / (cs * 0.9)) - 0.5);',
    '  float r2 = bright * 0.4;',
    '  col = mix(col, mix(col, uPaper, 0.55), (1.0 - smoothstep(r2 - 0.07, r2 + 0.07, d2)) * bright);',
    '  if (uCheap < 0.5) {',
    '    float deep = clamp((0.15 - L) / 0.1, 0.0, 1.0);',
    '    float hat = step(0.66, fract((fc.x - fc.y) / 4.5));',
    '    col = mix(col, col * 0.4, hat * deep * 0.7);',
    '  }',
    '  if (uHasDepth > 0.5) {',
    '    vec2 o = px * uDpr * 1.1;',
    '    float d0 = dAt(uv);',
    '    float s = dAt(uv - vec2(o.x, 0.0)) + dAt(uv + vec2(o.x, 0.0)) + dAt(uv + vec2(0.0, o.y)) + dAt(uv - vec2(0.0, o.y));',
    '    float lap = abs(s - 4.0 * d0) / max(d0, 0.001);',
    '    col = mix(col, uInk, smoothstep(0.02, 0.055, lap) * step(d0, uFar * 0.95) * 0.9);',
    '  }',
    '  float n = h21(floor(fc) + floor(uTime * 12.0) * vec2(17.0, 31.0));',
    '  col += (n - 0.5) * 0.06;',
    '  float v = smoothstep(0.5, 1.1, length(c * vec2(1.0, 0.85)) * 1.3);',
    '  col = mix(col, uInk, v * 0.5);',
    '  if (g > 0.001) {',
    '    float bh = h21(vec2(floor(uv.y * 36.0), uSeed + 9.0));',
    '    if (bh < g * 0.22) col = mix(col, bh < g * 0.11 ? uMag : uCyan, 0.4);',
    '    float blk = step(0.93, h21(floor(vec2(uv.x * 9.0, uv.y * 30.0)) + uSeed)) * g;',
    '    col = mix(col, vec3(col.b, col.r, col.g), blk);',
    '  }',
    '  col = mix(col, 1.0 - col, uInvert);',
    '  col = mix(col, uPaper, uFade);',
    '  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);',
    '}'].join('\n');

  // ------------------------------------------------------------------ init
  function init(canvas, opts) {
    if (ready) { if (opts) bindOpts(opts); return true; }
    try {
      if (typeof THREE === 'undefined' || !THREE || !THREE.WebGLRenderer) return false;
      if (!canvas || !canvas.getContext) return false;
      canvasEl = canvas;
      try { renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: false, alpha: false, powerPreference: 'high-performance' }); }
      catch (e) { renderer = null; }
      if (!renderer || !renderer.getContext()) { renderer = null; return false; }
      bindOpts(opts || {});
      TMP = {
        mv: new THREE.Vector3(), mn: new THREE.Vector3(), nm: new THREE.Matrix3(), sd: new THREE.Vector3(), sv: new THREE.Vector3(),
        ss: new THREE.Vector3(), v1: new THREE.Vector3(), v2: new THREE.Vector3(), size: new THREE.Vector2()
      };
      C.ink = new THREE.Color(INK); C.a = new THREE.Color(); C.b = new THREE.Color(); C.c = new THREE.Color();
      olShared.res.value = new THREE.Vector2(4, 4);
      try {
        var mq = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
        if (mq) { reduced = !!mq.matches; var onMq = function (e) { reduced = !!e.matches; }; if (mq.addEventListener) mq.addEventListener('change', onMq); else if (mq.addListener) mq.addListener(onMq); }
        var mc = window.matchMedia && window.matchMedia('(pointer: coarse)');
        isTouch = !!(mc && mc.matches) || ('ontouchstart' in window);
      } catch (e) { reduced = false; }
      renderer.setClearColor(new THREE.Color(INK), 1);
      renderer.info.autoReset = false;
      hasDepth = !!(renderer.capabilities.isWebGL2 || renderer.extensions.has('WEBGL_depth_texture'));
      var gd = new Uint8Array([88, 88, 88, 255, 172, 172, 172, 255, 255, 255, 255, 255]);
      gradTex = new THREE.DataTexture(gd, 3, 1, THREE.RGBAFormat);
      gradTex.minFilter = gradTex.magFilter = THREE.NearestFilter; gradTex.generateMipmaps = false; gradTex.needsUpdate = true;
      buildFixed();
      VC.toon = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: gradTex, vertexColors: true });
      VC.toonDS = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: gradTex, vertexColors: true, side: THREE.DoubleSide });
      VC.flat = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true });
      VC.glass = new THREE.MeshBasicMaterial({ color: new THREE.Color(mixHex(CYAN, '#ffffff', 0.6)), transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide });

      scene = new THREE.Scene();
      world = new THREE.Group(); scene.add(world);
      fx = new THREE.Group(); scene.add(fx);
      camera = new THREE.PerspectiveCamera(35, 1.6, 0.2, 60);
      raycaster = new THREE.Raycaster(); ndc = new THREE.Vector2();

      buildTextures();
      VC.glass.map = TX.shine; VC.glass.needsUpdate = true;
      buildLights();
      buildRoom();
      buildFX();
      buildPost();

      cam = { tgt: new THREE.Vector3(), az: 0, el: 0.5, dist: 9 };
      cur = { tgt: new THREE.Vector3(), az: 0, el: 0.5, dist: 9 };
      todCur = state.timeOfDay;
      ready = true;
      applyAll();
      focus('overview', { instant: true });
      bindInput();
      setupResize();
      canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); lost = true; }, false);
      canvas.addEventListener('webglcontextrestored', function () {
        lost = false;
        try { rt = null; redrawAll(false); makeRT(); gradTex.needsUpdate = true; } catch (e) { logErr(e); }
      }, false);
      document.addEventListener('visibilitychange', function () { lastT = nowS(); }, false);
      if (window.IntersectionObserver) {
        try { new IntersectionObserver(function (en) { offscreen = en.length ? !en[en.length - 1].isIntersecting : false; lastT = nowS(); }).observe(canvas); } catch (e) { offscreen = false; }
      }
      scene.updateMatrixWorld(true);
      refs.wooferW = new THREE.Vector3(); refs.woofer.getWorldPosition(refs.wooferW); refs.wooferW.z += 0.03;
      loadFonts();
      lastT = nowS();
      rafId = requestAnimationFrame(frame);
      return true;
    } catch (e) {
      logErr(e); ready = false;
      try { if (renderer) renderer.dispose(); } catch (e2) { /* ignore */ }
      renderer = null; return false;
    }
  }
  function bindOpts(o) {
    if (!o) return;
    if (typeof o.onPick === 'function' && pickCbs.indexOf(o.onPick) < 0) pickCbs.push(o.onPick);
    if (typeof o.onHover === 'function') hoverCb = o.onHover;
    if (o.quality === 'auto') gov.lock = null;
    else if (typeof o.quality === 'number' && isFinite(o.quality)) { gov.lock = clamp(Math.round(o.quality), 0, 3); gov.level = gov.lock; }
  }

  var TX = {};
  function buildTextures() {
    TX.wallA = canvasTex(1024, 512, function (x, w, h) {
      drawWall(x, w, h, 'wall', 3, [
        { x: 0.12, y: 0.12, text: 'THWIP', size: 46, color: YEL, rot: -0.1 },
        { x: 0.3, y: 0.82, text: 'ROOM 616', size: 36, color: CYAN, rot: 0.05 },
        { x: 0.04, y: 0.04, web: true, size: 120 },
        { x: 0.42, y: 0.2, star: true, size: 20, color: YEL },
        { x: 0.8, y: 0.86, spray: true, size: 55, color: MAG },
        { x: 0.62, y: 0.12, spider: true, size: 58, color: RED }
      ]);
    }, { palette: true, repeat: true, mip: true });
    TX.wallB = canvasTex(1024, 512, function (x, w, h) {
      drawWall(x, w, h, 'wall2', 11, [
        { x: 0.82, y: 0.12, text: 'NO SPOILERS', size: 34, color: YEL, rot: -0.06 },
        { x: 0.58, y: 0.84, text: 'GO HOME?', size: 36, color: MAG, rot: 0.08 },
        { x: 0.96, y: 0.04, web: true, size: 120 },
        { x: 0.66, y: 0.24, star: true, size: 22, color: CYAN },
        { x: 0.3, y: 0.86, spray: true, size: 60, color: CYAN }
      ]);
    }, { palette: true, repeat: true, mip: true });
    TX.floor = canvasTex(512, 512, drawFloor, { palette: true, repeat: true, mip: true, text: false });
    TX.rug = canvasTex(512, 512, drawRug, { palette: true, mip: true, text: false });
    TX.ceil = canvasTex(256, 214, drawCeiling, { palette: true, text: false });
    TX.shine = spriteTex(256, 256, function (g) {
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(0, 0, 256, 256);
      g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.moveTo(40, 256); g.lineTo(100, 256); g.lineTo(256, 100); g.lineTo(256, 40); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(130, 256); g.lineTo(148, 256); g.lineTo(256, 148); g.lineTo(256, 130); g.closePath(); g.fill();
    });
    TX.glow = spriteTex(128, 128, function (g) {
      var gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.3)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      halftone(g, 0, 0, 128, 128, 9, 0.5, 'rgba(255,255,255,0.8)', function (u, v) { return Math.max(0, 1 - Math.hypot(u - 0.5, v - 0.5) * 2.1) * 1.1; });
    });
    TX.blur = spriteTex(256, 256, function (g) {
      g.lineCap = 'round';
      for (var i = 0; i < 6; i++) {
        var rr = 50 + i * 13; g.strokeStyle = i % 2 ? 'rgba(255,255,255,0.85)' : INK; g.lineWidth = i % 2 ? 5 : 3;
        for (var k = 0; k < 5; k++) { g.beginPath(); g.arc(128, 128, rr, k * 1.2566 + i * 0.3, k * 1.2566 + i * 0.3 + 0.75); g.stroke(); }
      }
    });
    TX.frost = spriteTex(256, 224, function (g, w, h) {
      var r = rng(21); g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineCap = 'round';
      for (var i = 0; i < 110; i++) {
        var cx = i % 2 ? w : 0, cy = (i >> 1) % 2 ? h : 0, a = r() * 6.28, d = Math.pow(r(), 1.6) * 120, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d, L = 5 + r() * 14;
        g.lineWidth = 1 + r() * 2;
        for (var k = 0; k < 3; k++) { var b = a + k * 2.094; g.beginPath(); g.moveTo(x - Math.cos(b) * L, y - Math.sin(b) * L); g.lineTo(x + Math.cos(b) * L, y + Math.sin(b) * L); g.stroke(); }
      }
    });
    TX.burstLines = spriteTex(512, 512, function (g) {
      var r = rng(77); g.fillStyle = '#ffffff';
      for (var i = 0; i < 56; i++) {
        var a = i / 56 * 6.2832 + r() * 0.05, r0 = 120 + r() * 50, r1 = 200 + r() * 56, wdt = 0.018 + r() * 0.02;
        g.beginPath(); g.moveTo(256 + Math.cos(a - wdt) * r1, 256 + Math.sin(a - wdt) * r1); g.lineTo(256 + Math.cos(a) * r0, 256 + Math.sin(a) * r0); g.lineTo(256 + Math.cos(a + wdt) * r1, 256 + Math.sin(a + wdt) * r1); g.closePath(); g.fill();
      }
    });
    TX.burstStar = spriteTex(512, 512, function (g) {
      starPath(g, 256, 256, 236, 140, 16, 0, 5); g.fillStyle = '#ffffff'; g.fill();
      g.save(); g.clip(); halftone(g, 0, 0, 512, 512, 18, 0.5, rgba(INK, 0.45), function (u, v) { return Math.hypot(u - 0.5, v - 0.5) * 2.0; }); g.restore();
      starPath(g, 256, 256, 236, 140, 16, 0, 5); g.lineWidth = 14; g.strokeStyle = INK; g.stroke();
      starPath(g, 256, 256, 120, 80, 10, 0.3, 6); g.fillStyle = PAPER; g.fill();
    });
    TX.notes = [0, 1].map(function (kind) {
      return spriteTex(128, 128, function (g) {
        g.lineWidth = 8; g.strokeStyle = INK; g.fillStyle = '#ffffff';
        function head(x, y) { g.beginPath(); g.ellipse(x, y, 20, 14, -0.4, 0, 6.2832); g.fill(); g.stroke(); }
        if (kind) { g.beginPath(); g.moveTo(44, 96); g.lineTo(44, 24); g.lineTo(104, 14); g.lineTo(104, 86); g.lineWidth = 18; g.stroke(); g.lineWidth = 9; g.strokeStyle = '#fff'; g.stroke(); g.strokeStyle = INK; g.lineWidth = 8; head(30, 98); head(90, 88); }
        else { g.beginPath(); g.moveTo(64, 98); g.lineTo(64, 18); g.quadraticCurveTo(80, 40, 104, 46); g.lineWidth = 18; g.stroke(); g.lineWidth = 9; g.strokeStyle = '#fff'; g.stroke(); g.strokeStyle = INK; g.lineWidth = 8; head(48, 100); }
      });
    });
    TX.skyNear = skylineTex(101, 0.35, 0.8, 60, 150, [10, 14, 8, 10]);
    TX.skyMid = skylineTex(202, 0.3, 0.75, 40, 100, [6, 9, 6, 7]);
    TX.skyFar = skylineTex(303, 0.25, 0.7, 26, 70, [4, 5, 4, 5]);
  }

  // ------------------------------------------------------------------ lights
  function buildLights() {
    lights.amb = new THREE.AmbientLight(0xffffff, 0.4);
    lights.key = new THREE.DirectionalLight(0xffffff, 0.4); lights.key.position.set(4, 7, 6);
    lights.win = new THREE.DirectionalLight(0xffffff, 0.25); lights.win.position.set(0, 6, -6);
    lights.ceil = new THREE.PointLight(0xfff1d6, 0.5, 9, 1.3); lights.ceil.position.set(0, 2.35, 0.3);
    lights.lamp = new THREE.PointLight(0xffb45a, 0.6, 3.6, 1.5);
    lights.ring = new THREE.PointLight(0xff9a3c, 0, 10, 1); lights.ring.position.set(0, 1.9, -1.4);
    scene.add(lights.amb, lights.key, lights.win, lights.ceil, lights.lamp, lights.ring);
  }

  // ------------------------------------------------------------------ room
  function texMat(tex, o) {
    var m = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: gradTex, map: tex });
    if (o && o.side) m.side = o.side;
    return m;
  }
  function buildRoom() {
    var b, i;
    var floorM = texMat(TX.floor.tex), rugM = texMat(TX.rug.tex);
    var wallAM = texMat(TX.wallA.tex), wallBM = texMat(TX.wallB.tex);
    refs.texMats = [floorM, rugM, wallAM, wallBM];
    var FUV = { mode: 'xz', su: 1 / 6.4, ou: 0.5, sv: 1 / 6.4, ov: 0.5 };
    // floor + rug + static shadows (zone floor)
    b = new Builder('floor');
    b.box(-3.12, 3.12, -0.16, 0, -2.62, 2.5, floorM, 0, { uv: FUV });
    b.box(-1.2, 1.2, 0, 0.025, -0.3, 1.4, rugM, 0, { uv: { mode: 'xz', su: 1 / 2.4, ou: 0.5, sv: 1 / 1.7, ov: (1.4) / 1.7 } });
    var SH = [[-2.5, 0, 0.6, 1.12], [2.5, -0.1, 0.6, 1.12], [-2.36, -2.17, 0.72, 0.42], [2.36, -2.17, 0.72, 0.42], [-2.35, -1.45, 0.32, 0.32],
      [2.35, -1.45, 0.32, 0.32], [-2.71, 1.29, 0.3, 0.28], [1.76, -0.91, 0.28, 0.28], [0, -2.24, 0.62, 0.3], [2.68, 1.24, 0.36, 0.34]];
    for (i = 0; i < SH.length; i++) b.shadow(SH[i][0], SH[i][1], SH[i][2], SH[i][3], SH[i][0] > -1.2 && SH[i][0] < 1.2 && SH[i][1] > -0.3 && SH[i][1] < 1.4 ? 0.03 : 0.006);
    refs.floor = b.done();
    // ceiling (visible from below only)
    refs.ceilMat = new THREE.MeshBasicMaterial({ map: TX.ceil.tex });
    var ce = new THREE.Mesh(plane(6.24, 5.12), refs.ceilMat); ce.position.set(0, 2.995, -0.06); ce.rotation.x = Math.PI / 2; ce.raycast = noop;
    world.add(ce); refs.ceiling = ce;
    // back wall (window hole x[-0.75,0.75] y[1.0,2.3])
    var BUV = { mode: 'xy', su: 1 / 6.4, ou: 0.5, sv: 1 / 3, ov: 0 };
    b = new Builder(null);
    b.box(-3.12, -0.75, -0.16, 3, -2.62, -2.5, wallAM, 0, { uv: BUV });
    b.box(0.75, 3.12, -0.16, 3, -2.62, -2.5, wallBM, 0, { uv: BUV });
    b.box(-0.75, 0, -0.16, 1.0, -2.62, -2.5, wallAM, 0, { uv: BUV });
    b.box(0, 0.75, -0.16, 1.0, -2.62, -2.5, wallBM, 0, { uv: BUV });
    b.box(-0.75, 0, 2.3, 3, -2.62, -2.5, wallAM, 0, { uv: BUV });
    b.box(0, 0.75, 2.3, 3, -2.62, -2.5, wallBM, 0, { uv: BUV });
    b.box(-3.12, 3.12, 3.0, 3.04, -2.64, -2.48, 'trim', 0.01);
    b.box(-3.0, 3.0, 0, 0.1, -2.5, -2.475, 'trim', 0.005, { ol: false });
    b.box(0.98, 1.52, 1.36, 2.09, -2.5, -2.47, 'trim', 0.008);
    b.box(-1.49, -1.01, 1.55, 2.03, -2.5, -2.47, 'trim', 0.008);
    stringLights(b, [-2.95, 2.86, -2.46], [2.95, 2.86, -2.46], 16, 0);
    refs.wallBack = b.done();
    addPoster(refs.wallBack, 0.48, 0.67, [1.25, 1.725, -2.466], 0, 256, 356, drawPosterSpider);
    addPoster(refs.wallBack, 0.42, 0.42, [-1.25, 1.79, -2.466], 0, 256, 256, drawPosterPow);
    // left wall (side A)
    b = new Builder(null);
    b.box(-3.12, -3.0, -0.16, 3, -2.5, 2.5, wallAM, 0, { uv: { mode: 'zy', su: -1 / 6.4, ou: 0.5, sv: 1 / 3, ov: 0 } });
    b.box(-3.14, -2.98, 3.0, 3.04, -2.48, 2.5, 'trim', 0.01);
    b.box(-3.0, -2.975, 0, 0.1, -2.475, 2.5, 'trim', 0.005, { ol: false });
    b.box(-3.0, -2.97, 1.4, 2.1, -0.55, 0.35, 'trim', 0.008);
    stringLights(b, [-2.96, 2.86, -2.4], [-2.96, 2.86, 2.4], 13, 1);
    refs.wallL = b.done();
    addPoster(refs.wallL, 0.84, 0.64, [-2.966, 1.75, -0.1], Math.PI / 2, 256, 196, function (x, w, h) { drawPosterGraffiti(x, w, h, 1); }, true);
    // right wall (side B) with door hole z[1.5,2.4] y<2.15
    var RUV = { mode: 'zy', su: 1 / 6.4, ou: 0.5, sv: 1 / 3, ov: 0 };
    b = new Builder(null);
    b.box(3.0, 3.12, -0.16, 3, -2.5, 1.5, wallBM, 0, { uv: RUV });
    b.box(3.0, 3.12, -0.16, 3, 2.4, 2.5, wallBM, 0, { uv: RUV });
    b.box(3.0, 3.12, 2.15, 3, 1.5, 2.4, wallBM, 0, { uv: RUV });
    b.box(2.98, 3.14, 3.0, 3.04, -2.48, 2.5, 'trim', 0.01);
    b.box(2.975, 3.0, 0, 0.1, -2.475, 1.44, 'trim', 0.005, { ol: false });
    b.box(2.97, 3.12, 0, 2.21, 1.44, 1.5, 'trim', 0.008);
    b.box(2.97, 3.12, 0, 2.21, 2.4, 2.46, 'trim', 0.008);
    b.box(2.97, 3.12, 2.15, 2.21, 1.44, 2.46, 'trim', 0.008);
    b.box(2.97, 3.0, 1.4, 2.1, -0.65, 0.25, 'trim', 0.008);
    stringLights(b, [2.96, 2.86, -2.4], [2.96, 2.86, 1.3], 9, 2);
    refs.wallR = b.done();
    addPoster(refs.wallR, 0.84, 0.64, [2.966, 1.75, -0.2], -Math.PI / 2, 256, 196, function (x, w, h) { drawPosterGraffiti(x, w, h, 2); }, true);

    buildLED(); buildWindow(); buildAC(); buildFan(); buildCharger(); buildAlarm(); buildBeds(); buildDesks();
    buildLamp(); buildSpeaker(); buildDoor(); buildFridge(); buildDevices(); buildCushions(); buildClutter();
    buildPlants(); buildDivider(); buildSunPatch();
  }
  // window light thrown onto the floor: panes + halftone, additive; colour/length follow the time of day
  function buildSunPatch() {
    var tex = spriteTex(256, 256, function (g, w, h) {
      var gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(1, 'rgba(255,255,255,0.15)');
      g.fillStyle = gr; g.fillRect(8, 0, w - 16, h);
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000';
      g.fillRect(w / 2 - 7, 0, 14, h); g.fillRect(8, h * 0.48, w - 16, 14);
      g.globalCompositeOperation = 'source-over';
      halftone(g, 0, 0, w, h, 10, 0.5, 'rgba(255,255,255,0.55)', function (u, v) { return 0.25 + v * 0.5; });
    });
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 1, 1, 1, 0, 0, 1, 0]), 2));
    geo.setIndex([0, 2, 1, 1, 2, 3]);
    refs.sunMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5 });
    refs.sunPatch = new THREE.Mesh(geo, refs.sunMat); refs.sunPatch.raycast = noop; refs.sunPatch.renderOrder = 3; refs.sunPatch.frustumCulled = false;
    world.add(refs.sunPatch); refs.sunLen = -1;
  }
  function updateSunPatch(len, spread, colr, op) {
    refs.sunMat.color.copy(colr); refs.sunMat.opacity = op; refs.sunPatch.visible = op > 0.02;
    if (Math.abs(len - refs.sunLen) < 0.01) return;
    refs.sunLen = len;
    var a = refs.sunPatch.geometry.attributes.position.array, z0 = -2.48, z1 = z0 + len, y = 0.03, w0 = 0.72, w1 = 0.72 + spread;
    a[0] = -w0; a[1] = y; a[2] = z0; a[3] = w0; a[4] = y; a[5] = z0; a[6] = -w1; a[7] = y; a[8] = z1; a[9] = w1; a[10] = y; a[11] = z1;
    refs.sunPatch.geometry.attributes.position.needsUpdate = true;
  }
  // a sagging string of comic bulbs (flat, unlit) + wire, merged into the wall builder
  function stringLights(b, a, c, n, seed) {
    var pts = [];
    for (var i = 0; i <= n; i++) {
      var u = i / n, s = Math.sin(u * Math.PI * Math.max(2, Math.round(n / 5)));
      pts.push([lerp(a[0], c[0], u), a[1] - s * s * 0.12, lerp(a[2], c[2], u)]);
    }
    for (i = 0; i < n; i++) b.rod(pts[i], pts[i + 1], 0.006, 'trim', { ol: false });
    for (i = 1; i < n; i++) b.add(sph(0.032, 8, 6), 'sl' + ((i + seed) % 4), { p: [pts[i][0], pts[i][1] - 0.04, pts[i][2]], ol: false });
  }
  function addPoster(parent, w, h, p, ry, cw, ch, draw, palette) {
    var t = canvasTex(cw, ch, draw, { palette: !!palette });
    var m = new THREE.MeshToonMaterial({ map: t.tex, gradientMap: gradTex });
    var mesh = new THREE.Mesh(plane(w, h), m);
    mesh.position.set(p[0], p[1], p[2]); mesh.rotation.y = ry; parent.add(mesh);
    return mesh;
  }
  function infoPlane(parent, w, h, tex, alphaTest) {
    var m = new THREE.MeshBasicMaterial({ map: tex, transparent: !!alphaTest, alphaTest: alphaTest ? 0.5 : 0 });
    infoMats.push(m);
    var mesh = new THREE.Mesh(plane(w, h), m); parent.add(mesh);
    return mesh;
  }
  function buildLED() {
    function strip(parent, list) {
      var parts = [];
      for (var i = 0; i < list.length; i++) parts.push({ g: new THREE.BoxGeometry(list[i][3], 0.035, list[i][4]), m: mat4([list[i][0], list[i][1], list[i][2]]) });
      var geo = mergeParts(parts, false, false, false), nv = geo.attributes.position.count;
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
      var mesh = new THREE.Mesh(geo, refs.ledMat); mesh.raycast = noop;
      mesh.userData.segs = list.length; mesh.userData.per = 24; mesh.userData.offset = refs.ledMeshes.length * 7;
      parent.add(mesh); refs.ledMeshes.push(mesh);
    }
    refs.ledMat = new THREE.MeshBasicMaterial({ vertexColors: true }); refs.ledMeshes = [];
    var i, L = [];
    for (i = 0; i < 10; i++) L.push([-2.7 + i * 0.6, 2.95, -2.475, 0.56, 0.03]); strip(refs.wallBack, L);
    L = []; for (i = 0; i < 8; i++) L.push([-2.975, 2.95, -2.2 + i * 0.6, 0.03, 0.56]); strip(refs.wallL, L);
    L = []; for (i = 0; i < 6; i++) L.push([2.975, 2.95, -2.2 + i * 0.6, 0.03, 0.56]); strip(refs.wallR, L);
  }
  function curtainGeo(w, h, folds, depth, segs) {
    var g = new THREE.PlaneGeometry(w, h, segs, 1); g.translate(0, -h / 2, 0);
    var p = g.attributes.position;
    for (var i = 0; i < p.count; i++) { var u = p.getX(i) / w + 0.5; p.setZ(i, Math.sin(u * Math.PI * folds) * depth); }
    g.computeVertexNormals(); return g;
  }
  function buildWindow() {
    var b = new Builder('window');
    b.box(-0.8, 0.8, 2.3, 2.37, -2.64, -2.46, 'trim', 0.01);
    b.box(-0.8, -0.75, 1.0, 2.3, -2.64, -2.46, 'trim', 0.006);
    b.box(0.75, 0.8, 1.0, 2.3, -2.64, -2.46, 'trim', 0.006);
    b.box(-0.9, 0.9, 0.95, 1.02, -2.64, -2.3, 'cyan', 0.015);
    b.box(-0.75, 0.75, 2.24, 2.3, -2.56, -2.53, 'white', 0.006);
    b.box(-0.75, 0.75, 1.62, 1.68, -2.56, -2.53, 'white', 0.006);
    b.box(-0.75, -0.7, 1.62, 2.3, -2.56, -2.53, 'white', 0.006);
    b.box(0.7, 0.75, 1.62, 2.3, -2.56, -2.53, 'white', 0.006);
    b.box(-0.015, 0.015, 1.68, 2.24, -2.555, -2.535, 'white', 0.004);
    b.add(plane(1.4, 0.56), 'glass', { p: [0, 1.96, -2.545] });
    b.add(cyl(0.016, 0.016, 2.5, 8), 'trim', { p: [0, 2.44, -2.4], r: [0, 0, Math.PI / 2] });
    b.add(sph(0.035, 10, 8), 'accent', { p: [-1.26, 2.44, -2.4] });
    b.add(sph(0.035, 10, 8), 'accent', { p: [1.26, 2.44, -2.4] });
    b.box(-1.15, -1.11, 2.38, 2.48, -2.5, -2.4, 'trim', 0.005);
    b.box(1.11, 1.15, 2.38, 2.48, -2.5, -2.4, 'trim', 0.005);
    refs.window = b.done();
    viewMat = new THREE.ShaderMaterial({
      uniforms: {
        tN: { value: TX.skyNear }, tM: { value: TX.skyMid }, tF: { value: TX.skyFar },
        uNight: { value: 1 }, uDay: { value: 0 }, uLit: { value: 0.6 }, uTime: { value: 0 }, uSunY: { value: 0.75 }, uGlow: { value: 0 },
        uHor: { value: new THREE.Color(MAG) }, uZen: { value: new THREE.Color(INK) }, uSun: { value: new THREE.Color(PAPER) },
        uBN: { value: new THREE.Color(P.ink2) }, uBM: { value: new THREE.Color(P.ink3) }, uBF: { value: new THREE.Color(BLUE) },
        uYel: { value: new THREE.Color(YEL) }, uCy: { value: new THREE.Color(CYAN) }, uMag: { value: new THREE.Color(MAG) },
        uPaper: { value: new THREE.Color(PAPER) }, uInk: { value: new THREE.Color(INK) }
      }, vertexShader: VIEW_VS, fragmentShader: VIEW_FS
    });
    var view = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.3), viewMat);
    view.position.set(0, 1.65, -2.6); refs.window.add(view);
    // frost (cold AC) on the glass
    refs.frost = new THREE.Mesh(plane(1.5, 1.3), new THREE.MeshBasicMaterial({ map: TX.frost, transparent: true, opacity: 0, depthWrite: false }));
    refs.frost.position.set(0, 1.65, -2.47); refs.frost.raycast = noop; refs.frost.visible = false; refs.window.add(refs.frost);
    b = new Builder('window', refs.window);
    b.box(-0.75, 0.75, 1.6, 1.66, -2.52, -2.49, 'white', 0.006);
    b.box(-0.75, 0.75, 1.02, 1.08, -2.52, -2.49, 'white', 0.006);
    b.box(-0.75, -0.7, 1.02, 1.66, -2.52, -2.49, 'white', 0.006);
    b.box(0.7, 0.75, 1.02, 1.66, -2.52, -2.49, 'white', 0.006);
    b.box(-0.06, 0.06, 1.08, 1.105, -2.495, -2.48, 'trim', 0.004);
    b.add(plane(1.4, 0.52), 'glass', { p: [0, 1.34, -2.505] });
    refs.sash = b.done();
    var cg = curtainGeo(0.46, 1.48, 5, 0.035, 16);
    b = new Builder('window', refs.window); b.add(cg, 'accentDS', {}); refs.curtL = b.done(); refs.curtL.position.set(-1.0, 2.42, -2.38);
    b = new Builder('window', refs.window); b.add(cg, 'accentDS', {}); refs.curtR = b.done(); refs.curtR.position.set(1.0, 2.42, -2.38);
  }
  function buildAC() {
    var b = new Builder('ac');
    b.add(rbox(1.0, 0.3, 0.24, 0.05), 'white', { p: [0, 2.63, -2.37] });
    b.box(-0.44, 0.44, 2.49, 2.53, -2.27, -2.235, 'trim', 0.01);
    b.box(-0.46, 0.12, 2.69, 2.703, -2.252, -2.246, 'paper2', 0, { ol: false });
    b.box(-0.46, 0.12, 2.65, 2.663, -2.252, -2.246, 'paper2', 0, { ol: false });
    b.box(-0.5, 0.5, 2.745, 2.762, -2.255, -2.244, 'accent', 0, { ol: false });
    b.box(-0.04, 0.04, 2.46, 2.5, -2.4, -2.36, 'trim', 0.005);
    refs.ac = b.done();
    refs.acTex = canvasTex(128, 64, drawAC);
    var scr = infoPlane(refs.ac, 0.2, 0.1, refs.acTex.tex); scr.position.set(0.3, 2.62, -2.246);
  }
  function buildFan() {
    var b = new Builder('fan'), X = 0, Z = 0.3;
    b.add(cyl(0.1, 0.12, 0.05, 16), 'white', { p: [X, 2.97, Z] });
    b.add(cyl(0.018, 0.018, 0.34, 8), 'trim', { p: [X, 2.78, Z] });
    b.add(cyl(0.15, 0.16, 0.1, 20), 'trim', { p: [X, 2.58, Z] });
    b.add(cyl(0.166, 0.166, 0.025, 20), 'accent', { p: [X, 2.545, Z] });
    refs.fan = b.done();
    refs.fanBulbMat = new THREE.MeshBasicMaterial({ color: 0xfff1d6 });
    var bowl = new THREE.Mesh(new THREE.SphereGeometry(0.13, 18, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), refs.fanBulbMat);
    bowl.position.set(X, 2.535, Z); refs.fan.add(bowl);
    b = new Builder('fan', refs.fan);
    for (var k = 0; k < 4; k++) {
      var a = k * Math.PI / 2;
      b.add(rbox(0.62, 0.016, 0.15, 0.007), 'cyan', { p: [Math.cos(a) * 0.46, 0, Math.sin(a) * 0.46], r: [0.14, -a, 0, 'YXZ'] });
      b.add(rbox(0.2, 0.02, 0.04, 0.006), 'trim', { p: [Math.cos(a) * 0.16, 0.005, Math.sin(a) * 0.16], r: [0, -a, 0] });
    }
    b.add(cyl(0.06, 0.06, 0.04, 12), 'trim', { p: [0, 0.01, 0] });
    refs.blades = b.done(); refs.blades.position.set(X, 2.6, Z);
    var blur = new THREE.Mesh(new THREE.CircleGeometry(0.8, 32), new THREE.MeshBasicMaterial({ map: TX.blur, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    blur.rotation.x = -Math.PI / 2; blur.position.set(X, 2.585, Z); blur.raycast = noop; blur.visible = false;
    refs.fan.add(blur); refs.fanBlur = blur;
  }
  function tube(pts, r) {
    var v = []; for (var i = 0; i < pts.length; i++) v.push(new THREE.Vector3(pts[i][0], pts[i][1], pts[i][2]));
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(v), 24, r, 6, false);
  }
  function buildCharger() {
    var b = new Builder('charger');
    b.box(-0.55, 0.55, 0.62, 0.66, -2.46, -2.02, 'wood', 0.015);
    var lx = [-0.5, 0.5], lz = [-2.42, -2.06], i, j;
    for (i = 0; i < 2; i++) for (j = 0; j < 2; j++) b.add(cyl(0.02, 0.02, 0.62, 8), 'trim', { p: [lx[i], 0.31, lz[j]] });
    b.box(-0.5, 0.5, 0.18, 0.2, -2.44, -2.04, 'woodD', 0.008);
    b.add(rbox(0.36, 0.04, 0.08, 0.012), 'white', { p: [0, 0.68, -2.32] });
    var ox = [-0.12, -0.04, 0.04, 0.12];
    for (i = 0; i < 4; i++) b.box(ox[i] - 0.018, ox[i] + 0.018, 0.699, 0.704, -2.335, -2.305, 'trim', 0, { ol: false });
    b.box(0.15, 0.17, 0.698, 0.71, -2.335, -2.305, 'can', 0.003, { ol: false });
    b.add(tube([[0.18, 0.68, -2.33], [0.24, 0.6, -2.42], [0.3, 0.4, -2.47], [0.31, 0.27, -2.485]], 0.007), 'trim', {});
    b.box(0.25, 0.37, 0.2, 0.32, -2.5, -2.486, 'white', 0.005);
    refs.charger = b.done();
    b = new Builder('charger', refs.charger);
    b.add(tube([[-0.12, 0.706, -2.32], [-0.16, 0.745, -2.3], [-0.26, 0.72, -2.28], [-0.33, 0.672, -2.265], [-0.368, 0.668, -2.254]], 0.009), 'bedA', { ol: false });
    refs.cableA = b.done();
    b = new Builder('charger', refs.charger);
    b.add(tube([[0.12, 0.706, -2.32], [0.16, 0.745, -2.3], [0.26, 0.72, -2.28], [0.33, 0.672, -2.265], [0.367, 0.668, -2.255]], 0.009), 'bedB', { ol: false });
    refs.cableB = b.done();
    refs.noteTex = canvasTex(128, 128, drawNote);
    refs.note = infoPlane(refs.charger, 0.12, 0.12, refs.noteTex.tex, true);
    refs.note.position.set(0.2, 0.705, -2.25); refs.note.rotation.set(-0.6, 0.1, 0.06);
    refs.chargeGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glow, color: new THREE.Color(MAG), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    refs.chargeGlow.position.set(0, 0.75, -2.3); refs.chargeGlow.scale.set(0.9, 0.5, 1); refs.chargeGlow.visible = false; refs.chargeGlow.raycast = noop; refs.charger.add(refs.chargeGlow);
  }
  function buildAlarm() {
    var b = new Builder('alarm');
    b.box(-0.23, 0.23, 0.05, 0.5, -0.21, 0.21, 'wood', 0.02);
    var cx = [-0.2, 0.2], cz = [-0.18, 0.18], i, j;
    for (i = 0; i < 2; i++) for (j = 0; j < 2; j++) b.box(cx[i] - 0.025, cx[i] + 0.025, 0, 0.05, cz[j] - 0.025, cz[j] + 0.025, 'trim', 0.005);
    b.box(0.23, 0.245, 0.28, 0.46, -0.18, 0.18, 'woodD', 0.008);
    b.box(0.23, 0.245, 0.09, 0.25, -0.18, 0.18, 'woodD', 0.008);
    b.add(sph(0.018, 10, 8), 'accent', { p: [0.255, 0.37, 0] });
    b.add(sph(0.018, 10, 8), 'accent', { p: [0.255, 0.17, 0] });
    refs.nightA = b.done(); refs.nightA.position.set(-2.71, 0, 1.29); refs.nightARest = refs.nightA.position.clone();
    b = new Builder('alarm', refs.nightA);
    b.add(rbox(0.24, 0.11, 0.09, 0.025), 'yel', { p: [0, 0.07, 0] });
    b.add(sph(0.045, 12, 8), 'yel', { p: [-0.075, 0.13, 0], s: [1, 0.75, 1] });      // twin bells
    b.add(sph(0.045, 12, 8), 'yel', { p: [0.075, 0.13, 0], s: [1, 0.75, 1] });
    b.box(-0.04, 0.04, 0.124, 0.172, -0.015, 0.015, 'trim', 0.004);
    b.box(-0.1, -0.07, 0, 0.016, -0.03, 0.03, 'trim', 0.004);
    b.box(0.07, 0.1, 0, 0.016, -0.03, 0.03, 'trim', 0.004);
    refs.clock = b.done(); refs.clock.position.set(0.05, 0.5, -0.04); refs.clock.rotation.y = 0.75; refs.clock.scale.setScalar(1.35);
    refs.clockRest = { p: refs.clock.position.clone(), ry: 0.75 };
    refs.clockTex = canvasTex(256, 128, drawClock);
    refs.clockMat = new THREE.MeshBasicMaterial({ map: refs.clockTex.tex });
    var scr = new THREE.Mesh(plane(0.2, 0.08), refs.clockMat); scr.position.set(0, 0.07, 0.0456); refs.clock.add(scr);
    refs.snoozeTex = canvasTex(128, 128, drawSnooze);
    refs.snooze = infoPlane(refs.clock, 0.1, 0.1, refs.snoozeTex.tex, true);
    refs.snooze.position.set(0.18, 0.08, 0.03); refs.snooze.rotation.set(-0.2, 0, 0.12);
    refs.ringGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glow, color: new THREE.Color(YEL), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    refs.ringGlow.position.set(0.05, 0.6, 0); refs.ringGlow.scale.set(0.9, 0.9, 1); refs.ringGlow.visible = false; refs.ringGlow.raycast = noop; refs.nightA.add(refs.ringGlow);
  }
  function bed(zone, x0, x1, z0, z1, headZ, mk, mk2) {
    var b = new Builder(zone), xm = (x0 + x1) / 2, headFront = headZ > (z0 + z1) / 2, i, j;
    b.box(x0, x1, 0.08, 0.36, z0, z1, 'wood', 0.03);
    var LX = [x0 + 0.06, x1 - 0.06], LZ = [z0 + 0.06, z1 - 0.06];
    for (i = 0; i < 2; i++) for (j = 0; j < 2; j++) b.box(LX[i] - 0.035, LX[i] + 0.035, 0, 0.08, LZ[j] - 0.035, LZ[j] + 0.035, 'trim', 0.006);
    b.box(x0 + 0.02, x1 - 0.02, 0.36, 0.54, z0 + 0.02, z1 - 0.02, 'white', 0.06);
    var bz0 = headFront ? z0 : z0 + 0.48, bz1 = headFront ? z1 - 0.48 : z1, roomSide = x0 < 0 ? x1 : x0;
    b.box(x0, x1, 0.5, 0.6, bz0, bz1, mk, 0.05);
    b.box(roomSide - 0.03, roomSide + 0.03, 0.3, 0.58, bz0 + 0.02, bz1 - 0.02, mk, 0.015);
    for (var s = 0; s < 3; s++) { var sz = lerp(bz0 + 0.15, bz1 - 0.15, (s + 0.5) / 3); b.box(x0 - 0.004, x1 + 0.004, 0.596, 0.606, sz - 0.03, sz + 0.03, mk2, 0, { ol: false }); }
    var fz = headFront ? bz1 : bz0;
    b.box(x0 - 0.005, x1 + 0.005, 0.52, 0.63, fz - 0.11, fz + 0.11, mk2, 0.05);
    b.add(rbox(0.62, 0.13, 0.32, 0.06), 'white', { p: [xm, 0.62, headFront ? z1 - 0.24 : z0 + 0.24], r: [headFront ? -0.18 : 0.18, 0, 0] });
    if (headFront) b.box(x0, x1, 0.08, 0.66, z1, z1 + 0.06, 'wood', 0.025);
    else { b.box(x0, x1, 0.08, 1.0, z0 - 0.06, z0, 'wood', 0.025); b.box(x0 + 0.04, x1 - 0.04, 0.84, 0.95, z0 - 0.07, z0 - 0.055, mk2, 0.01); }
    return b;
  }
  function buildBeds() {
    var b = bed('bedA', -2.97, -2.03, -1.0, 1.0, 1.0, 'bedA', 'bedA2');
    b.add(sph(0.1, 12, 8), 'red', { p: [-2.25, 0.7, 0.7], s: [1, 0.85, 1] });   // plush doodle spider ball
    refs.bedA = b.done();
    b = bed('bedB', 2.03, 2.97, -1.1, 0.9, -1.1, 'bedB', 'bedB2');
    b.box(1.55, 1.97, 0.04, 0.48, -1.12, -0.7, 'wood', 0.02);
    b.box(1.6, 1.92, 0.26, 0.42, -0.7, -0.685, 'woodD', 0.008);
    b.add(sph(0.016, 10, 8), 'accent', { p: [1.76, 0.34, -0.675] });
    b.add(cyl(0.035, 0.032, 0.08, 12), 'bedB2', { p: [1.68, 0.52, -0.92] });
    b.add(rbox(0.16, 0.025, 0.12, 0.005), 'accent', { p: [1.84, 0.4925, -0.94], r: [0, 0.3, 0] });
    b.add(rbox(0.15, 0.022, 0.11, 0.005), 'bedA', { p: [1.84, 0.516, -0.95], r: [0, -0.15, 0] });
    refs.bedB = b.done();
  }
  function chairInto(b, x, z, ry, mk) {
    b.at(x, 0, z, ry);
    b.add(rbox(0.46, 0.07, 0.44, 0.03), mk, { p: [0, 0.47, 0] });
    b.add(rbox(0.44, 0.38, 0.06, 0.03), mk, { p: [0, 0.79, 0.21] });
    b.box(-0.02, 0.02, 0.5, 0.62, 0.17, 0.21, 'trim', 0.006);
    b.add(cyl(0.025, 0.025, 0.34, 8), 'trim', { p: [0, 0.28, 0] });
    b.add(rbox(0.5, 0.03, 0.05, 0.01), 'trim', { p: [0, 0.07, 0] });
    b.add(rbox(0.05, 0.03, 0.5, 0.01), 'trim', { p: [0, 0.07, 0] });
    var cp = [[0.23, 0], [-0.23, 0], [0, 0.23], [0, -0.23]];
    for (var i = 0; i < 4; i++) b.add(sph(0.028, 8, 6), 'trim', { p: [cp[i][0], 0.03, cp[i][1]] });
    b.base = null;
  }
  function shelfInto(b, x0, x1, side, seed) {
    b.box(x0, x1, 1.42, 1.46, -2.5, -2.28, 'wood', 0.01);
    b.box(x0 + 0.1, x0 + 0.12, 1.3, 1.42, -2.5, -2.34, 'trim', 0.004);
    b.box(x1 - 0.12, x1 - 0.1, 1.3, 1.42, -2.5, -2.34, 'trim', 0.004);
    var R = rng(seed), cols = ['bedA', 'bedB', 'accent', 'white', 'trim', 'bedA2', 'bedB2'], x = side < 0 ? x0 + 0.04 : x1 - 0.04;
    for (var i = 0; i < 9; i++) {
      var bw = 0.035 + R() * 0.03, bh = 0.15 + R() * 0.09, c = side < 0 ? x + bw / 2 : x - bw / 2;
      b.add(rbox(bw, bh, 0.15, 0.006), cols[i % cols.length], { p: [c, 1.46 + bh / 2, -2.4] });
      x += side < 0 ? bw + 0.004 : -(bw + 0.004);
    }
    b.add(rbox(0.035, 0.2, 0.15, 0.006), 'accent', { p: [x + (side < 0 ? 0.06 : -0.06), 1.555, -2.4], r: [0, 0, side < 0 ? -0.35 : 0.35] });
  }
  function deskInto(b, x0, x1, unitLeft) {
    b.box(x0, x1, 0.72, 0.76, -2.47, -1.87, 'wood', 0.015);
    var LX = [x0 + 0.04, x1 - 0.04], LZ = [-2.43, -1.91], i, j;
    for (i = 0; i < 2; i++) for (j = 0; j < 2; j++) b.box(LX[i] - 0.02, LX[i] + 0.02, 0, 0.72, LZ[j] - 0.02, LZ[j] + 0.02, 'trim', 0.006);
    var u0 = unitLeft ? x0 + 0.04 : x1 - 0.4, u1 = unitLeft ? x0 + 0.4 : x1 - 0.04;
    b.box(u0, u1, 0.06, 0.71, -2.44, -1.9, 'woodD', 0.015);
    b.box(u0 + 0.03, u1 - 0.03, 0.47, 0.475, -1.9, -1.885, 'trim', 0, { ol: false });
    b.box(u0 + 0.03, u1 - 0.03, 0.27, 0.275, -1.9, -1.885, 'trim', 0, { ol: false });
    b.box((u0 + u1) / 2 - 0.05, (u0 + u1) / 2 + 0.05, 0.58, 0.6, -1.89, -1.87, 'accent', 0.004);
    b.box((u0 + u1) / 2 - 0.05, (u0 + u1) / 2 + 0.05, 0.37, 0.39, -1.89, -1.87, 'accent', 0.004);
  }
  function buildDesks() {
    var b = new Builder('deskA');
    deskInto(b, -2.97, -1.75, false); shelfInto(b, -2.92, -1.85, -1, 11); chairInto(b, -2.35, -1.45, 0.18, 'bedA');
    refs.deskA = b.done();
    b = new Builder('deskB');
    deskInto(b, 1.75, 2.97, true); shelfInto(b, 1.85, 2.92, 1, 23); chairInto(b, 2.35, -1.45, -0.22, 'bedB');
    b.add(cyl(0.04, 0.036, 0.1, 12), 'accent', { p: [2.82, 0.81, -2.3] });
    b.add(new THREE.TorusGeometry(0.026, 0.008, 6, 12), 'accent', { p: [2.865, 0.815, -2.3] });
    refs.deskB = b.done();
    refs.papers = [];
    var PP = [[2.0, -2.33, 0.2], [2.66, -2.32, -0.3], [2.12, -2.27, -0.55]];
    for (var i = 0; i < PP.length; i++) {
      b = new Builder('deskB');
      b.add(rbox(0.21, 0.003, 0.29, 0), 'white', { p: [0, 0.0015, 0.145], ol: false });
      b.box(-0.07, 0.05, 0.0032, 0.0036, 0.06, 0.07, 'trim', 0, { ol: false });
      b.box(-0.07, 0.07, 0.0032, 0.0036, 0.1, 0.11, 'trim', 0, { ol: false });
      var g = b.done(); g.rotation.order = 'YXZ'; g.position.set(PP[i][0], 0.762 + i * 0.002, PP[i][1]); g.rotation.y = PP[i][2];
      refs.papers.push(g);
    }
    b = new Builder('deskA');
    b.add(rbox(0.22, 0.04, 0.16, 0.008), 'bedB', { p: [0, 0.02, 0], r: [0, 0.1, 0] });
    b.add(rbox(0.2, 0.036, 0.15, 0.008), 'accent', { p: [0.01, 0.058, 0], r: [0, -0.15, 0] });
    b.add(rbox(0.21, 0.04, 0.15, 0.008), 'bedA', { p: [-0.005, 0.096, 0.005], r: [0, 0.25, 0] });
    b.add(rbox(0.012, 0.03, 0.12, 0.002), 'white', { p: [0.1, 0.02, 0], r: [0, 0.1, 0] });
    refs.books = b.done(); refs.books.position.set(-2.78, 0.76, -2.0);
  }
  function buildLamp() {
    var b = new Builder('lamp');
    var base = [-2.8, 0.76, -2.32], J0 = [-2.8, 0.79, -2.32], J1 = [-2.72, 1.12, -2.3], J2 = [-2.56, 1.2, -2.18];
    var tgt = new THREE.Vector3(-2.45, 0.76, -2.0);
    b.add(cyl(0.08, 0.09, 0.03, 16), 'accent', { p: [base[0], base[1] + 0.015, base[2]] });
    b.rod(J0, J1, 0.012, 'trim'); b.rod(J1, J2, 0.012, 'trim');
    b.add(sph(0.022, 8, 6), 'trim', { p: J1 }); b.add(sph(0.024, 8, 6), 'trim', { p: J2 });
    var head = new THREE.Vector3(J2[0], J2[1], J2[2]), d = tgt.clone().sub(head).normalize();
    var q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().negate());
    var hc = head.clone().addScaledVector(d, 0.05);
    b.add(cyl(0.035, 0.095, 0.13, 16, true), 'accentDS', { p: [hc.x, hc.y, hc.z], r: q });
    b.add(cyl(0.036, 0.036, 0.03, 12), 'accent', { p: [head.x, head.y, head.z], r: q });
    refs.lampG = b.done();
    refs.lampBulbMat = new THREE.MeshBasicMaterial({ color: 0xffd08a });
    var bp = head.clone().addScaledVector(d, 0.075);
    var bulb = new THREE.Mesh(sph(0.034, 12, 8), refs.lampBulbMat); bulb.position.copy(bp); refs.lampG.add(bulb);
    lights.lamp.position.copy(head.clone().addScaledVector(d, 0.16));
    var len = tgt.distanceTo(bp);
    refs.beamMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(YEL), transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    var cone = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.34, len, 24, 1, true), refs.beamMat);
    cone.quaternion.copy(q); cone.position.copy(bp.clone().addScaledVector(d, len / 2)); cone.raycast = noop; refs.lampG.add(cone);
    refs.haloMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(YEL), transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending });
    var halo = new THREE.Mesh(circle(), refs.haloMat); halo.rotation.x = -Math.PI / 2; halo.scale.set(0.36, 0.3, 1);
    halo.position.set(tgt.x, 0.763, tgt.z); halo.raycast = noop; refs.lampG.add(halo);
    refs.studyGlow = [cone, halo];
    refs.lampGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glow, color: new THREE.Color(YEL), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    refs.lampGlow.position.copy(bp); refs.lampGlow.scale.set(0.55, 0.55, 1); refs.lampGlow.raycast = noop; refs.lampG.add(refs.lampGlow);
  }
  function buildSpeaker() {
    var b = new Builder('speaker');
    b.add(rbox(0.2, 0.32, 0.18, 0.03), 'mag', { p: [0, 0.16, 0] });
    b.add(rbox(0.17, 0.29, 0.012, 0.004), 'dark', { p: [0, 0.16, 0.088], ol: false });
    b.add(new THREE.TorusGeometry(0.026, 0.006, 6, 16), 'metal', { p: [0, 0.255, 0.096] });
    b.add(sph(0.016, 10, 8), 'dark', { p: [0, 0.255, 0.094] });
    refs.speaker = b.done(); refs.speaker.position.set(-1.98, 0.76, -2.3); refs.speaker.rotation.y = 0.35;
    b = new Builder('speaker', refs.speaker);
    b.add(new THREE.TorusGeometry(0.062, 0.011, 8, 22), 'metal', { p: [0, 0, 0] });
    b.add(cyl(0.056, 0.022, 0.03, 18, true), 'darkDS', { p: [0, 0, -0.008], r: [Math.PI / 2, 0, 0], ol: false });
    b.add(sph(0.022, 10, 8), 'cyan', { p: [0, 0, -0.004] });
    refs.woofer = b.done(); refs.woofer.position.set(0, 0.12, 0.096);
    b = new Builder('speaker');
    b.add(new THREE.TorusGeometry(0.085, 0.011, 6, 18, Math.PI), 'trim', { p: [0, 0.045, 0] });
    b.add(cyl(0.045, 0.045, 0.035, 16), 'bedA', { p: [0.085, 0.045, 0], r: [0, 0, Math.PI / 2] });
    b.add(cyl(0.045, 0.045, 0.035, 16), 'bedA', { p: [-0.085, 0.045, 0], r: [0, 0, Math.PI / 2] });
    b.add(cyl(0.038, 0.038, 0.012, 16), 'dark', { p: [0.064, 0.045, 0], r: [0, 0, Math.PI / 2] });
    b.add(cyl(0.038, 0.038, 0.012, 16), 'dark', { p: [-0.064, 0.045, 0], r: [0, 0, Math.PI / 2] });
    refs.headphones = b.done(); refs.headphones.position.set(-2.1, 0.76, -1.99); refs.headphones.rotation.y = 0.5;
  }
  function buildDoor() {
    var b = new Builder('door');
    b.box(3.02, 3.07, 0, 2.15, 1.5, 2.4, 'mag', 0.012);
    b.box(3.012, 3.02, 1.2, 1.95, 1.62, 2.28, 'red', 0.004);
    b.box(3.012, 3.02, 0.2, 1.0, 1.62, 2.28, 'red', 0.004);
    b.add(sph(0.03, 10, 8), 'yel', { p: [2.99, 1.0, 1.62] });
    b.box(2.95, 2.975, 0.985, 1.012, 1.6, 1.74, 'metal', 0.006);
    b.box(3.0, 3.02, 0.94, 1.06, 1.595, 1.645, 'metal', 0.004);
    refs.door = b.done();
    refs.signTex = canvasTex(256, 384, drawSign);
    refs.sign = infoPlane(refs.door, 0.17, 0.255, refs.signTex.tex, true);
    refs.sign.position.set(2.944, 0.88, 1.665); refs.sign.rotation.order = 'YXZ'; refs.sign.rotation.y = -Math.PI / 2; refs.sign.rotation.x = 0.04;
  }
  function buildFridge() {
    var b = new Builder('fridge');
    b.box(2.4, 2.96, 0.04, 0.86, 0.98, 1.5, 'white', 0.04);
    b.box(2.393, 2.4, 0.62, 0.626, 1.0, 1.48, 'trim', 0, { ol: false });
    b.box(2.37, 2.392, 0.3, 0.56, 1.42, 1.45, 'trim', 0.006);
    b.box(2.37, 2.392, 0.66, 0.8, 1.42, 1.45, 'trim', 0.006);
    b.box(2.44, 2.92, 0, 0.04, 1.02, 1.46, 'trim', 0.006);
    b.add(rbox(0.22, 0.12, 0.16, 0.02), 'can', { p: [2.68, 0.92, 1.2], r: [0, 0.3, 0] });
    b.add(cyl(0.035, 0.035, 0.12, 12), 'bedB', { p: [2.6, 0.92, 1.4] });
    refs.fridge = b.done();
    b = new Builder('fridge', refs.fridge);
    b.box(2.392, 2.398, 0.06, 0.6, 1.228, 1.252, 'accent', 0, { ol: false });
    b.box(2.392, 2.398, 0.64, 0.84, 1.228, 1.252, 'accent', 0, { ol: false });
    refs.fridgeSplit = b.done();
    refs.fridgeTex = canvasTex(256, 128, drawFridge, { palette: true });
    refs.fridgeLabel = infoPlane(refs.fridge, 0.34, 0.17, refs.fridgeTex.tex, true);
    refs.fridgeLabel.position.set(2.388, 0.42, 1.235); refs.fridgeLabel.rotation.y = -Math.PI / 2;
  }
  function buildDevices() {
    var defs = [
      { kind: 'phone', zone: 'charger', parent: refs.charger, p: [-0.36, 0.66, -2.17], ry: 0.12 },
      { kind: 'phone', zone: 'charger', parent: refs.charger, p: [0.36, 0.66, -2.17], ry: -0.1 },
      { kind: 'tablet', zone: 'deskA', parent: null, p: [-2.42, 0.76, -2.08], ry: 0.2 },
      { kind: 'laptop', zone: 'deskB', parent: null, p: [2.36, 0.76, -2.2], ry: -0.12 },
      { kind: 'bank', zone: 'charger', parent: refs.charger, p: [0.0, 0.66, -2.12], ry: 0.3 },
      { kind: 'watch', zone: 'alarm', parent: refs.nightA, p: [-0.15, 0.5, 0.15], ry: 0.4 }
    ];
    refs.devices = [];
    var flat = [-Math.PI / 2, 0, 0];
    for (var i = 0; i < defs.length; i++) {
      var d = defs[i], b = new Builder(d.zone, d.parent);
      if (d.kind === 'phone') {
        b.add(rbox(0.085, 0.012, 0.17, 0.006), 'trim', { p: [0, 0.006, 0] });
        b.add(plane(0.07, 0.148), 'glowScreen', { p: [0, 0.0125, 0], r: flat });
        b.add(rbox(0.014, 0.004, 0.014, 0), 'ledG', { p: [0.028, 0.013, -0.078] });
      } else if (d.kind === 'tablet') {
        b.add(rbox(0.24, 0.012, 0.17, 0.008), 'dark', { p: [0, 0.006, 0] });
        b.add(plane(0.215, 0.145), 'glowScreen', { p: [0, 0.0125, 0], r: flat });
      } else if (d.kind === 'laptop') {
        var th = -0.25, hz = -0.115, hy = 0.016;
        b.add(rbox(0.34, 0.016, 0.23, 0.006), 'metal', { p: [0, 0.008, 0] });
        b.add(rbox(0.28, 0.003, 0.1, 0), 'trim', { p: [0, 0.017, -0.02], ol: false });
        var lc = [0, hy + 0.11 * Math.cos(th), hz + 0.11 * Math.sin(th)];
        b.add(rbox(0.34, 0.22, 0.012, 0.006), 'metal', { p: lc, r: [th, 0, 0] });
        var nrm = [0, -Math.sin(th), Math.cos(th)];
        b.add(plane(0.3, 0.18), 'glowScreen', { p: [0, lc[1] + nrm[1] * 0.0068, lc[2] + nrm[2] * 0.0068], r: [th, 0, 0] });
      } else if (d.kind === 'bank') {
        b.add(rbox(0.07, 0.022, 0.13, 0.008), 'accent', { p: [0, 0.011, 0] });
        b.add(rbox(0.012, 0.004, 0.03, 0), 'ledG', { p: [0, 0.023, 0.04] });
      } else {
        b.add(rbox(0.022, 0.006, 0.12, 0.003), 'trim', { p: [0, 0.003, 0] });
        b.add(rbox(0.042, 0.012, 0.05, 0.006), 'dark', { p: [0, 0.009, 0] });
        b.add(plane(0.032, 0.04), 'glowScreen', { p: [0, 0.0152, 0], r: flat });
      }
      var g = b.done(); g.position.set(d.p[0], d.p[1], d.p[2]); g.rotation.y = d.ry;
      refs.devices.push(g);
    }
  }
  function buildCushions() {
    var PP = [[-0.62, 0.3], [0.64, 0.32], [-0.36, 1.15], [0.52, 1.12]], M = ['bedA', 'bedB', 'accent', 'cyan'];
    var b = new Builder('floor');
    for (var i = 0; i < 4; i++) {
      b.at(PP[i][0], 0, PP[i][1], i * 1.3);
      b.add(sph(0.3, 18, 12), M[i], { p: [0, 0.2, 0], s: [1, 0.62, 1] });
      b.add(sph(0.12, 10, 8), M[i], { p: [0.05, 0.36, -0.04], s: [1, 0.5, 1] });
      b.shadow(0, 0, 0.34, 0.34, 0.034);
      b.mark();
    }
    b.base = null; refs.cushions = b.done();
  }
  function buildClutter() {
    var items = [];
    function item(thr, x, z, ry, fn) { items.push({ thr: thr, x: x, z: z, ry: ry, fn: fn }); }
    var ico = new THREE.IcosahedronGeometry(0.05, 0);
    item(9, -1.6, -1.55, 0, function (b) { b.add(ico, 'white', { p: [0, 0.045, 0] }); b.add(ico, 'white', { p: [0.22, 0.04, 0.3], s: [0.85, 0.85, 0.85] }); b.shadow(0, 0, 0.06, 0.06); b.shadow(0.22, 0.3, 0.05, 0.05); });
    item(7, -1.3, -0.55, 0.6, function (b) { b.add(cyl(0.033, 0.033, 0.12, 12), 'can', { p: [0, 0.033, 0], r: [0, 0, Math.PI / 2] }); b.add(cyl(0.03, 0.03, 0.006, 12), 'metal', { p: [0.062, 0.033, 0], r: [0, 0, Math.PI / 2] }); b.shadow(0, 0, 0.08, 0.04); });
    item(6, -1.75, 0.55, -0.4, function (b) { b.add(rbox(0.15, 0.03, 0.055, 0.012), 'white', { p: [0, 0.015, 0] }); b.add(rbox(0.06, 0.032, 0.056, 0.012), 'bedB', { p: [-0.05, 0.016, 0] }); b.add(rbox(0.15, 0.03, 0.055, 0.012), 'white', { p: [0.05, 0.015, 0.09], r: [0, 0.7, 0] }); });
    item(5, -1.7, -0.2, 0.3, function (b) { b.add(sph(0.16, 12, 8), 'bedB2', { p: [0, 0.06, 0], s: [1.3, 0.45, 1] }); b.add(sph(0.13, 12, 8), 'white', { p: [0.08, 0.12, 0.05], s: [1.2, 0.45, 1] }); b.add(sph(0.11, 12, 8), 'bedA2', { p: [-0.07, 0.16, -0.02], s: [1.3, 0.45, 1] }); b.shadow(0, 0, 0.24, 0.17); });
    item(4, -1.35, 1.78, 0.25, function (b) { b.add(rbox(0.42, 0.05, 0.42, 0.01), 'card', { p: [0, 0.025, 0] }); b.add(rbox(0.42, 0.012, 0.42, 0.005), 'card', { p: [0, 0.075, -0.03], r: [-0.18, 0, 0] }); b.add(cyl(0.08, 0.08, 0.004, 16), 'can', { p: [0, 0.087, -0.03], r: [-0.18, 0, 0], ol: false }); b.shadow(0, 0, 0.26, 0.26); });
    item(3, -0.95, -1.2, -0.3, function (b) { b.add(rbox(0.21, 0.003, 0.29, 0), 'white', { p: [0, 0.002, 0] }); b.add(rbox(0.21, 0.003, 0.29, 0), 'white', { p: [0.15, 0.005, 0.1], r: [0, 0.8, 0] }); b.add(rbox(0.21, 0.003, 0.29, 0), 'white', { p: [-0.12, 0.008, 0.18], r: [0, -0.5, 0] }); });
    item(2, 1.35, 0.45, 0, function (b) { b.add(cyl(0.033, 0.033, 0.12, 12), 'can', { p: [0, 0.06, 0] }); b.add(cyl(0.033, 0.033, 0.12, 12), 'can', { p: [0.09, 0.06, 0.04] }); b.shadow(0.045, 0.02, 0.1, 0.07); });
    item(1, -0.7, 2.05, 0.4, function (b) { b.add(rbox(0.36, 0.02, 0.4, 0.008), 'accent', { p: [0, 0.01, 0] }); b.add(rbox(0.16, 0.018, 0.12, 0.007), 'accent', { p: [0.22, 0.01, -0.12], r: [0, -0.5, 0] }); b.add(rbox(0.16, 0.018, 0.12, 0.007), 'accent', { p: [-0.22, 0.01, -0.12], r: [0, 0.5, 0] }); });
    item(0.5, -2.2, 1.95, 0, function (b) { b.add(sph(0.22, 14, 10), 'dark', { p: [0, 0.22, 0], s: [1, 1.1, 1] }); b.add(cyl(0.03, 0.05, 0.08, 8), 'dark', { p: [0, 0.47, 0] }); b.add(rbox(0.1, 0.02, 0.03, 0.006), 'accent', { p: [0, 0.45, 0] }); b.shadow(0, 0, 0.24, 0.24); });
    // extra Room-Verse junk: a sock + a pizza box on side B
    item(8, 1.2, -0.6, 0.9, function (b) { b.add(rbox(0.08, 0.04, 0.22, 0.015), 'mag', { p: [0, 0.02, 0] }); b.add(rbox(0.08, 0.04, 0.1, 0.015), 'mag', { p: [0.03, 0.02, 0.13], r: [0, 0.8, 0] }); });
    item(2.5, 1.55, 1.75, -0.3, function (b) { b.add(rbox(0.42, 0.05, 0.42, 0.01), 'card', { p: [0, 0.025, 0] }); b.add(cyl(0.12, 0.12, 0.004, 16), 'red', { p: [0, 0.052, 0], ol: false }); b.shadow(0, 0, 0.26, 0.26); });
    // one merged mesh (+ hull), items sorted messiest-last: showing those with thr > tidiness is a prefix draw range
    items.sort(function (a, c) { return c.thr - a.thr; });
    var b = new Builder('floor');
    for (var i = 0; i < items.length; i++) { b.at(items[i].x, 0, items[i].z, items[i].ry); items[i].fn(b); b.mark(); }
    b.base = null; refs.clutter = b.done(); refs.clutterThr = items.map(function (it) { return it.thr; });
  }
  function showFirst(g, k) {
    var R = g.userData.ranges, n = clamp(k, 0, R.length);
    g.visible = n > 0; if (!n) return;
    if (g.userData.toonMesh) g.userData.toonMesh.geometry.setDrawRange(0, R[n - 1].toon);
    if (g.userData.hullMesh) g.userData.hullMesh.geometry.setDrawRange(0, Math.max(R[n - 1].ol, 0));
  }
  function plant(zone, parent, p, seed) {
    var b = new Builder(zone, parent);
    b.add(cyl(0.065, 0.05, 0.12, 12), 'pot', { p: [0, 0.06, 0] });
    b.add(cyl(0.072, 0.072, 0.022, 12), 'pot', { p: [0, 0.115, 0] });
    b.add(cyl(0.06, 0.06, 0.012, 12), 'woodD', { p: [0, 0.124, 0], ol: false });
    var R = rng(seed);
    for (var i = 0; i < 6; i++) {
      var a = i / 6 * Math.PI * 2 + R() * 0.4, tilt = 0.35 + R() * 0.35;
      b.add(sph(0.05, 8, 6), i % 2 ? 'green' : 'green2', { p: [Math.cos(a) * 0.045, 0.2 + R() * 0.05, Math.sin(a) * 0.045], r: [Math.sin(a) * tilt, 0, -Math.cos(a) * tilt], s: [0.55, 1.7, 0.32] });
    }
    var g = b.done(); g.position.set(p[0], p[1], p[2]); return g;
  }
  function buildPlants() {
    refs.plants = [plant('window', refs.window, [0.56, 1.02, -2.39], 5), plant('deskA', null, [-2.05, 1.46, -2.38], 9), plant('deskB', null, [2.05, 1.46, -2.38], 13)];
  }
  function buildDivider() {
    var b = new Builder('divider');
    for (var z = -2.45; z < 2.4; z += 0.34) {
      var z1 = Math.min(z + 0.22, 2.45), onRug = (z + z1) / 2 > -0.32 && (z + z1) / 2 < 1.42;
      b.box(-0.025, 0.025, 0, onRug ? 0.036 : 0.008, z, z1, 'white', 0.003, { ol: false });
    }
    refs.tape = b.done();
    b = new Builder('divider');
    b.box(-0.03, 0.03, 2.9, 2.94, -2.45, 2.1, 'trim', 0.01);
    b.box(-0.008, 0.008, 2.94, 2.995, -2.2, -2.15, 'trim', 0);
    b.box(-0.008, 0.008, 2.94, 2.995, 1.8, 1.85, 'trim', 0);
    refs.divider = b.done();
    var cg = curtainGeo(4.4, 2.75, 9, 0.16, 54);
    b = new Builder('divider', refs.divider); b.add(cg, 'curtain2DS', { r: [0, Math.PI / 2, 0] });
    refs.dividerCurtain = b.done(); refs.dividerCurtain.position.set(0, 2.88, -0.15);
  }

  // ------------------------------------------------------------------ fx
  function buildFX() {
    refs.windS = new Streaks(48, INK, 0.85);
    refs.coldS = new Streaks(40, mixHex(CYAN, '#ffffff', 0.4), 0.9);
    refs.warmS = new Streaks(64, mixHex(RED, YEL, 0.45), 0.85);
    refs.rings = [];
    var rg = new THREE.RingGeometry(0.86, 1.0, 40);
    for (var i = 0; i < 3; i++) {
      var m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: new THREE.Color(i === 1 ? CYAN : MAG), transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }));
      m.raycast = noop; m.renderOrder = 6; m.visible = false; fx.add(m); refs.rings.push(m);
    }
    refs.notes = [];
    var nc = [MAG, CYAN, YEL, MAG];
    for (var k = 0; k < 4; k++) {
      var s = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.notes[k % 2], color: new THREE.Color(nc[k]), transparent: true, depthWrite: false }));
      s.visible = false; s.renderOrder = 7; fx.add(s); refs.notes.push(s);
    }
  }
  function buildPost() {
    postMat = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: null }, tDepth: { value: null }, uRes: { value: new THREE.Vector2(4, 4) }, uDpr: { value: 1 },
        uTime: { value: 0 }, uSeed: { value: 0 }, uGlitch: { value: 0 }, uInvert: { value: 0 }, uFade: { value: 0 }, uCheap: { value: 0 },
        uAberr: { value: 0.0035 }, uHasDepth: { value: 0 }, uNear: { value: camera.near }, uFar: { value: camera.far },
        uInk: { value: new THREE.Color(INK) }, uPaper: { value: new THREE.Color(PAPER) }, uMag: { value: new THREE.Color(MAG) }, uCyan: { value: new THREE.Color(CYAN) }
      }, vertexShader: POST_VS, fragmentShader: POST_FS, depthTest: false, depthWrite: false
    });
    var quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat); quad.frustumCulled = false;
    postScene = new THREE.Scene(); postScene.add(quad);
    postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }

  // ------------------------------------------------------------------ sizing + quality governor
  var LEVELS = [{ s: 1, depth: 1, cheap: 0 }, { s: 0.8, depth: 1, cheap: 0 }, { s: 0.65, depth: 0, cheap: 0 }, { s: 0.65, depth: 0, cheap: 1 }];
  function setupResize() {
    if (typeof ResizeObserver !== 'undefined') {
      try { var ro = new ResizeObserver(function () { resize(); }); ro.observe(canvasEl); if (canvasEl.parentElement) ro.observe(canvasEl.parentElement); } catch (e) { /* ignore */ }
    }
    window.addEventListener('resize', resize, false);
    resize(true);
  }
  function measure() {
    var r = canvasEl.getBoundingClientRect(), w = r.width, h = r.height;
    if ((w < 2 || h < 2) && canvasEl.parentElement) { var pr = canvasEl.parentElement.getBoundingClientRect(); w = pr.width; h = pr.height; }
    return { w: Math.round(w), h: Math.round(h) };
  }
  function resize(force) {
    if (!renderer) return;
    var m = measure();
    if (m.w < 2 || m.h < 2) return;
    var small = Math.min(m.w, m.h) < 600 || isTouch;
    var base = Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2);
    var L = LEVELS[gov.level], pr = Math.max(0.5, base * L.s);
    if (!force && m.w === cssW && m.h === cssH && Math.abs(pr - renderer.getPixelRatio()) < 1e-3 && rt) return;
    cssW = m.w; cssH = m.h; dprBase = base; gov.scale = L.s;
    if (!canvasEl.style.width) canvasEl.style.width = '100%';
    if (!canvasEl.style.height) canvasEl.style.height = '100%';
    renderer.setPixelRatio(pr); renderer.setSize(cssW, cssH, false);
    camera.aspect = cssW / cssH; camera.updateProjectionMatrix();
    makeRT();
    olShared.base = clamp(cssH / 300, 1.7, 3.0);
    for (var k in outlineMats) if (Object.prototype.hasOwnProperty.call(outlineMats, k)) outlineMats[k].uniforms.uThick.value = olShared.base;
  }
  function makeRT() {
    renderer.getDrawingBufferSize(TMP.size);
    var bw = Math.max(1, Math.floor(TMP.size.x)), bh = Math.max(1, Math.floor(TMP.size.y)), pr = renderer.getPixelRatio();
    if (rt) rt.dispose();
    rt = new THREE.WebGLRenderTarget(bw, bh, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, depthBuffer: true, stencilBuffer: false });
    var useDepth = hasDepth && LEVELS[gov.level].depth;
    if (useDepth) { rt.depthTexture = new THREE.DepthTexture(bw, bh); rt.depthTexture.type = THREE.UnsignedIntType; }
    var u = postMat.uniforms;
    u.tColor.value = rt.texture; u.tDepth.value = useDepth ? rt.depthTexture : null; u.uHasDepth.value = useDepth ? 1 : 0;
    u.uRes.value.set(bw, bh); u.uDpr.value = pr; u.uCheap.value = LEVELS[gov.level].cheap;
    olShared.res.value.set(bw, bh); olShared.dpr.value = pr;
  }
  function governor(rawDt) {
    var ms = rawDt * 1000;
    if (ms <= 0 || ms > 250) return;              // ignore stalls / tab switches
    gov.ema += (ms - gov.ema) * 0.08;
    if (gov.lock !== null) return;
    if (gov.ema > 26 && gov.level < 3) { gov.slowT += rawDt; gov.fastT = 0; if (gov.slowT > 1.5) { gov.level++; gov.slowT = 0; gov.ema = 18; resize(true); } }
    else if (gov.ema < 13 && gov.level > 0) { gov.fastT += rawDt; gov.slowT = 0; if (gov.fastT > 8) { gov.level--; gov.fastT = 0; resize(true); } }
    else { gov.slowT = Math.max(0, gov.slowT - rawDt * 0.5); }
  }

  // ------------------------------------------------------------------ input
  function bindInput() {
    var c = canvasEl;
    c.style.touchAction = 'none';
    c.addEventListener('pointerdown', onDown, false);
    c.addEventListener('pointermove', onMove, false);
    c.addEventListener('pointerup', onUp, false);
    c.addEventListener('pointercancel', onUp, false);
    c.addEventListener('pointerleave', function () { if (pCount === 0) { c.style.cursor = 'grab'; setHover(null); } }, false);
    c.addEventListener('wheel', onWheel, { passive: false });
    c.addEventListener('contextmenu', function (e) { e.preventDefault(); }, false);
    c.style.cursor = 'grab';
  }
  function stopTween() { tween = null; cam.tgt.copy(cur.tgt); cam.az = cur.az; cam.el = cur.el; cam.dist = cur.dist; }
  function clampCam() { cam.az = clamp(cam.az, -45 * D2R, 45 * D2R); cam.el = clamp(cam.el, 15 * D2R, 60 * D2R); cam.dist = clamp(cam.dist, 1.8, 14); }
  function pinchDist() { var ids = Object.keys(pointers); if (ids.length < 2) return 0; var a = pointers[ids[0]], b = pointers[ids[1]]; return Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y)); }
  function onDown(e) {
    if (!ready) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    try { canvasEl.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    pointers[e.pointerId] = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: 0, touch: e.pointerType !== 'mouse' };
    pCount = Object.keys(pointers).length;
    if (pCount >= 2) { multi = true; pinchD = pinchDist(); }
    lastInteract = time;
  }
  function onMove(e) {
    if (!ready) return;
    var p = pointers[e.pointerId];
    if (!p) {
      if (e.pointerType === 'mouse' && time - lastHover > 0.08) { lastHover = time; setHover(pickZone(e.clientX, e.clientY)); }
      return;
    }
    var dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    p.moved = Math.max(p.moved, Math.sqrt((p.x - p.sx) * (p.x - p.sx) + (p.y - p.sy) * (p.y - p.sy)));
    var thr = p.touch ? 10 : 6;
    if (pCount === 1 && !multi) {
      if (p.moved >= thr && mode !== 'intro') {
        if (tween) stopTween();
        cam.az -= dx * 0.0065; cam.el += dy * 0.005; canvasEl.style.cursor = 'grabbing';
      }
    } else if (pCount >= 2) {
      if (tween) stopTween();
      var d = pinchDist(); if (pinchD > 0 && d > 0) cam.dist *= pinchD / d; pinchD = d;
    }
    clampCam(); lastInteract = time;
  }
  function onUp(e) {
    if (!ready) return;
    var p = pointers[e.pointerId];
    delete pointers[e.pointerId];
    pCount = Object.keys(pointers).length;
    try { canvasEl.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    if (p && e.type === 'pointerup' && !multi && p.moved < (p.touch ? 10 : 6)) {
      var z = pickZone(e.clientX, e.clientY);
      if (z) {
        if (p.touch) { setHover(z); timers.push({ at: time + 0.6, fn: function () { if (hoverZone === z) setHover(null); } }); }
        for (var i = 0; i < pickCbs.length; i++) { try { pickCbs[i](z); } catch (err2) { logErr(err2); } }
      }
    }
    if (pCount === 0) { multi = false; pinchD = 0; canvasEl.style.cursor = hoverZone ? 'pointer' : 'grab'; }
    else if (pCount >= 2) pinchD = pinchDist();
    lastInteract = time;
  }
  function onWheel(e) {
    if (!ready) return;
    e.preventDefault();
    if (mode === 'intro') return;
    if (tween) stopTween();
    var dy = e.deltaY; if (e.deltaMode === 1) dy *= 16; else if (e.deltaMode === 2) dy *= 400;
    cam.dist *= Math.exp(clamp(dy, -200, 200) * 0.0012); clampCam(); lastInteract = time;
  }
  function pickZone(cx, cy) {
    var r = canvasEl.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return null;
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera); raycaster.camera = camera;
    var hits = raycaster.intersectObjects(world.children, true);
    for (var i = 0; i < hits.length; i++) {
      var o = hits[i].object, zone = null, vis = true;
      while (o) { if (!o.visible) { vis = false; break; } if (!zone && o.userData && o.userData.zone) zone = o.userData.zone; o = o.parent; }
      if (!vis) continue;
      return zone;
    }
    return null;
  }
  function setHover(z) {
    if (z === hoverZone) return;
    hoverZone = z;
    if (canvasEl && pCount === 0) canvasEl.style.cursor = z ? 'pointer' : 'grab';
    if (hoverCb) { try { hoverCb(z); } catch (e) { logErr(e); } }
  }

  // ------------------------------------------------------------------ state API
  function sanitize(k, v) {
    if (Object.prototype.hasOwnProperty.call(NUMS, k)) {
      var n = typeof v === 'boolean' ? (v ? 1 : 0) : (typeof v === 'string' ? parseFloat(v) : Number(v));
      if (typeof n !== 'number' || !isFinite(n)) return undefined;
      var r = NUMS[k]; n = clamp(n, r[0], r[1]);
      if (r[2] === 1) n = Math.round(n); else if (r[2] === 0.5) n = Math.round(n * 2) / 2;
      return n;
    }
    if (BOOLS[k]) { if (v === 'false' || v === '0' || v === 'off' || v === 'no' || v === '') return false; return !!v; }
    if (ENUMS[k]) return ENUMS[k].indexOf(v) >= 0 ? v : undefined;
    if (k === 'alarmTime') {
      var m = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(String(v)); if (!m) return undefined;
      var hh = +m[1], mm = +m[2]; if (hh > 23 || mm > 59) return undefined;
      return (hh < 10 ? '0' : '') + hh + ':' + m[2];
    }
    return undefined;
  }
  function set(k, v) {
    if (typeof k !== 'string' || !Object.prototype.hasOwnProperty.call(DEFAULTS, k)) return;
    var nv = sanitize(k, v); if (nv === undefined) return;
    var ov = state[k]; if (ov === nv) return;
    state[k] = nv;
    if (!ready) return;
    try { applyKey(k); autoPopFor(k, ov, nv); } catch (e) { logErr(e); }
  }
  function setMany(obj) { if (!obj || typeof obj !== 'object') return; for (var k in obj) if (Object.prototype.hasOwnProperty.call(obj, k)) set(k, obj[k]); }
  function get() { return copyInto({}, state); }
  function setPalette(p) {
    if (!p || typeof p !== 'object') return;
    var changed = false;
    for (var k in PAL_DEF) {
      if (!Object.prototype.hasOwnProperty.call(PAL_DEF, k) || !isHex(p[k])) continue;
      var hex = p[k].toLowerCase(); if (hex.length === 4) hex = '#' + hex[1] + hex[1] + hex[2] + hex[2] + hex[3] + hex[3];
      if (pal[k] !== hex) { pal[k] = hex; changed = true; }
    }
    if (!changed || !ready) return;
    try { repaintVC(); paletteDirty = true; } catch (e) { logErr(e); }
  }
  function onPick(cb) { if (typeof cb === 'function' && pickCbs.indexOf(cb) < 0) pickCbs.push(cb); }
  function highlight(zone) { highlightZone = (zone && zone !== 'overview' && ZONES.indexOf(zone) >= 0) ? zone : null; }
  function focus(zone, opts) {
    if (!ready) return;
    var f = FRAMES[zone]; if (!f) return;
    focusZone = zone;
    var to = { tgt: new THREE.Vector3(f.t[0], f.t[1], f.t[2]), az: f.az * D2R, el: f.el * D2R, dist: f.d };
    if (opts && opts.instant) {
      tween = null;
      cam.tgt.copy(to.tgt); cam.az = to.az; cam.el = to.el; cam.dist = to.dist;
      cur.tgt.copy(to.tgt); cur.az = to.az; cur.el = to.el; cur.dist = to.dist;
    } else tween = { from: { tgt: cur.tgt.clone(), az: cur.az, el: cur.el, dist: cur.dist }, to: to, t0: time, dur: reduced ? 0.45 : 0.9 };
    if (mode === 'intro' && zone !== 'overview') mode = 'explore';
    lastInteract = time;
  }
  function setMode(m) {
    if (['intro', 'explore', 'result'].indexOf(m) < 0) return;
    mode = m;
    if (ready && m !== 'explore') focus('overview');
  }
  function applyAll() { for (var k in DEFAULTS) if (Object.prototype.hasOwnProperty.call(DEFAULTS, k)) applyKey(k); }
  function applyKey(k) {
    var i;
    switch (k) {
      case 'acTemp': refs.acTex.redraw(); break;
      case 'lightTone': for (i = 0; i < refs.ledMeshes.length; i++) refs.ledMeshes[i].visible = state.lightTone === 'rgb'; break;
      case 'charger': case 'devices':
        for (i = 0; i < refs.devices.length; i++) refs.devices[i].visible = i < state.devices;
        refs.cableA.visible = state.devices >= 1;
        refs.cableB.visible = state.charger === 'shared' && state.devices >= 2;
        refs.note.visible = state.charger === 'ask';
        break;
      case 'alarmTime': case 'alarmMode': refs.clockTex.redraw(); break;
      case 'snooze': refs.snooze.visible = state.snooze > 0; if (state.snooze > 0) refs.snoozeTex.redraw(); break;
      case 'headphones': refs.headphones.visible = !!state.headphones; break;
      case 'guests': showFirst(refs.cushions, state.guests); break;
      case 'tidiness': var nc = 0; for (i = 0; i < refs.clutterThr.length; i++) if (state.tidiness < refs.clutterThr[i]) nc++; showFirst(refs.clutter, nc); break;
      case 'shareFood': refs.fridgeSplit.visible = !state.shareFood; refs.fridgeTex.redraw(); break;
      case 'divider': refs.divider.visible = !!state.divider; break;
      case 'doorSign': refs.sign.visible = state.doorSign !== 'none'; if (state.doorSign !== 'none') refs.signTex.redraw(); break;
      case 'plants': for (i = 0; i < refs.plants.length; i++) refs.plants[i].visible = i < state.plants; break;
      case 'studyMode': refs.books.visible = !!state.studyMode; break;
      default: break;
    }
  }
  function autoPop(text, zone, color) { if (time - lastAutoPop < 0.6) return; lastAutoPop = time; pop(text, zone, { color: color }); }
  var GREEN = mixHex(CYAN, YEL, 0.5), ORANGE = mixHex(RED, YEL, 0.45);
  function autoPopFor(k, ov, nv) {
    switch (k) {
      case 'fanSpeed': if (nv > ov) autoPop(nv >= 4 ? 'WHIRRRR!' : 'WHIRR!', 'fan', CYAN); else if (nv === 0) autoPop('CLICK.', 'fan', YEL); break;
      case 'acTemp':
        if (nv < ov && nv < 22) autoPop('BRRR!', 'ac', CYAN); else if (nv > ov && nv > 27) autoPop('SIZZLE!', 'ac', ORANGE); else autoPop('BEEP!', 'ac', YEL);
        break;
      case 'windowOpen': autoPop(nv ? 'WHOOSH!' : 'THUNK!', 'window', nv ? CYAN : YEL); break;
      case 'mainLight': autoPop(nv ? 'CLICK!' : 'CLACK!', 'fan', YEL); break;
      case 'lightTone': autoPop(nv === 'rgb' ? 'GLOW!' : 'TINK!', 'lamp', nv === 'cool' ? CYAN : (nv === 'rgb' ? MAG : YEL)); break;
      case 'charger': autoPop(nv === 'shared' ? 'BZZT!' : (nv === 'ask' ? 'HEY!' : 'MINE!'), 'charger', nv === 'mine' ? MAG : YEL); break;
      case 'devices': if (nv > ov) autoPop('BZZT!', 'charger', YEL); break;
      case 'alarmTime': autoPop('BEEP!', 'alarm', MAG); break;
      case 'snooze': if (nv > ov) autoPop('SNOOZE!', 'alarm', CYAN); break;
      case 'music': if (nv > ov) autoPop(nv >= 7 ? 'BOOM!' : 'THUMP!', 'speaker', MAG); break;
      case 'headphones': if (nv) autoPop('CLICK!', 'speaker', CYAN); break;
      case 'guests': if (nv > ov) autoPop('KNOCK KNOCK!', 'door', YEL); break;
      case 'tidiness': if (nv < ov && nv <= 3) autoPop('UGH!', 'floor', GREEN); else if (nv > ov && nv >= 8) autoPop('SPARKLE!', 'floor', CYAN); break;
      case 'shareFood': autoPop(nv ? 'YUM!' : 'MINE!', 'fridge', nv ? YEL : MAG); break;
      case 'divider': autoPop('SHHHK!', 'divider', YEL); break;
      case 'doorSign': if (nv === 'dnd') autoPop('SHH!', 'door', MAG); else if (nv === 'sleeping') autoPop('ZZZ...', 'door', CYAN); else if (nv === 'welcome') autoPop('HI!', 'door', YEL); break;
      case 'plants': if (nv > ov) autoPop('SPROUT!', nv === 1 ? 'window' : (nv === 2 ? 'deskA' : 'deskB'), GREEN); break;
      case 'studyMode': if (nv) autoPop('FOCUS!', 'deskA', YEL); break;
      default: break;
    }
  }

  // ------------------------------------------------------------------ pops / ring / glitch / burst
  function pop(text, zone, opts) {
    if (!ready) return;
    try {
      text = String(text == null ? '' : text).toUpperCase().slice(0, 24); if (!text) return;
      var a = ANCHOR[zone] || ANCHOR.overview, color = (opts && isHex(opts.color)) ? opts.color : YEL;
      var tex = makePopTexture(text, color, hashStr(text) + Math.floor(Math.random() * 1e6));
      var mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
      var sp = new THREE.Sprite(mat); sp.renderOrder = 1000; sp.position.set(a[0], a[1], a[2]); sp.scale.set(0.001, 0.001, 1);
      fx.add(sp);
      var rot = (Math.random() - 0.5) * 0.35; mat.rotation = rot;
      pops.push({ sp: sp, mat: mat, tex: tex, t0: time, base: new THREE.Vector3(a[0], a[1], a[2]), rot: rot });
      while (pops.length > 6) killPop(0);
    } catch (e) { logErr(e); }
  }
  function killPop(i) { var p = pops[i]; pops.splice(i, 1); fx.remove(p.sp); p.mat.dispose(); p.tex.dispose(); }
  function ring() {
    if (!ready) return;
    var m = state.alarmMode;
    ringState = { mode: m, t0: time, dur: 2.2 };
    timers = timers.filter(function (t) { return !t.ring; });
    if (m === 'sound') {
      pop('BRRRING!', 'alarm', { color: YEL });
      timers.push({ ring: 1, at: time + 0.75, fn: function () { pop('BRRRING!', 'alarm', { color: MAG }); } });
      timers.push({ ring: 1, at: time + 1.5, fn: function () { pop('BRRRING!', 'alarm', { color: CYAN }); } });
    } else if (m === 'vibrate') {
      pop('BZZZ BZZZ', 'alarm', { color: CYAN });
      timers.push({ ring: 1, at: time + 1.1, fn: function () { pop('BZZZ BZZZ', 'alarm', { color: MAG }); } });
    } else {
      pop('RISE!', 'window', { color: YEL });
      timers.push({ ring: 1, at: time + 1.0, fn: function () { pop('SHINE!', 'alarm', { color: ORANGE }); } });
    }
    refs.clockTex.redraw();
  }
  function glitch(ms) {
    if (!ready) return;
    ms = Number(ms); if (!isFinite(ms) || ms <= 0) ms = 450;
    glitchState = { t0: time, dur: clamp(ms, 60, 4000) / 1000 };
  }
  function burst(zone, cssColor) {
    if (!ready) return;
    var a = ANCHOR[zone] || ANCHOR.overview, c;
    try { c = new THREE.Color(isHex(cssColor) ? cssColor : (ZCOL[zone] || MAG)); } catch (e) { c = new THREE.Color(MAG); }
    function mk(tex, colr, ro) {
      var s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: colr, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false }));
      s.position.set(a[0], a[1], a[2]); s.scale.set(0.01, 0.01, 1); s.renderOrder = ro; fx.add(s); return s;
    }
    bursts.push({ t0: time, ink: mk(TX.burstLines, new THREE.Color(INK), 998), lines: mk(TX.burstLines, c, 999), star: mk(TX.burstStar, c, 999), dur: 0.8 });
    while (bursts.length > 3) killBurst(0);
    if (!reduced) { shakeState = { t0: time, dur: 0.45 }; glitch(260); }
  }
  function killBurst(i) { var B = bursts[i]; bursts.splice(i, 1); [B.ink, B.lines, B.star].forEach(function (s) { fx.remove(s); s.material.dispose(); }); }
  function screenPos(zone) {
    if (!ready) return { x: 0, y: 0, visible: false };
    var a = ANCHOR[zone] || ANCHOR.overview, v = TMP.v1.set(a[0], a[1], a[2]);
    var vc = TMP.v2.copy(v).applyMatrix4(camera.matrixWorldInverse), front = vc.z < 0;
    v.project(camera);
    return { x: (v.x + 1) / 2 * cssW, y: (1 - v.y) / 2 * cssH, visible: front && v.x >= -1 && v.x <= 1 && v.y >= -1 && v.y <= 1 };
  }

  // ------------------------------------------------------------------ frame loop
  function frame() {
    rafId = requestAnimationFrame(frame);
    var t = nowS(), raw = t - lastT, dt = clamp(raw, 0, 0.1);
    lastT = t;
    if (document.hidden || lost || !ready || offscreen) return;
    governor(raw);
    time += dt;
    var si = Math.floor(time * 12), stepped = si !== stepIdx;
    if (stepped) stepIdx = si;
    try { update(dt, stepped); } catch (e) { logErr(e); }
    try {
      renderer.info.reset();
      renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, camera);
      stats.calls = renderer.info.render.calls; stats.triangles = renderer.info.render.triangles;
      renderer.setRenderTarget(null); renderer.render(postScene, postCam);
      stats.calls += 1;
    } catch (e2) { logErr(e2); }
  }
  function update(dt, stepped) {
    for (var i = timers.length - 1; i >= 0; i--) if (time >= timers[i].at) { var fn = timers[i].fn; timers.splice(i, 1); try { fn(); } catch (e) { logErr(e); } }
    if (paletteDirty && stepped) { paletteDirty = false; redrawAll(true); }
    // ease the displayed time of day (shortest way round the clock)
    var dT = ((state.timeOfDay - todCur + 36) % 24) - 12;
    todCur = (todCur + dT * (1 - Math.exp(-dt * (reduced ? 8 : 2.2))) + 24) % 24;
    updateCamera(dt);
    updateLighting(stepped);
    updateAnims(dt, stepped);
    updatePops(stepped);
    updateBursts();
    updateRing(stepped);
    updateGlitch(stepped);
    if (stepped) updateHighlight();
  }
  function fitK() { var a = camera.aspect || 1.6; return a < 1.55 ? Math.min(Math.pow(1.55 / a, 0.85), 2.2) : 1; }
  function updateCamera(dt) {
    if (tween) {
      var p = clamp((time - tween.t0) / tween.dur, 0, 1), e = easeInOut(p);
      cam.tgt.lerpVectors(tween.from.tgt, tween.to.tgt, e);
      cam.az = lerp(tween.from.az, tween.to.az, e); cam.el = lerp(tween.from.el, tween.to.el, e); cam.dist = lerp(tween.from.dist, tween.to.dist, e);
      cur.tgt.copy(cam.tgt); cur.az = cam.az; cur.el = cam.el; cur.dist = cam.dist;
      if (p >= 1) tween = null;
    } else {
      var k = 1 - Math.exp(-dt * 9);
      cur.tgt.lerp(cam.tgt, k); cur.az += (cam.az - cur.az) * k; cur.el += (cam.el - cur.el) * k; cur.dist += (cam.dist - cur.dist) * k;
    }
    var idle = !reduced && !tween && pCount === 0 && (time - lastInteract > 4);
    swayAmt += ((idle ? 1 : 0) - swayAmt) * (1 - Math.exp(-dt * (idle ? 0.8 : 4)));
    var kw = 1 - Math.exp(-dt * 1.5);
    modeW.intro += ((mode === 'intro' && !reduced ? 1 : 0) - modeW.intro) * kw;
    modeW.result += ((mode === 'result' && !reduced ? 1 : 0) - modeW.result) * kw;
    var ts = q12(time);
    var az = cur.az + Math.sin(time * 0.33) * 0.075 * swayAmt * (1 - modeW.intro) + modeW.intro * Math.sin(ts * 0.16) * 0.42 + modeW.result * Math.sin(ts * 0.3) * 0.5;
    var el = cur.el + Math.sin(time * 0.25 + 1.0) * 0.03 * swayAmt - modeW.intro * 0.12;
    var d = cur.dist * fitK() * (1 - modeW.intro * 0.1 * (1 + Math.sin(ts * 0.21)));
    var tx = cur.tgt.x, ty = cur.tgt.y, tz = cur.tgt.z, roll = modeW.intro * (0.07 + 0.03 * Math.sin(ts * 0.19)) + modeW.result * 0.03 * Math.sin(ts * 0.3);
    if (shakeState) {
      var sp = (time - shakeState.t0) / shakeState.dur;
      if (sp >= 1 || reduced) shakeState = null;
      else { var r = rng(Math.floor(time * 12) * 7 + 3), amp = (1 - sp) * 0.06 * Math.max(1, d * 0.12); tx += (r() - 0.5) * amp * 2; ty += (r() - 0.5) * amp * 2; roll += (r() - 0.5) * 0.03; }
    }
    camera.position.set(tx + d * Math.cos(el) * Math.sin(az), ty + d * Math.sin(el), tz + d * Math.cos(el) * Math.cos(az));
    camera.up.set(0, 1, 0); camera.lookAt(tx, ty, tz);
    if (roll) camera.rotateZ(roll);
    camera.updateMatrixWorld();
    refs.wallL.visible = camera.position.x > -3.0;
    refs.wallR.visible = camera.position.x < 3.0;
    // near-camera culls: don't let the fan or the divider curtain fill the lens
    if (!FAN_C) FAN_C = new THREE.Vector3(0, 2.6, 0.3);
    refs.fan.visible = focusZone === 'fan' || camera.position.distanceTo(FAN_C) > 0.95;
    if (refs.dividerCurtain) refs.dividerCurtain.visible = !(Math.abs(camera.position.x) < 1.4 && d < 7.5 && focusZone !== 'divider');
  }

  var SKY = null;
  function skyCols() {
    if (SKY) return SKY;
    function c(h) { return new THREE.Color(h); }
    SKY = {
      zN: c(INK), zD: c(mixHex(P.ink3, MAG, 0.35)), zY: c(mixHex(BLUE, CYAN, 0.35)),
      hN: c(mixHex(mixHex(BLUE, MAG, 0.35), INK, 0.3)), hD: c(mixHex(MAG, YEL, 0.35)), hY: c(mixHex(CYAN, PAPER, 0.45)),
      sN: c(PAPER), sD: c(mixHex(YEL, RED, 0.3)), sY: c(mixHex(PAPER, YEL, 0.55)),
      nN: c(P.ink2), nD: c(mixHex(P.ink2, MAG, 0.25)), nY: c(mixHex(BLUE, P.ink3, 0.45)),
      mN: c(mixHex(P.ink2, P.ink3, 0.6)), mD: c(mixHex(P.ink3, MAG, 0.4)), mY: c(mixHex(BLUE, CYAN, 0.3)),
      fN: c(mixHex(P.ink3, BLUE, 0.35)), fD: c(mixHex(MAG, P.ink3, 0.45)), fY: c(mixHex(CYAN, PAPER, 0.35)),
      ambN: c(mixHex(mixHex(BLUE, MAG, 0.2), PAPER, 0.3)), ambD: c(mixHex(PAPER, '#ffffff', 0.4)), ambS: c(mixHex(MAG, YEL, 0.55)),
      keyN: c(mixHex(BLUE, CYAN, 0.35)), keyD: c(PAPER), keyS: c(mixHex(YEL, RED, 0.35)),
      warm: c(mixHex(YEL, RED, 0.35)), cool: c(mixHex(CYAN, '#ffffff', 0.45)),
      cWarm: c(mixHex(PAPER, YEL, 0.3)), cCool: c(mixHex(CYAN, '#ffffff', 0.75)), cRgb: c(mixHex(MAG, '#ffffff', 0.75)),
      off: c(mixHex(P.ink3, '#ffffff', 0.2)), rise: c(mixHex(YEL, RED, 0.4))
    };
    return SKY;
  }
  function mix3(out, n, d, y, dusk, day) { return out.copy(n).lerp(d, dusk).lerp(y, day * (1 - dusk * 0.6)); }
  function updateLighting(stepped) {
    var S = skyCols(), t = todCur, g = ringGlow;
    var day = trap(t, 5.5, 8, 16.5, 19);
    var dusk = Math.max(bump(t, 19.0, 2.0), bump(t, 6.9, 1.5) * 0.55);
    dusk = Math.max(dusk, g * 0.85);
    var night = clamp(1 - day * 1.2 - dusk * 0.8, 0, 1);
    var u = viewMat.uniforms;
    mix3(u.uZen.value, S.zN, S.zD, S.zY, dusk, day); mix3(u.uHor.value, S.hN, S.hD, S.hY, dusk, day);
    mix3(u.uSun.value, S.sN, S.sD, S.sY, dusk, day);
    mix3(u.uBN.value, S.nN, S.nD, S.nY, dusk, day); mix3(u.uBM.value, S.mN, S.mD, S.mY, dusk, day); mix3(u.uBF.value, S.fN, S.fD, S.fY, dusk, day);
    u.uNight.value = night; u.uDay.value = day * (1 - dusk * 0.5);
    u.uSunY.value = lerp(lerp(0.78, 0.3, dusk), 0.84, day * (1 - dusk));
    u.uLit.value = clamp(0.15 + night * 0.7 + dusk * 0.25, 0, 0.92);
    u.uGlow.value = g;
    if (stepped) u.uTime.value = q12(time);
    var hue = (q12(time) * 0.12) % 1, toneLamp = C.a, toneCeil = C.b;
    if (state.lightTone === 'cool') { toneLamp.copy(S.cool); toneCeil.copy(S.cCool); }
    else if (state.lightTone === 'rgb') { toneLamp.setHSL(hue, 1, 0.6); toneCeil.copy(S.cRgb); }
    else { toneLamp.copy(S.warm); toneCeil.copy(S.cWarm); }
    var main = state.mainLight ? 1 : 0, lamp = state.lamp;
    mix3(lights.amb.color, S.ambN, S.ambS, S.ambD, dusk * 0.5, day);
    if (state.lightTone === 'rgb') lights.amb.color.lerp(toneLamp, 0.15);
    lights.amb.color.lerp(S.rise, g * 0.4);
    lights.amb.intensity = 0.3 + 0.38 * day + 0.14 * dusk + 0.2 * main * (1 - day * 0.5) + 0.06 * lamp + g * 0.25;
    mix3(lights.key.color, S.keyN, S.keyS, S.keyD, dusk, day);
    lights.key.intensity = 0.16 + 0.48 * day + 0.2 * dusk + 0.14 * main;
    // window light patch on the floor
    C.c.copy(u.uSun.value).lerp(S.keyN, night * 0.6);
    updateSunPatch(lerp(lerp(1.9, 1.5, day), 3.4, dusk), lerp(0.5, 1.3, dusk), C.c, clamp(0.22 * night + 0.85 * day + 0.9 * dusk + 0.5 * g, 0, 0.95));
    lights.win.color.copy(u.uHor.value);
    lights.win.intensity = 0.14 + 0.55 * day + 0.5 * dusk + 0.12 * night + g * 0.5;
    lights.ceil.color.copy(toneCeil); lights.ceil.intensity = 0.6 * main;
    lights.lamp.color.copy(toneLamp); lights.lamp.intensity = lamp * (1.2 + 0.5 * night) * (state.studyMode ? 1.25 : 1);
    lights.ring.intensity = g * 1.4;
    refs.fanBulbMat.color.copy(main ? toneCeil : S.off);
    refs.lampBulbMat.color.copy(S.off).lerp(toneLamp, clamp(lamp * 1.3, 0, 1));
    if (state.lightTone !== 'rgb') refs.lampBulbMat.color.lerp(C.c.set('#ffffff'), lamp * 0.35);
    // lamp glow reads strongest at night
    refs.lampGlow.material.color.copy(toneLamp);
    refs.lampGlow.material.opacity = clamp(lamp * (0.25 + 0.75 * night + 0.3 * dusk), 0, 1);
    refs.lampGlow.visible = refs.lampGlow.material.opacity > 0.02;
    var study = state.studyMode ? 1 : 0, beam = Math.max(study * 0.16, lamp * night * 0.14);
    refs.beamMat.opacity = beam + (study ? 0.05 * Math.sin(q12(time) * 2.0) : 0); refs.beamMat.color.copy(toneLamp);
    refs.haloMat.opacity = Math.max(study * 0.35, lamp * night * 0.3); refs.haloMat.color.copy(toneLamp);
    refs.studyGlow[0].visible = beam > 0.01; refs.studyGlow[1].visible = refs.haloMat.opacity > 0.01;
    var lvl = clamp(0.45 + 0.3 * day + 0.25 * main + 0.15 * lamp + 0.2 * g, 0.45, 1);
    for (var i = 0; i < infoMats.length; i++) infoMats[i].color.setScalar(lvl);
    refs.ceilMat.color.setScalar(clamp(0.35 + 0.35 * day + 0.25 * dusk + 0.3 * main + 0.1 * lamp, 0.3, 1));
    VC.flat.color.setScalar(0.8 + 0.2 * night);
  }
  function updateAnims(dt, stepped) {
    var i, st = q12(time), m = state.music, motion = reduced ? 0.35 : 1;
    fanSt.omega += (state.fanSpeed * 1.9 - fanSt.omega) * (1 - Math.exp(-dt * 1.6));
    fanSt.angle = (fanSt.angle + fanSt.omega * dt) % (Math.PI * 2);
    var sT = state.windowOpen ? 0.56 : 0;
    sashY += clamp(sT - sashY, -dt * 1.1, dt * 1.1);
    if (!stepped) return;
    refs.blades.rotation.y = fanSt.angle;
    var bo = clamp((fanSt.omega - 3.5) / 8, 0, 0.6);
    refs.fanBlur.material.opacity = bo; refs.fanBlur.visible = bo > 0.01; refs.fanBlur.rotation.z = -fanSt.angle * 0.5;
    refs.sash.position.y = sashY;
    var amp = state.windowOpen ? 0.2 : (state.fanSpeed >= 4 ? 0.07 : (state.fanSpeed >= 2 ? 0.015 : 0));
    amp *= motion;
    refs.curtL.rotation.x = -amp * (0.55 + 0.45 * Math.sin(st * 2.1)); refs.curtR.rotation.x = -amp * (0.55 + 0.45 * Math.sin(st * 2.1 + 1.3));
    refs.curtL.rotation.z = amp * 0.25 * Math.sin(st * 1.7); refs.curtR.rotation.z = -amp * 0.25 * Math.sin(st * 1.9 + 0.5);
    if (state.divider) refs.dividerCurtain.scale.x = 1 + ((state.windowOpen || state.fanSpeed >= 4) ? 0.25 : 0.06) * motion * Math.sin(st * 1.8);
    // frost (cold)
    var frost = clamp((20 - state.acTemp) / 4, 0, 1);
    refs.frost.material.opacity = frost * 0.8; refs.frost.visible = frost > 0.01;
    // speaker pulse + rings + floating notes (muted to the room when headphones are on)
    var room = state.headphones ? Math.min(m, 2) : m;
    var bpm = 92 + m * 4, beat = st * bpm / 60, ph = beat - Math.floor(beat);
    var pulse = room > 0 ? Math.pow(1 - ph, 3) * (0.02 + room * 0.022) * motion : 0;
    refs.woofer.scale.set(1 + pulse * 0.8, 1 + pulse * 0.8, 1 + pulse * 3);
    refs.speaker.scale.set(1 + pulse * 0.08, 1 + pulse * 0.18, 1 + pulse * 0.08);
    for (i = 0; i < refs.rings.length; i++) {
      var rg = refs.rings[i]; rg.visible = room > 0; if (!rg.visible) continue;
      var rp = (beat * 0.5 + i / 3) % 1, R = 0.05 + rp * (0.08 + room * 0.035);
      rg.scale.set(R, R, R); rg.material.opacity = (1 - rp) * 0.75 * Math.min(1, room / 3);
      rg.position.copy(refs.wooferW); rg.quaternion.copy(camera.quaternion);
    }
    var nN = Math.floor(room / 2.5);
    for (i = 0; i < refs.notes.length; i++) {
      var nt = refs.notes[i]; nt.visible = i < nN; if (!nt.visible) continue;
      var np = (st * (0.3 + room * 0.03) + i * 0.27) % 1, na = i * 2.39;
      nt.position.set(refs.wooferW.x + Math.cos(na) * (0.05 + np * 0.3), refs.wooferW.y + 0.15 + np * 0.75, refs.wooferW.z + Math.sin(na) * 0.1 + np * 0.15);
      nt.material.opacity = Math.sin(np * Math.PI); nt.material.rotation = Math.sin(np * 6 + i) * 0.4;
      var ns = 0.1 + room * 0.008; nt.scale.set(ns, ns, 1);
    }
    var flut = state.fanSpeed >= 4 ? (state.fanSpeed === 5 ? 1 : 0.6) : (state.windowOpen ? 0.25 : 0);
    for (i = 0; i < refs.papers.length; i++) {
      var pp = refs.papers[i];
      if (flut > 0) { pp.rotation.x = -(0.06 + Math.random() * 0.4) * flut * motion; pp.rotation.z = (Math.random() - 0.5) * 0.12 * flut * motion; }
      else { pp.rotation.x = 0; pp.rotation.z = 0; }
    }
    // clutter rattles with bass / wind (whole pile, on twos)
    var wob = (!reduced && (room >= 6 || state.fanSpeed >= 4)) ? 1 : 0;
    refs.clutter.position.set(wob ? (Math.random() - 0.5) * 0.012 : 0, 0, wob ? (Math.random() - 0.5) * 0.012 : 0);
    // charger glow when everyone shares the strip
    var cgw = state.charger === 'shared' && state.devices >= 3 ? 1 : 0;
    refs.chargeGlow.visible = cgw > 0;
    if (cgw) { refs.chargeGlow.material.opacity = 0.45 + 0.25 * Math.sin(st * 6); }
    if (state.lightTone === 'rgb') updateLED(st);
    // wind / cold / warm streaks
    var W = refs.windS; W.begin();
    if (state.fanSpeed >= 3) {
      var N = state.fanSpeed === 5 ? 18 : (state.fanSpeed === 4 ? 11 : 6);
      for (i = 0; i < N; i++) {
        var rad = 0.55 + hashf(i * 3.1) * 1.0, wph = (st * 0.9 + hashf(i * 7.7)) % 1, y = 2.42 - wph * 1.7;
        var th = hashf(i * 1.9) * 6.283 + st * fanSt.omega * 0.35, rr = rad * (1 + wph * 0.3), w = 0.022 * (1 - wph * 0.5);
        var x0 = Math.cos(th) * rr, z0 = 0.3 + Math.sin(th) * rr, x1 = Math.cos(th + 0.28) * rr, z1 = 0.3 + Math.sin(th + 0.28) * rr, x2 = Math.cos(th + 0.56) * rr, z2 = 0.3 + Math.sin(th + 0.56) * rr;
        W.seg(x0, y, z0, x1, y - 0.03, z1, w); W.seg(x1, y - 0.03, z1, x2, y - 0.06, z2, w * 0.7);
      }
    }
    W.end();
    var Cs = refs.coldS; Cs.begin();
    if (state.acTemp < 22) {
      var NC = Math.round(4 + (22 - state.acTemp) * 2);
      for (i = 0; i < NC; i++) {
        var cx = -0.42 + 0.84 * ((i + 0.5) / NC) + (hashf(i * 5.3) - 0.5) * 0.06, cph = (st * 0.7 + hashf(i * 2.7)) % 1;
        var ay = 2.47 - cph * 1.0, az = -2.2 + cph * 0.9, wig = Math.sin(st * 5 + i) * 0.02;
        Cs.seg(cx, ay, az, cx + wig, ay - 0.16, az + 0.2, 0.022 * (1 - cph * 0.6));
      }
    }
    Cs.end();
    var Ws = refs.warmS; Ws.begin();
    if (state.acTemp > 27) {
      var NW = Math.round((state.acTemp - 27) * 3) + 2;
      for (i = 0; i < NW; i++) {
        var wx = -0.55 + 1.1 * ((i + 0.5) / NW), wp = (st * 0.45 + hashf(i * 4.1)) % 1, y0 = 1.85 + wp * 0.5, zz = -2.12 + hashf(i * 9.2) * 0.2, a2 = 0.022;
        for (var kk = 0; kk < 3; kk++) { var sx = (kk % 2 ? a2 : -a2), ex = (kk % 2 ? -a2 : a2); Ws.seg(wx + sx, y0 + kk * 0.055, zz, wx + ex, y0 + (kk + 1) * 0.055, zz, 0.014); }
      }
    }
    Ws.end();
  }
  function updateLED(st) {
    var c = C.c;
    for (var mI = 0; mI < refs.ledMeshes.length; mI++) {
      var mesh = refs.ledMeshes[mI]; if (!mesh.parent || !mesh.parent.visible) continue;
      var attr = mesh.geometry.attributes.color, arr = attr.array, segs = mesh.userData.segs, per = mesh.userData.per, off = mesh.userData.offset;
      for (var s = 0; s < segs; s++) { c.setHSL(((st * 0.25) + (s + off) * 0.06) % 1, 1, 0.55); for (var v = s * per; v < (s + 1) * per; v++) { arr[v * 3] = c.r; arr[v * 3 + 1] = c.g; arr[v * 3 + 2] = c.b; } }
      attr.needsUpdate = true;
    }
  }
  function updatePops(stepped) {
    for (var i = pops.length - 1; i >= 0; i--) {
      var p = pops[i], age = time - p.t0;
      if (age > 1.4) { killPop(i); continue; }
      var s0 = clamp(camera.position.distanceTo(p.base) * 0.135, 0.38, 1.6) * (camera.aspect < 1.2 ? 1.2 : 1);
      var sIn = Math.max(0.001, reduced ? Math.min(1, age / 0.12) : (age < 0.24 ? easeOutBack(q12(age) / 0.24) : 1));
      p.sp.scale.set(s0 * sIn, s0 * sIn, 1);
      p.mat.opacity = clamp(age > 1.05 ? 1 - (age - 1.05) / 0.35 : 1, 0, 1);
      if (stepped) {
        var j = reduced ? 0 : 0.03 * s0;
        p.sp.position.set(p.base.x + (Math.random() - 0.5) * j, p.base.y + q12(age) * 0.12 + (Math.random() - 0.5) * j, p.base.z);
        p.mat.rotation = p.rot + (reduced ? 0 : (Math.random() - 0.5) * 0.07);
      }
    }
  }
  function updateBursts() {
    for (var i = bursts.length - 1; i >= 0; i--) {
      var B = bursts[i], el = q12(time - B.t0), p = el / B.dur;
      if (p >= 1) { killBurst(i); continue; }
      var f = Math.floor(el * 12), k = camera.aspect < 1 ? 1.3 : 1;
      var sS = (p < 0.15 ? lerp(0.15, 0.55, p / 0.15) : lerp(0.55, 0.42, (p - 0.15) / 0.85)) * k;
      B.star.scale.set(sS, sS, 1); B.star.material.opacity = p > 0.7 ? (1 - p) / 0.3 : 1; B.star.material.rotation = (f % 2) * 0.08;
      var sl = (0.4 + p * 0.9) * k;
      B.lines.scale.set(sl, sl, 1); B.lines.material.opacity = 1 - p; B.lines.material.rotation = (f % 3) * 0.05;
      B.ink.scale.set(sl * 1.04, sl * 1.04, 1); B.ink.material.opacity = (1 - p) * 0.9; B.ink.material.rotation = 0.03 + (f % 3) * 0.05;
    }
  }
  function updateRing(stepped) {
    if (!ringState) { ringGlow = 0; if (refs.ringGlow.visible) refs.ringGlow.visible = false; return; }
    var p = (time - ringState.t0) / ringState.dur, R = refs.clockRest, N = refs.nightARest;
    if (p >= 1) {
      ringState = null; ringGlow = 0; refs.ringGlow.visible = false;
      refs.clock.position.copy(R.p); refs.clock.rotation.set(0, R.ry, 0);
      refs.nightA.position.copy(N); refs.nightA.rotation.set(0, 0, 0);
      refs.clockMat.color.setRGB(1, 1, 1); refs.clockTex.redraw();
      return;
    }
    var m = ringState.mode;
    ringGlow = m === 'light' ? Math.pow(Math.sin(Math.PI * clamp(p * 1.15, 0, 1)), 0.7) : 0;
    refs.ringGlow.visible = m === 'light';
    if (m === 'light') { refs.ringGlow.material.opacity = ringGlow; var gs = 0.7 + ringGlow * 0.8; refs.ringGlow.scale.set(gs, gs, 1); }
    if (!stepped) return;
    var shake = reduced ? 0 : 1, r = Math.random;
    if (m === 'sound') {
      refs.clock.position.set(R.p.x + (r() - 0.5) * 0.03 * shake, R.p.y + r() * 0.02 * shake, R.p.z + (r() - 0.5) * 0.03 * shake);
      refs.clock.rotation.set((r() - 0.5) * 0.15 * shake, R.ry + (r() - 0.5) * 0.3 * shake, (r() - 0.5) * 0.4 * shake);
      refs.clockTex.redraw();
    } else if (m === 'vibrate') {
      var on = ((p * 4) % 1) < 0.6, a = on ? shake : 0;
      refs.nightA.position.set(N.x + (r() - 0.5) * 0.02 * a, N.y, N.z + (r() - 0.5) * 0.02 * a);
      refs.nightA.rotation.set(0, (r() - 0.5) * 0.05 * a, (r() - 0.5) * 0.02 * a);
      refs.clock.position.set(R.p.x + (r() - 0.5) * 0.012 * a, R.p.y + r() * 0.006 * a, R.p.z);
      refs.clockMat.color.setRGB(1, 1, 1).multiplyScalar(on ? 1 : 0.6);
    } else refs.clockMat.color.setRGB(1, 0.85 + 0.15 * Math.sin(p * 20), 0.7);
  }
  function updateGlitch(stepped) {
    var u = postMat.uniforms;
    if (!glitchState) { u.uGlitch.value = 0; u.uFade.value = 0; u.uInvert.value = 0; return; }
    var p = (time - glitchState.t0) / glitchState.dur;
    if (p >= 1) { glitchState = null; u.uGlitch.value = 0; u.uFade.value = 0; u.uInvert.value = 0; return; }
    var env = Math.sin(Math.PI * clamp(p, 0, 1));
    if (reduced) { u.uFade.value = env * 0.85; u.uGlitch.value = 0; u.uInvert.value = 0; return; }
    u.uGlitch.value = Math.pow(env, 0.6);
    if (stepped) { u.uSeed.value = Math.random() * 10; u.uInvert.value = (Math.random() < 0.18 && p > 0.1 && p < 0.85) ? 1 : 0; }
    u.uTime.value = time;
  }
  function updateHighlight() {
    postMat.uniforms.uTime.value = time;
    var acc = C.c.set(pal.accent), pulse = 0.5 + 0.5 * Math.sin(q12(time) * 6.0), base = olShared.base;
    for (var k in outlineMats) {
      if (!Object.prototype.hasOwnProperty.call(outlineMats, k)) continue;
      var u = outlineMats[k].uniforms;
      if (k === highlightZone) { u.uColor.value.copy(C.ink).lerp(acc, 0.35 + 0.65 * pulse); u.uThick.value = base * (1.4 + 0.6 * pulse); }
      else if (k === hoverZone) { u.uColor.value.set(ZCOL[k] || MAG); u.uThick.value = base * 1.5; }
      else { u.uColor.value.copy(C.ink); u.uThick.value = base; }
    }
  }
})();
