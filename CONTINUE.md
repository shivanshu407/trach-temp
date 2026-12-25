# Continue here

Updated 25 Dec 2026. The first full product is in (`python -m trach.product --demo`). Run
`python -m pytest -q tests` before you start, to see where things stand.

Read `docs/MATCHING_DESIGN.md` → "The direction on one page" first, then `CLAUDE.md`
(the maintainer rules).

## What exists

| Area | Where | State |
|---|---|---|
| Direction document | `docs/MATCHING_DESIGN.md` | Current; §12 is generated from `bench/*.json` by `python -m bench.report` |
| Matching engine | `trach/scoring.py`, `candidates.py`, `solver.py`, `pipeline.py` | Done. HiGHS single-stage solve with exact two-stage fallback |
| Warden operations | `trach/ops.py`, `trach/explain.py` | Done: edit validation (capacity, locks, named blockers), swap exchange, stable room numbers |
| Older warden console | `trach/api.py`, `web/warden/` | Prototype; the product uses its engine class, not its pages: `python -m trach.api --port 8765 --run` |
| **Product** | `trach/product/`, `web/app/` | First version: import, links, PIN, survey, report, match, approve, publish, check-in, swaps, erase. Design §19 |
| Deck and report | `trach/persona/` | Version 2.0, wording reviewed at a desk against research. **Not tested with real students** |
| Chemistry | `trach/chemistry.py` | Done; weights are judgement (§19.4). Cost measured in §12.14 |
| Running it | `docs/DEPLOY.md`, `Dockerfile` | Image built, started, backed up and restored once in a test |
| Survey engine | `trach/instrument/` | Version 2.1: nine topics, veg / non-veg asked but not ranked (§4.2, §13.3) |
| Older student app | `trach/student_api.py`, `web/student/` | Working, gamified, minimal: `python -m trach.student_api --port 8766` |
| Simulated world + learning | `trach/sim/`, `trach/learn/` (calibrate, ope, nonresponse, reporting) | Done |
| Fairness audit | `trach/fairness.py` | Done |
| CI | `.github/workflows/tests.yml` | Tests, generated-file checks, quick bench and an image build on every push |

## Next priorities (from the evidence, in order)

1. **Test the survey and the deck with real students** (docs §4.6 and §19.6), before any real
   placement. Start with whether one side of a card looks better. Self-flattering
   answers are the largest measured loss (§12.9 value of information). The learned
   per-topic rates point at clutter and noise items first.
2. **A three-arm pilot**: random rooms, a short habits form, and full Trach. No trial we found
   shows any questionnaire beating chance (§10, §19.6).
3. **Staff roles:** every login sees every hostel, and logins can't be deleted from the console
   or the command line.
4. **2,000-student speed:** the single-stage solve is in, but timings were measured only
   under CPU contention. Re-measure on an idle machine
   (`python -m bench.run_bench --only scale`) and update §14. If it's still over 2 min,
   try `shortlist 16/12` above ~1,500 students (cost: ~0.3% friction).
5. **Food-topic policy:** show partner colleges the §12.11 rows for food, and agree a threshold
   before the pilot.
6. **Pilot prerequisites:** a lawyer's reading of the DPDP Rules, 2025 (§13.1; guardian
   permission under 18 is built in), an
   in-person RA follow-up plan for flagged rooms (non-response, §9.6), and the trial
   pre-registration (§10).

## Known caveats

- `web/roomverse` uses Spider-Verse style names and looks. Don't sell it as it is. The product
  uses only its `game.js`.
- Whoever can read the server's database file can read the answers (`docs/DEPLOY.md`, section 8).
- All §12 results come from fictional students and a simulated world. They test the
  method, not real outcomes.
- Some benchmark timings in §12.1 were recorded while other jobs shared the CPU.
- `bench/*_bench.py` runs take 10–60 min each; `python -m bench.run_bench --quick` writes
  `results_quick.json` and never overwrites published numbers.
