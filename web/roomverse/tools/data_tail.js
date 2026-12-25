
  /* ================================================================== *
   * Room-Verse extras. Content-neutral by rule: trach never rewards or judges an answer
   * (self-flattering answers are its biggest measured loss). Personas only *describe* a
   * habit mix, every one equally upbeat; XP and badges count progress, never answer content
   * (the one exception, asked for by the project lead, is a badge for honestly using "Not sure").
   * ================================================================== */

  // One persona per sign combination of (night, social, tidy, share). "tidy" = clears shared
  // space sooner; "share" = shares things more freely. Neither end is better than the other.
  function persona(id, name, blurb, n, s, t, sh) {
    return { id: id, name: name, blurb: blurb, match: { night: n, social: s, tidy: t, share: sh } };
  }
  var PERSONAS = [
    persona('neon_host', 'The Neon Night Host',
      'Comes alive after dark with friends around, clears shared space quickly and shares freely. Late-night hangouts, tidy landings.', 1, 1, 1, 1),
    persona('after_hours_curator', 'The After-Hours Curator',
      'A sociable night owl who keeps shared space clear and their own things their own. Open door, labelled shelf.', 1, 1, 1, -1),
    persona('midnight_web_slinger', 'The Midnight Web-Slinger',
      'Late nights, good company, a relaxed clean-up rhythm and an open-handed approach to stuff. Swings in when the city glows.', 1, 1, -1, 1),
    persona('rooftop_rebel', 'The Rooftop Rebel',
      'Night-time energy and a busy room, an easy-going clean-up pace, and a clear line between mine and yours.', 1, 1, -1, -1),
    persona('moonlight_sentinel', 'The Moonlight Sentinel',
      'Quietly up past midnight, keeps shared space clear and is happy to share. A calm presence on the night shift.', 1, -1, 1, 1),
    persona('shadow_archivist', 'The Shadow Archivist',
      'A quiet night owl with a quick clean-up habit and personal gear kept personal. Calm, precise, a little mysterious.', 1, -1, 1, -1),
    persona('three_am_glitch', 'The 3 AM Glitch',
      'Low-key late nights, a relaxed clean-up rhythm and a share-what-you-have attitude. Mellow and nocturnal.', 1, -1, -1, 1),
    persona('hoodie_hermit', 'The Hoodie Hermit',
      'A cosy late-night corner, an unhurried clean-up pace and their own things close at hand. Peaceful and self-contained.', 1, -1, -1, -1),
    persona('dawn_patrol_defender', 'Dawn Patrol Defender',
      'Up with the sun, enjoys company, clears shared space quickly and shares freely. Friendly-neighbourhood energy.', -1, 1, 1, 1),
    persona('sunrise_strategist', 'The Sunrise Strategist',
      'An early riser and a people person who keeps shared space clear and their own things their own. Plans the day before it starts.', -1, 1, 1, -1),
    persona('daybreak_hype_spider', 'The Daybreak Hype-Spider',
      'Morning energy, friends around, a relaxed clean-up rhythm and happy to share. Golden-hour buzz.', -1, 1, -1, 1),
    persona('morning_mayhem', 'Morning Mayhem',
      'Up early and sociable, easy-going about clean-up timing, and clear about whose things are whose. A lively daytime orbit.', -1, 1, -1, -1),
    persona('early_bird_guardian', 'The Early-Bird Guardian',
      'Early nights, a quieter room, a quick clean-up habit and an open charger. Steady, zero-fuss energy.', -1, -1, 1, 1),
    persona('quiet_dawn_watcher', 'The Quiet Dawn Watcher',
      'Calm mornings, shared space cleared quickly, personal gear kept personal. Peace and order across every dimension.', -1, -1, 1, -1),
    persona('sleepy_sunbeam', 'The Sleepy Sunbeam',
      'Early to bed, a relaxed clean-up rhythm and generous with what they have. A soft, cosy daytime roommate.', -1, -1, -1, 1),
    persona('solo_sunrise_drifter', 'The Solo Sunrise Drifter',
      'Early, quiet, unhurried about clean-up and fully independent. Does their own thing in their own corner of the verse.', -1, -1, -1, -1)
  ];

  // XP is progress-only and the same total for every student who finishes:
  // 250 per finished topic, 250 per finished chapter, 50 per core best-worst screen,
  // 50 for the interests screen. Screens that only some answers trigger (promises, confirm
  // screens, firm-limit choice, tie-breaks) carry no XP, so no answer path earns more.
  var XP_RULES = { topic: 250, chapter: 250, bwsCore: 50, profile: 50 };
  var RANKS = [
    { min: 0, name: 'Spider-Rookie' },
    { min: 400, name: 'Thwip Trainee' },
    { min: 1000, name: 'Rooftop Runner' },
    { min: 1700, name: 'Block Web-Head' },
    { min: 2500, name: 'Multiverse Regular' },
    { min: 3200, name: 'Spectacular Roomie' },
    { min: 3850, name: 'Amazing Spider-Roomie' }   // = every finished survey
  ];
  // Badge tests receive progress facts only (see SV.game.progress): never an answer's value.
  var BADGES = [
    { id: 'origin_story', name: 'Origin Story', icon: 'star', desc: 'Answered your first screen.',
      test: function (p) { return p.answered >= 1; } },
    { id: 'morning_swing', name: 'Morning Swing', icon: 'sun', desc: 'Finished the morning chapter.',
      test: function (p) { return p.chaptersDone >= 1; } },
    { id: 'afternoon_patrol', name: 'Afternoon Patrol', icon: 'clock', desc: 'Finished the afternoon chapter.',
      test: function (p) { return p.chaptersDone >= 2; } },
    { id: 'evening_rounds', name: 'Evening Rounds', icon: 'users', desc: 'Finished the evening chapter.',
      test: function (p) { return p.chaptersDone >= 3; } },
    { id: 'night_watch', name: 'Night Watch', icon: 'moon', desc: 'Finished the night chapter.',
      test: function (p) { return p.chaptersDone >= 4; } },
    { id: 'bedtime_story', name: 'Bedtime Story', icon: 'book', desc: 'Finished the bedtime chapter.',
      test: function (p) { return p.chaptersDone >= 5; } },
    { id: 'honest_spider_sense', name: 'Honest Spider-Sense', icon: 'shield',
      desc: 'Used “Not sure” when you weren’t sure. A guess would have been worse.',
      test: function (p) { return p.notSure >= 1; } },
    { id: 'second_draft', name: 'Second Draft', icon: 'check', desc: 'Went back and changed an earlier answer.',
      test: function (p) { return p.edits >= 1; } },
    { id: 'pact_ready', name: 'Pact Ready', icon: 'heart', desc: 'Finished the whole survey.',
      test: function (p) { return p.complete; } }
  ];

  /* Scene glue (SV.scene zones; times are hours of the day, 24+ wraps). */
  var TOPIC_ZONE = {
    early_alarm: 'alarm', clutter: 'floor', borrowing: 'charger', late_talk: 'bedA', food: 'fridge', guests: 'door',
    in_room_audio: 'speaker', late_activity: 'lamp', fan_ac: 'fan', bws: 'overview', profile: 'overview'
  };
  var CHAPTER_TIME = { morning: 7.5, afternoon: 14, evening: 19.5, night: 23.5, bedtime: 0.5 };
  // Behaviour level -> room state keys (index = level). Unknown / unanswered -> room default.
  var ROOM_MAP = {
    early_alarm: { alarmTime: ['08:30', '07:30', '06:30', '05:30', '04:30'] },
    clutter: { tidiness: [10, 8, 5, 3, 1] },
    borrowing: { charger: ['mine', 'ask', 'shared', 'shared'], devices: [1, 2, 2, 3] },
    food: { shareFood: [false, true, true, true] },
    guests: { guests: [0, 1, 2, 3, 4] },
    in_room_audio: { music: [0, 2, 4, 7, 10], headphones: [true, true, false, false, false] },
    late_activity: { lamp: [0, 0.3, 0.5, 0.7, 1] },
    fan_ac: { fanSpeed: [0, 1, 3, 4, 5], acTemp: [28, 26, 24, 22, 20] }
  };
  // The scene's own defaults (CONTRACT2 room state keys).
  var ROOM_DEFAULTS = {
    fanSpeed: 2, acTemp: 24, windowOpen: false, timeOfDay: 21, mainLight: true, lamp: 0.6,
    lightTone: 'warm', charger: 'shared', devices: 2, alarmTime: '07:00', snooze: 1,
    alarmMode: 'sound', music: 3, headphones: true, guests: 1, tidiness: 6, shareFood: true,
    divider: false, doorSign: 'none', plants: 1, studyMode: false
  };

  SV.DATA = {
    version: 3, TRACH: TRACH, personas: PERSONAS, XP_RULES: XP_RULES, RANKS: RANKS, BADGES: BADGES,
    TOPIC_ZONE: TOPIC_ZONE, CHAPTER_TIME: CHAPTER_TIME, ROOM_MAP: ROOM_MAP, ROOM_DEFAULTS: ROOM_DEFAULTS
  };
})();
