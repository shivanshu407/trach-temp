/* Students: find someone, import a list, hand out links, and the few things the office can do for one student. */
(function () {
  'use strict';
  var h = TR.h, O = TR.office, PAGE = 100;
  var STAGE = { invited: 'Not started', started: 'Started', submitted: 'Answered', opted_out: 'Chose not to answer' };
  var status = function (s) { return s.stage === 'submitted' && s.guardian === 'pending' ? ['guard', 'Waiting for guardian'] : [s.stage, STAGE[s.stage]]; };

  O.views.students = function (box, alive) {
    var w = O.wish || {}, f = { q: '', stage: w.stage || '', hostel: w.hostel || '', offset: 0 }, asked = 0;
    O.wish = null;
    var list = h('ul', { class: 'rows people' }), found = h('p', { class: 'found', role: 'status' }), pager = h('div', { class: 'pager' });
    var split = O.split([list, pager], [h('h2', {}, 'Pick a student'), h('p', {}, 'Copy their link, note a guardian\'s permission or reopen their survey.')]);
    var openId = null;
    split.onclose = function () { openId = null; mark(); };

    function mark() {
      Array.prototype.forEach.call(list.querySelectorAll('button'), function (b) { b.setAttribute('aria-expanded', String(+b.dataset.id === openId)); });
    }
    function load() {
      var mine = ++asked;
      list.classList.add('wait');
      return O.get('students', { q: f.q, stage: f.stage, hostel: f.hostel, limit: PAGE, offset: f.offset }).then(function (r) {
        if (mine !== asked || !alive()) return null;
        list.classList.remove('wait');
        if (!r.students.length && f.offset) { f.offset = Math.max(0, f.offset - PAGE); return load(); }
        found.textContent = r.total ? O.count(r.total, 'student') : f.q || f.stage || f.hostel ? 'Nobody matches. Try fewer filters.' : 'No students yet.';
        TR.fill(list, r.students.map(function (s) {
          var st = status(s);
          return h('li', {}, h('button', { type: 'button', 'data-id': s.id, 'aria-expanded': 'false', onclick: function () { show(s); } },
            h('span', { class: 'roll' }, s.roll), h('b', {}, s.name), h('span', { class: 'where' }, s.hostel), h('span', { class: 'state ' + st[0] }, st[1])));
        }));
        mark();
        TR.fill(pager, r.total > PAGE && [
          h('button', { type: 'button', class: 'btn plain small', disabled: !f.offset, onclick: function () { turn(-PAGE); } }, 'Previous'),
          h('span', {}, O.n(f.offset + 1) + ' to ' + O.n(Math.min(r.total, f.offset + PAGE)) + ' of ' + O.n(r.total)),
          h('button', { type: 'button', class: 'btn plain small', disabled: f.offset + PAGE >= r.total, onclick: function () { turn(PAGE); } }, 'Next')]);
        return r;
      }).catch(function (e) {
        if (mine !== asked || !alive()) return;
        list.classList.remove('wait');
        found.textContent = e.message;
      });
    }
    function turn(by) { f.offset += by; load().then(function () { window.scrollTo(0, 0); }); }
    function change(k, v) { f[k] = v; f.offset = 0; load(); }

    // ------------------------------------------------------------ one student

    function show(s, keep) {
      openId = s.id;
      var st = status(s), first = s.name.split(' ')[0], hostel = O.ov.hostels.filter(function (x) { return x.name === s.hostel; })[0] || {};
      var frozen = !!hostel.published_at, link = O.me.base + '/s/' + s.token;
      var act = function (action, done, gone) {
        return function () {
          return O.post('students/action', { id: s.id, action: action }).then(function () {
            O.toast(done);
            return Promise.all([O.load(), gone ? null : O.get('students', { q: s.roll, limit: 500 })]);
          }).then(function (r) {
            var fresh = r[1] && r[1].students.filter(function (x) { return x.id === s.id; })[0];
            return load().then(function () { if (!alive()) return; if (fresh) show(fresh, true); else split.close(); });
          });
        };
      };
      // Each choice opens in place and says exactly what will happen before anything does.
      var choice = function (label, title, lines, yes, run, danger) {
        return h('details', { class: 'choice' + (danger ? ' risky' : '') }, h('summary', {}, label),
          h('div', {}, h('h4', {}, title), lines.map(function (x) { return h('p', {}, x); }), O.button(yes, run, danger ? 'btn danger' : 'btn teal')));
      };
      var copy = h('button', { type: 'button', class: 'btn teal', onclick: function () {
        var ok = function () { O.toast('Link copied. Send it only to ' + first + '.'); };
        var hand = function () { field.focus(); field.select(); O.toast('Press copy on your keyboard or phone to copy the link.'); };
        if (navigator.clipboard) navigator.clipboard.writeText(link).then(ok, hand); else hand();
      } }, 'Copy link');
      var field = h('input', { type: 'text', readonly: true, value: link, 'aria-label': 'Survey link for ' + s.name, onfocus: function () { field.select(); } });

      split.show([
        h('h2', {}, s.name), h('p', { class: 'sub' }, s.roll + ', ' + s.hostel), h('p', {}, h('span', { class: 'state ' + st[0] }, st[1])),
        s.guardian === 'pending' && h('div', { class: 'block call' }, h('h3', {}, 'Guardian permission'),
          h('p', {}, first + ' is under 18. Press this once a parent or guardian has told you yes, by phone, message or form.' + (s.stage === 'submitted' ? ' Until then their answers are not used for matching.' : '')),
          O.button('Guardian said yes', act('guardian_ok', 'Permission noted for ' + s.name + '.'), 'btn')),
        s.guardian === 'confirmed' && h('p', { class: 'quiet' }, 'A guardian has said yes.'),
        h('div', { class: 'block' }, h('h3', {}, 'Their private link'), h('p', { class: 'hint' }, 'Send it only to ' + first + '. They lock it with their own PIN when they start.'),
          h('div', { class: 'copy' }, field, copy)),
        h('div', { class: 'block' }, h('h3', {}, 'If something needs changing'),
          (s.stage === 'submitted' || s.stage === 'opted_out') && !frozen && choice('Reopen the survey', 'Let ' + first + ' answer again?',
            [s.stage === 'submitted' ? 'Their answers go back to being unfinished. They can change them, then must send them again. If you made them a new link since, they start from the beginning.' : 'They can start the survey if they changed their mind.',
              s.stage === 'submitted' && 'Until they send them, matching treats them as not answered.'].filter(Boolean), 'Reopen for ' + first, act('reopen', 'Survey reopened for ' + s.name + '.')),
          choice('Make a new link', 'Replace the link and PIN?', ['For a forgotten PIN, or a link that went to the wrong person. The old link stops working at once.',
            s.stage === 'started' ? 'Their unfinished survey is erased. They start from the beginning.' : s.stage === 'submitted' ? 'Their answers still count for matching, but they can no longer open their earlier report.' : 'They have nothing saved yet, so nothing is lost.'],
            'Make a new link', act('new_link', 'New link ready. Send it to ' + s.name + '.'), s.stage === 'started' || s.stage === 'submitted'),
          s.stage !== 'invited' && choice('Delete their answers', 'Delete everything ' + first + ' answered?', ["Their answers, report and check-in are deleted for good. This can't be undone.",
            frozen ? 'They keep their room and its house rules. Shared interests disappear from the room page.' : 'They stay on the list and are matched as someone who did not answer.'], 'Delete answers', act('erase', 'Answers deleted for ' + s.name + '.'), true),
          !frozen && choice('Remove from the list', 'Remove ' + first + ' completely?', ["Their name, link and any answers are deleted. This can't be undone.",
            'If this hostel is already matched, match it again afterwards.'], 'Remove ' + first, act('remove', s.name + ' was removed.', true), true),
          frozen && h('p', { class: 'hint' }, "Rooms in this hostel are published, so students can't be removed or reopened."))], keep);
      mark();
    }

    // ------------------------------------------------------------ links and import

    function links() {
      var total = O.ov.hostels.reduce(function (n, x) { return n + x.students; }, 0), waiting = O.ov.hostels.reduce(function (n, x) { return n + x.invited + x.started; }, 0);
      var d = O.ask({ title: 'Survey links', body: [
        h('p', {}, 'A spreadsheet with one private link per student, for all hostels. Use it with your message or mail tool so each student gets only their own.'),
        h('div', { class: 'stack' },
          waiting > 0 && h('a', { class: 'btn', href: TR.STAFF.url('links.csv', { waiting: 1 }), download: 'survey-links.csv', onclick: later }, 'Only those still to answer (' + O.n(waiting) + ')'),
          h('a', { class: waiting ? 'btn plain' : 'btn', href: TR.STAFF.url('links.csv'), download: 'survey-links.csv', onclick: later }, 'All students (' + O.n(total) + ')'),
          h('button', { type: 'button', class: 'link', onclick: function () { d.shut(); } }, 'Close')),
        h('p', { class: 'hint' }, "Don't post the file in a group. Anyone with an unused link could answer as that student.")] });
      function later() { setTimeout(function () { d.shut(); O.toast('Your download has started.'); }, 50); }
    }

    function add() {
      var text = h('textarea', { rows: 5, spellcheck: 'false', placeholder: 'roll, name, hostel\n27G0001, Kavya Reddy, Godavari Hostel' });
      var one = h('input', { type: 'text', maxlength: 60, list: 'hostel-names' });
      var seen = h('p', { class: 'hint', role: 'status' });
      var look = function () {
        var n = text.value.split(/\r?\n/).filter(function (l) { return l.trim(); }).length - 1;
        seen.textContent = n > 0 ? O.count(n, 'student row') + ' in the list.' : '';
      };
      text.addEventListener('input', look);
      var form = O.form({ class: 'import' }, function () {
        if (!text.value.trim()) { form.problem(['Choose a file or paste your list first.']); return null; }
        return O.post('students/import', { text: text.value, hostel: one.value }).then(function (r) {
          d.shut();
          O.toast([r.added && O.count(r.added, 'student') + ' added', r.updated && O.n(r.updated) + ' updated'].filter(Boolean).join(', ') + '.');
          return O.load().then(function () { if (alive()) O.go(); });
        });
      }, [
        h('p', {}, 'The first row names the columns. You need a roll number and a name. A hostel column is best if the list covers more than one.'),
        h('table', { class: 'eg' }, h('caption', { class: 'sr' }, 'Example list'),
          h('thead', {}, h('tr', {}, ['Roll no', 'Name', 'Hostel'].map(function (c) { return h('th', { scope: 'col' }, c); }))),
          h('tbody', {}, [['27G0001', 'Kavya Reddy', 'Godavari Hostel'], ['27G0002', 'Rashi Kulkarni', 'Godavari Hostel']].map(function (r) { return h('tr', {}, r.map(function (c) { return h('td', {}, c); })); }))),
        O.field('Choose a file', O.fileInput(text, function (m) { form.problem([m]); }, look), 'CSV file. From Excel or Google Sheets: Save as or Download, then CSV.'),
        O.field('Or paste from your spreadsheet', text), seen,
        O.field('Hostel for everyone', one, "Only if your list has no hostel column."),
        h('datalist', { id: 'hostel-names' }, O.ov.hostels.map(function (x) { return h('option', { value: x.name }); })),
        h('p', { class: 'hint' }, "Importing again is safe: a roll number already here gets its name and hostel updated, and keeps its link and answers. Nobody is removed.")],
        [O.submit('Import'), h('button', { type: 'button', class: 'btn plain', onclick: function () { d.shut(); } }, 'Cancel')]);
      var d = O.ask({ title: 'Import students', body: form, wide: true });
    }

    // ------------------------------------------------------------ the page

    var wait, search = h('input', { type: 'search', placeholder: 'Name or roll number', 'aria-label': 'Search students', autocomplete: 'off', oninput: function () {
      clearTimeout(wait); wait = setTimeout(function () { change('q', search.value.trim()); }, 180);
    } });
    var any = O.ov.hostels.some(function (x) { return x.students; });
    TR.add(box, [O.head('Students', false, [any && h('button', { type: 'button', class: 'btn plain small', onclick: links }, 'Get survey links'),
      h('button', { type: 'button', class: any ? 'btn plain small' : 'btn small', onclick: add }, 'Import students')]),
    any || w.stage ? [h('div', { class: 'tools' }, search,
      O.select([['', 'Any status'], ['invited', 'Not started'], ['started', 'Started, not sent'], ['submitted', 'Answered'], ['guardian', 'Waiting for guardian'], ['opted_out', 'Chose not to answer']], f.stage, function (v) { change('stage', v); }, { 'aria-label': 'Status' }),
      O.ov.hostels.length > 1 && O.select([['', 'All hostels']].concat(O.ov.hostels.map(function (x) { return [x.id, x.name]; })), f.hostel, function (v) { change('hostel', v); }, { 'aria-label': 'Hostel' }), found), split.el] :
      O.empty('No students yet', 'Import your list to give each student a private survey link.', null)]);
    if (w.add || w.links) setTimeout(function () { if (alive()) (w.add ? add : links)(); }, 0);
    return any ? load() : null;
  };

  /** File chooser that puts a CSV's text into ``text``; explains itself when handed a workbook. */
  O.fileInput = function (text, problem, done) {
    var el = h('input', { type: 'file', accept: '.csv,.tsv,.txt,text/csv,text/plain', onchange: function () {
      var file = el.files[0];
      if (!file) return;
      if (file.size > 1900000) { problem('That file is too large. Split it into smaller lists.'); return; }
      file.arrayBuffer().then(function (buf) {
        var b = new Uint8Array(buf);
        if (/\.(xlsx?|ods|numbers|pdf|docx?)$/i.test(file.name) || (b[0] === 80 && b[1] === 75)) {
          el.value = '';
          problem("That's a workbook, not a CSV. In Excel choose Save as, then CSV. Or select the cells, copy them and paste below.");
          return;
        }
        var s = new TextDecoder(b[0] === 255 && b[1] === 254 ? 'utf-16le' : 'utf-8').decode(buf);
        if (s.indexOf('\ufffd') >= 0) s = new TextDecoder('windows-1252').decode(buf);
        text.value = s;
        if (done) done();
      });
    } });
    return el;
  };
})();
