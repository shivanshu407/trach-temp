/* Overview: each hostel's place on the way from a list to moved-in rooms, and the one next thing to do. */
(function () {
  'use strict';
  var h = TR.h, O = TR.office;
  var STEPS = ['Students', 'Rooms', 'Answers', 'Match', 'Approve', 'Publish', 'Follow up'];

  /** {at: step now, title, text, go: [label, view, before], also: [label, view, before]} */
  function next(x, set) {
    var waiting = x.invited + x.started, late = O.today() > set.closes || set.stage === 'closed';
    var list = function (stage) { return function () { O.wish = { stage: stage, hostel: x.id }; }; };
    if (x.published_at) {
      var opens = O.addDays(set.move_in, 14), soon = O.today() < opens;
      return { at: 6, title: soon ? 'Rooms are out' : 'See how the rooms are doing',
        text: soon ? 'Students can see their room and house rules. Check-ins open on ' + TR.day(opens) + '.' : 'Look at check-ins, house rules to update and swaps.',
        go: ['Follow up', 'after'] };
    }
    if (!x.students) return { at: 0, title: 'Import the students', text: 'A list with roll numbers and names is enough.', go: ['Import students', 'students', function () { O.wish = { add: true }; }] };
    if (!x.rooms) return { at: 1, title: 'Add the rooms', text: O.count(x.students, 'student') + ' need a bed. Type the first room number and how many there are.', go: ['Add rooms', 'rooms'] };
    if (x.beds < x.students) return { at: 1, title: O.count(x.students - x.beds, 'bed') + ' short', text: 'There are ' + O.n(x.students) + ' students and ' + O.n(x.beds) + ' beds. Add the missing rooms.', go: ['Add rooms', 'rooms'] };
    if (x.approved) return { at: 5, title: 'Ready to publish', text: 'The rooms are approved. Students see nothing until you publish.', go: ['Go to publish', 'matching'] };
    if (x.drafted) return { at: 4, title: 'Check the rooms, then approve', text: O.count(x.drafted, 'student') + ' placed. Look at the rooms marked for attention first.', go: ['Check the rooms', 'matching'] };
    if (set.stage === 'setup') return { at: 2, title: 'Open the survey', text: 'Students can start answering once the survey is open. Then send them their links.', go: ['Open the survey', 'settings'] };
    if (waiting && !late) return { at: 2, title: O.count(waiting, "student hasn't answered", "students haven't answered"),
      text: 'Send them their link again. The survey closes on ' + TR.day(set.closes) + '.', go: ['Chase answers', 'students', function () { O.wish = { stage: 'invited', hostel: x.id, links: true }; }], also: ['Match without them', 'matching'] };
    if (x.guardian_pending) return { at: 2, title: O.count(x.guardian_pending, 'guardian permission') + ' to confirm',
      text: 'These students are under 18. Their answers count only after a guardian says yes.', go: ['Confirm permissions', 'students', list('guardian')], also: ['Match without them', 'matching'] };
    return { at: 3, title: 'Ready to match', text: 'Place ' + O.count(x.students, 'student') + ' in ' + O.count(x.rooms, 'room') + '. It takes about a minute, and nobody sees the result but you.', go: ['Go to matching', 'matching'] };
  }

  function path(at) {
    return h('ol', { class: 'path', 'aria-label': 'Progress' }, STEPS.map(function (s, i) {
      return h('li', { class: i < at ? 'did' : i === at ? 'now' : '', 'aria-current': i === at ? 'step' : null }, s, i < at && h('span', { class: 'sr' }, ' (done)'));
    }));
  }

  function hostel(x, set) {
    var n = next(x, set), waiting = x.invited + x.started, usable = x.submitted - x.guardian_pending;
    var parts = [['ready', usable, 'answered', 'submitted'], ['guard', x.guardian_pending, 'waiting for a guardian', 'guardian'],
      ['wait', waiting, "haven't answered", x.invited ? 'invited' : 'started'], ['out', x.opted_out, 'chose not to answer', 'opted_out']].filter(function (p) { return p[1]; });
    var spare = x.beds - x.students;
    return h('section', { class: 'hostel' },
      h('h2', {}, x.name), path(n.at),
      h('div', { class: 'cols' },
        h('div', { class: 'next' }, h('h3', {}, n.title), h('p', {}, n.text),
          h('div', { class: 'row' }, O.link(n.go[0], n.go[1], 'btn', x.id, n.go[2]), n.also && O.link(n.also[0], n.also[1], 'link', x.id, n.also[2]))),
        h('div', { class: 'facts' },
          x.students > 0 && h('div', { class: 'bar', 'aria-hidden': 'true' }, parts.map(function (p) {
            var s = h('i', { class: p[0] }); s.style.flexGrow = p[1]; return s;
          })),
          h('ul', {}, parts.map(function (p) {
            return h('li', { class: p[0] }, O.link([h('b', {}, O.n(p[1])), ' ' + p[2]], 'students', '', x.id, function () { O.wish = { stage: p[3], hostel: x.id }; }));
          })),
          h('p', { class: x.rooms && spare < 0 ? 'beds short' : 'beds' }, x.rooms ? [h('b', {}, O.n(x.beds)), ' beds in ' + O.count(x.rooms, 'room') + ' for ', h('b', {}, O.n(x.students)), ' students',
            spare < 0 ? '. ' + O.count(-spare, 'bed') + ' short.' : spare ? '. ' + O.count(spare, 'bed') + ' spare.' : '.'] : 'No rooms added yet.'))));
  }

  O.views.overview = function (box) {
    var set = O.ov.settings, list = O.ov.hostels;
    var survey = { setup: "The survey isn't open yet.", open: 'Survey open, closes ' + TR.day(set.closes) + '.', closed: 'Survey closed.' }[set.stage];
    TR.add(box, [O.head('Overview', false, h('p', { class: 'dates' }, survey + ' Rooms out ' + TR.day(set.rooms_out) + (O.today() > set.move_in ? '. Move-in was ' : '. Move-in ') + TR.day(set.move_in) + '. ', O.link('Change', 'settings'))),
      O.ov.open_help > 0 && h('p', { class: 'strip' }, h('b', {}, O.count(O.ov.open_help, 'student message')), ' waiting for a reply. ', helpLink()),
      list.length ? list.map(function (x) { return hostel(x, set); }) :
        O.empty('Start with your student list', 'Import roll numbers and names. Each student gets a private survey link, and each hostel in the list appears here.',
          O.link('Import students', 'students', 'btn', null, function () { O.wish = { add: true }; })),
      h('p', { class: 'privacy' }, "You won't find anyone's answers here. Students are honest because only they can read them.")]);
    // Open messages are counted for the whole college, so find which hostel to open first.
    function helpLink() {
      return h('button', { type: 'button', class: 'link', onclick: function () {
        var i = 0;
        (function look() {
          if (i >= list.length) return O.go('after');
          return O.get('after', { hostel: list[i].id }).then(function (a) {
            if (a.help.length) { O.setHostel(list[i].id); return O.go('after'); }
            i++; return look();
          }).catch(function () { O.go('after'); });
        })();
      } }, 'Read');
    }
  };
})();
