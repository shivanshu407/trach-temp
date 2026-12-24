/* How each room topic looks: its ink, its object and the name on its label. The questions and
   answers themselves always come from the survey data. */
(function () {
  'use strict';
  var T = (TR.TOPIC = {
    early_alarm: { ink: 'dawn', object: 'alarm', name: 'The Alarm', show: 3 },
    clutter: { ink: 'gulabi', object: 'chair', name: 'The Chair', show: 3 },
    borrowing: { ink: 'jamun', object: 'chat', name: 'The Charger', show: 2 },
    guests: { ink: 'parrot', object: 'door', name: 'Open House', show: 4 },
    in_room_audio: { ink: 'kesar', object: 'speaker', name: 'Out Loud', show: 3 },
    late_activity: { ink: 'breeze', object: 'lamp', name: 'Lights Out', show: 3 },
    late_talk: { ink: 'jamun', object: 'phonebed', name: 'Night Call', show: 3 },
    food: { ink: 'gulabi', object: 'dabba', name: 'The Dabba', show: 2 },
    fan_ac: { ink: 'breeze', object: 'fan', name: 'Night Breeze', show: 2 }
  });
  TR.topic = function (key) { return T[key]; };

  /** A label's worth of drawing, set to a level. Returns the element and its <svg>. */
  TR.objectAt = function (key, level, cls) {
    var t = T[key], el = TR.art(TR.objectSvg(t.object, cls, '14 -8 292 312')), svg = el.firstChild;
    TR.O[t.object].set(svg, level === undefined ? t.show : level);
    svg.classList.remove('ringing');
    return el;
  };

  /** What fits on a step under the drawing. The ribbon and the spoken label keep the whole answer. */
  TR.shortAnswer = function (label) { return /^(Never|Most of the day),/.test(label) ? label.slice(0, label.indexOf(',')) : label; };
})();
