/* Rooms: the corridor as it stands, then describe each floor once or bring a list. Saving replaces the whole list. */
(function () {
  'use strict';
  var h = TR.h, O = TR.office;

  /** Rooms that share everything but their last two digits sit on one floor: G-101 to G-120. */
  function corridor(rooms) {
    var floors = [], by = {};
    rooms.forEach(function (r) {
      var m = /^(.*?)(\d+)$/.exec(r.room), key = m ? m[1].toLowerCase() + '|' + Math.floor(+m[2] / 100) : '';
      if (!by[key]) floors.push(by[key] = { rooms: [], beds: 0, named: !m });
      by[key].rooms.push(r); by[key].beds += r.beds;
    });
    return floors.map(function (f) {
      var a = f.rooms[0].room, z = f.rooms[f.rooms.length - 1].room, threes = f.rooms.filter(function (r) { return r.beds === 3; }).length;
      return h('details', { class: 'corridor' }, h('summary', {},
        h('b', {}, f.named ? 'Other rooms' : a === z ? a : a + ' to ' + z),
        h('span', { class: 'n' }, O.count(f.rooms.length, 'room') + ', ' + O.count(f.beds, 'bed') + (threes && threes < f.rooms.length ? ' (' + threes + ' with 3)' : '')),
        h('span', { class: 'doors', 'aria-hidden': 'true' }, f.rooms.slice(0, 100).map(function (r) { return h('i', { class: r.beds === 3 ? 'three-in' : '' }); }))),
        h('ul', { class: 'numbers' }, f.rooms.map(function (r) { return h('li', {}, O.plate(r.room), r.beds === 3 && h('span', { class: 'n' }, '3 beds')); })));
    });
  }

  O.views.rooms = function (box, alive) {
    var x = O.here();
    if (!x) { TR.add(box, [O.head('Rooms'), O.empty('Import students first', 'Hostels come from your student list. Once it is in, add their rooms here.', O.link('Import students', 'students', 'btn', null, function () { O.wish = { add: true }; }))]); return; }
    var spare = x.beds - x.students;
    TR.add(box, [O.head('Rooms', true), h('div', { class: 'tally' },
      h('p', {}, h('b', {}, O.n(x.rooms)), x.rooms === 1 ? ' room' : ' rooms'), h('p', {}, h('b', {}, O.n(x.beds)), ' beds'), h('p', {}, h('b', {}, O.n(x.students)), ' students'),
      h('p', { class: spare < 0 ? 'short' : 'fine' }, spare < 0 ? O.count(-spare, 'bed') + ' short' : spare ? O.count(spare, 'bed') + ' spare' : 'Exactly enough beds'))]);
    var now = h('section', { class: 'now-list' });
    /** Fetched before the page shows, so nothing jumps. */
    var ready = x.rooms ? O.get('rooms', { hostel: x.id }).then(function (r) { if (alive()) TR.fill(now, corridor(r.rooms)); }) : null;
    TR.add(box, now);
    if (x.published_at) { TR.add(box, h('p', { class: 'note' }, 'Rooms here were published on ' + TR.day(x.published_at) + ', so this list is frozen.')); return ready; }

    var saved = function (r) { O.toast('Saved ' + O.count(r.rooms, 'room') + ' with ' + O.count(r.beds, 'bed') + '.'); return O.load().then(function () { O.go(); }); };
    /** Replacing a list that exists is asked about first. */
    var save = function (path, body, what) {
      if (!x.rooms) return O.post(path, body).then(saved);
      O.ask({ title: 'Replace the room list?', body: [h('p', {}, x.name + ' has ' + O.count(x.rooms, 'room') + ' now. They will be replaced by ' + what + '.'),
        x.drafted ? h('p', {}, 'The draft rooms you already matched will need matching again.') : null], yes: 'Replace the list', act: function () { return O.post(path, body).then(saved); } });
      return null;
    };

    // ------------------------------------------------------------ floors

    var floors = h('div', { class: 'floors' }), sum = h('p', { class: 'sum', role: 'status' });
    var number = function (value, min, max, cls) { return h('input', { type: 'number', inputmode: 'numeric', min: min, max: max, value: value, class: cls || '', oninput: total }); };
    function floor(prefix, first, count) {
      var row = { prefix: h('input', { type: 'text', maxlength: 10, value: prefix, placeholder: 'G-', oninput: total }), first: number(first, 0, 99999), count: number(count, 1, 3000),
        beds: O.select([[2, '2 beds'], [3, '3 beds']], 2, total) };
      row.span = h('p', { class: 'span' });
      row.drop = h('button', { type: 'button', class: 'link', onclick: function () { row.el.remove(); total(); } }, 'Remove');
      row.el = h('div', { class: 'floor' }, O.field('Letters before', row.prefix), O.field('First number', row.first), O.field('How many rooms', row.count), O.field('Beds in each', row.beds), row.span, row.drop);
      row.el.row = row;
      return row;
    }
    function read() {
      var seen = {}, all = [], bad = null;
      var rows = Array.prototype.map.call(floors.children, function (e) { return e.row; });
      rows.forEach(function (r) {
        var first = +r.first.value, count = +r.count.value, p = r.prefix.value.trim();
        r.span.textContent = '';
        r.drop.hidden = rows.length < 2;
        if (r.first.value === '' || first % 1 || first < 0 || first > 99999 || count % 1 || count < 1 || count > 3000) { bad = bad || 'Give each row a first number and how many rooms.'; return; }
        var width = String(first + count - 1).length, name = function (i) { return p + String(first + i).padStart(width, '0'); };
        r.span.textContent = count > 1 ? name(0) + ' to ' + name(count - 1) : name(0);
        for (var i = 0; i < count; i++) {
          var k = name(i);
          if (seen[k.toLowerCase()]) bad = bad || 'Room ' + k + ' is in two rows.';
          if (/[",;\t]/.test(k)) bad = bad || 'Use letters, numbers and dashes in room numbers.';
          seen[k.toLowerCase()] = 1;
          all.push([k, +r.beds.value]);
        }
      });
      return { rooms: all, rows: rows, bad: bad, beds: all.reduce(function (n, r) { return n + r[1]; }, 0) };
    }
    function total() {
      var t = read(), gap = t.beds - x.students;
      sum.className = 'sum' + (t.bad || gap < 0 ? ' short' : '');
      sum.textContent = t.bad || O.count(t.rooms.length, 'room') + ', ' + O.count(t.beds, 'bed') + ' for ' + O.count(x.students, 'student') + '. ' +
        (gap < 0 ? O.count(-gap, 'more bed') + ' needed.' : gap ? O.count(gap, 'bed') + ' spare.' : 'Exactly enough.') +
        (!t.bad && gap >= 0 && x.students % 2 && t.rooms.every(function (r) { return r[1] === 2; }) ? ' With an odd number of students, make one room 3 beds so nobody is left over.' : '');
    }
    floors.appendChild(floor('', 101, Math.max(1, Math.ceil(x.students / 2))).el);
    var make = O.form({ class: 'make' }, function () {
      var t = read(), r = t.rows[0], what = O.count(t.rooms.length, 'room');
      if (t.bad) { make.problem([t.bad]); return null; }
      if (t.rows.length === 1) return save('rooms/make', { hostel: x.id, prefix: r.prefix.value.trim(), first: +r.first.value, count: +r.count.value, beds: +r.beds.value }, what);
      return save('rooms/import', { hostel: x.id, text: 'room,beds\n' + t.rooms.map(function (q) { return q.join(','); }).join('\n') }, what);
    }, [!x.rooms && h('h2', {}, 'Number the rooms'), h('p', { class: 'hint' }, 'One row for each run of numbers. For 101 to 120 and 201 to 220, add two rows.'), floors,
      h('button', { type: 'button', class: 'link more', onclick: function () {
        var last = floors.lastChild.row, next = (Math.floor((+last.first.value || 0) / 100) + 1) * 100 + 1, f = floor(last.prefix.value, next, +last.count.value || 20);
        while (next <= +last.first.value + (+last.count.value || 0) - 1) next += 100;
        f.first.value = next;
        floors.appendChild(f.el); total(); f.first.focus();
      } }, 'Add another floor or block'), sum], O.submit('Save these rooms'));

    // ------------------------------------------------------------ a list

    var text = h('textarea', { rows: 6, spellcheck: 'false', placeholder: 'room, beds\nG-101, 2\nG-102, 3' });
    var bring = O.form({ class: 'bring' }, function () {
      if (!text.value.trim()) { bring.problem(['Choose a file or paste your list first.']); return null; }
      return save('rooms/import', { hostel: x.id, text: text.value }, 'the rooms in your list');
    }, [h('p', { class: 'hint' }, 'The first row names the columns: room, and beds if they differ. Rooms without a number of beds get 2.'),
      O.field('Choose a CSV file', O.fileInput(text, function (m) { bring.problem([m]); })), O.field('Or paste from your spreadsheet', text)], O.submit('Save this list', 'btn alt'));

    var forms = [make, h('details', { class: 'other' }, h('summary', {}, 'I have a list of rooms'), bring)];
    // With rooms already in, the form that replaces them all stays folded away.
    TR.add(box, x.rooms ? h('details', { class: 'other redo' }, h('summary', {}, 'Change the room list'), h('p', { class: 'must' }, 'What you save here replaces all ' + O.count(x.rooms, 'room') + '.'), forms) : forms);
    total();
    return ready;
  };
})();
