/* SV.DATA v3 — survey + matching content for Into the Room-Verse.
   SV.DATA.TRACH is GENERATED from trach-temp trach/ (instrument 1.2.0) (trach/model.py, trach/instrument/items.py,
   adaptive.py, bws.py, scoring.py, explain.py) by a JSON dump: every string is the reference text,
   byte for byte. Do not hand-edit it; regenerate with `python web/roomverse/tools/gen_data.py`
   (instrument text changes bump INSTRUMENT_VERSION). Below it: Room-Verse extras from
   tools/data_tail.js (personas, progress-only badges/ranks, scene glue). Classic script. */
(function () {
  'use strict';
  var SV = (window.SV = window.SV || {});
  var TRACH = {
   "source": "trach-temp trach/ (instrument 1.2.0)",
   "INSTRUMENT_VERSION": "1.2.0",
   "UNKNOWN": -1,
   "TOPICS": [
    {
     "key": "late_activity",
     "label": "Lights and activity late at night",
     "kind": "intensity",
     "channel": "sleep",
     "levels": [
      "done by 22:30",
      "until 23:30",
      "until 00:30",
      "until 01:30",
      "after 01:30"
     ],
     "aggregate": "max",
     "per_month": []
    },
    {
     "key": "early_alarm",
     "label": "Early alarms and getting ready",
     "kind": "intensity",
     "channel": "sleep",
     "levels": [
      "after 08:00",
      "07:00-08:00",
      "06:00-07:00",
      "05:00-06:00",
      "before 05:00"
     ],
     "aggregate": "max",
     "per_month": []
    },
    {
     "key": "in_room_audio",
     "label": "Calls, music or videos out loud in the room",
     "kind": "intensity",
     "channel": "focus",
     "levels": [
      "never",
      "rarely",
      "some evenings",
      "most evenings",
      "much of the day"
     ],
     "aggregate": "sum",
     "per_month": [
      0,
      2,
      8,
      16,
      30
     ]
    },
    {
     "key": "guests",
     "label": "Friends dropping by the room",
     "kind": "intensity",
     "channel": "space",
     "levels": [
      "never",
      "monthly",
      "weekly",
      "several times a week",
      "daily"
     ],
     "aggregate": "sum",
     "per_month": [
      0,
      1,
      4,
      12,
      30
     ]
    },
    {
     "key": "clutter",
     "label": "Clutter in shared space",
     "kind": "intensity",
     "channel": "space",
     "levels": [
      "cleared same day",
      "cleared daily",
      "cleared weekly",
      "occasionally",
      "rarely"
     ],
     "aggregate": "max",
     "per_month": []
    },
    {
     "key": "food",
     "label": "Food kept or eaten in the room",
     "kind": "intensity",
     "channel": "space",
     "levels": [
      "none",
      "packaged snacks",
      "home-cooked veg",
      "non-veg or eggs"
     ],
     "aggregate": "max",
     "per_month": []
    },
    {
     "key": "borrowing",
     "label": "Using each other's things",
     "kind": "intensity",
     "channel": "privacy",
     "levels": [
      "never",
      "always ask first",
      "ask for big things only",
      "share freely"
     ],
     "aggregate": "max",
     "per_month": []
    },
    {
     "key": "fan_ac",
     "label": "Fan / AC setting",
     "kind": "shared",
     "channel": "comfort",
     "levels": [
      "off",
      "low",
      "medium",
      "high",
      "max"
     ],
     "aggregate": "max",
     "per_month": []
    }
   ],
   "CHANNELS": [
    "comfort",
    "focus",
    "privacy",
    "sleep",
    "space"
   ],
   "NOT_SURE_LABEL": "Not sure",
   "INTRO": "There are no right answers here. Your answers become the starting point for your room's house rules. If you describe a tidier or quieter version of yourself, you'll be matched with someone who expects that person – so describe a normal week, not a good one.",
   "SECONDS": {
    "behaviour": 10.0,
    "tolerance": 11.0,
    "tolerance_shared": 7.0,
    "firm_resolve": 15.0,
    "bws": 12.0,
    "flex": 9.0,
    "confirm": 8.0,
    "sociability": 6.0,
    "conflict_style": 8.0,
    "interests": 10.0
   },
   "INTRO_SECONDS": 20.0,
   "REVIEW_SECONDS": 30.0,
   "FIXED_SECONDS": 50.0,
   "STORY": [
    [
     "morning",
     [
      "early_alarm"
     ]
    ],
    [
     "afternoon",
     [
      "clutter",
      "borrowing",
      "food"
     ]
    ],
    [
     "evening",
     [
      "guests",
      "in_room_audio"
     ]
    ],
    [
     "night",
     [
      "late_activity",
      "fan_ac"
     ]
    ]
   ],
   "STORY_ORDER": [
    "early_alarm",
    "clutter",
    "borrowing",
    "food",
    "guests",
    "in_room_audio",
    "late_activity",
    "fan_ac"
   ],
   "CHAPTERS": [
    "morning",
    "afternoon",
    "evening",
    "night",
    "bedtime"
   ],
   "CONTENT": {
    "late_activity": {
     "key": "late_activity",
     "scene": "It's a normal weekday night. The corridor is getting quieter and you're wrapping up.",
     "behaviour_q": "On a normal weekday, your lights and screen are usually off by...",
     "behaviour_opts": [
      "22:30 or earlier",
      "Between 22:30 and 23:30",
      "Between 23:30 and 00:30",
      "Between 00:30 and 01:30",
      "After 01:30"
     ],
     "tolerance_q": "If a roommate's light or screen is on until...",
     "ruler": [
      "22:30",
      "23:30",
      "00:30",
      "01:30",
      "after 01:30"
     ],
     "flex_q": "If your room agreed on {norm}, could you reliably do that?",
     "flex_opts": [
      "be done by 22:30",
      "be done by 23:30",
      "be done by 00:30",
      "be done by 01:30",
      "stay up past 01:30"
     ],
     "norm_phrase": [
      "lights-off by 22:30",
      "lights-off by 23:30",
      "lights-off by 00:30",
      "lights-off by 01:30",
      "no lights-off time"
     ],
     "self_phrase": [
      "lights off by about 22:30",
      "lights off around 23:00",
      "lights off around 00:00",
      "lights off around 01:00",
      "lights off after 01:30"
     ],
     "shared_tol_opts": []
    },
    "early_alarm": {
     "key": "early_alarm",
     "scene": "Morning. Someone's alarm is about to go off.",
     "behaviour_q": "On a normal weekday, your first alarm goes off...",
     "behaviour_opts": [
      "After 08:00",
      "Between 07:00 and 08:00",
      "Between 06:00 and 07:00",
      "Between 05:00 and 06:00",
      "Before 05:00"
     ],
     "tolerance_q": "If a roommate's alarm goes off and they get ready from...",
     "ruler": [
      "after 08:00",
      "07:00",
      "06:00",
      "05:00",
      "before 05:00"
     ],
     "flex_q": "If your room agreed on {norm}, could you reliably do that?",
     "flex_opts": [
      "keep my alarm after 08:00",
      "keep my alarm at 07:00 or later",
      "keep my alarm at 06:00 or later",
      "keep my alarm at 05:00 or later",
      "set my alarm before 05:00"
     ],
     "norm_phrase": [
      "no alarms before 08:00",
      "no alarms before 07:00",
      "no alarms before 06:00",
      "no alarms before 05:00",
      "no alarm rule"
     ],
     "self_phrase": [
      "first alarm after 08:00",
      "first alarm around 07:30",
      "first alarm around 06:30",
      "first alarm around 05:30",
      "first alarm before 05:00"
     ],
     "shared_tol_opts": []
    },
    "in_room_audio": {
     "key": "in_room_audio",
     "scene": "Evening in the room: a call from home, a match on, a playlist.",
     "behaviour_q": "Calls, music or videos out loud in the room (not on earphones) – how often?",
     "behaviour_opts": [
      "Never – always earphones",
      "Rarely – a couple of times a month",
      "Some evenings – about twice a week",
      "Most evenings",
      "Much of the day"
     ],
     "tolerance_q": "If your roommates (together) have calls, music or videos out loud...",
     "ruler": [
      "never",
      "twice a month",
      "twice a week",
      "most evenings",
      "much of the day"
     ],
     "flex_q": "If your room agreed on {norm}, could you reliably do that?",
     "flex_opts": [
      "use earphones always",
      "go out loud only rarely",
      "go out loud at most twice a week",
      "go out loud most evenings",
      "go out loud much of the day"
     ],
     "norm_phrase": [
      "earphones always",
      "out-loud audio only rarely",
      "out-loud audio at most twice a week",
      "out-loud audio most evenings",
      "no audio rule"
     ],
     "self_phrase": [
      "always on earphones",
      "rarely out loud",
      "out loud some evenings",
      "out loud most evenings",
      "out loud much of the day"
     ],
     "shared_tol_opts": []
    },
    "guests": {
     "key": "guests",
     "scene": "A friend from another block messages: 'Coming over?'",
     "behaviour_q": "How often would friends drop by your room?",
     "behaviour_opts": [
      "Never – I'd meet them elsewhere",
      "About once a month",
      "About once a week",
      "Several times a week",
      "Most days"
     ],
     "tolerance_q": "If your roommates' friends (together) drop by...",
     "ruler": [
      "never",
      "monthly",
      "weekly",
      "several a week",
      "daily"
     ],
     "flex_q": "If your room agreed on {norm}, could you reliably do that?",
     "flex_opts": [
      "meet friends elsewhere",
      "have friends over about monthly",
      "have friends over about weekly",
      "have friends over several times a week",
      "have friends over daily"
     ],
     "norm_phrase": [
      "friends meet elsewhere",
      "visitors about once a month",
      "visitors about once a week",
      "visitors several times a week",
      "no visitor rule"
     ],
     "self_phrase": [
      "friends drop by rarely or never",
      "friends over about monthly",
      "friends over about weekly",
      "friends over several times a week",
      "friends over most days"
     ],
     "shared_tol_opts": []
    },
    "clutter": {
     "key": "clutter",
     "scene": "Laundry day. Clothes, books and bags are finding their way onto every surface.",
     "behaviour_q": "Your things in shared space (chair, floor, shared table) usually get cleared...",
     "behaviour_opts": [
      "Right away, the same day",
      "By the next day",
      "About once a week",
      "Every couple of weeks",
      "Rarely"
     ],
     "tolerance_q": "If a roommate's things in shared space get cleared...",
     "ruler": [
      "same day",
      "next day",
      "weekly",
      "fortnightly",
      "rarely"
     ],
     "flex_q": "If your room agreed on {norm}, could you reliably do that?",
     "flex_opts": [
      "clear the same day",
      "clear by the next day",
      "clear once a week",
      "clear every couple of weeks",
      "clear rarely"
     ],
     "norm_phrase": [
      "shared space cleared the same day",
      "shared space cleared by the next day",
      "shared space cleared weekly",
      "shared space cleared fortnightly",
      "no clutter rule"
     ],
     "self_phrase": [
      "clear things the same day",
      "clear things by the next day",
      "clear things weekly",
      "clear things every couple of weeks",
      "clear things rarely"
     ],
     "shared_tol_opts": []
    },
    "food": {
     "key": "food",
     "scene": "Your parcel from home just arrived.",
     "behaviour_q": "What food do you usually keep or eat in your room?",
     "behaviour_opts": [
      "None – I eat in the mess or outside",
      "Packaged snacks only",
      "Home-cooked vegetarian food too",
      "Non-veg or eggs too"
     ],
     "tolerance_q": "If a roommate keeps or eats in the room...",
     "ruler": [
      "no food",
      "packaged snacks",
      "veg food",
      "non-veg or eggs"
     ],
     "flex_q": "If your room agreed on {norm}, could you reliably do that?",
     "flex_opts": [
      "keep no food in the room",
      "keep only packaged snacks",
      "keep only vegetarian food",
      "keep non-veg or eggs"
     ],
     "norm_phrase": [
      "no food in the room",
      "packaged snacks only",
      "vegetarian food only",
      "no food rule"
     ],
     "self_phrase": [
      "no food in the room",
      "packaged snacks in the room",
      "vegetarian food in the room",
      "non-veg or eggs in the room"
     ],
     "shared_tol_opts": []
    },
    "borrowing": {
     "key": "borrowing",
     "scene": "Your phone is at 3% and your charger is in your bag in class.",
     "behaviour_q": "When you need something small (charger, bucket, pen) and your roommate has one, you usually...",
     "behaviour_opts": [
      "Use my own – I wouldn't use theirs",
      "Always ask first",
      "Ask first only for bigger things",
      "Just use it – we share freely"
     ],
     "tolerance_q": "If a roommate uses your things and...",
     "ruler": [
      "never uses them",
      "always asks",
      "asks for big things",
      "just uses them"
     ],
     "flex_q": "If your room agreed on {norm}, could you reliably do that?",
     "flex_opts": [
      "not use others' things",
      "always ask first",
      "ask first for bigger things",
      "share freely"
     ],
     "norm_phrase": [
      "no using each other's things",
      "always ask first",
      "ask first for bigger things",
      "no borrowing rule"
     ],
     "self_phrase": [
      "use only your own things",
      "always ask before borrowing",
      "ask before borrowing bigger things",
      "share things freely"
     ],
     "shared_tol_opts": []
    },
    "fan_ac": {
     "key": "fan_ac",
     "scene": "It's a hot night and there is one fan (or AC) for the whole room.",
     "behaviour_q": "At night, your ideal fan / AC setting is...",
     "behaviour_opts": [
      "Off",
      "Low",
      "Medium",
      "High",
      "Max"
     ],
     "tolerance_q": "If the room settles on a setting that isn't yours, you could still sleep fine with...",
     "ruler": [
      "off",
      "low",
      "medium",
      "high",
      "max"
     ],
     "flex_q": "",
     "flex_opts": [],
     "norm_phrase": [],
     "self_phrase": [
      "fan/AC off",
      "fan/AC on low",
      "fan/AC on medium",
      "fan/AC on high",
      "fan/AC on max"
     ],
     "shared_tol_opts": [
      "One step from my setting",
      "Up to two steps away",
      "Anything – three or more steps is fine"
     ]
    }
   },
   "BWS_PROMPT": "If it went badly with a roommate, which of these would bother you most? And which least?",
   "BWS_TIEBREAK_PROMPT": "One more: of these, which would bother you most? And which least?",
   "BWS_LABELS": {
    "late_activity": "Lights and screens on late at night",
    "early_alarm": "Early alarms and getting ready",
    "in_room_audio": "Calls, music or videos out loud",
    "guests": "Friends dropping by",
    "clutter": "Clutter in shared space",
    "food": "Food kept or eaten in the room",
    "borrowing": "Using each other's things",
    "fan_ac": "Fan / AC setting"
   },
   "SOCIABILITY_Q": "In your free time in the hostel, you'd mostly like to...",
   "SOCIABILITY_OPTS": [
    "Have time to myself",
    "Be with one or two close friends",
    "A mix of both",
    "Be around people most of the time",
    "Be out with a group whenever I can"
   ],
   "CONFLICT_Q": "If something your roommate did bothered you, you'd most likely...",
   "CONFLICT_OPTS": [
    "Bring it up with them directly",
    "Drop a hint",
    "Let it go"
   ],
   "INTERESTS_Q": "Anything you'd enjoy talking about with a roommate? (pick any, or skip)",
   "INTERESTS": [
    "anime",
    "cricket",
    "football",
    "gaming",
    "books",
    "music",
    "movies & series",
    "fitness",
    "art & design",
    "coding & tech",
    "travel & treks",
    "food & cooking",
    "dance",
    "startups",
    "photography",
    "comedy & memes"
   ],
   "FIRM_BUDGET": 3,
   "TAU_QUANTILE": 0.0,
   "SLEEP_MIN_HOURS": 4.0,
   "MAX_PROMPTS_PER_CHECK": 2,
   "LIGHTS_OFF_HOUR": [
    22.0,
    23.0,
    24.0,
    25.0,
    26.0
   ],
   "ALARM_HOUR": [
    8.5,
    7.5,
    6.5,
    5.5,
    4.5
   ],
   "EDITABLE": [
    "behaviour",
    "tolerance",
    "flex",
    "sociability",
    "conflict_style",
    "interests"
   ],
   "EXPECTED_FLEX_RATE": 0.7,
   "EXPECTED_TIEBREAK": 1,
   "DEFAULT_PRIORS": {
    "tau": [
     0,
     0,
     0,
     0,
     0,
     0,
     0,
     4
    ],
    "pref_typical": [
     2,
     2,
     2,
     2,
     2,
     2,
     2,
     0
    ],
    "n": 0,
    "source": "design prior"
   },
   "N_ITEMS": 8,
   "BLOCK_SIZE": 4,
   "N_SCREENS": 6,
   "TIER_QUOTA": [
    2,
    3
   ],
   "MAX_TIEBREAK": 2,
   "DEFAULT_DESIGN": [
    [
     0,
     1,
     2,
     4
    ],
    [
     0,
     1,
     3,
     6
    ],
    [
     0,
     1,
     5,
     7
    ],
    [
     2,
     3,
     5,
     7
    ],
    [
     2,
     4,
     6,
     7
    ],
    [
     3,
     4,
     5,
     6
    ]
   ],
   "INF_COST": 2147483647,
   "PHI_SCALE": 8,
   "REVIEW_PENALTY": 400,
   "RISK_PER_UNKNOWN": 4,
   "ISOLATION_PENALTY": 2.0,
   "SCORING": {
    "gamma": 0.125,
    "channel_rest_factor": 0.5,
    "isolation": true,
    "change_weight": 1.0,
    "isolation_weight": 1.0,
    "version": "rules-v1",
    "robust_samples": 0
   },
   "STYLE": {
    "0": "raises things directly",
    "1": "tends to hint",
    "2": "tends to avoid raising issues"
   }
  };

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
  // 50 per profile screen. Screens that only some answers trigger (promises, confirm
  // screens, firm-limit choice, tie-breaks) carry no XP, so no answer path earns more.
  var XP_RULES = { topic: 250, chapter: 250, bwsCore: 50, profile: 50 };
  var RANKS = [
    { min: 0, name: 'Spider-Rookie' },
    { min: 400, name: 'Thwip Trainee' },
    { min: 1000, name: 'Rooftop Runner' },
    { min: 1700, name: 'Block Web-Head' },
    { min: 2500, name: 'Multiverse Regular' },
    { min: 3200, name: 'Spectacular Roomie' },
    { min: 3700, name: 'Amazing Spider-Roomie' }   // = every finished survey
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
    early_alarm: 'alarm', clutter: 'floor', borrowing: 'charger', food: 'fridge', guests: 'door',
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
