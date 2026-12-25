/* The student app's only door to the server. The browser demo swaps this file for a mock. */
(function () {
  'use strict';
  var base = '/api/s/' + location.pathname.split('/')[2];
  var post = function (what, body) { return TR.request('POST', base + '/' + what, body); };
  TR.API = {
    key: 'trach:' + location.pathname.split('/')[2],
    state: function () { return TR.request('GET', base); },
    unlock: function (pin) { return post('unlock', { pin: pin }); },
    consent: function (agree, adult, pin) { return post('consent', { agree: agree, adult: adult, pin: pin }); },
    save: function (p) { return post('save', p); },
    submit: function (p) { return post('submit', p); },
    agree: function () { return post('agree'); },
    checkin: function (c) { return post('checkin', c); },
    help: function (text, urgent) { return post('help', { text: text, urgent: urgent }); }
  };
})();
