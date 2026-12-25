# Trach — maintainer guide

Roommate matching for college hostels (India first). The **direction** lives in
`docs/MATCHING_DESIGN.md`; read its one-page summary before changing behaviour. The code
here is a reference engine that tests that direction on fictional students, and a first
product built on it (`trach/product/`, `web/app/`, design §19). No real student has used it yet.

## Layout

| Path | What | Notes |
|---|---|---|
| `trach/model.py` | Topics, the 3-layer answer model, `Cohort`, `firm_mask` | One definition of "firm limit" for every topic kind. Don't redefine it elsewhere |
| `trach/scoring.py` | Room-as-negotiation scoring, channels, convex fairness, unknowns, robust scoring | `ScoringConfig` holds every tunable; defaults are the published ruleset |
| `trach/candidates.py` | Exact pair scoring, shortlists, triple generation, exhaustive mode | Pairwise feasibility is necessary for triple feasibility; keep that invariant |
| `trach/solver.py` | Set-packing MIP (HiGHS default, CP-SAT fallback), lexicographic stages | Reported `cost` excludes stability discounts and tiebreaks |
| `trach/pipeline.py` | End-to-end placement job, widening, unplaced reasons, minimal-disruption reruns | |
| `trach/ops.py` | Warden edit validation, swap exchange | Proposals only; nothing mutates state |
| `trach/explain.py` | Room cards and agreement drafts | |
| `trach/audit.py` | Burden and fairness summaries, exchange-stability audit | |
| `trach/instrument/` | The survey: items, best–worst scaling, adaptive session, profile builder, simulated respondents | Text changes bump `INSTRUMENT_VERSION` |
| `trach/sim/world.py` | Simulated world: misreporting, broken commitments, true outcome model | A test harness, never evidence about real students |
| `trach/learn/calibrate.py` | Stage-1 calibration of severities from outcomes | Coefficients constrained ≥ 0 |
| `trach/persona/` | The this-or-that deck, its scoring, and the student's private report | Text or keying changes bump `DECK_VERSION`; then run `python web/app/tools/gen_data.py` |
| `trach/chemistry.py` | Who lives well together: small bounded term on top of house rules | Off by default; the product sets `PRODUCT_WEIGHT`. Never outranks a firm limit |
| `trach/product/` | One college's intake: `service.py` workflow, `pages.py` who may read what, `store.py` SQLite, `http.py` server, `demo.py` fictional college | Every privacy rule lives in `pages.py`. One process per database file |
| `web/app/` | The product's pages in the matchbox-label look: `home.html`, `student.html`, `staff.html`, browser-only demo. `shared/label.css` has the inks and parts, `objects2.js` the draggable objects, `faces.js` the report labels and card pictures | No build step, no inline script. `survey-data.js` and `persona-data.js` are generated, never hand-edited |
| `web/roomverse/js/game.js` | The survey engine in the browser; the product uses it | Parity-tested against `trach/instrument/`. The rest of `web/roomverse` has borrowed-looking names: not for sale |
| `web/student/`, `web/warden/` | Older prototypes | Leave alone |
| `bench/` | Benchmarks; `report.py` writes §12 of the design doc from the JSON results | Never hand-edit numbers between `<!-- BENCH -->` markers |
| `tests/` | Behavioural tests | `test_generated_files.py` fails if generated files are stale |
| `docs/DEPLOY.md`, `Dockerfile` | Running it for a college | |

## Commands

```bash
pip install -r requirements.txt
```

```bash
python -m pytest -q tests                      # ~25 s, must stay green
```

```bash
python -m trach.product --demo                 # 1,000 fictional students, prints the links
```

```bash
python web/app/tools/gen_data.py && python web/roomverse/tools/gen_data.py    # after changing question or report text
```

```bash
python -m bench.run_bench && python -m bench.learning_bench && python -m bench.instrument_bench --match --ablations && python -m bench.report
```

The full benchmark run takes about an hour on 4 cores. Run it before changing any number
in the design doc.

```bash
python web/app/demo/record.py && python web/app/demo/build.py <folder>    # the browser-only demo; re-record after any engine or survey change
```

## Rules for changes

- **Firm limits are hard constraints.** No change may let the optimiser place a student
  past a firm limit they reported. Learning only tunes *soft* severities.
- **No identity inputs.** Never add caste, religion, region, language, disability,
  sexuality or mental-health fields to matching. Accommodations go through the staff path.
- **No answer may look right or wrong.** Both sides of a card are ends of one trait and equally
  likeable. Report lines say what answers lean towards, never a talent or a prediction.
- **Food (veg / non-veg) is a habit, never a label.** It is not ranked against other topics, a preference counts at the
  lowest weight, and what a room agrees about it is shown to the roommates only (`pages.for_staff`, design §13.3).
- **Phones first.** Every survey screen fits 360 x 640 without scrolling; `tests/e2e/student.js` checks it.
- **No one at the college reads a student's answers.** A screen, download or error message that
  reveals one is a bug (design §19.5).
- **Determinism.** A draft must be reproducible from `(inputs, ScoringConfig, seed)`. No
  unseeded randomness in `trach/`.
- **Every behavioural rule gets a test** in `tests/`, named after the behaviour.
- **Numbers in the doc come from `bench/`.** If a change moves them, rerun the benchmarks
  and regenerate with `python -m bench.report`.
- **Simulation results are about the method, not about students.** Say so whenever you
  quote them.
