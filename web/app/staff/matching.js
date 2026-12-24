/* Matching: run it, look through the rooms, change what the office knows better, approve, publish. */
(function () {
  'use strict';
  var h = TR.h, O = TR.office, FIRST = 300;

  // A room can't be called an easy fit when someone in it hasn't told us anything.
  var UNSURE = { key: 'unsure', label: "Can't say yet" };
  var quiet = function (r) { return r.members.filter(function (m) { return !m.answered; }).length; };
  var fit = function (r) { return quiet(r) ? UNSURE : r.comfort; };

  O.views.matching = function (box, alive) {
    var x = O.here();
    if (!x || !x.students || !x.rooms) {
      TR.add(box, [O.head('Matching', !!x), !x || !x.students ? O.empty('Import students first', 'Matching needs a student list and rooms.', O.link('Import students', 'students', 'btn', null, function () { O.wish = { add: true }; })) :
        O.empty('Add rooms first', x.name + ' has ' + O.count(x.students, 'student') + ' and no rooms yet.', O.link('Add rooms', 'rooms', 'btn'))]);
      return null;
    }
    var hid = x.id, body = h('div', { class: 'stage' }), timer = null, d = null;
    TR.add(box, [O.head('Matching', true), body]);
    var stop = function () { clearTimeout(timer); };
    function fetchDraft() { return O.get('draft', { hostel: hid }); }

    function show(draft) {
      if (!alive()) return;
      d = draft;
      if (d.running) return running();
      if (!d.ready) return before();
      return board();
    }

    // ------------------------------------------------------------ before and during

    function before() {
      var waiting = x.invited + x.started, usable = x.submitted - x.guardian_pending, short = x.students - x.beds;
      TR.fill(body, h('div', { class: 'prep' }, h('h2', {}, 'Match ' + O.count(x.students, 'student') + ' into ' + O.count(x.rooms, 'room')),
        d.error && h('p', { class: 'note bad', role: 'alert' }, d.error),
        h('ul', { class: 'checks' },
          h('li', { class: 'yes' }, h('b', {}, O.n(usable)), ' answered and ready'),
          waiting > 0 && h('li', {}, h('b', {}, O.n(waiting)), " haven't answered yet. They still get a room, but it's more of a guess."),
          x.guardian_pending > 0 && h('li', {}, h('b', {}, O.n(x.guardian_pending)), ' need a guardian to say yes first. Until then their answers are not used. ',
            O.link('See who', 'students', 'link', hid, function () { O.wish = { stage: 'guardian', hostel: hid }; })),
          x.opted_out > 0 && h('li', {}, h('b', {}, O.n(x.opted_out)), ' chose not to answer. They still get a room.'),
          short > 0 ? h('li', { class: 'no' }, h('b', {}, O.n(short)), short === 1 ? ' bed short, so someone will be left without a room. ' : ' beds short, so some students will be left without a room. ', O.link('Add rooms', 'rooms')) :
            h('li', { class: 'yes' }, 'Enough beds: ' + O.n(x.beds) + ' for ' + O.n(x.students))),
        h('p', {}, "You get a draft to check and change. Students see nothing until you publish."),
        O.button('Match now', function () { return run(false); })));
    }
    function run(keep) {
      return O.post('match', { hostel: hid, keep: keep }).then(function () { if (alive()) { d = { running: true }; running(); } });
    }
    function running() {
      if (!body.querySelector('.working')) {
        TR.fill(body, h('div', { class: 'working', role: 'status' }, O.icon('matching'), h('div', { class: 'stripe', 'aria-hidden': 'true' }, h('i', {})), h('h2', {}, 'Matching ' + O.count(x.students, 'student')),
          h('p', {}, "This usually takes less than a minute. You can leave this page. The draft will be here when you're back.")));
      }
      stop();
      var again = function (wait) { timer = setTimeout(function () { fetchDraft().then(function (r) {
        if (!alive()) return null;
        if (r.running) return again(1500);
        if (r.ready && !r.error) O.toast('Matching is done.');
        return O.load().then(function () { x = O.here(); show(r); });
      }).catch(function (e) { if (alive() && e.status !== 401) again(4000); }); }, wait); };
      again(1000);
    }

    // ------------------------------------------------------------ the draft

    function board() {
      var frozen = !!d.published_at, editable = !frozen && !d.approved;
      var filter = 'all', q = '', all = false, openKey = null;
      var rows = h('ul', { class: 'rows rooms-list' }), found = h('p', { class: 'found', role: 'status' }), more = h('div', { class: 'pager' }), chips = h('div', {}), top = h('div', { class: 'top' }), bar = h('div', { class: 'bar fits', 'aria-hidden': 'true' }), left = h('div', {});
      var tests = {
        all: function () { return true; }, look: function (r) { return r.attention.length > 0; }, easy: function (r) { return fit(r).key === 'easy'; },
        some: function (r) { return fit(r).key === 'some'; }, care: function (r) { return fit(r).key === 'care' || fit(r).key === 'blocked'; },
        unsure: function (r) { return quiet(r) > 0; }, edited: function (r) { return r.edited; }, locked: function (r) { return r.locked; }
      };
      var search = h('input', { type: 'search', placeholder: 'Room, name or roll number', 'aria-label': 'Search rooms', autocomplete: 'off', oninput: function () { q = search.value.trim().toLowerCase(); all = false; list(); } });
      var split = O.split([rows, more], [h('h2', {}, 'Pick a room'), h('p', {}, 'See why it works, the house rules and what to talk about' + (editable ? ', or move someone.' : '.'))]);
      split.onclose = function () { openKey = null; mark(); };

      function mark() { Array.prototype.forEach.call(rows.querySelectorAll('button'), function (b) { b.setAttribute('aria-expanded', String(b.dataset.room === openKey)); }); }
      function row(r) {
        return h('li', {}, h('button', { type: 'button', 'data-room': r.room, 'aria-expanded': String(r.room === openKey), onclick: function () { room(r.room); } },
          O.plate(r.room),
          h('span', { class: 'who' }, r.members.map(function (m) { return h('span', {}, m.name); }), r.beds > r.members.length && h('span', { class: 'free' }, O.count(r.beds - r.members.length, 'free bed'))),
          O.comfort(fit(r)),
          h('span', { class: 'why' + (r.review ? ' must' : '') }, r.attention[0], r.attention.length > 1 && ' +' + (r.attention.length - 1), !r.attention.length && (quiet(r) ? O.n(quiet(r)) + (quiet(r) === 1 ? " hasn't answered" : " haven't answered") : r.edited && 'Changed by you')),
          r.locked && h('span', { class: 'locked' }, O.icon('lock'), h('span', { class: 'sr' }, 'Locked'))));
      }
      function list() {
        var hit = d.rooms.filter(function (r) {
          return tests[filter](r) && (!q || r.room.toLowerCase().indexOf(q) >= 0 || r.members.some(function (m) { return m.name.toLowerCase().indexOf(q) >= 0 || m.roll.toLowerCase().indexOf(q) >= 0; }));
        });
        TR.fill(rows, (all ? hit : hit.slice(0, FIRST)).map(row));
        TR.fill(more, !all && hit.length > FIRST && h('button', { type: 'button', class: 'btn plain small', onclick: function () { all = true; list(); } }, 'Show all ' + O.count(hit.length, 'room')));
        found.textContent = hit.length === d.rooms.length ? '' : hit.length ? O.count(hit.length, 'room') : q ? 'No room matches "' + search.value.trim() + '".' : 'No rooms here.';
      }
      // One bar for the whole hostel. Its parts are the filters below, so the legend is the control.
      var LOOKS = [['easy', 'Easy fit'], ['some', 'Some give and take'], ['care', 'Needs a conversation'], ['unsure', "Can't say yet"]];
      function filters() {
        var c = function (k) { return d.rooms.filter(tests[k]).length; };
        if (filter !== 'all' && !c(filter)) filter = 'all';
        TR.fill(bar, LOOKS.filter(function (l) { return c(l[0]); }).map(function (l) { var i = h('i', { class: l[0] }); i.style.flexGrow = c(l[0]); return i; }));
        TR.fill(chips, O.filters('Show', [['all', 'All', c('all'), 1], ['look', 'Needs attention', c('look'), 1]].concat(LOOKS.map(function (l) { return [l[0], l[1], c(l[0]), 0, 'comfort ' + l[0]]; }),
          [['edited', 'Changed by you', c('edited')], ['locked', 'Locked', c('locked')]]), filter, function (v) { filter = v; all = false; list(); }));
      }

      function summary() {
        var placed = d.rooms.reduce(function (n, r) { return n + r.members.length; }, 0), look = d.rooms.filter(tests.look).length;
        var csv = h('a', { class: 'btn plain small', href: TR.STAFF.url('rooms.csv', { hostel: hid }), download: 'rooms.csv' }, 'Download list');
        var line = h('p', { class: 'line' }, h('b', {}, O.count(placed, 'student')), ' in ', h('b', {}, O.count(d.rooms.length, 'room')), d.free_rooms > 0 && ', ' + O.count(d.free_rooms, 'room') + ' empty', '. ',
          frozen ? 'Published on ' + TR.day(d.published_at) + '.' : d.approved ? 'Approved. Nothing can change unless you undo the approval.' : look ? O.count(look, 'room needs', 'rooms need') + ' a look before you approve.' : 'No room needs special attention.');
        var again = h('button', { type: 'button', class: 'btn plain small', onclick: rematch }, 'Match again');
        TR.fill(top, [
          d.stale && !frozen && h('div', { class: 'note stale', role: 'status' }, h('div', {}, h('b', {}, 'Something changed after this draft.'), ' New answers, students or rooms are not in it yet, so match again before approving.'),
            h('button', { type: 'button', class: 'btn small', onclick: rematch }, 'Match again')),
          d.error && h('p', { class: 'note bad', role: 'alert' }, d.error),
          h('div', { class: 'summary' }, line, h('div', { class: 'row' },
            frozen ? [csv, O.link('Follow up after move-in', 'after', 'btn small')] :
              d.approved && !d.stale ? [csv, O.button('Undo approval', function () { return O.post('unapprove', { hostel: hid }).then(function (r) { O.toast('Approval undone. You can change rooms again.'); show(r); }); }, 'btn plain small'),
                h('button', { type: 'button', class: 'btn small', onclick: publish }, 'Publish')] :
                [csv, !d.stale && again, !d.stale && O.button('Approve', approve, 'btn small')]))]);
        TR.fill(left, d.unplaced.length > 0 && h('section', { class: 'unplaced' }, h('h2', {}, O.count(d.unplaced.length, 'student') + ' without a room'),
          h('ul', {}, d.unplaced.map(function (s) {
            return h('li', {}, h('div', {}, h('b', {}, s.name), ' ', h('span', { class: 'roll' }, s.roll), h('p', {}, s.reason)),
              editable && h('button', { type: 'button', class: 'btn plain small', onclick: function () { place(s, null); } }, 'Find a bed'));
          }))));
      }
      function refresh(r) { d = r; frozen = !!d.published_at; editable = !frozen && !d.approved; summary(); filters(); list(); }

      // ------------------------------------------------------------ approve, publish, run again

      function approve() {
        var go = function () { return O.post('approve', { hostel: hid }).then(function (r) { O.toast('Approved. Publish when you are ready for students to see their rooms.'); O.load(); if (alive()) show(r); }); };
        if (!d.unplaced.length) return go();
        O.ask({ title: 'Approve with ' + O.count(d.unplaced.length, 'student') + ' left out?', body: [h('p', {}, O.and(d.unplaced.slice(0, 5).map(function (s) { return s.name; })) + (d.unplaced.length > 5 ? ' and others' : '') + ' have no room in this draft.'),
          h('p', {}, "Once you publish, you can't add them here. You would have to house them yourself.")], yes: 'Approve anyway', act: go });
        return null;
      }
      function publish() {
        O.ask({ title: 'Publish ' + O.count(d.rooms.length, 'room') + '?', body: [
          h('p', {}, 'Students can see their room number, their roommate\'s first name, shared interests and house rules straight away.'),
          h('p', { class: 'must' }, "This can't be undone. The room list, student list and rooms are frozen from then on."),
          h('p', {}, 'After move-in you can still update house rules and make suggested swaps.'),
          d.unplaced.length > 0 && h('p', { class: 'must' }, O.count(d.unplaced.length, 'student has', 'students have') + ' no room and will see none.')],
        yes: 'Publish now', no: 'Not yet', act: function () { return O.post('publish', { hostel: hid }).then(function (r) { O.toast('Published. Students can see their rooms now.'); O.load(); if (alive()) show(r); }); } });
      }
      function rematch() {
        var locks = d.rooms.filter(tests.locked).length, edits = d.rooms.filter(tests.edited).length, keep = 'keep';
        O.ask({ title: 'Match again', body: O.radios('keep', [
          ['keep', 'Change as little as possible', (locks ? O.count(locks, 'locked room stays', 'locked rooms stay') + ' exactly as now. ' : 'Lock a room first if it must not change. ') + 'Other rooms change only where it helps.'],
          ['fresh', 'Start from scratch', 'Every room is matched anew.' + (locks || edits ? ' Your ' + O.and([locks && O.count(locks, 'lock'), edits && O.count(edits, 'changed room')].filter(Boolean)) + ' will be lost.' : '')]
        ], keep, function (v) { keep = v; }), yes: 'Match again', act: function () { return run(keep === 'keep'); } });
      }

      // ------------------------------------------------------------ one room

      function room(key, keep) {
        openKey = key; mark();
        return O.get('room', { hostel: hid, room: key }).then(function (r) {
          if (!alive() || openKey !== key) return;
          var lock = editable && O.button(r.locked ? 'Unlock' : 'Lock this room', function () {
            return O.post('lock', { hostel: hid, room: key, locked: !r.locked }).then(function () {
              d.rooms.forEach(function (y) { if (y.room === key) y.locked = !r.locked; });
              O.toast(r.locked ? 'Unlocked ' + key + '.' : key + ' is locked. Matching again will keep it.');
              filters(); list(); room(key, true);
            });
          }, 'btn plain small');
          split.show([h('div', { class: 'title' }, O.plate(key), O.comfort(fit(r)), r.locked && h('span', { class: 'locked' }, O.icon('lock'), 'Locked')),
            h('ul', { class: 'members' }, r.members.map(function (m) {
              return h('li', {}, h('div', {}, h('b', {}, m.name), h('span', { class: 'roll' }, m.roll + (m.answered ? '' : ", hasn't answered"))),
                editable && !r.locked && h('button', { type: 'button', class: 'btn plain small', 'aria-label': 'Move or swap ' + m.name, onclick: function () { place(m, key); } }, 'Move or swap'));
            })),
            r.attention.length > 0 && h('div', { class: 'block call' }, h('h3', {}, 'Needs attention'), h('ul', { class: 'plain' }, r.attention.map(function (t) { return h('li', {}, t, advice(t)); }))),
            quiet(r) ? h('p', { class: 'block' }, "We can't say how this room will go until everyone in it has answered.") : r.why && h('div', { class: 'block' }, h('h3', {}, 'Why this room works'), r.why.map(function (w) { return h('p', {}, h('b', {}, w.label + ': '), w.text + '.'); })),
            r.rules && r.rules.length > 0 && h('div', { class: 'block' }, h('h3', {}, 'House rules'), h('ul', { class: 'rules' }, r.rules.map(function (t) { return h('li', {}, t.text); }))),
            r.talk && r.talk.length > 0 && h('div', { class: 'block' }, h('h3', {}, 'Worth talking about early'), h('ul', { class: 'plain' }, r.talk.map(function (t) { return h('li', {}, t.question); }))),
            lock && h('div', { class: 'row end' }, lock)], keep);
        }).catch(function (e) { if (alive() && e.status !== 401) O.toast(e.message); });
      }
      function advice(t) {
        var a = { 'One student on their own': 'Move someone in before you approve.', 'Works only if unanswered questions turn out fine': 'Ask them to finish the survey, then match again.',
          'Based on few answers': 'Ask them to finish the survey, then match again.', 'No longer works after new answers': 'Match again, or move someone.', 'One side gives a lot': 'Fine if you know them. Otherwise try a swap.',
          "Close to someone's limit": 'It works, with little room to spare. No action needed.' }[t];
        return a && h('small', {}, a);
      }

      // ------------------------------------------------------------ swap or move, always checked first

      function place(s, from) {
        openKey = from; mark();
        var first = s.name.split(' ')[0], hits = h('ul', { class: 'hits' }), result = h('div', { class: 'result', 'aria-live': 'polite', tabindex: '-1' }), asked = 0;
        var suggest = O.button('Suggest swaps', search, 'btn alt small', {});
        suggest.classList.add('suggest');
        var find = h('input', { type: 'search', autocomplete: 'off', placeholder: from ? 'Name, roll number or room' : 'Room number', oninput: look });
        function look() {
          var t = find.value.trim().toLowerCase(), out = [];
          asked++;
          TR.fill(result, null); hits.hidden = false;
          if (from) suggest.hidden = !!t;
          d.rooms.forEach(function (r) {
            if (r.room === from || out.length > 7) return;
            var inRoom = r.room.toLowerCase().indexOf(t) >= 0;
            if (r.beds > r.members.length && (!t || inRoom)) out.push([['move', s.id, r.room], r, 'Free bed in ' + r.room, r.members.length ? 'With ' + O.and(r.members.map(function (m) { return m.name; })) : '']);
            if (from && t) r.members.forEach(function (m) {
              if (inRoom || m.name.toLowerCase().indexOf(t) >= 0 || m.roll.toLowerCase().indexOf(t) >= 0) out.push([['swap', s.id, m.id], r, 'Swap with ' + m.name, m.roll + ', ' + r.room, m]);
            });
          });
          TR.fill(hits, out.slice(0, 8).map(hit));
          if (!out.length) TR.fill(hits, h('li', { class: 'hint' }, t ? 'Nothing found.' : from ? 'Type who to swap with, or a room.' : "No room has a free bed. Add a room and match again, or house them yourself."));
        }
        /** Try swaps nearby, a few at a time, and list the first ones that suit both rooms. */
        function search() {
          var mine = ++asked, at = d.rooms.map(function (r) { return r.room; }).indexOf(from), good = [];
          var tries = d.rooms.map(function (r, i) { return [Math.abs(i - at), r]; }).sort(function (p, r) { return p[0] - r[0]; })
            .filter(function (p) { return p[0] && !p[1].locked && !quiet(p[1]); }).slice(0, 60);
          tries = tries.reduce(function (all, p) { return all.concat(p[1].members.map(function (m) { return [['swap', s.id, m.id], p[1], 'Swap with ' + m.name, m.roll + ', ' + p[1].room, m]; })); }, []);
          TR.fill(hits, h('li', { class: 'hint' }, 'Looking at rooms nearby…'));
          return (function step() {
            if (mine !== asked || !alive()) return null;
            if (good.length >= 5 || !tries.length) {
              TR.fill(hits, good.length ? good.slice(0, 5).map(hit) : h('li', { class: 'hint' }, 'No nearby room with full answers suits this swap. Try a name or a room yourself.'));
              O.say(good.length ? O.count(good.length, 'swap') + ' found' : 'No swap found');
              return null;
            }
            return Promise.all(tries.splice(0, 6).map(function (o) {
              return O.post('edit/check', { hostel: hid, edit: o[0] }).then(function (c) {
                if (c.allowed && c.rooms.every(function (r) { return r.after && r.after.key !== 'care'; })) good.push(o);
              });
            })).then(function () {
              if (mine === asked && alive() && good.length) TR.fill(hits, [good.slice(0, 5).map(hit), h('li', { class: 'hint' }, 'Still looking…')]);
              return step();
            });
          })();
        }
        function hit(o) {
          return h('li', {}, h('button', { type: 'button', disabled: o[1].locked, onclick: function () { check(o); } }, h('b', {}, o[2]), h('span', {}, o[1].locked ? 'Locked' : o[3])));
        }
        function check(o) {
          var mine = ++asked;
          find.value = o[0][0] === 'swap' ? o[2].replace('Swap with ', '') : o[1].room;
          hits.hidden = true; suggest.hidden = true; result.focus({ preventScroll: true });
          TR.fill(result, h('p', { class: 'hint' }, 'Checking…'));
          O.post('edit/check', { hostel: hid, edit: o[0] }).then(function (c) {
            if (mine !== asked || !alive()) return;
            var other = h('button', { type: 'button', class: 'link', onclick: function () { find.value = ''; look(); find.focus(); } }, 'Try someone else');
            if (!c.allowed) {
              TR.fill(result, [h('div', { class: 'block call' }, h('h3', {}, "This won't work"), h('ul', { class: 'plain' }, c.reasons.map(function (t) { return h('li', {}, t); }))), other]);
              return;
            }
            var why = O.select([['', 'Pick a reason']].concat(Object.keys(O.me.reasons).map(function (k) { return [k, O.me.reasons[k]]; })), ''), note = h('input', { type: 'text', maxlength: 300 });
            var f = O.form({ class: 'apply' }, function () {
              if (!why.value) { f.problem(['Pick a reason. It goes in the activity log.']); why.focus(); return null; }
              return O.post('edit/apply', { hostel: hid, edit: o[0], reason: why.value, note: note.value, version: d.version }).then(function (r) {
                O.toast(o[0][0] === 'swap' ? 'Swapped.' : 'Moved ' + s.name + ' to ' + o[1].room + '.');
                if (alive()) { refresh(r); room(o[1].room); }
              });
            }, [h('table', { class: 'change' }, h('thead', {}, h('tr', {}, ['Room', 'Now', 'After'].map(function (t) { return h('th', { scope: 'col' }, t); }))),
              h('tbody', {}, c.rooms.map(function (r) {
                var size = d.rooms.filter(function (y) { return y.room === r.room; })[0], alone = size && r.room === from && o[0][0] === 'move' && size.members.length === 2;
                var comes = r.room === from ? (o[0][0] === 'swap' ? o[4] : null) : s, goes = r.room === from ? s : o[4];
                var then = size && size.members.filter(function (m) { return !goes || m.id !== goes.id; }).concat(comes || []);
                return h('tr', {}, h('th', { scope: 'row' }, r.room), h('td', {}, r.before ? O.comfort(size ? fit(size) : r.before) : 'Empty'),
                  h('td', {}, alone ? 'One student alone' : r.after ? O.comfort(then && quiet({ members: then }) ? UNSURE : r.after) : 'Empty'));
              }))),
              c.reasons.length > 0 && h('ul', { class: 'plain hint' }, c.reasons.filter(function (t, i, l) { return l.indexOf(t) === i; }).map(function (t) { return h('li', {}, t); })),
              O.field('Reason', why), O.field('Note for your records (optional)', note, 'Other staff can read this.')], [O.submit(o[0][0] === 'swap' ? 'Swap them' : 'Move ' + first), other]);
            TR.fill(result, f);
          }).catch(function (e) { if (mine === asked && alive() && e.status !== 401) TR.fill(result, h('p', { class: 'problem' }, e.message)); });
        }
        split.show([h('div', { class: 'title' }, from ? O.plate(from) : null, h('h2', {}, (from ? 'Move ' : 'Find a bed for ') + s.name)),
          h('p', { class: 'hint' }, 'We check it against what both rooms can live with before anything changes.'),
          O.field(from ? 'Swap with, or move to' : 'Move to', find), suggest, hits, result,
          from && h('div', { class: 'row end' }, h('button', { type: 'button', class: 'link', onclick: function () { room(from); } }, 'Back to ' + from))]);
        look();
        suggest.hidden = !from;
        find.focus({ preventScroll: !!from });
      }

      TR.fill(body, [top, left, bar, h('div', { class: 'tools' }, search, chips, found), split.el]);
      summary(); filters(); list();
    }

    return fetchDraft().then(function (r) { show(r); return stop; });
  };
})();
