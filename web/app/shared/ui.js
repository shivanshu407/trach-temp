/* Small helpers shared by the student app and the staff console. Text is always set as text. */
(function () {
  'use strict';
  var TR = (window.TR = window.TR || {});

  /** h('button', {class, onclick, ...}, child, ...) -> element. Strings become text nodes. */
  TR.h = function (tag, attrs) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else el.setAttribute(k, v === true ? '' : v);
    });
    TR.add(el, Array.prototype.slice.call(arguments, 2));
    return el;
  };
  TR.add = function (el, kids) {
    (Array.isArray(kids) ? kids : [kids]).forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      if (Array.isArray(c)) TR.add(el, c);
      else el.appendChild(c.nodeType ? c : document.createTextNode(String(c)));
    });
    return el;
  };
  TR.fill = function (el, kids) { el.textContent = ''; return TR.add(el, kids); };
  /** Our own fixed SVG drawings only: never pass anything a person typed. */
  TR.art = function (svg, cls) {
    var el = document.createElement('div');
    if (cls) el.className = cls;
    el.innerHTML = svg;
    return el;
  };

  /** JSON request. Rejects with {status, message, data}; status 0 = no connection. */
  TR.request = function (method, url, body) {
    var opt = { method: method, credentials: 'same-origin', headers: {} };
    if (method === 'POST') { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body || {}); }
    return fetch(url, opt).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (r.ok) return data;
        throw { status: r.status, message: data.error || 'Something went wrong. Please try again.', data: data };
      });
    }, function () { throw { status: 0, message: "You're offline. Your answers are safe on this phone.", data: {} }; });
  };

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  TR.day = function (iso) { var p = iso.slice(0, 10).split('-'); return +p[2] + ' ' + MONTHS[+p[1] - 1]; };
  TR.reduced = function () { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); };
})();
