# Trach

Trach helps a college settle its first-year hostel rooms. Students answer a short survey on their
phones before they arrive. The office matches a whole hostel at once, checks the rooms and
publishes them. Each room gets house rules drafted from its own students' answers, a list for the
first night, and a check-in after two weeks.

It matches on how people affect each other in a room. A firm limit a student reported is never
crossed. After that it looks for the least give and take, and only then for company that may suit.
No one at the college can read a student's answers on any screen or download.

**Status:** measured on fictional students only. That tests the method, not real roommates. We
looked for a trial showing that a survey beats chance at making roommates happier, and didn't find
one, so a pilot should measure it. The questions need testing with real students, and the privacy setup needs a lawyer's reading, before
any real placement ([design §19.6](docs/MATCHING_DESIGN.md#196-what-must-be-tested-with-real-students-first),
[before going live](docs/DEPLOY.md#9-before-going-live)).

## Try it

```bash
pip install -r requirements.txt
```

```bash
python -m trach.product --demo
```

This makes a fictional college of 1,000 students in memory and prints links to the staff console
(`demo` / `demo-warden`), a survey to take, and a student's published room. The front page
is at `/`. It explains the product to a hostel office and links to both.

## Run it for a college

One server, one process, one SQLite file: **[docs/DEPLOY.md](docs/DEPLOY.md)**.

## Find your way around

| Path | What |
|---|---|
| `docs/MATCHING_DESIGN.md` | The design, its evidence and its open questions. §19 is the product |
| `trach/product/`, `web/app/` | The product: server and pages |
| `trach/instrument/`, `trach/persona/` | The room survey, and the this-or-that deck with the private report |
| `trach/scoring.py`, `chemistry.py`, `solver.py`, `pipeline.py` | The matching engine |
| `bench/` | Benchmarks. Every number in §12 of the design comes from here |
| `tests/` | `python -m pytest -q tests` |
| `CLAUDE.md` | Rules for anyone changing the code |
| `CONTINUE.md` | Where the work stands and what's next |

`web/roomverse`, `web/student` and `web/warden` are earlier interfaces. The product uses only
`web/roomverse/js/game.js`. Don't sell `web/roomverse` as it is: its names and style borrow from the
Spider-Verse films.

## Use the engine on its own

```python
from trach.synth import make_cohort, make_rooms
from trach.pipeline import run_job
from trach.explain import fit_card

cohort = make_cohort(1000, seed=1)          # fictional students
job = run_job(cohort, make_rooms(1000))
room_id, group = next(iter(job.assignment.items()))
print(room_id, fit_card(job.scorer, group))
print(job.unplaced)                         # {student_row: reason}
```
