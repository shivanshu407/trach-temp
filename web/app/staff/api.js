/* The staff console's only door to the server. The browser demo swaps this file for a mock. */
(function () {
  'use strict';
  var base = '/api/staff/';
  function query(params) {
    var q = Object.keys(params || {}).filter(function (k) { return params[k] !== '' && params[k] != null; })
      .map(function (k) { return k + '=' + encodeURIComponent(params[k]); }).join('&');
    return q ? '?' + q : '';
  }
  TR.STAFF = {
    get: function (path, params) { return TR.request('GET', base + path + query(params)); },
    post: function (path, body) { return TR.request('POST', base + path, body); },
    /** Address of a CSV download: links.csv {waiting: 1} or rooms.csv {hostel: id}. */
    url: function (path, params) { return base + path + query(params); }
  };
})();
