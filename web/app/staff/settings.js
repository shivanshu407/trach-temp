/* Settings: what students see about the college, the survey's stage, the password, the log, and the final erase. */
(function () {
  'use strict';
  var h = TR.h, O = TR.office;

  function words(e) {
    var d = e.detail, n = O.count;
    switch (e.action) {
      case 'settings': return 'Saved the settings';
      case 'import_students': return 'Imported students: ' + O.n(d.added) + ' new, ' + O.n(d.updated) + ' updated';
      case 'set_rooms': return 'Set ' + n(d.rooms, 'room') + ' with ' + n(d.beds, 'bed');
      case 'export_links': return 'Downloaded survey links';
      case 'guardian_ok': return 'Noted guardian permission for ' + d.roll;
      case 'reopen': return 'Reopened the survey for ' + d.roll;
      case 'new_link': return 'Made a new link for ' + d.roll;
      case 'erase': return 'Deleted the answers of ' + d.roll;
      case 'remove': return 'Removed ' + d.roll;
      case 'match': return 'Matched from scratch';
      case 'rematch': return 'Matched again, keeping locked rooms';
      case 'match_failed': return 'Matching stopped unexpectedly';
      case 'edit': return (d.kind === 'swap' ? 'Swapped ' + d.who.join(' and ') : 'Moved ' + d.who.join(' to ')) + '. ' + (O.me.reasons[d.reason] || '') + (d.note ? ': ' + d.note : '');
      case 'lock': return 'Locked ' + d.room;
      case 'unlock': return 'Unlocked ' + d.room;
      case 'approve': return 'Approved ' + n(d.rooms, 'room') + ' for ' + n(d.placed, 'student');
      case 'unapprove': return 'Undid the approval';
      case 'publish': return 'Published ' + n(d.rooms, 'room');
      case 'help_done': return 'Marked a message done';
      case 'new_rules': return 'Sent new house rules to ' + d.room;
      case 'swap': return 'Made a swap: ' + d.moves.map(function (m) { return m.join(' to '); }).join(', ');
      case 'erase_answers': return 'Erased the answers of ' + n(d.students, 'student');
      default: return e.action.replace(/_/g, ' ');
    }
  }

  O.views.settings = function (box) {
    var s = O.ov.settings, stage = s.stage;
    var college = h('input', { type: 'text', maxlength: 80, value: s.college }), contact = h('input', { type: 'text', maxlength: 80, value: s.contact });
    var food = h('textarea', { rows: 2, maxlength: 200, placeholder: 'Dry snacks are fine in rooms. Cooked food stays in the mess.' });
    food.value = s.food_rule || '';
    var date = function (k) { return h('input', { type: 'date', value: s[k] }); }, closes = date('closes'), out = date('rooms_out'), move = date('move_in');
    var general = O.form({}, function () {
      if (!closes.value || !out.value || !move.value) { general.problem(['Fill in all three dates.']); return null; }
      var moved = closes.value !== s.closes || out.value !== s.rooms_out || move.value !== s.move_in;
      if (moved && (closes.value > out.value || out.value > move.value)) { general.problem(['The dates should go in order: survey closes, rooms out, move-in.']); return null; }
      return O.post('settings', { college: college.value, contact: contact.value, food_rule: food.value.trim(), stage: stage, closes: closes.value, rooms_out: out.value, move_in: move.value }).then(function (r) { s = r; O.toast('Settings saved.'); return O.load(); });
    }, [h('h2', {}, 'College and survey'),
      O.field('College name', college), O.field('Who students should contact', contact, 'Finishes the sentence "Ask ..." in the student app. For example: the warden\'s office, Block A'),
      O.field('Food rule for every room', food, 'Students read this before the survey and again on their room page. Leave it empty if you have none. Someone who needs different food should ask you directly, not the survey.'),
      h('fieldset', {}, h('legend', {}, 'Survey'), O.radios('stage', [['setup', 'Not open yet', "Links work, but students can't start."], ['open', 'Open', 'Students can answer.'], ['closed', 'Closed', 'No more answers. Reports and rooms stay visible.']], stage, function (v) { stage = v; })),
      h('div', { class: 'three' }, O.field('Survey closes', closes), O.field('Rooms out', out), O.field('Move-in', move)),
      h('p', { class: 'hint' }, "Students see these dates. They don't open or close anything by themselves: change the survey above when the day comes. Check-ins open two weeks after move-in.")], O.submit('Save settings'));

    var old = h('input', { type: 'password', autocomplete: 'current-password' }), fresh = h('input', { type: 'password', autocomplete: 'new-password' });
    var pass = O.form({}, function () {
      if (fresh.value.length < 10) { pass.problem(['Use at least 10 characters.']); return null; }
      return O.post('password', { old: old.value, 'new': fresh.value }).then(function () { O.signIn('Password changed. Sign in with the new one.'); });
    }, [h('h2', {}, 'Your password'), h('input', { type: 'text', autocomplete: 'username', value: O.me.user, hidden: true }), O.field('Current password', old), O.field('New password', fresh, 'At least 10 characters. You will be signed out everywhere.')], O.submit('Change password', 'btn alt'));

    var confirm = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' });
    var erase = O.form({ class: 'erase' }, function () {
      if (confirm.value.trim() !== 'ERASE') { erase.problem(['Type ERASE in capitals to confirm.']); return null; }
      return O.post('erase', { confirm: 'ERASE' }).then(function (r) { O.toast('Erased the answers of ' + O.count(r.erased, 'student') + '.'); O.go(); });
    }, [h('h2', {}, 'Erase all answers'), h('p', {}, "Do this at the end of the year, or when your college no longer needs them. Every student's answers, report, check-in and message is deleted, in every hostel. Room lists and house rules stay."),
      h('p', { class: 'must' }, "This can't be undone. A hostel that isn't published yet can't be matched on answers afterwards."), O.field('Type ERASE to confirm', confirm)], O.submit('Erase all answers', 'btn danger'));

    var log = h('ol', { class: 'log' });
    TR.add(box, [O.head('Settings', false, h('button', { type: 'button', class: 'btn plain small out', onclick: function () { O.post('logout').catch(function () {}).then(function () { O.signIn('You are signed out.'); }); } }, 'Sign out')),
      h('div', { class: 'sets' }, h('div', {}, general, pass, erase), h('section', { class: 'activity' }, h('h2', {}, 'Activity'), h('p', { class: 'hint' }, 'The last 100 things done here, newest first.'), log))]);
    return O.get('events').then(function (r) {
      TR.fill(log, r.events.map(function (e) { return h('li', {}, h('p', {}, words(e)), h('p', { class: 'hint' }, [O.when(e.at), e.actor, e.hostel].filter(Boolean).join(', '))); }));
    });
  };
})();
