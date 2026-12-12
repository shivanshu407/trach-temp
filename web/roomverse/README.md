# Room-Verse — gamified Trach survey in a 3D comic dorm

A static, browser-only front end for the Trach student survey and the room-scoring engine.
Students walk through one day in the hostel inside a 3D comic-book dorm room (three.js r128),
answer the Trach instrument screen by screen, get their House Rules card, and compare share
codes with possible roommates.

Open `index.html` in a browser (or serve the folder from any static host). It needs internet
only for three.js (cdnjs) and Google Fonts. Answers stay in the student's browser
(`localStorage` key `roomverse.v3`); nothing is sent anywhere.

## What comes from where

| Part | Source | Files |
|---|---|---|
| Survey content and flow | `trach/instrument/` (items, adaptive `Session`, BWS, profile summary), wording verbatim, instrument 1.1.0 | `js/data.js` (generated), `js/game.js` |
| Matching | `trach/model.py` (`firm_mask`), `trach/scoring.py`, `trach/candidates.py` exhaustive mode, `trach/explain.py` | `js/game.js` |
| 3D room, camera, time-of-day, onomatopoeia pops, alarm ring | Room-Verse scene with Dorm Dimension's camera and immersion model | `js/scene.js` |
| Comic UI, sound, mobile layout | Room-Verse | `index.html`, `css/style.css`, `js/ui.js`, `js/palette.js` |

Not ported: the solver/pipeline (a browser compares at most 9 profiles exhaustively),
robust scoring, ops, the APIs, simulation, learning and benchmarks.

## Rules kept from the engine

- **Firm limits are hard.** `bestRooms` and `scoreGroup` never report a room past a reported
  firm limit; a room that only works if "Not sure" answers turn out benign is shown as
  "needs a check" (review flag, +400 cost), never as a clean match.
- **Determinism.** The best–worst relabel uses a seed stored in the session log; replaying a
  log gives the same screens and results.
- **No identity inputs**, and nothing in the game rewards or judges an answer: XP and badges
  count progress only (self-flattering answers are the largest measured loss, docs §12.9).

## Keeping it in sync with the Python engine

`js/data.js` is generated from the Python modules:

```bash
python web/roomverse/tools/gen_data.py
```

`tests/test_roomverse_parity.py` checks (when `node` is available) that `data.js` is up to
date and that the JS `Session`, scoring, explanations, `bestRooms` and share codes match the
Python reference on seeded random inputs. Change any instrument text or scoring rule in
Python first, regenerate, and keep that test green.
