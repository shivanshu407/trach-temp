/* The college's front page: a room that follows the first student's lights, one real card from
   the deck, and the drawings. The page reads fine without any of it. */
(function () {
  'use strict';
  var h = TR.h, $ = function (id) { return document.getElementById(id); };

  // ---------------------------------------------------------------- one room, one light switch
  // The same rule the engine uses for a pair: a house rule must be one the first student can
  // keep and the second can live with. If there is none, the room is never made.
  var TIME = ['22:30', '23:30', '00:30', '01:30', 'later'], said = { usual: 3, could: 1, limit: 1 }, first = true;
  var room = TR.Room($('scene'), 26);
  var LEVELS = { early_alarm: 2, clutter: 0, in_room_audio: 0, food: 1, guests: 0, borrowing: 2, fan_ac: 2 };

  function result() {
    if (said.usual <= said.limit) return ['It works as it is', 'No rule needed for the lights.'];
    if (said.could <= said.limit) return ['They need a house rule: lights off by ' + TIME[said.limit], 'Asha said that’s possible, and Meera can sleep.'];
    return ['We’d never put these two in one room', 'No house rule is okay for both of them. Trach finds each of them someone else.'];
  }
  function show() {
    var r = result();
    $('res').textContent = r[0]; $('res2').textContent = r[1];
    room.set({ light: first ? 'evening' : 'night', levels: Object.assign({ late_activity: said.usual }, LEVELS) });
    document.querySelectorAll('#dials input[name=could]').forEach(function (i) { i.disabled = +i.value > said.usual; i.checked = +i.value === said.could; });
  }
  function dial(key, text) {
    return h('fieldset', {}, h('legend', {}, text), h('div', { class: 'times' }, TIME.map(function (t, i) {
      return h('label', {}, h('input', { type: 'radio', name: key, value: i, checked: said[key] === i, onchange: function () {
        said[key] = i; first = false;
        if (said.could > said.usual) said.could = said.usual;
        show();
      } }), h('span', {}, t));
    })));
  }
  TR.fill($('dials'), [dial('usual', 'Asha’s lights are usually off by'), dial('could', 'If the room agreed, Asha could manage'),
    dial('limit', 'Meera can live with lights on until')]);
  show();

  // ---------------------------------------------------------------- a real card

  var show3 = ['order2', 'close4', 'voice2', 'steer1', 'energy4'], at = 0;
  var cards = show3.map(function (id) { return TR.DECK.cards.filter(function (c) { return c.id === id; })[0]; }).filter(Boolean);
  function card() {
    var c = cards[at % cards.length];
    TR.fill($('card'), [h('p', { class: 'stem' }, c.stem), h('p', { class: 'side' }, c.left), h('p', { class: 'side' }, c.right)]);
  }
  if (cards.length) {
    card();
    $('card').setAttribute('aria-live', 'polite');
    $('another').hidden = false;
    $('another').addEventListener('click', function () { at++; card(); });
  }

  // ---------------------------------------------------------------- drawings

  var NAMES = { fairylights: 'The Fairy Lights', kettle: 'The Kettle', powerstrip: 'The Power Strip', desklamp: 'The Desk Lamp',
    window: 'The Window', blanket: 'The Blanket', bicycle: 'The Bicycle', bookshelf: 'The Bookshelf' };
  TR.fill($('objects'), TR.OBJECTS.map(function (id) { return h('li', {}, TR.art(TR.object(id)), h('span', {}, NAMES[id])); }));
  document.querySelectorAll('.duo').forEach(function (el) {
    TR.fill(el, [TR.art(TR.object(el.dataset.a)), TR.art(TR.object(el.dataset.b))]);
  });
})();
