/* After move-in: messages first, then rooms that need the office, then swaps that help everyone in them. */
(function () {
  'use strict';
  var h = TR.h, O = TR.office;

  O.views.after = function (box, alive) {
    var x = O.here();
    if (!x) { TR.add(box, [O.head('After move-in'), O.empty('Nothing here yet', 'Once rooms are published, check-ins and messages from students appear here.', O.link('Go to overview', 'overview', 'btn'))]); return null; }
    var hid = x.id, a = null, filter = 'look', q = '', openKey = null;
    var tally = h('div', { class: 'tally' }), inbox = h('section', { class: 'inbox' }), swaps = h('section', { class: 'swaps' });
    var rows = h('ul', { class: 'rows after-list' }), chips = h('div', {}), found = h('p', { class: 'found', role: 'status' });
    var split = O.split([rows], [h('h2', {}, 'Pick a room'), h('p', {}, 'See what came up and send updated house rules.')]);
    split.onclose = function () { openKey = null; mark(); };
    var needs = function (r) { return r.attention.length > 0; }, rules = function (r) { return r.changes.length > 0; }, unsure = function (r) { return r.agreed < r.size; };
    var tests = { look: needs, rules: rules, unsure: unsure, all: function () { return true; } };

    function mark() { Array.prototype.forEach.call(rows.querySelectorAll('button'), function (b) { b.setAttribute('aria-expanded', String(b.dataset.room === openKey)); }); }

    function help() {
      TR.fill(inbox, [h('h2', {}, 'Messages'), a.help.length ? h('ul', {}, a.help.map(function (m) {
        return h('li', { class: m.urgent ? 'urgent' : '' }, h('div', {}, h('p', { class: 'from' }, m.urgent ? h('strong', {}, 'Urgent') : null, h('b', {}, m.name), ' ', h('span', { class: 'roll' }, m.roll + ', ' + O.when(m.at))), h('p', { class: 'words' }, m.text)),
          O.button('Mark done', function () {
            return O.post('help/done', { id: m.id }).then(function () { O.toast('Marked done.'); a.help = a.help.filter(function (y) { return y !== m; }); help(); O.load(); });
          }, 'btn plain small'));
      })) : h('p', { class: 'quiet' }, 'No open messages.')]);
    }

    function list() {
      var hit = a.rooms.filter(function (r) { return tests[filter](r) && (!q || (r.room + ' ' + r.members.join(' ')).toLowerCase().indexOf(q) >= 0); });
      TR.fill(rows, hit.map(function (r) {
        return h('li', {}, h('button', { type: 'button', 'data-room': r.room, 'aria-expanded': String(r.room === openKey), onclick: function () { room(r.room); } },
          O.plate(r.room), h('span', { class: 'who' }, r.members.map(function (m) { return h('span', {}, m); })),
          h('span', { class: 'why' + (needs(r) ? ' must' : '') }, needs(r) ? r.attention[0] + (r.attention.length > 1 ? ' +' + (r.attention.length - 1) : '') : r.answered ? 'Going fine' : 'No check-in yet'),
          h('span', { class: 'n' }, r.answered + ' of ' + r.size + ' checked in')));
      }));
      found.textContent = hit.length ? '' : q ? 'No room matches.' : filter === 'look' ? 'No room needs you right now.' : 'No rooms here.';
    }
    function filters() {
      var c = function (k) { return a.rooms.filter(tests[k]).length; };
      TR.fill(chips, O.filters('Show', [['look', 'Needs attention', c('look'), 1], ['rules', 'Rules could change', c('rules')], ['unsure', 'Rules not agreed yet', c('unsure')], ['all', 'All', c('all'), 1]], filter, function (v) { filter = v; list(); }));
    }

    function room(key, keep) {
      var r = a.rooms.filter(function (y) { return y.room === key; })[0];
      openKey = key; mark();
      split.show([h('div', { class: 'title' }, O.plate(key)), h('ul', { class: 'members' }, r.members.map(function (m) { return h('li', {}, h('b', {}, m)); })),
        h('p', { class: 'hint' }, r.answered + ' of ' + r.size + ' checked in. ' + r.agreed + ' of ' + r.size + ' agreed to the house rules.'),
        needs(r) && h('div', { class: 'block call' }, h('h3', {}, 'What came up'), h('ul', { class: 'plain' }, r.attention.map(function (t) { return h('li', {}, t); })),
          h('p', { class: 'hint' }, "We don't say who. Talk to the room together, or ask each of them how it's going.")),
        rules(r) ? h('div', { class: 'block' }, h('h3', {}, 'Rules that would fit better now'), h('p', { class: 'hint' }, 'Based on how the room is really being used.'),
          h('ul', { class: 'swaprules' }, r.changes.map(function (c) { return h('li', {}, h('b', {}, c.label), h('p', { class: 'old' }, h('span', {}, 'Now'), c.old), h('p', { class: 'new' }, h('span', {}, 'New'), c['new'])); })),
          h('p', {}, 'The new rules replace the old ones on their room page. Everyone in the room is asked to agree again.'),
          O.button('Send the new rules', function () {
            return O.post('rules', { hostel: hid, room: key }).then(function (n) { O.toast('New rules sent to ' + key + '.'); if (!alive()) return; a = n; draw(); room(key, true); });
          }, 'btn')) : r.answered > 0 && h('p', { class: 'quiet' }, 'The current house rules still fit.')], keep);
    }

    function swapList() {
      if (!a.movers.length) { TR.fill(swaps, null); return; }
      TR.fill(swaps, [h('h2', {}, 'Swaps'), h('p', { class: 'quiet', role: 'status' }, 'Looking for swaps…')]);
      O.get('swaps', { hostel: hid }).then(function (r) {
        if (!alive()) return;
        var covered = {};
        r.swaps.forEach(function (s) { s.moves.forEach(function (m) { covered[m.roll] = 1; }); });
        var left = a.movers.filter(function (m) { return !covered[m.roll]; });
        TR.fill(swaps, [h('h2', {}, 'Swaps'),
          h('p', { class: 'hint' }, O.count(a.movers.length, 'student') + ' asked to move. ' + (r.swaps.length ? 'These swaps work for every room in them. Ask everyone named before you make one.' : 'No swap works for everyone right now. Look again after more check-ins.')),
          h('ul', { class: 'swap-list' }, r.swaps.map(function (s) {
            return h('li', {}, h('ul', {}, s.moves.map(function (m) {
              return h('li', {}, h('span', {}, h('b', {}, m.name), ' ', h('span', { class: 'roll' }, m.roll)), h('span', { class: 'from-to' }, O.plate(m.from), O.icon('go'), h('span', { class: 'sr' }, 'to'), O.plate(m.to)));
            })), h('button', { type: 'button', class: 'btn teal small', onclick: function () {
              O.ask({ title: 'Make this swap?', body: [h('ul', { class: 'plain' }, s.moves.map(function (m) { return h('li', {}, m.name + ' moves from ' + m.from + ' to ' + m.to + '.'); })),
                h('p', {}, 'Their new room, roommate and house rules show at once, and everyone in these rooms agrees and checks in afresh.'),
                h('p', { class: 'must' }, 'Make sure you have asked everyone in these rooms first.')], yes: 'Make the swap', act: function () {
                return O.post('swaps/apply', { hostel: hid, moves: s.moves }).then(function (n) { O.toast('Swap made.'); if (!alive()) return; a = n; split.close(); draw(); });
              } });
            } }, 'Make this swap'));
          })),
          left.length > 0 && h('details', {}, h('summary', {}, r.swaps.length ? O.count(left.length, 'student') + ' who asked to move and ' + (left.length === 1 ? 'has' : 'have') + ' no swap yet' : 'Who asked to move'),
            h('ul', { class: 'plain' }, left.map(function (m) { return h('li', {}, m.name + ', ' + m.roll + ', ' + m.room); })))]);
      }).catch(function (e) { if (alive() && e.status !== 401) TR.fill(swaps, [h('h2', {}, 'Swaps'), h('p', { class: 'problem' }, e.message)]); });
    }

    function draw() {
      var agreed = a.rooms.filter(function (r) { return r.agreed === r.size; }).length, look = a.rooms.filter(needs).length;
      TR.fill(tally, [h('p', {}, h('b', {}, O.n(a.answered)), ' of ' + O.n(a.students) + ' checked in'), h('p', {}, h('b', {}, O.n(agreed)), ' of ' + O.n(a.rooms.length) + ' rooms agreed on rules'),
        h('p', { class: look ? '' : 'fine' }, h('b', {}, O.n(look)), look === 1 ? ' room needs attention' : ' rooms need attention')]);
      help(); filters(); list(); swapList();
    }

    return O.get('after', { hostel: hid }).then(function (r) {
      a = r;
      var opens = O.addDays(O.ov.settings.move_in, 14);
      var search = h('input', { type: 'search', placeholder: 'Room or name', 'aria-label': 'Search rooms', autocomplete: 'off', oninput: function () { q = search.value.trim().toLowerCase(); list(); } });
      if (!a.published) {
        help();
        TR.add(box, [O.head('After move-in', true), a.help.length > 0 && inbox, O.empty("Rooms aren't published yet", 'Check-ins, house rule updates and swaps start once students have their rooms.', O.link('Go to matching', 'matching', 'btn'))]);
        return;
      }
      if (O.today() < opens) filter = 'unsure';
      if (!a.rooms.some(tests[filter])) filter = 'all';
      TR.add(box, [O.head('After move-in', true), tally, O.today() < opens && h('p', { class: 'note' }, 'Check-ins open on ' + TR.day(opens) + ', two weeks after move-in.'),
        inbox, swaps, h('section', {}, h('h2', {}, 'Rooms'), h('div', { class: 'tools' }, search, chips, found), split.el)]);
      draw();
    });
  };
})();
