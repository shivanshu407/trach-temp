/* SV.DATA v3 — survey + matching content for Into the Room-Verse.
   SV.DATA.TRACH is GENERATED from trach-temp trach/ (instrument 2.1.0) (trach/model.py, trach/instrument/items.py,
   adaptive.py, bws.py, scoring.py, explain.py) by a JSON dump: every string is the reference text,
   byte for byte. Do not hand-edit it; regenerate with `python web/roomverse/tools/gen_data.py`
   (instrument text changes bump INSTRUMENT_VERSION). Below it: Room-Verse extras from
   tools/data_tail.js (personas, progress-only badges/ranks, scene glue). Classic script. */
(function () {
  'use strict';
  var SV = (window.SV = window.SV || {});
  var TRACH = {
   "source": "trach-temp trach/ (instrument 2.1.0)",
   "INSTRUMENT_VERSION": "2.1.0",
   "UNKNOWN": -1,
   "TOPICS": [
    {
     "key": "late_activity",
     "label": "Light or laptop on late at night",
     "kind": "intensity",
     "channel": "sleep",
     "levels": [
      "off by 10:30 pm",
      "until 11:30 pm",
      "until 12:30 am",
      "until 1:30 am",
      "after 1:30 am"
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
      "after 8 am",
      "7 to 8 am",
      "6 to 7 am",
      "5 to 6 am",
      "before 5 am"
     ],
     "aggregate": "max",
     "per_month": []
    },
    {
     "key": "in_room_audio",
     "label": "Music, videos or calls out loud before bedtime",
     "kind": "intensity",
     "channel": "focus",
     "levels": [
      "never",
      "once or twice a month",
      "one or two evenings a week",
      "most evenings",
      "most of the day"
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
     "label": "Friends coming over",
     "kind": "intensity",
     "channel": "space",
     "levels": [
      "never",
      "once a month",
      "once a week",
      "a few times a week",
      "most days"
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
     "label": "Things left in shared space",
     "kind": "intensity",
     "channel": "space",
     "levels": [
      "cleared the same day",
      "cleared the next day",
      "cleared within a week",
      "cleared within two weeks",
      "cleared when the space is needed"
     ],
     "aggregate": "max",
     "per_month": []
    },
    {
     "key": "late_talk",
     "label": "Talking in the room after someone's asleep",
     "kind": "intensity",
     "channel": "sleep",
     "levels": [
      "never",
      "once or twice a month",
      "one night a week",
      "a few nights a week",
      "most nights"
     ],
     "aggregate": "sum",
     "per_month": [
      0,
      2,
      4,
      14,
      30
     ]
    },
    {
     "key": "borrowing",
     "label": "Using each other's things",
     "kind": "intensity",
     "channel": "privacy",
     "levels": [
      "never",
      "ask every time",
      "ask for bigger things only",
      "share everything"
     ],
     "aggregate": "max",
     "per_month": []
    },
    {
     "key": "fan_ac",
     "label": "Fan or AC setting",
     "kind": "shared",
     "channel": "comfort",
     "levels": [
      "off",
      "low",
      "medium",
      "high",
      "full"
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
      "packed snacks",
      "veg food",
      "non-veg or eggs"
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
   "INTRO": "There are no right answers here. Think of a normal week with classes, not the holidays. Never lived in a hostel? Your best guess is fine. We use your answers to find a roommate who's okay with how you really live, so describe your real week.",
   "SECONDS": {
    "behaviour": 10.0,
    "tolerance": 11.0,
    "tolerance_shared": 7.0,
    "firm_resolve": 15.0,
    "bws": 12.0,
    "flex": 9.0,
    "confirm": 8.0,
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
      "borrowing"
     ]
    ],
    [
     "evening",
     [
      "guests",
      "in_room_audio",
      "food"
     ]
    ],
    [
     "night",
     [
      "late_activity",
      "late_talk",
      "fan_ac"
     ]
    ]
   ],
   "STORY_ORDER": [
    "early_alarm",
    "clutter",
    "borrowing",
    "guests",
    "in_room_audio",
    "food",
    "late_activity",
    "late_talk",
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
    "early_alarm": {
     "key": "early_alarm",
     "scene": "It's a Wednesday morning in the middle of term. An alarm goes off in the room.",
     "behaviour_q": "On a day with classes, your first alarm usually rings...",
     "behaviour_opts": [
      "After 8 am",
      "Between 7 and 8 am",
      "Between 6 and 7 am",
      "Between 5 and 6 am",
      "Before 5 am"
     ],
     "tolerance_q": "Your roommate's alarm rings and they start getting ready from...",
     "ruler": [
      "8 am or later",
      "7 am",
      "6 am",
      "5 am",
      "before 5 am"
     ],
     "flex_q": "If your room agreed on {norm}, could you reliably do that?",
     "flex_opts": [
      "keep my first alarm after 8 am",
      "keep my first alarm at 7 am or later",
      "keep my first alarm at 6 am or later",
      "keep my first alarm at 5 am or later",
      "set my alarm before 5 am"
     ],
     "norm_phrase": [
      "no alarms before 8 am",
      "no alarms before 7 am",
      "no alarms before 6 am",
      "no alarms before 5 am",
      "no alarm rule"
     ],
     "self_phrase": [
      "first alarm after 8 am",
      "first alarm between 7 and 8 am",
      "first alarm between 6 and 7 am",
      "first alarm between 5 and 6 am",
      "first alarm before 5 am"
     ],
     "shared_tol_opts": []
    },
    "clutter": {
     "key": "clutter",
     "scene": "It's Friday evening. There's a shirt on the chair, a bag on the floor and a cup on the table.",
     "behaviour_q": "When your things land on the shared chair, floor or table, you usually put them back...",
     "behaviour_opts": [
      "The same day",
      "The next day",
      "Within a week",
      "Within two weeks",
      "When the space is needed"
     ],
     "tolerance_q": "Your roommate's things stay on the shared chair, floor or table...",
     "ruler": [
      "till that night",
      "till the next day",
      "up to a week",
      "up to two weeks",
      "till the space is needed"
     ],
     "flex_q": "If your room agreed on {norm}, could you reliably do that?",
     "flex_opts": [
      "clear my things the same day",
      "clear my things by the next day",
      "clear my things once a week",
      "clear my things every two weeks",
      "clear my things when the space is needed"
     ],
     "norm_phrase": [
      "shared space cleared the same day",
      "shared space cleared by the next day",
      "shared space cleared once a week",
      "shared space cleared every two weeks",
      "no rule about things lying around"
     ],
     "self_phrase": [
      "clear things the same day",
      "clear things by the next day",
      "clear things within a week",
      "clear things within two weeks",
      "clear things when the space is needed"
     ],
     "shared_tol_opts": []
    },
    "borrowing": {
     "key": "borrowing",
     "scene": "It's 4 in the afternoon. Your phone is at 3% and there's a charger on your roommate's desk.",
     "behaviour_q": "When you need something small, like a charger, a bucket or a pen, you usually...",
     "behaviour_opts": [
      "Manage with my own",
      "Ask every time",
      "Use small things, ask for bigger ones",
      "Use it, we share everything"
     ],
     "tolerance_q": "When your roommate needs something of yours, they...",
     "ruler": [
      "leave it alone",
      "ask every time",
      "ask only for bigger things",
      "just use it"
     ],
     "flex_q": "If your room agreed on {norm}, could you reliably do that?",
     "flex_opts": [
      "manage with my own things",
      "ask every time",
      "ask before using bigger things",
      "share everything"
     ],
     "norm_phrase": [
      "each person uses their own things",
      "ask every time",
      "ask for bigger things, small ones are fine",
      "no rule about sharing things"
     ],
     "self_phrase": [
      "manage with your own things",
      "ask every time",
      "use small things, ask for bigger ones",
      "share everything"
     ],
     "shared_tol_opts": []
    },
    "guests": {
     "key": "guests",
     "scene": "It's 5 on a Thursday evening. A friend from the next block messages: \"Coming to your room!\"",
     "behaviour_q": "In a normal week in the hostel, how often would friends come and sit in your room?",
     "behaviour_opts": [
      "Never, I'd meet them somewhere else",
      "About once a month",
      "About once a week",
      "A few times a week",
      "Most days"
     ],
     "tolerance_q": "Your roommate's friends come and sit in the room...",
     "ruler": [
      "never",
      "once a month",
      "once a week",
      "a few times a week",
      "most days"
     ],
     "flex_q": "If your room agreed on {norm}, could you reliably do that?",
     "flex_opts": [
      "meet friends somewhere else",
      "have friends over about once a month",
      "have friends over about once a week",
      "have friends over a few times a week",
      "have friends over most days"
     ],
     "norm_phrase": [
      "friends meet somewhere else",
      "friends over about once a month",
      "friends over about once a week",
      "friends over a few times a week",
      "no rule about friends coming over"
     ],
     "self_phrase": [
      "meet friends somewhere else",
      "friends over about once a month",
      "friends over about once a week",
      "friends over a few times a week",
      "friends over most days"
     ],
     "shared_tol_opts": []
    },
    "in_room_audio": {
     "key": "in_room_audio",
     "scene": "It's 7 in the evening. There's a match on one phone and a song on another.",
     "behaviour_q": "Before bedtime, how often is your music, video, game or call out loud in the room, without earphones?",
     "behaviour_opts": [
      "Never, I use earphones",
      "Once or twice a month",
      "One or two evenings a week",
      "Most evenings",
      "Most of the day, on and off"
     ],
     "tolerance_q": "Your roommate has music, videos, games or calls out loud...",
     "ruler": [
      "never",
      "once or twice a month",
      "one or two evenings a week",
      "most evenings",
      "most of the day"
     ],
     "flex_q": "If your room agreed on {norm}, could you reliably do that?",
     "flex_opts": [
      "use earphones in the room",
      "go out loud only once or twice a month",
      "go out loud only one or two evenings a week",
      "go out loud only in the evenings",
      "go out loud most of the day"
     ],
     "norm_phrase": [
      "earphones in the room",
      "sound out loud once or twice a month",
      "sound out loud one or two evenings a week",
      "sound out loud only in the evenings",
      "no rule about sound before bedtime"
     ],
     "self_phrase": [
      "use earphones in the room",
      "out loud once or twice a month",
      "out loud one or two evenings a week",
      "out loud most evenings",
      "out loud most of the day"
     ],
     "shared_tol_opts": []
    },
    "late_activity": {
     "key": "late_activity",
     "scene": "It's a Tuesday night in the middle of term. The corridor is slowly going quiet.",
     "behaviour_q": "On a night before classes, your room light and laptop are usually off by... (A dim phone in bed doesn't count.)",
     "behaviour_opts": [
      "10:30 pm or earlier",
      "11:30 pm",
      "12:30 am",
      "1:30 am",
      "Later than 1:30 am"
     ],
     "tolerance_q": "You're in bed. Your roommate's light or laptop stays on until...",
     "ruler": [
      "10:30 pm",
      "11:30 pm",
      "12:30 am",
      "1:30 am",
      "later than 1:30 am"
     ],
     "flex_q": "If your room agreed on {norm}, could you reliably do that?",
     "flex_opts": [
      "switch off by 10:30 pm",
      "switch off by 11:30 pm",
      "switch off by 12:30 am",
      "switch off by 1:30 am",
      "keep a light on past 1:30 am"
     ],
     "norm_phrase": [
      "light and laptop off by 10:30 pm",
      "light and laptop off by 11:30 pm",
      "light and laptop off by 12:30 am",
      "light and laptop off by 1:30 am",
      "no lights-off time"
     ],
     "self_phrase": [
      "light off by 10:30 pm",
      "light off by 11:30 pm",
      "light off by 12:30 am",
      "light off by 1:30 am",
      "light on past 1:30 am"
     ],
     "shared_tol_opts": []
    },
    "late_talk": {
     "key": "late_talk",
     "scene": "The light is off. A phone buzzes: someone from home, or a friend with a long story.",
     "behaviour_q": "Once your roommate is asleep, how often would you talk inside the room, on a call or with a friend?",
     "behaviour_opts": [
      "Never, I'd step out or text",
      "Once or twice a month",
      "About one night a week",
      "A few nights a week",
      "Most nights"
     ],
     "tolerance_q": "You're asleep. Your roommate talks in the room, softly...",
     "ruler": [
      "never",
      "once or twice a month",
      "one night a week",
      "a few nights a week",
      "most nights"
     ],
     "flex_q": "If your room agreed on {norm}, could you reliably do that?",
     "flex_opts": [
      "step out or text once my roommate's asleep",
      "talk in the room at night only once or twice a month",
      "talk in the room at night only one night a week",
      "talk in the room at night only a few nights a week",
      "talk in the room most nights"
     ],
     "norm_phrase": [
      "no talking in the room once someone's asleep",
      "night-time talking once or twice a month",
      "night-time talking one night a week",
      "night-time talking a few nights a week",
      "no rule about talking at night"
     ],
     "self_phrase": [
      "step out or text once your roommate's asleep",
      "talk in the room at night once or twice a month",
      "talk in the room at night about once a week",
      "talk in the room at night a few times a week",
      "talk in the room most nights"
     ],
     "shared_tol_opts": []
    },
    "fan_ac": {
     "key": "fan_ac",
     "scene": "It's a hot night in May. There's one fan, or one AC, for the whole room.",
     "behaviour_q": "If it were only up to you, the setting at night would be...",
     "behaviour_opts": [
      "Off",
      "Low",
      "Medium",
      "High",
      "Full"
     ],
     "tolerance_q": "The room settles on a different setting. You'd still sleep fine...",
     "ruler": [
      "off",
      "low",
      "medium",
      "high",
      "full"
     ],
     "flex_q": "",
     "flex_opts": [],
     "norm_phrase": [],
     "self_phrase": [
      "fan or AC off",
      "fan or AC on low",
      "fan or AC on medium",
      "fan or AC on high",
      "fan or AC on full"
     ],
     "shared_tol_opts": [
      "One step up or down from mine",
      "Up to two steps up or down",
      "On any setting"
     ]
    },
    "food": {
     "key": "food",
     "scene": "It's 8 in the evening. A parcel from home has come, and someone's ordering dinner.",
     "behaviour_q": "If your hostel allows it, what food would you keep or eat in the room?",
     "behaviour_opts": [
      "None, I'd eat outside the room",
      "Packed snacks only",
      "Veg food too",
      "Non-veg or eggs too"
     ],
     "tolerance_q": "In the room, your roommate keeps or eats...",
     "ruler": [
      "no food",
      "packed snacks",
      "veg food",
      "non-veg or eggs"
     ],
     "flex_q": "If your room agreed on {norm}, could you reliably do that?",
     "flex_opts": [
      "eat outside the room",
      "keep to packed snacks in the room",
      "keep to veg food in the room",
      "have non-veg or eggs in the room"
     ],
     "norm_phrase": [
      "no food in the room",
      "packed snacks only in the room",
      "veg food only in the room",
      "no rule about food"
     ],
     "self_phrase": [
      "eat outside the room",
      "packed snacks in the room",
      "veg food in the room",
      "non-veg or eggs in the room"
     ],
     "shared_tol_opts": []
    }
   },
   "BWS_PROMPT": "Four things that can happen in a shared room. Which would bother you most? And which least?",
   "BWS_TIEBREAK_PROMPT": "One more. Which of these would bother you most? And which least?",
   "BWS_LABELS": {
    "late_activity": "Light or laptop on late at night",
    "early_alarm": "An early alarm",
    "in_room_audio": "Music, videos or calls out loud",
    "guests": "Friends coming over a lot",
    "clutter": "Things lying around",
    "late_talk": "Talking in the room while you sleep",
    "borrowing": "Your things being used",
    "fan_ac": "A fan or AC setting that isn't yours"
   },
   "INTERESTS_Q": "Anything you'd enjoy talking about with a roommate? (pick any, or skip)",
   "NEUTRAL_SOCIABILITY": 2,
   "NEUTRAL_CONFLICT": 1,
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
     4,
     0
    ],
    "pref_typical": [
     2,
     2,
     2,
     2,
     2,
     2,
     2,
     0,
     2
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
