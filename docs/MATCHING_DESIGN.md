# Trach — Direction for the Roommate Matching System

**Status:** Direction v1 · **Scope:** first-year hostel placement for colleges (India first), doubles and triples · **Evidence:** a small reference engine (`trach/`, `tests/`, `bench/`) tests the claims below on fictional students. A first product built on it (`trach/product/`, `web/app/`) is described in §19. No real student has been placed with either.

> **Thesis.** A roommate match is not a personality score. It is a *forecast of whether a specific room can agree on a small set of house rules that everyone can live with.* So we measure behaviour, tolerance and willingness to change separately; we score each room by simulating that agreement; we optimise the whole hostel at once under real inventory; and we build the product so that every intake makes the next one measurably better. Every claim in this document is either backed by the reference engine's benchmarks (§12), a cited source, or explicitly marked as a hypothesis to test.

---

## The direction on one page

**Build towards a measurement-first, warden-controlled placement system that corrects itself after move-in, proves its value with a randomised trial, and learns from that trial.**

The simulations in §12.9–12.10 changed the order of priorities in an earlier draft of this summary. The ranking below follows the evidence.

1. **Win on measurement, not on algorithms.** This is where most of the achievable gain is.
   - In the simulated world, giving the engine perfectly known severities gained nothing. Giving it *honest answers* roughly halved recurring disruption (§12.9).
   - The costliest single error is students describing a tidier, quieter version of themselves (§12.9, value of information).
   - Ask three things per room topic: what the student *does*, what they *accept*, and what they *can change*. Anchor answers to clock times and frequencies.
   - Give each student a **budget of 3 firm limits**, and count a strict fan/AC answer against it.
   - Turn stated changes into the roommate agreement, so they are promises, not cheap talk.
   - The survey takes ~6 minutes (§4.7). Validate it with cognitive interviews and test–retest before any real placement. *(§4)*
2. **Correct the match after move-in. This is the second-biggest lever.**
   - At the **week-2 check-in**, each student privately reports what their roommate actually does. That roommate report is the one source that undoes self-flattering answers.
   - Rooms then **re-agree their house rules** with the corrected information.
   - A **swap exchange** moves students who are still past a firm limit.
   - In simulation, re-agreement alone cut recurring problems more than any change to the matching algorithm (§12.9). *(§11)*
3. **Score rooms, not pairs, and plan for misreporting.**
   - Treat each room as a negotiation over house rules, and model load that adds up (guests, noise, night-time talking). A sum-of-pairs model put students in triples past a firm limit (§12.4).
   - The optimiser packs students right up to their *reported* limits, so small reporting errors become real dealbreaker crossings (§12.6).
   - **Robust scoring** (rooms are scored under plausible "what they really meant" versions of the answers) reduces those crossings at almost no cost in friction. It is the recommended production setting; in the reference engine it is opt-in (`ScoringConfig.robust_samples`) because it makes placement about 4× slower. *(§5)*
4. **Optimise the whole hostel; this part is solved.**
   - Coverage first, then friction with a mild fairness penalty (§12.5b).
   - Exact pair scoring, and shortlisted triples that lose nothing measurable (§12.2–12.3).
   - An LP-based MIP solver (HiGHS) with a certified optimality gap; CP-SAT was 37% worse at 200 students and more than twice as bad at 1,000 (§12.1).
   - Don't spend more engineering here until real data says otherwise. *(§6–7)*
5. **Wardens decide; the system drafts.**
   - An exception queue with one reason per unplaced student.
   - Live validation of manual edits.
   - Locked rooms, and reruns that don't reshuffle everything.
   - Override reasons captured as data. *(§8)*
6. **Prove it with a trial, then learn from the trial's control arm.**
   - A pool-split randomised trial against the college's current process: ~470 rooms per arm (2–3 colleges), pre-registered.
   - The control arm's outcomes are also the best data for learning severities. They contain rooms the engine would never choose (§12.9). Randomising among near-equal drafts adds much less.
   - Learn severities only once that data exists. One intake of the engine's own placements is not enough (§12.9).
   - **Kill criterion:** if a 10-question plain survey does as well, sell the workflow and drop the matching premium. *(§9–10, §15)*
7. **Non-negotiable guardrails.**
   - No identity or mental-health inputs.
   - A segregation audit against random placement, for every answer matching reads, food (veg / non-veg) first of all (§13.3).
   - DPDP-compliant consent.
   - A staff-only path for accommodations. *(§13)*

**Deliberately not on the roadmap:**

- Scoring how *alike* two personalities are. §19.4 adds a small, bounded term for who lives well together, based on fit between roles and wishes. It comes after house rules and firm limits.
- Showing students a compatibility percentage.
- Chat or social features before move-in.
- Building a housing ERP.
- ML before trial outcome data exists.
- More solver work.
- Promising safety or good conduct.

**Why we think this is the right order of work.** In our simulation, two things limit match quality, and the optimiser is neither:

1. **How truthfully students describe themselves.** Fix this with survey design, roommate reports and commitments.
2. **Whether rooms adapt once the truth is known.** Fix this with week-2 re-agreement and swaps.

Solving a hostel of 1,000 is within about 0.1% of the best the rules allow, and a simple greedy pass comes close too (§12.5a). So more solver work buys almost nothing, and every hour goes into the survey, the week-2 loop and the warden workflow. None of this shows that matching beats random rooms plus good house rules. No study we found has tested that, and only the trial can.

---

## Contents

1. [What "good" means: outcomes and metrics](#1-what-good-means)
2. [What I keep from the previous plan, and the ten things I change](#2-what-i-keep-and-what-i-change)
3. [System overview](#3-system-overview)
4. [Measurement: the survey is an instrument](#4-measurement-the-survey-is-an-instrument)
5. [The compatibility model: rooms as negotiations](#5-the-compatibility-model-rooms-as-negotiations)
6. [The objective: coverage, friction, fairness](#6-the-objective-coverage-friction-fairness)
7. [Search and optimisation](#7-search-and-optimisation)
8. [The warden product](#8-the-warden-product)
9. [The learning system](#9-the-learning-system)
10. [Proving it works: experiment design](#10-proving-it-works-experiment-design)
11. [After move-in](#11-after-move-in)
12. [Benchmarks from the reference engine](#12-benchmarks-from-the-reference-engine)
13. [Trust, safety, fairness and law](#13-trust-safety-fairness-and-law)
14. [Platform engineering](#14-platform-engineering)
15. [Commercial model](#15-commercial-model)
16. [Roadmap, exit criteria and team](#16-roadmap-exit-criteria-and-team)
17. [Risk register](#17-risk-register)
18. [Open decisions](#18-open-decisions)
19. [The product: deck, report and chemistry](#19-the-product-deck-report-and-chemistry)

---

## 1. What "good" means

Big-tech products fail most often by optimising a proxy nobody checked. So the metric tree comes first, and everything else serves it.

| Layer | Metric | Definition | Why |
|---|---|---|---|
| **North star** | **Room health at week 6** | Share of *students* (not rooms) who report no recurring disruption to sleep, study or use of the room, asked privately at week 6 | Student-level, so a quiet student in a bad room counts as a failure even if the roommate is happy |
| Primary decision metric (experiments) | Recurring-disruption rate | Share of rooms where *either* student reports recurring disruption at week 6 | Same as the previous plan; room-level for power calculations |
| Secondary | Room-change requests by week 10; formal complaints; week-2 pulse | Behavioural and early signals | Requests are rare and late (the Foulkes study: 31 of 90 considered moving, 1 moved) so they cannot be primary |
| Operational | Coverage (students placed in complete rooms), warden override rate, staff minutes per 100 students, job runtime | The buyer's metrics | A match nobody can place is worth nothing |
| **Guardrails** (must not get worse) | Burden of the worst-off decile; subgroup gaps (§13.3); survey completion; unknown-answer rate; follow-up response rate | Prevent wins that come from shifting pain onto a minority or from survivor bias | |
| Counter-metric | Diversity of room composition (language, region, school board) vs. random | Matching on lifestyle must not quietly rebuild regional or caste-correlated enclaves | See §13.3 |

**Rule:** no change ships—rules, weights, model or survey—unless the north star improves or holds, *and* no guardrail regresses beyond a pre-declared threshold. This is enforced by the release process in §9.5, not by good intentions.

---

## 2. What I keep, and what I change

The previous plan is sensible: behaviour over traits, warden review, conservative rules, CP-SAT set packing, a prospective evaluation. I keep all of that in spirit. The ten changes below are where I think it would underperform or fail in production.

| # | Previous plan | Change | Why it matters |
|---|---|---|---|
| 1 | Score each topic pairwise, then add a "joint check" for triples | **Score every room as a negotiation**: for each topic, find the house rule (norm) that is cheapest for the whole room; costs and feasibility fall out of it | One mechanism for doubles and triples; produces the roommate agreement for free; explains itself (§5.2) |
| 2 | "Every pair in a triple can look feasible while the group cannot" as a general concern | **Proved where it can and cannot happen.** For schedule-type and shared-setting topics, pairwise feasibility *implies* room feasibility (Helly property, §5.4). It fails only for **additive load** (guests, noise evenings, night-time talking), which the plan did not model | Correctness. In synthetic cohorts, **about 30% of triples whose three pairs all work fail as a room** once load adds up; a sum-of-pairs model placed **63 students into triples that break someone's firm limit** (§12.4) |
| 3 | Count compromises with equal weight to avoid false precision | **Elicit importance with best–worst scaling** and use three coarse tiers (1/2/4). Equal counting *is* a weighting—an arbitrary one | Students trade off; asking them to rank trade-offs is far more reliable than rating sliders, and coarse tiers avoid false precision |
| 4 | Students mark firm limits freely | **Firm-limit budget (max 3)** and **public commitments** | Without a budget, marking everything "firm" is a free, dominant strategy. Commitments shown to the roommate make "I can change" costly to fake (§4.4) |
| 5 | Lexicographic: total compromises, then worst-off as tiebreak | **Coverage first, then a convex welfare function** φ(x)=x+γx² over per-student burden | A single tunable "inequality aversion" knob. Measured: the default costs **+1.4% total friction** and cuts the **worst-off student's burden by a quarter** (8 → 6) vs. pure total-minimisation (§12.5b) |
| 6 | Related topics may double count; keep reasons visible | **Disruption channels**: topics map to sleep/focus/space/privacy/comfort; within a channel, cost = max + ½·rest | One bad night that is loud *and* bright is one bad night |
| 7 | OR-Tools CP-SAT | **LP-based MIP (HiGHS) with greedy warm start, CP-SAT as fallback** | Measured on the same candidates and a 30 s limit: CP-SAT was 37% worse at 200 students and 102% worse at 1,000; HiGHS finished in under 2 s at 200. At 1,000 students the full job runs in 19–42 s with a certified gap ≤ 0.1% (§12.1) |
| 8 | Learn later with "a simple model" | **Design for learning from day one**: log everything, and **randomise among near-optimal assignments** with known probabilities | Without this you only ever see outcomes for rooms your own rules chose (selective labels), and you cannot learn which rules are wrong (§9.3) |
| 9 | Re-run keeps confirmed placements fixed | Also add a **minimal-disruption rerun** (penalise changes vs. the last draft) | Wardens lose trust when one edit reshuffles 300 unrelated rooms |
| 10 | Generic compliance | **India-specific**: DPDP Act consent incl. verifiable parental consent for under-18s, proxy-discrimination audits (food above all, §13.3), regional-language instruments, WhatsApp/OTP flows | First-years can be 17 (the 2025 Rules exempt educational institutions from parental consent only for permitted purposes, so whether matching qualifies is a question for counsel); everyday habits can stand in for religion and caste, so a lifestyle matcher can silently segregate (§13) |

---

## 3. System overview

```mermaid
flowchart LR
  subgraph Student["Student app (PWA, multilingual, low-bandwidth)"]
    S1[Story survey] --> S2[Preference summary + confirm]
    S3[Agreement draft] --> S4[Week-2 pulse / Week-6 outcome]
    S5["Something's wrong" button]
  end
  subgraph Warden["Warden console"]
    W1[Hostel + rooms setup] --> W2[Roster import]
    W2 --> W3[Run placement job]
    W3 --> W4[Draft review: room cards, exceptions]
    W4 --> W5[Edit / lock / rerun] --> W6[Approve + export]
  end
  subgraph Core["Matching core"]
    P[Profile builder: answers -> topic levels, tiers, confidence]
    E["Engine: score -> shortlist -> optimise -> explain"]
    X[Exploration: diverse near-optimal drafts]
  end
  subgraph Data["Data + learning"]
    L[(Event log: versioned answers, rules, jobs, edits, outcomes)]
    M[Outcome models + calibration]
    A[Experiment service + fairness gates]
  end
  S2 --> P --> E
  W3 --> E --> X --> W4
  W6 --> L
  S4 --> L
  S5 --> W4
  L --> M --> A --> E
```

**Separation of concerns:**

- **Profile builder** turns raw answers into a versioned, auditable profile. Survey wording can change without touching the engine.
- **Engine** is a pure function `(profiles, rooms, locks, ruleset_version, seed) -> draft`. It is deterministic, so any draft can be reproduced exactly from the log.
- **Learning** never edits the engine directly. It proposes a new ruleset or model version, which goes through offline evaluation, shadow mode and an experiment before release (§9.5).

---

## 4. Measurement: the survey is an instrument

Garbage in, optimal garbage out. The optimiser is the easy part; measurement is where this product wins or loses.

### 4.1 Three answers per topic, never one

For every room topic we ask three separate things:

| Layer | Question form | Stored as |
|---|---|---|
| **Usual behaviour** | Concrete, anchored: *"On a night before classes, your room light and laptop are usually off by…"* with clock-time options | ordinal level `b` (or *unknown*) |
| **Tolerance** | *"Your roommate's light or laptop stays on until ___: fine / I'd rather not but OK / not OK for me"* | preferred cap `p`, acceptable cap `a` (above `a` = firm limit) |
| **Flexibility** | *"If your room agreed on light and laptop off by 11:30 pm, could you reliably do that?"* asked only when it matters (§4.5) | committed floor `f ≤ b` |

This is the "expectations over similarity" principle from the research turned into data. Similarity is never computed directly. Two night owls are compatible because each tolerates the other, not because they are alike.

### 4.2 Room topics (instrument 2.1)

Topics are chosen because they *happen in the room and affect the other person*. Each has a **kind**: *intensity* (more is more disruptive), *shared setting* (one value for the whole room), and an **aggregation rule** (*max*: you experience the worst single roommate; *sum*: load accumulates).

| Topic | Kind / aggregation | Channel |
|---|---|---|
| Light or laptop on late at night | intensity / max | sleep |
| Early alarms, getting ready | intensity / max | sleep |
| Music, videos or calls out loud before bedtime | intensity / **sum** (evenings per month) | focus |
| Friends coming over | intensity / **sum** (visits per month) | space |
| Things left in shared space | intensity / max | space |
| Talking in the room after someone's asleep | intensity / **sum** (nights per month) | sleep |
| Using each other's things | intensity / max | privacy |
| Fan / AC setting | shared setting | comfort |
| Food kept or eaten in the room (none, packed snacks, veg, non-veg or eggs) | intensity / max; not ranked against the others (§13.3) | space |
| *Next candidate:* friends or a roommate sitting on your bed. *Left out on purpose:* overnight guests (hostel rules settle them); smoking and alcohol (a yes can mean admitting to a broken rule, so answers would be false and the record risky); hygiene and snoring (nobody answers honestly, or it is close to health). Smells and "do you two listen to each other?" are asked at the check-in instead | | |

**Where the topics come from.** Version 1 took its topics and wording from an early draft. Version 2.0 checked each one against published lists of what roommates fall out over and the forms other colleges use:

- Sleep, noise, tidiness, guests and borrowing appear in most of them.
- Roommates talking was the most named sleep disturber in [a dormitory in Harbin, China](https://discovery.ucl.ac.uk/10090025/1/White%20rose%20Effects%20of%20sound%20environment%20on%20the%20sleep%20of%20college%20students%20in%20China.pdf) (71% of 90 students, one building), so it was added.
- The first draft of 2.0 dropped food. Version 2.1 put it back as a ninth topic, because a vegetarian room is a real and common need in Indian hostels and students would raise it on day one anyway. §13.3 says what that costs and how it is held in.
- Every topic was reworded: 12-hour times, counts instead of "rarely", "a normal week with classes" instead of last week.
- Two closing questions went, because the deck asks the same things with less of a right answer. Their engine columns are now read from the energy and voice cards (`trach/persona/score.py`).

Indian evidence is thin, several papers were read only as abstracts, and no student has yet answered the new wording. §4.6 is still to do.

**Not matching inputs (ever):** mental-health history, caste, religion, region, language, disability, sexuality. Accommodations (medical, disability, gender identity) go to a **staff-only accommodation path** that places hard constraints, never into the survey score (§13).

### 4.3 Importance: best–worst scaling, not sliders

Self-rated importance sliders inflate everything to "very important". Instead the student sees 6–8 small sets of four topics: *"Which of these would bother you most? Least?"* A balanced incomplete block design over 8 topics needs about 6 screens. The ninth topic, food, is asked like any other but never ranked: a firm limit on it counts in full, and anything softer counts at the lowest weight. The resulting scores are bucketed into **three tiers (×1, ×2, ×4)**. Coarse tiers are deliberate: precise enough to tell "mildly annoying" from "ruins my sleep", too coarse to pretend to more. Firm-limit topics are automatically top tier. (Louviere, Flynn & Marley, *Best–Worst Scaling*, CUP 2015.)

**What the survey engine showed (§4.7):**

- A perfectly balanced 6-screen design for 8 topics in blocks of 4 does not exist; exhaustive search proves it. The best design shows every topic 3 times and every pair at least once.
- Six screens rarely settle tier boundaries on their own, so up to 2 short **tie-break screens** show only the unresolved topics (~1 extra screen per student).
- Scoring uses the pairwise preferences each screen implies, not raw best-minus-worst counts. Counts mis-rank topics under an unbalanced design even with perfect answers.
- With realistic answer noise, tiers still match a student's true tiers only about three times in four.
- BWS is relative within a student, so it cannot tell "everything matters to me" from "nothing does".

Treat importance tiers as a **soft signal**. Firm limits (absolute) carry the hard weight.

### 4.4 Honesty by design: a mechanism-design view

Every student answers strategically to some extent. We design so that honest answers are the best strategy:

- **Firm-limit budget (max 3).** If firm limits were free, declaring everything firm would be weakly dominant: it only removes candidates who might bother you, and the cost (fewer options) is invisible. A budget forces a real trade-off. Students who need more go to the staff path.
- **Commitments are public.** "I can switch off by 11:30 pm" appears, in the student's own words, in the roommate agreement both people see after matching. Cheap talk becomes a promise to a real person.
- **No compatibility score, and no type before the answers are in.** Students never see a compatibility number. *Changed in §19.3:* after submitting, a student sees a private report named after one of eight room objects. It appears only once the answers are locked, neither the college nor the roommate sees it, and no type is written as better. Students can still tell each other about it, so a later student may arrive with a favourite in mind. §19.6 says how to check.
- **Say plainly that lying hurts you.** *"We use your answers to find a roommate who's okay with how you really live, so describe your real week."*
- **Consistency checks.** Lights-off time vs. alarm time vs. class timetable; tolerance vs. own behaviour (people who do X but reject X in others get a gentle confirm screen, not a penalty).
- **Friend collusion.** Friends will coordinate answers to be roomed together. If the college allows it, offer **mutual requests** explicitly, so gaming becomes unnecessary. Near-identical answer vectors submitted minutes apart are flagged for the warden, never auto-penalised.

### 4.5 Adaptive, short, story-shaped

- **Adaptive branching, used sparingly.** The first design asked flexibility questions only when a student's behaviour exceeded a typical tolerance. Measured, that gating saved ~20 seconds and made placements ~7% worse on true burden, because 99% of students got at least one flexibility question anyway. **Ask flexibility whenever the behaviour could affect a roommate.** Measured length is **~6 minutes, ~51 taps** (§4.7). The earlier "~35 taps" target was not achievable: behaviour, tolerance and best–worst screens alone need ~28.
- **Tolerance as a two-handle ruler.** Show the topic's levels once. One handle marks "fine up to", the other "OK up to", and everything beyond is shaded "not OK for me". The second handle starts at "no limit", so a firm limit takes a deliberate drag. It takes 2–3 taps, and contradictions like "fine at 1:30 am but not OK at 12:30 am" are impossible to enter. A per-level three-way choice would cost 4–5 taps per topic.
- **One coherent day.** The survey walks through a hostel day, topic by topic:
  - Morning: alarms.
  - Afternoon: clutter, borrowing.
  - Evening: guests, audio.
  - Night: lights, talking after lights-off, fan/AC.
  - Bedtime: the best–worst screens and what the student likes to talk about.

  Each topic runs behaviour → tolerance ruler → promise, with its scene line shown once. Chapters, and the room that fills in (bed, desk, shelf, fan, key), depend only on which topic the student is on, never on their answers (tested). The completion card follows the same order: one line per topic, with details on tap. Measured length is unchanged from the old grouped order (~31 screens, ~6 min).
- **Story as wrapper, not as measurement.** The day-in-the-dorm story is the frame. Each scene ends in one **anchored behavioural item** with options of equal visual weight. Scenes never ask "what would you do" in hypotheticals where the honest answer is unknowable; they ask what you usually do, then what you'd accept.
- **Anchoring vignettes** for the few unavoidably subjective items (e.g. "how tidy"): students rate two fixed vignettes ("Arjun leaves clothes on the chair for 2–3 days") so we can calibrate each student's personal scale (King, Murray, Salomon & Tandon, *APSR* 2004).
- **Personality** (Big Five, BFI-2 facets) inspires scenes, especially for conflict style ("raises things directly / hints / avoids"), guest notice and borrowing. Conflict style, read from the deck's voice cards since version 2.0, drives the agreement prompts and check-in priority (§11). *Changed in §19.4:* the product also asks a separate deck, and three of its relational traits (making plans, closeness, speaking up) enter matching with a small, bounded weight. The evidence for trait matching is mixed, so this is a prior to test, not a finding. The engine's default leaves it off (`ScoringConfig.chemistry = 0`).
- **Interests** (anime, cricket, games, books…) are a conversation starter. In the reference engine they only break ties. In the product they are a small part of chemistry (§19.4): they can tip a choice between rooms that already work, never excuse a crossed limit.

### 4.6 Instrument validation (before any real placement)

| Test | Method | Bar to pass |
|---|---|---|
| Comprehension | 20–30 cognitive interviews per language: "say back what this option means"; "which option felt expected?" | No item with >20% misreading; no "expected answer" effect |
| Test–retest reliability | 10% of beta students retake core items after 2 weeks | Weighted κ ≥ 0.6 per behaviour item; drop or rewrite below |
| Story vs. plain survey | Randomise students to story vs. plain-language version, same engine | Compare completion, unknown rate, reliability and later predictive validity. Pick on data, not delight |
| Differential item functioning | Check item behaviour across language version, gender hostel, school board, home region | Flag items whose meaning shifts |
| Predictive validity (post-beta) | Do stated behaviours predict roommate-reported behaviour at week 6? | Per-topic agreement; low-validity topics lose weight or get rewritten |

### 4.7 What the survey engine measured (simulated respondents)

The survey is built as an engine (`trach/instrument/`): items as data, best–worst design and scoring, an adaptive session with the firm-limit budget and consistency checks, and a completion-screen summary. It was run on 500 simulated respondents whose true answers are known (`bench/instrument_bench.py`). Headline results:

| Measure | Result |
|---|---|
| Length | ~6 min, ~32 screens, ~51 taps (flexibility now always asked) |
| Usual behaviour recovered, realistic noise | exact 73–89%, within one level 99–100% |
| Firm limit present/absent correct | 96–100% |
| Importance tiers vs. perfect-answer tiers | ~73% (within one tier: 98%) |
| Rooms crossing a *true* firm limit when placed on realistic answers | ~18% (0% with exact answers; 0% with noise in importance answers only) |

The last row is the most important number in this document. A survey that is ~75–100% accurate item by item still produces a placement where roughly one room in five crosses a real dealbreaker. Noisy *importance* answers alone cause none of that: the damage comes from behaviour and limits. The optimiser exploits every reported limit to the full. That is why §5.6 (robust scoring) and §11 (week-2 correction) exist, and why survey quality is priority #1.

**Languages:** English + Hindi at launch, then regional languages by partner demand; forward translation, back translation and cognitive interviews per language. **Accessibility:** WCAG 2.2 AA, screen-reader-tested, works on low-end Android over 3G.

---

## 5. The compatibility model: rooms as negotiations

### 5.1 Notation

For student *i* and topic *t*: behaviour $b_i$, committed floor $f_i \le b_i$, preferred cap $p_i$, acceptable cap $a_i$ (firm limit above), importance tier $w_i \in \{1,2,4\}$.

### 5.2 Scoring one room

For a room $G$ and each topic, consider every candidate **norm** $n$ (the house rule: "light and laptop off by 12:30 am", "friends over about once a week"):

1. Everyone above the norm must come down to it: $\beta_i = \min(b_i, n)$. This is allowed only if $f_i \le n$ (a confirmed change). The **change cost** is $b_i - \beta_i$ levels.
2. Each member experiences the others: $e_i = \max_{k \ne i} \beta_k$ for *max* topics; for *sum* topics, add the others' monthly frequencies and map back to a level.
3. Feasible only if $e_i \le a_i$ for everyone (nobody pushed past a firm limit).
4. **Tolerance cost** $= w_i \cdot (e_i - p_i)^+$.
5. Choose the norm $n^*$ that minimises the room's total. Ties go to the lowest change: the norm the room already lives by.

For **shared settings** (fan/AC), the norm is the setting itself; cost is $w_i\,|n - \text{ideal}_i|$, feasible within each person's tolerated distance.

**Per-student burden** = change costs + Σ over channels [max tolerance cost in channel + ½ × the rest], plus an **isolation term** in triples (below).

The output is not just a number. It is a draft agreement: for each topic, the norm, who changes, who adapts. That is exactly what the warden's room card and the students' agreement show (§8.3, §11.1).

### 5.3 Why "negotiation" beats pairwise sums

- A triple is *not* the sum of its pairs. A night owl with two early sleepers puts the late-lights cost on **two** people, and the norm must be one rule for all three. Pair sums both double count and miss the shared rule.
- Change costs are paid once per person per topic, however many roommates benefit (the "cap one compromise per person per topic" rule from the previous plan falls out naturally).
- It handles one-sided conflicts automatically: only the person whose tolerance is exceeded pays.

### 5.4 When can a triple fail while every pair works? (a small theorem)

**Claim.** For *max*-aggregated intensity topics and shared-setting topics, if all three pairs of a triple are feasible, the triple is feasible.

**Sketch.** For one topic, the feasible norms for a room form an interval. Its lower end is $\max_k f_k$ (everyone above the norm must be able to reach it). Its upper end is the smallest $a_j$ among people whose tolerance some roommate's usual behaviour exceeds. Pairwise feasibility guarantees every lower bound sits below every upper bound. Intervals on a line that intersect pairwise share a common point (Helly's theorem in one dimension), so a common norm exists. For shared settings, each person's acceptable set is an interval around their ideal; same argument.

**Consequence.** Joint triple checks are only needed for **additive** topics: guests, audio evenings, night-time talking, and anything else that accumulates. Example (a unit test in `tests/`): A tolerates visitors at most weekly; B and C each have friends over weekly. A+B works, A+C works, A+B+C means twice weekly and breaks A's firm limit, unless B and C both commit to monthly. The previous plan's "joint commitments" concern is real, but only here, and it needs a load model it didn't have. How often it bites depends on the load model: in the synthetic benchmark, which rounds combined frequency *up* to the next answer option (a cautious choice to validate with students), about 30% of pairwise-compatible triples fail on load (§12.4). Even if the real figure is a fraction of that, a sum-of-pairs model would silently place students past their firm limits. Costs still differ between pairs and triples on every topic (§5.3), which is why triples are always scored as rooms.

### 5.5 Triples: the two-against-one risk

Triples carry a social risk that pairs don't: two similar people bond and the third is isolated. This is one of the more replicated findings in residence-hall research: in Baum, Shapiro, Murray & Wideman's (1979) study of tripled dorm rooms, two-person coalitions formed in most rooms and the excluded third roommate reported most of the crowding and loss of control; residents of the pair within a triple looked like residents of doubles. (A later study of 141 first-years found no difference in depression, anxiety or stress between doubles and triples, so the effect is about the isolate, not triples as such.) We add a small burden to the odd-one-out when two members are close on sociability and the third is far from both. The weight is small and will be tested once outcomes exist. Sociability is the proxy in v1; shared schedule is the obvious alternative to test.

### 5.6 Uncertainty

- **Unknown behaviour** is imputed twice: conservatively (cohort 80th percentile) and optimistically (20th percentile).
  - If the room works either way, it is fine, with a small **risk penalty** per unknown.
  - If it works only under the optimistic reading, it is flagged **"needs staff review"** with a large penalty. It is used only when nothing else works, and always visible.
- **Robust scoring (plan for misreporting).** Each room is also scored under several plausible "what they really meant" versions of the answers, drawn from a reporting-error prior:
  - behaviour one level more disruptive than reported;
  - small random slips;
  - over-claimed flexibility;
  - commitments that aren't kept.

  The room's cost blends in the expected cost over those versions, and a version that crosses a firm limit is charged heavily. Rooms that only work if everyone answered exactly right become expensive, so the optimiser stops packing students against their reported limits. Measured (§12.6, §12.9): fewer students end up past a true firm limit (14.6% → 9.2% of rooms with realistic answers), and the other rooms carry a little more friction (mean burden 2.65 → 3.09). It is recommended for production; in the reference engine it is opt-in (`ScoringConfig.robust_samples = 8`) because it makes placement about 4× slower.
- **The prior is learnable, but matching barely needs it.** Week-2 roommate reports (§11) measure, per topic, how far students' self-reports sit from what their roommates observe (`trach/learn/reporting.py`). In simulation the per-topic rates were recovered to within 0.04 on average (`bench/reporting_prior_bench.py`). Robust scoring with the *learned* per-topic prior did no better than with a generic 0.2 prior: 8.8% of students ended up past a true firm limit with either, against 10.6% without robust scoring. Knowing the *true* rates would bring it to 7.7%, about one point better, so there is a small gain left only if the rates can be measured more exactly. So the learned rates matter for **fixing the survey**, by showing which items people flatter themselves on most (clutter and noise in simulation), not for the matching itself. Learning severities, by contrast, needs trial data (§9).
- **Fragile rooms are flagged for wardens:** rooms that cross a firm limit in many sampled versions.

### 5.7 What the score is not

It is a rule-based comparison of stated answers, not a probability and not a prediction of anyone's conduct. Room cards say so. Once outcome data exists, a calibrated probability model can replace or reweight the rules (§9), and only then do we use the word "risk".

---

## 6. The objective: coverage, friction, fairness

### 6.1 Order of priorities

1. **Hard constraints**: room capacities and eligibility, firm limits, locked placements, staff accommodations.
2. **Coverage**: maximise students placed in complete rooms.
3. **Friction with fairness**: minimise $\sum_i \varphi(B_i)$ + risk/review penalties.
4. **Tiebreak**: shared interests, then stable ordering (determinism). With chemistry on (the product, §19.4), shared interests count inside step 2 instead, with a bounded weight.

### 6.2 The fairness knob

$\varphi(x) = x + \gamma x^2$ is a one-parameter family:

- $\gamma = 0$: utilitarian. Minimise total friction; doesn't care who carries it.
- $\gamma \to \infty$: approaches min-max. Protects the worst-off at any cost to everyone else.
- **Default $\gamma = 0.125$**:
  - Among equal totals, prefer the balanced split ($3+3$ beats $6+0$).
  - A small gain for one person never justifies a large rise in total. $8,0,0,0$ still beats $7,7,7,7$, the pathology the previous plan correctly identified.

The college can see the trade-off curve (total vs. worst-off, §12.5) and choose. The default is set on outcome data once available. Min-max-then-total is also available as a policy.

### 6.3 Why not "stable matching"?

Classical stable roommates (Irving, 1985) asks that no two people prefer each other to their assigned partners. It doesn't fit here:

- Students don't rank each other.
- A stable matching may not exist.
- Triples have no clean stability notion.
- Stability ignores room inventory.

The useful notion is **exchange stability**: no two students in different rooms would *both* be better off swapping beds without pushing anyone past a firm limit (Alcalde 1995; finding exchange-stable matchings is NP-hard in general, Cechlárová & Manlove 2005). We don't optimise for it directly. We **audit** it on every draft and report blocking swaps (§12.6), because those are exactly the swap requests wardens will receive in week 3.

---

## 7. Search and optimisation

### 7.1 Pipeline

| Stage | What | Scale (n = 1,000 / 2,000) |
|---|---|---|
| 1. Pair scoring | **Exact, all pairs**, vectorised negotiation | 499,500 / 1,999,000 pairs; ~1.7 s / ~7 s (§12.1) |
| 2. Shortlists | Top K=32 feasible partners per student. **Students with ≤ K options keep all of them** | |
| 3. Triples | Combine two shortlist partners with the student; require all three pairs feasible (necessary, §5.4), then score the triple as a room. Keep top 24 per student; dedupe | ~18k–40k candidate triples |
| 4. Optimise | Set packing MIP (below) | seconds to tens of seconds |
| 5. Widen | Unplaced students with spare beds and untried partners: K 32→64→128, triples 24→48→96, *only around them* | rarely needed (§12) |
| 6. Explain | Room cards, exception queue with reasons | |

**Shortlist loss is measured, not assumed.** On small cohorts we solve the exhaustive problem (every pair and triple) and compare (§12.2). For doubles-only hostels we solve exactly over every feasible pair at n = 500 (§12.3).

### 7.2 Formulation

Binary $x_G$ for each candidate room $G$:

$$\max \sum_G |G|\,x_G \quad \text{s.t.} \quad \sum_{G \ni i} x_G \le 1\ \forall i,\quad \sum_{|G|=s} x_G \le R_s,\quad x_G = 1\ \forall G \in \text{Locked}$$

then, with coverage fixed at its optimum, $\min \sum_G \text{cost}_G\,x_G$. It is solved **lexicographically** (each stage fixes the previous optimum), warm-started from a greedy packing and then from each stage's solution.

### 7.3 Solver choice: measured, not assumed

Set packing has a tight LP relaxation, so **LP-based branch-and-bound** (HiGHS, open source, MIT) proves optimality fast and reports a **certified gap**: how far the draft could be from the best possible for this candidate set. CP-SAT is excellent for scheduling-type problems but its search was much weaker here (§12.1). Production runs HiGHS by default with CP-SAT as a portfolio fallback, and records the gap in every job log. At ≥ 5,000 students (multi-hostel universities) we'd add hostel-level decomposition and large-neighbourhood search; not needed for the beta.

### 7.4 Reruns that don't reshuffle the world

When a warden edits and reruns, the objective adds a **stability term**: a small cost for every room that differs from the previous draft (and locks for confirmed rooms). A rerun after one swap changes a handful of rooms, not three hundred. Reruns are deterministic given `(inputs hash, ruleset version, seed)`.

### 7.5 Exception reasons (for unplaced students)

Each unplaced student gets exactly one primary reason, in priority order:

1. **Firm incompatibility**: no feasible roommate in this hostel.
2. **Missing information**: only feasible if unknown answers are benign.
3. **Room shortage**: beds ran out.
4. **Packing / search limit**: feasible partners are better used elsewhere.

Each reason has a different warden action (accommodation path, chase the student, change inventory, manual placement).

---

## 8. The warden product

### 8.1 Workflow

1. **Set up**: pick the hostel; import or enter rooms (number, capacity 2/3, eligibility, floor/wing); import roster (CSV first; ERP integrations later).
2. **Collect**: live completion dashboard; one-click reminders (WhatsApp/SMS/email); unknown-answer chasers.
3. **Run**: automatic mode (groups + room numbers) or manual mode (groups by size; the warden assigns rooms). Typical run: under a minute.
4. **Review**: exception queue first (sorted by reason), then rooms sorted by fragility and burden. Bulk-approve the clean majority.
5. **Edit**: drag-and-drop swaps with **live re-validation**: "Blocked: Priya's firm limit on late lights", or "+2 burden for Rahul (sleep); OK". Lock rooms. Rerun with minimal disruption.
6. **Approve and export**: CSV/ERP export; final capacity, eligibility and duplicate checks; immutable approval record.

### 8.1a The prototype (`trach/api.py`, `web/warden/`)

A working console runs on fictional students:

- **Layout:** the exception queue grouped by reason, each with its recommended action; a room grid with filters (needs review, fragile, triples, locked); and the room card.
- **Edits:** live checks take 5–25 ms. A blocked edit names *whose* firm limit on *which* topic and why. For example: "S03-00087's firm limit on 'Calls, music or videos out loud' is 'some evenings'; together S03-00001 and S03-00068 come to at least 'most evenings'". An allowed edit shows each student's burden change.
- **Control:** applying an edit needs a reason code. Lock and minimal-disruption rerun keep surviving groups behind the same door.
- **Swaps and approval:** swap-exchange proposals; approval runs final checks, freezes the draft and exports CSV.
- **Audit log:** every action is recorded.

Building it exposed engine gaps that are now fixed: precise blocked reasons, capacity and lock checks, lock-aware swaps, stable room numbers, and two swap bugs. Two console findings shape the product:

- **"Fragile" is the most useful flag.** In a 200-student run, 14 of 91 rooms work only if everyone answered exactly right. Wardens should confirm those rooms' commitments at move-in.
- **The swap exchange finds nothing on a fresh draft** (it's already settled). It earns its place after warden overrides and at week 2, which is where §11 puts it.

### 8.2 Overrides are data

Every edit captures a reason code: personal knowledge, accommodation, request, disagree with suggestion, other. The **override rate by reason** is a primary product metric. A rising "disagree" rate is the earliest warning that the rules are wrong.

### 8.3 Room card (warden view)

> *Changed in §19.5.* This is the reference engine's card, which names students. The product shows staff less: rooms, house rules, topics to talk about and a room-level comfort word, never who changes, who adapts or whose limit it is. The same goes for the named blockers in §8.1 and §8.1a.

- **Fits**: topics where everyone is already aligned.
- **Commitments**: who agreed to change what ("Aman: light off by 12:30 am, moves 1 level").
- **Adapts**: who accepts a less-preferred norm.
- **Talk about first**: topics with both a commitment and an adaptation.
- **Flags**: unknown answers, needs review, fragile under noise, two-against-one risk, conflict-avoiders in a room with open issues (prioritised for the week-2 check-in).
- **Disclaimer**: a rule-based comparison of stated answers, not a prediction of conduct.

Students never see other students' answers. They see only the agreed norms (§11.1).

**Example: a real card from the reference engine** (a triple of fictional students, `make_cohort(300, seed=5)`):

```text
Status: feasible · 1 unknown answer
Fits:       early alarms, things left in shared space
Commits:    S-225 → talking after someone's asleep "once or twice a month" (moves 1 level)
Adapts:     S-061 accepts lights "until 1:30 am", sound out loud, night-time talking, fan "low"
            S-127 accepts night-time talking, borrowing "ask for bigger things only"
            S-225 accepts friends over "once a week"
Talk first: talking after someone's asleep
Burden:     S-061 4.5 · S-127 2.0 · S-225 3.0
Raising issues: S-061 directly · S-127 directly · S-225 hints
```

Its agreement draft for the students reads "Friends coming over: at most 'once a week' · Talking in the room after someone's asleep: at most 'once or twice a month' · Fan or AC setting: low by default · If something isn't working: say it within a week, privately, and revisit this together."


---

## 9. The learning system

### 9.1 Stages

| Stage | Model | When |
|---|---|---|
| 0 | Rules in this document (expert prior) | Beta |
| 0.5 | **Learn the reporting-error prior** from week-2 roommate reports (per topic: how far self-reports sit from what roommates observe); feeds robust scoring (§5.6) | From the first intake |
| 1 | **Calibrate the rules**: per-channel severity, change and isolation factors fit to outcomes (`trach/learn/calibrate.py`: monotone logistic, room-cluster bootstrap); drop topics with no predictive value | After the trial's first intake, **trained on both arms** (§9.6) |
| 2 | **Directed outcome model**: P(student *i* reports recurring disruption in channel *c* \| own answers, roommates' answers, norms), with monotonic constraints (more mismatch never lowers risk), hierarchical by college | After several thousand rooms across ≥ 3 colleges |
| 3 | Objective uses calibrated risk: $\sum_i \varphi(\hat p_i)$; firm limits stay hard constraints regardless of model | Only after it beats stage 1 in a prospective test |

Rules stay as the fallback and the explanation layer at every stage.

### 9.2 What we log (the event schema is the product's memory)

- Instrument version and every answer with timestamps.
- Derived profile version.
- Ruleset/model version.
- Job inputs hash, seed and candidate statistics.
- The full draft and the K alternative drafts (§9.3).
- Every warden action with reason.
- Final placement, agreement content, pulses and outcomes, and missing follow-ups (missing is not "fine").

### 9.3 Learning from your own decisions: logged randomisation

If the engine always picks the single best draft, every outcome we observe comes from rooms *our rules* chose. We'd never learn whether a "bad" room would actually have been fine: the selective-labels problem (Lakkaraju et al., KDD 2017). The standard fix in large-scale recommendation and ads is **exploration with known propensities**:

1. Solve for the optimum $C^*$.
2. Generate $K$ (e.g. 5) **diverse near-optimal drafts**, each within $(1+\varepsilon)C^*$ of the optimum (ε = 2%) and each differing from the others by at least 5% of rooms.
3. Pick one uniformly at random and log it. Each room's propensity = the share of the K drafts that contain it.

Cost: at most ε extra friction by our own rules, which are themselves uncertain to more than ε. Measured (§12.7): five drafts all within **±0.05%** of each other (the solver stops within 0.1% of optimal, so some alternatives even come out slightly better than the first), yet **~22% of rooms vary** between them. There are many near-equivalent assignments, so exploration is almost free. Benefit: outcome data with variation the rules didn't fully control, enabling **inverse-propensity and doubly-robust estimates** (Dudík, Langford & Li, ICML 2011) of how alternative rules would have performed.

**But it buys less than you'd hope** (§12.9). Near-equivalent drafts are near-equivalent *in the features that matter*, so they add little information about severities. Keep logged randomisation for honest off-policy evaluation of small changes. The trial's control arm is the main source of learning signal (§9.6).

### 9.4 Offline evaluation discipline

- Always evaluate on a **later intake** (temporal split), never a random split of the same intake.
- Report calibration, not just AUC.
- Report per-subgroup error (§13.3).
- Compare against the current ruleset *and* against random-within-firm-limits.

### 9.6 What the simulated world says about learning (§12.9)

1. **Calibrating severities from one intake of the engine's own placements doesn't help, and can hurt.**
   - The engine avoids exactly the rooms that would reveal severities.
   - With a few hundred noisy, partly missing outcomes, the fitted weights are unstable.
   - Even *perfectly* known severities barely change outcomes, because a rich pool lets the optimiser avoid most trade-offs altogether.
2. **The trial's control arm is the best training data.** Random-ish placement produces the high-friction rooms the engine never chooses. Severities learned from the engine's own placements were *anti-correlated* with the truth (rank correlation −0.11). Learned from a pool-split intake, the correlation was +0.50, and two pooled intakes gave the smallest error (§12.9).
3. **The gain from learning is small next to measurement and the week-2 loop, and naive use is dangerous.** Sequence the roadmap accordingly.
   - An earlier draft claimed severities matter more in *scarce* pools. The simulation does not support that (§12.13). Plugging even the *true* severities into the scoring weights moved disruption by less than one point in every pool, up in two and down in the tightest one.
   - Robust scoring helped in every pool, cutting students past a true firm limit by between a fifth and a third.
   - **Rule:** don't copy outcome coefficients into burden weights. Learn a model of the *outcome itself*, including dealbreaker risk under misreporting. Adopt it only if it beats robust rules v1 prospectively (§9.5).
4. **Non-response is outcome-dependent, and it dominates everything else.** Unhappy students answer less. In the off-policy test (§12.12), every estimator underestimated true disruption by ~3 points, *even for a small change with 92% overlap*. That's larger than the ~1-point differences between rulesets worth detecting.
   - Even a randomised trial with identical follow-up effort in both arms only **attenuates** the bias; it does not cancel it. The bias grows with the disruption rate, so the worse arm loses more unhappy respondents. In simulation the trial understated a true 26-point effect by ~4 points (`bench/nonresponse_bench.py`). That's conservative, and acceptable for proving value, but not zero.
   - Weighting week-6 responders by week-2 pulse status (`trach/learn/nonresponse.py`) removed only a little of it in simulation (effect bias −3.9 → −3.3). In the simulated world, week-2 and week-6 outcomes are independent draws given the room. Real room problems persist, so measure how much it helps in the pilot.
   - Worst-case bounds were ~24 points wide, which is uninformative.
   - **The real fix is operational: get unhappy students to answer.** Use phone-first micro-surveys and reminders. Have an RA follow up *in person* with every room the week-2 pulse flags. Track response rate by week-2 status as a first-class metric (§1 guardrails).
5. **Off-policy evaluation is for small changes only, and only with the doubly-robust estimator.**
   - For a *global* change (robust scoring), only 25% of logged students had any chance of the new ruleset's room. Plain inverse weighting then collapsed (−9.5 points); doubly robust held (−1.1).
   - **Rule:** use logged randomisation and doubly-robust off-policy estimates to *screen* candidate changes and to catch regressions. Ship a change only after a prospective A/B against the current ruleset.

### 9.5 Release process (model governance)

offline eval → **shadow mode** (new model scores drafts alongside the live one; wardens see only the live one) → **prospective A/B** on a subset of pools → fairness gate → staged rollout. Each version ships with a model card, a rollback switch and a change log visible to partner colleges.

---

## 10. Proving it works: experiment design

### 10.1 The question

Does using Trach before move-in reduce the recurring-disruption rate compared with the college's existing process, at equal or lower staff time?

### 10.2 Design: randomised pool split (within college)

- Randomly split each hostel's incoming roster into two halves:
  - Half A is placed with Trach.
  - Half B is placed by the college's usual process (including any lifestyle questions it already uses).
- Both halves get the same post-move-in support and the same outcome survey.
- Randomising *students* into pools gives individual-level randomisation without interference between arms. The two pools never share rooms.
- Smaller pools slightly handicap Trach, a conservative bias we accept and report.
- If a college can't split pools, use a **stepped-wedge** design across colleges and intakes. Randomising hostels or wings instead costs power through clustering (design effect, §12.8).

### 10.3 Power

Detecting a drop from 30% to 22% of rooms with recurring disruption (α = 0.05, power 0.8) needs **≈ 470 rooms per arm** (§12.8). One 1,000-student intake is ~450 rooms in total. So the confirmatory trial needs **2–3 colleges or two intakes**. A single college is a pilot, not proof. Pre-register the outcome, analysis and stopping rule; publish the result whichever way it goes. In this market, that is also the best marketing.

### 10.4 Measurement hygiene

- Ask both roommates privately, on their phones, with identical wording in both arms.
- Track follow-up response by arm (the 1977 study's 71% vs 44% response gap is the classic trap); weight or bound for differential attrition.
- Keep the outcome assessor (survey) blind to arm where possible.

---

## 11. After move-in

Research says roommates adapt, and communication and responsiveness predict relationship quality. The match is the start; the product continues.

1. **Agreement (week 1)**: auto-drafted from the room's norms and each person's commitments, edited and accepted together in the app. Two minutes; it turns the matching output into a conversation.
2. **Week-2 pulse and re-agreement: the most valuable step after the match itself.**
   - Each student privately answers four questions about how the room is going, plus **what their roommate actually does** on the topics in their agreement.
   - Roommate-reported behaviour corrects self-flattering answers. Self-reports can't, because the student who idealised is also the one answering.
   - The room's house rules are then **re-proposed** from the corrected profiles and re-accepted in the app.
   - Rooms with conflict-avoiders and open issues are prioritised for a warden or RA check-in.
   - In simulation, re-agreement cut recurring disruption more than any change to the matching algorithm. For firm-limit crossings, robust scoring did slightly more, and the two add up (§12.9).
   - Roommate reports go to the engine only. Staff see that a room needs attention and which house rules could change, not who reported what (§19.5). The roommate never sees the report, but may guess where a new rule came from.
3. **"Something's wrong" button**: private, routes to housing staff with a mediation script. Safety and serious concerns bypass matching entirely and go straight to staff, with crisis resources shown.
4. **Swap exchange** (`trach/ops.py`):
   - Students wanting to move, plus volunteers, enter a pool. The engine finds **swap cycles** (A→B's bed, B→C's, C→A's) using the *corrected* week-2 profiles.
   - Every requester who moves must gain, and volunteers must not lose. Roommates who stay must not be made worse off, and no room may cross a firm limit.
   - Disjoint cycles are chosen with a MIP: first the most requesters helped, then the largest total gain. Wardens approve.
   - In simulation it helped about a third of requesters, and mostly removed firm-limit crossings that re-agreement couldn't fix (§12.9). It's a complement to re-agreement, not a substitute.
5. **Week-6 outcome survey**: the north-star measurement.

---

## 12. Benchmarks from the reference engine

*Synthetic cohorts from a correlated latent model (chronotype, sociability, tidiness; ~3% unknown answers; firm-limit budget of 3). Four CPU cores. Reproduce with `python -m bench.run_bench`. Raw output: `bench/results.json`.*

> **What these numbers do and do not show.** They test the *machinery*: speed, optimality, shortlist loss, the triple logic, the fairness trade-off and robustness, all under the engine's own rules. They say **nothing** about whether students placed this way actually have fewer problems. Only the trial in §10 can show that. Comparisons with "random" use our own rules as the yardstick, which flatters us by construction.

<!-- BENCH -->

### 12.1 Scale: the complete job, end to end

| Students | Seed | Pair scoring (s) | Candidates (s) | Solve (s) | **Total (s)** | Candidate pairs | Candidate triples | Placed / beds | Certified gap |
|---|---|---|---|---|---|---|---|---|---|
| 1000 | 1 | 1.53 | 2.46 | 40.81 | **44.79** | 24,326 | 20,288 | 999 / 999 | 0.042% |
| 1000 | 2 | 1.41 | 2.23 | 45.28 | **48.91** | 24,554 | 20,350 | 999 / 999 | 0.055% |
| 2000 | 1 | 5.11 | 4.45 | 120.68 | **130.24** | 50,860 | 42,055 | 1999 / 1999 | 0.113% |
| 2000 | 2 | 4.99 | 4.88 | 338.01 | **347.89** | 50,066 | 41,686 | 1999 / 1999 | 0.115% |

Pair scoring is exhaustive (every pair, full negotiation over all norms). *Certified gap* is the solver's proven distance from the best assignment over the candidate set; §12.2–12.3 measure what the candidate set itself costs.

#### Solver comparison (same candidates, same objective, 30 s limit each)

| Students | Candidate rooms | HiGHS (s) | HiGHS objective | CP-SAT (s) | CP-SAT objective | CP-SAT vs best |
|---|---|---|---|---|---|---|
| 200 | 8,393 | 1.5 | 6565 | 32.5 | 8972 | +36.7% |
| 1000 | 44,614 | 23.8 | 19405 | 61.3 | 39121 | +101.6% |

### 12.2 Shortlist loss vs. exhaustive search (doubles + triples)

| Students | Seed | All feasible groups | Exhaustive objective | Loss @ K4/3 (pair/triple) | Loss @ K8/6 (pair/triple) | Loss @ K16/12 (pair/triple) | Loss @ K32/24 (pair/triple) |
|---|---|---|---|---|---|---|---|
| 48 | 1 | 4,108 | 2225 | 3.33% | 0.18% | 0.0% | 0.0% |
| 48 | 2 | 3,215 | 3095 | 12.86% | 0.0% | 0.0% | 0.0% |
| 48 | 3 | 4,809 | 2368 | 3.59% | 0.46% | 0.0% | 0.0% |

Loss = extra objective (convex friction) from searching only shortlisted rooms. Exhaustive search enumerates every pair and every triple.

### 12.3 Doubles-only hostel: exact over every feasible pair

| Students | All feasible pairs | Exact objective | Exact solve (s) | K=32 objective | K=32 solve (s) | Shortlist loss |
|---|---|---|---|---|---|---|
| 500 | 71,291 | 9265 | 9.3 | 9265 | 1.2 | 0.0% |

### 12.4 Triples: joint scoring vs. sum of pairs

| Measure | Value |
|---|---|
| Random triples whose three pairs are all feasible (sampled) | 200,000 |
| …of which the room as a whole is infeasible (additive load) | 29.86% |
| Naive model (triple = sum of pairs): triples placed | 83 |
| …that actually break a firm limit when scored as rooms | 21 rooms / 63 students |
| …true mean burden in its feasible triples | 3.69 |
| Joint (negotiation) model: mean burden in triples | 2.17 |

### 12.5a Against baselines (n = 1,000, same rules used to score every method)

| Method | Rooms crossing a firm limit | Mean burden (feasible rooms) | p90 | Max | Students with zero burden |
|---|---|---|---|---|---|
| random (status quo proxy) | 52.2% | 6.65 | 13.300000190734863 | 24.0 | 2.9% |
| random among firm-limit-feasible rooms | 0.0% | 3.24 | 6.0 | 11.0 | 7.0% |
| greedy cheapest-first | 0.0% | 1.8 | 4.0 | 10.0 | 17.0% |
| Trach engine (optimised) | 0.0% | 1.72 | 3.0 | 6.0 | 17.1% |

The *random* row is a proxy for an uninformed status quo; real colleges already use some questions, so the real-world gap will be smaller. That is what §10 measures.

### 12.5b The fairness knob (n = 1,000; all policies scored by the same burden rules)

| Policy | Total burden | Mean | p90 | Worst-off | Zero-burden share | Gini |
|---|---|---|---|---|---|---|
| utilitarian (gamma=0) | 1695.5 | 1.7 | 4.0 | 8.0 | 23.2% | 0.472 |
| convex (gamma=0.125, default) | 1718.5 | 1.72 | 3.0 | 6.0 | 17.1% | 0.403 |
| strongly convex (gamma=0.5) | 1746.5 | 1.75 | 3.0 | 6.0 | 14.3% | 0.37 |
| minimax first, then total | 1736.0 | 1.74 | 3.5 | 5.0 | 16.6% | 0.394 |

### 12.6 Misreporting: placed on reported answers, judged on true answers (n = 1,000)

| Reported answers | Policy | Rooms crossing a *true* firm limit | True mean burden (feasible rooms) |
|---|---|---|---|
| exact answers | rules v1 | 0.0% | 1.55 |
| exact answers | robust scoring | 0.0% | 2.02 |
| 10% of answers off by one level (random) | rules v1 | 5.9% | 2.07 |
| 10% of answers off by one level (random) | robust scoring | 3.1% | 2.53 |
| 20% report one level tidier/quieter (idealisation) | rules v1 | 10.9% | 2.05 |
| 20% report one level tidier/quieter (idealisation) | robust scoring | 7.2% | 2.42 |
| realistic mix (idealise 20%, slips 10%, overclaim 15%, unknown 3%) | rules v1 | 14.6% | 2.65 |
| realistic mix (idealise 20%, slips 10%, overclaim 15%, unknown 3%) | robust scoring | 9.2% | 3.09 |

The optimiser packs students right up to their *reported* limits, so small reporting errors turn into real dealbreaker crossings. This, not solver quality, is the dominant risk; §4 and §11 are the main defences.

Exchange stability: of 39,888 sampled cross-room swaps, **30** (0.08%) would make both swapping students strictly better off without breaking any firm limit.

### 12.7 Exploration: diverse near-optimal drafts

| Draft | Objective | vs. optimum | Students placed | Rooms shared with optimum |
|---|---|---|---|---|
| 1 | 19405 | +0.00% | 999 | — |
| 2 | 19405 | +0.00% | 999 | 93.4% |
| 3 | 19002 | -2.08% | 996 | 85.6% |
| 4 | 19408 | +0.02% | 999 | 86.0% |
| 5 | 19183 | -1.14% | 997 | 89.1% |

All drafts are within ε = 2% of the first (negative = slightly better: the solver stops within 0.1% of optimal). Only **76.9%** of rooms appear in all 5 drafts. The rest carry known propensities < 1, which is what makes unbiased learning possible.

### 12.8 Power for the confirmatory trial

| Baseline rate | Target rate | Rooms per arm (individual randomisation) | Design effect (wings of 60, ICC 0.02) | Rooms per arm (clustered) |
|---|---|---|---|---|
| 30% | 22% | 471 | 2.18 | 1027 |

Baseline and ICC are assumptions to replace with pilot data.

*Benchmark wall time: 1818.1 s on 4 cores.*
### 12.9 The learning loop in a simulated world (3 seeds × 600 students)

Students misreport (idealise 20%, slip 10%, over-claim flexibility 15%), keep 75% of commitments, and have true channel severities the engine does not know (sleep ≫ privacy). Outcome = probability a student reports recurring disruption at week 6 (`trach/sim/world.py`).

| Policy | Students with recurring disruption | Students past a *true* firm limit |
|---|---|---|
| random placement | 40.0% | 32.6% |
| rules v1 (equal severities) | 14.8% | 11.7% |
| rules + oracle severities | 15.2% | 12.7% |
| rules + calibrated severities (1 prior intake) | 15.6% | 12.9% |
| robust scoring | 14.1% | 9.1% |
| robust + week-2 re-agreement | 12.4% | 7.3% |
| robust + re-agreement + swap exchange | 12.1% | 6.3% |
| bound: honest answers, oracle severities | 7.8% | 3.4% |

**Value of information:** which reporting problem costs the most (rules v1, same students):

| World | Disruption | vs. baseline |
|---|---|---|
| baseline world | 14.8% | — |
| no idealisation | 10.8% | -4.0 pts |
| no random answer error | 12.8% | -2.0 pts |
| no over-claimed flexibility | 14.4% | -0.4 pts |
| commitments always kept | 12.8% | -2.0 pts |
| no unknown answers | 13.9% | -0.9 pts |
| lever: better instrument (idealise & error halved) | 11.7% | -3.1 pts |
| lever: agreement raises keeping to 90% | 14.0% | -0.8 pts |
| all reporting errors removed | 5.9% | -9.0 pts |

**Which data teaches the system?** Stage-1 calibration trained on one intake, evaluated on the next:

| Training data | Severity error (mean abs., normalised) | Rank correlation with truth | Next-intake disruption |
|---|---|---|---|
| deterministic optimum | 0.72 | 0.36 | 16.7% |
| random among near-optimal drafts (K=5, eps=2%) | 0.82 | 0.06 | 15.9% |
| pool split: half engine, half random (the trial) | 0.47 | 0.60 | 15.2% |
| pool split, two intakes pooled | 0.38 | 0.77 | 15.2% |

### 12.10 Survey instrument (500 simulated respondents, `bench/instrument_bench.py`)

Columns are noise scenarios: *realistic* = idealise 20%, slips 10%, not sure 3%, noisy best-worst answers; the others switch on one source at a time. *flex_always* asks flexibility whenever behaviour could affect a roommate (now the default).

| Metric | no_noise | realistic | slips_only | idealise_only | bws_noise_only | flex_always |
|---|---|---|---|---|---|---|
| Items per student, mean / p90 | 32.3 / 34 | 32.0 / 34 | 32.3 / 34 | 31.8 / 34 | 32.8 / 35 | 32.3 / 34 |
| Estimated minutes, mean / p90 | 6.4 / 6.7 | 6.4 / 6.7 | 6.4 / 6.7 | 6.3 / 6.7 | 6.5 / 6.9 | 6.4 / 6.7 |
| Taps, mean / p90 | 50.9 / 54 | 50.8 / 54 | 50.9 / 54 | 50.4 / 54 | 51.9 / 55 | 50.9 / 54 |
| Students asked any flexibility item | 100% | 100% | 100% | 100% | 100% | 100% |
| Flexibility items per student | 6.52 | 5.70 | 6.44 | 6.01 | 6.52 | 6.52 |
| Truly flexible topics that were asked | 100% | 87% | 98% | 92% | 100% | 100% |
| Flex floor exact when asked | 100% | 83% | 93% | 93% | 100% | 100% |
| BWS tie-break screens per student | 0.77 | 1.27 | 0.77 | 0.77 | 1.28 | 0.77 |
| Sleep-check prompt shown | 0.2% | 0.2% | 0.4% | 0.0% | 0.2% | 0.2% |
| Own-vs-tolerance prompt shown | 5.2% | 4.8% | 6.6% | 4.6% | 5.2% | 5.2% |
| Firm-limit resolution shown | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% |
| Firm limits per student (truth -> measured) | 1.37 -> 1.37 | 1.37 -> 1.30 | 1.37 -> 1.33 | 1.37 -> 1.37 | 1.37 -> 1.37 | 1.37 -> 1.37 |
| Tier agreement vs synthetic truth (all / intensity) | 77% / 78% | 67% / 68% | 77% / 78% | 77% / 78% | 69% / 70% | 77% / 78% |
| Tier agreement within one tier | 100% | 97% | 100% | 100% | 98% | 100% |
| Tier agreement vs oracle (BWS measurement only) | 100% | 73% | 99% | 100% | 75% | 100% |
| Top-tier recall / precision vs truth | 74% / 88% | 68% / 82% | 73% / 87% | 74% / 88% | 70% / 83% | 74% / 88% |

Per-topic recovery, exact / within one level (no_noise vs realistic):

| Topic | behaviour | pref | acc | firm limit agrees | tier exact |
|---|---|---|---|---|---|
| late_activity | 100%/100% vs 73%/99% | 100%/100% vs 89%/100% | 100%/100% vs 98%/100% | 100% vs 99% | 77% vs 65% |
| early_alarm | 100%/100% vs 78%/100% | 100%/100% vs 87%/99% | 100%/100% vs 98%/100% | 100% vs 99% | 74% vs 66% |
| in_room_audio | 100%/100% vs 73%/99% | 100%/100% vs 91%/100% | 100%/100% vs 98%/100% | 100% vs 99% | 76% vs 63% |
| guests | 100%/100% vs 77%/99% | 100%/100% vs 91%/100% | 100%/100% vs 99%/100% | 100% vs 99% | 74% vs 63% |
| clutter | 100%/100% vs 78%/99% | 100%/100% vs 90%/100% | 100%/100% vs 99%/100% | 100% vs 100% | 72% vs 63% |
| late_talk | 100%/100% vs 77%/99% | 100%/100% vs 90%/99% | 100%/100% vs 99%/100% | 100% vs 100% | 75% vs 65% |
| borrowing | 100%/100% vs 76%/99% | 100%/100% vs 89%/100% | 100%/100% vs 99%/100% | 100% vs 100% | 73% vs 61% |
| fan_ac | 100%/100% vs 89%/100% | 100%/100% vs 100%/100% | 100%/100% vs 99%/99% | 100% vs 100% | 74% vs 63% |
| food | 100%/100% vs 77%/99% | 100%/100% vs 91%/99% | 100%/100% vs 96%/100% | 100% vs 96% | 100% vs 96% |

Matching on measured answers, rooms scored with the true answers:

| Scenario | placed | rooms breaking a true firm limit | true mean burden | true p90 burden |
|---|---|---|---|---|
| placed on true answers | 500 | 0 / 229 | 2.12 | 4.00 |
| placed on no_noise answers | 500 | 0 / 229 | 2.24 | 4.00 |
| placed on realistic answers | 500 | 41 / 229 | 3.37 | 7.00 |
| placed on slips_only answers | 500 | 11 / 229 | 2.75 | 5.85 |
| placed on idealise_only answers | 500 | 23 / 229 | 2.86 | 6.00 |
| placed on bws_noise_only answers | 500 | 0 / 229 | 2.39 | 5.00 |
| placed on flex_always answers | 500 | 0 / 229 | 2.24 | 4.00 |

### 12.11 Segregation audit (3 seeds × 600 students)

Each row is a fictional group that differs from everyone else on that one answer (35% of students in the group; the third lowest on the answer belong to it with probability 0.7). Isolation index: 0 = as mixed as random placement, 1 = fully separated. The columns after *random* are the matcher with the "who lives well together" term (§19.4) off, at 1 and at 3.

| The group goes with | Random | Chemistry off | Chemistry x1 | Chemistry x3 |
|---|---|---|---|---|
| Things left in shared space | -0.007 | 0.218 | 0.195 | 0.175 |
| Light or laptop on late at night | 0.003 | 0.182 | 0.186 | 0.179 |
| Early alarms and getting ready | -0.004 | 0.169 | 0.191 | 0.203 |
| Music, videos or calls out loud before bedtime | -0.005 | 0.163 | 0.155 | 0.165 |
| Friends coming over | 0.001 | 0.159 | 0.162 | 0.155 |
| Using each other's things | 0.002 | 0.151 | 0.141 | 0.121 |
| Food kept or eaten in the room | 0.003 | 0.151 | 0.116 | 0.109 |
| Fan or AC setting | -0.001 | 0.111 | 0.120 | 0.111 |
| Talking in the room after someone's asleep | 0.006 | 0.101 | 0.064 | 0.091 |
| Cards: making plans | 0.004 | 0.042 | 0.022 | -0.023 |
| Cards: sharing a room | -0.005 | 0.031 | 0.046 | 0.061 |
| Cards: when something annoys you | -0.017 | 0.031 | 0.007 | 0.031 |
| One interest (say, a sport) | 0.002 | -0.028 | -0.001 | 0.021 |
| *Mean burden* |  | 1.89 | 1.90 | 1.95 |

What the college could do about the strongest topic, "Things left in shared space" (chemistry off). Friction and firm-limit crossings are judged on everyone's full original answers, so switching a topic off shows its true cost.

| Topic setting | Isolation index | Mean burden | Rooms crossing a firm limit |
|---|---|---|---|
| as it is | 0.218 | 1.89 | 0.0% |
| switched off | 0.033 | 2.21 | 8.6% |
| preference only, no firm limit | 0.220 | 1.88 | 0.3% |
| firm limits only, no preference pull | 0.077 | 2.30 | 0.0% |

### 12.12 Off-policy evaluation against known truth (400 students, K = 5 drafts)

Logged: rules v1, one near-optimal draft at random. Each estimator predicts a candidate ruleset's true disruption rate without deploying it.

| Candidate ruleset | Estimator | True disruption | Bias | RMSE |
|---|---|---|---|---|
| local change: fairness gamma 0.25 | Direct model | 14.8% | -3.2 pts | 3.5 pts |
| local change: fairness gamma 0.25 | IPS | 14.8% | -3.6 pts | 3.8 pts |
| local change: fairness gamma 0.25 | Self-normalised IPS | 14.8% | -3.3 pts | 3.5 pts |
| local change: fairness gamma 0.25 | Doubly robust | 14.8% | -3.2 pts | 3.5 pts |
| global change: robust scoring | Direct model | 13.7% | -1.3 pts | 2.3 pts |
| global change: robust scoring | IPS | 13.7% | -10.9 pts | 11.0 pts |
| global change: robust scoring | Self-normalised IPS | 13.7% | -4.9 pts | 5.6 pts |
| global change: robust scoring | Doubly robust | 13.7% | -2.2 pts | 2.9 pts |

*local change: fairness gamma 0.25*: overlap 97% of logged students, effective sample 274 of 308. *global change: robust scoring*: overlap 32% of logged students, effective sample 82 of 308.

### 12.13 Scarce pools: severities vs. robust scoring (4 seeds, simulated world)

| Pool | Disruption: rules v1 | …true severities | …robust scoring | Past true firm limit: rules v1 | …true severities | …robust scoring |
|---|---|---|---|---|---|---|
| rich pool: 600 students | 14.9% | 15.2% | 14.3% | 12.0% | 12.9% | 9.4% |
| scarce pool: 120 students | 16.9% | 17.0% | 15.3% | 12.8% | 13.7% | 8.1% |
| scarce pool: 120 students, firm limits x2 | 21.4% | 20.5% | 20.1% | 20.4% | 20.1% | 15.8% |

Plugging the *true* outcome severities into the scoring weights moves disruption by -0.9 to +0.3 points, depending on the pool. Robust scoring moves it by -1.6 to -0.6 points.

### 12.14 Who lives well together: the price of chemistry (3 seeds × 1,000 students, two per room)

| Placement | Rooms past a reported firm limit | Mean burden | Chemistry cost (lower is better) | Opposite wishes for closeness | Two strong leaders | Share an interest | Disruption (simulated) | Seconds |
|---|---|---|---|---|---|---|---|---|
| random pairs | 34.3% | 5.64 | 0.73 | 12.8% | 2.7% | 51.5% | 23.9% | 0 |
| house rules only | 0.0% | 1.33 | 0.74 | 11.0% | 3.3% | 48.7% | 11.5% | 16 |
| + chemistry x1 (product setting) | 0.0% | 1.33 | 0.67 | 9.6% | 2.9% | 56.4% | 11.3% | 16 |
| + chemistry x3 | 0.0% | 1.38 | 0.58 | 6.1% | 2.3% | 66.1% | 11.5% | 28 |
| + chemistry x6 | 0.0% | 1.49 | 0.47 | 3.5% | 1.4% | 76.3% | 11.7% | 18 |

All engine rows use robust scoring. Burden and disruption are over feasible rooms only, which flatters the random row. The simulated world has no notion of chemistry, so its disruption column can show harm but not benefit. Whether better chemistry on paper means better rooms is exactly what the trial (§10) has to test.


<!-- /BENCH -->

---

## 13. Trust, safety, fairness and law

### 13.1 Data protection (India)

- The **Digital Personal Data Protection Act, 2023** applies. Purpose-limited notice and consent, data minimisation, retention limits, breach notification, and rights to access and correct.
- **Children's data**: the Act requires verifiable parental consent for under-18s, and many first-years are 17 at intake. The **DPDP Rules, 2025** (notified 13–14 November 2025, phased over ~18 months to roughly May 2027) **exempt educational institutions** from the parental-consent requirement *when processing is limited to permitted purposes*.
  - Whether roommate matching run by a vendor on the college's behalf falls within that exemption is an open legal question.
  - **Direction:** contract as the college's processor; get a written legal opinion before the beta; build a parental-consent flow anyway as the safe default for under-18s.
- Students must be able to choose a **non-survey route** (college's default process) without penalty.

### 13.2 Data handling

- Collect only room-relevant answers.
- Raw answers are deleted or aggregated after the outcome window (e.g. end of first semester + 3 months).
- De-identified data is kept for model training only with consent.
- Data stays in India (e.g. AWS Mumbai).
- Per-college tenant isolation. *Still to build:* wardens limited to their own hostel, and a log of every read. Today every staff login sees every hostel, and the log covers changes and sign-ins (§19.5).
- Students can see and correct their profile summary before matching.

### 13.3 Fairness and proxy discrimination

- **Food is the sharpest case.** Veg and non-veg in one room is a genuine source of friction in Indian hostels, and wanting a vegetarian room is legitimate. It is also the answer that goes most plainly with religion and caste, so matching on it can sort rooms by background without anyone meaning to. The survey asks it, with four guards:
  - The question is about **what is kept or eaten in the room**, never about who someone is. Nothing asks for or stores religion or caste.
  - A firm limit ("no non-veg in my room") is never crossed. A mere preference counts at the lowest weight, so it can't outrank sleep or noise. A student who eats non-veg but could keep it out of the room can say so, and still be matched with someone vegetarian.
  - What a room agreed about food is shown to the roommates only, never to staff.
  - The audit below tests food like every other answer. A college whose index is too high can keep the limits and drop the preference.
- **Segregation audit** (`trach/fairness.py`, results in §12.11). Matching never sees identity. The audit does, on opt-in, separately stored, access-restricted data:
  - **Isolation index:** the average share of same-group roommates, rescaled so random placement = 0 and full separation = 1.
  - **Attribution:** which answer carries it. Before a real campus is measured nobody knows which habit goes with which group. So the benchmark tries every answer matching reads, with a fictional group that differs on that answer alone.

  **Measured (§12.11, 3 seeds of fictional students):**
  - **Any habit can sort a group that goes with it.** If a group really did differ this strongly on one habit, matching on that habit would sort it: with the product's settings the index runs from 0.06 (night-time talking) to 0.20 (things left out), against about 0 at random.
  - **Food sorts no more than the other habits here, at 0.12.** Ranked like any other topic, the first version of the survey scored 0.18 on its own diet-linked group. That group was built differently, so the two aren't a clean before and after. On a real campus the link between diet and background may be much stronger than in this test, so watch this row first.
  - The cards and shared interests barely sort: between −0.03 and 0.06 at every setting of the chemistry term.
  - Turning chemistry on moved habit rows both up and down by up to 0.04. With three seeds that is within the spread between cohorts, so we can't rule a small effect in or out.
  - Switching off the topic with the highest index cuts the index but puts about 9% of rooms past a real limit on it. Keeping its firm limits and dropping its preference pull cuts the index to about a third with no limit crossed, for about 22% more everyday friction.

  That trade-off is a college policy decision. Show it to them with these numbers; don't make it silently.

  **Policy:** agree a threshold before the first intake. If the index on real opt-in data passes it, change the *proxy topic*: keep only its firm limits, or drop it. Never add identity to matching. Then re-measure both the index and the friction. Random assignment has documented benefits for cross-group contact (Albuja et al., 2024), and we must not destroy them by accident.
- **Who carries the burden**: report burden distributions and placement coverage by subgroup and for students with few eligible matches. "Hard-to-match" students must not systematically land in the worst rooms.
- **Gender**: hostels are typically gender-segregated. Placement runs per hostel. Trans and non-binary students are handled through the staff accommodation path, never inferred.

### 13.4 Safety boundaries

- Matching never uses mental-health information.
- The app never promises safety or good conduct.
- Serious concerns route to humans.
- The engine never auto-finalises: a warden approves every placement.

### 13.5 Security programme

Encryption in transit and at rest; SSO/OTP; least privilege; quarterly access review; penetration test before beta; DPIA; SOC 2 Type I → ISO 27001 roadmap as procurement demands.

---

## 14. Platform engineering

*This is the target for many colleges at once. The first product is deliberately smaller: one process and one SQLite file per college (`docs/DEPLOY.md`).*

| Concern | Decision |
|---|---|
| Frontend | Student PWA (mobile-first, offline-tolerant, multilingual) + warden console (desktop). Built with the `frontend-design` skill as agreed |
| API | Typed REST/JSON; OpenAPI; idempotent job submission |
| Engine | Python service (`trach/`), stateless workers on a job queue; HiGHS + OR-Tools; pinned versions; container per ruleset version |
| Storage | Postgres with row-level tenant isolation; object storage for job artifacts (inputs hash, drafts, alternatives); append-only event log → analytics warehouse |
| SLOs | Placement job for 2,000 students ≤ 2 min p95 (measured 139–156 s: **not yet met**. About a third of it is the coverage stage, which the greedy-start shortcut skips only when greedy already fills every bed, and at 2,000 it doesn't. Next steps: a repair heuristic to complete the greedy packing, or a single weighted objective instead of two stages); survey screen ≤ 2 s p95 on 3G; 99.5% availability during intake windows (they are seasonal and spiky: scale for August) |
| Observability | Job metrics (stage timings, candidate counts, solver gap, unplaced by reason), survey funnel, override rates, alerting on solver gap > 1% or unknown-rate spikes |
| Reproducibility | `draft = f(inputs_hash, ruleset_version, seed)`. Any historical draft can be regenerated bit-for-bit for audits and disputes |
| Testing | Unit tests of every rule (one-sided conflict, firm limits, confirmed change, additive triples, Helly property, channel dedup, unknowns → review); integration tests (inventory, locks, odd rosters, manual mode, determinism); exhaustive-vs-shortlist regression; perf regression at 1k/2k |
| Integrations | CSV first; then campus ERPs and hostel-management modules via import/export adapters |

---

## 15. Commercial model

- **Buyer**: Dean of Students, Chief Warden or Registrar at private universities and large engineering, medical and management colleges with compulsory first-year hostels. **User**: wardens. **Beneficiary**: students and parents.
- **Wedge**: wardens currently allocate hundreds of rooms by spreadsheet in a few chaotic days before move-in. Day-one value is **staff time and fewer week-3 swap requests**, measurable in the first intake, before outcome data exists.
- **Pricing structure**:
  - Pilot at low or no cost in exchange for evaluation data and a case study.
  - Then a per-bed annual licence with tiers (core placement → outcomes analytics and swap exchange → multi-hostel and ERP integration).
  - Price levels to be set from measured staff-time savings and willingness-to-pay interviews, not guessed here.
- **Moat**: not the algorithm (this document gives it away). The **outcome dataset and the calibrated models** that only exist after several intakes of logged, partly randomised placements, plus warden workflow lock-in and published evidence.
- **Competition in India.** The first two already sell to the same office, and one lists roommate matching. Checked in December 2026 from their own pages, so treat these as vendor claims:

| Who | What it does with rooms | Price in public |
|---|---|---|
| [SpaceBasic](https://www.spacebasic.com/hostel-management-system/room-allocation) | Hostel suite. Places students automatically by rules the college sets, "roommate preferences" among them | [Capterra lists](https://www.capterra.com/p/10025548/SpaceBasic/) ₹20 per user per year. Get a real quote before relying on it |
| [FretBox](https://www.fretbox.in/) | Hostel suite. Students pick a room and form their own roommate group inside a time window | Free up to 2,000 students, larger plans by quote |
| The college's own form | [Ashoka University](https://www.ashoka.edu.in/faqs-parents/) assigns first-years with a "Roommate Matching" form | Free |
| No matching | [IIT Delhi](https://bsw.iitd.ac.in/faqs.php): by entry number, at random, or first come first served, depending on the hostel. [VIT, in its 2022 policy](https://vtop.vit.ac.in/vtop/downloadSpotLightViewFile/528?authorizedID=19BCE0789&x=Sun%2C29May202219%3A27%3A27GMT): students pick roommates, in order of rank | Free |

  Abroad, StarRez and RoomSync do the same jobs. **What follows from this:** room allocation is cheap or free here, so don't sell that. Sell an add-on that takes the student list from whatever the college runs and hands back a room list, plus the parts we didn't find on these pages: house rules drafted from the students' own limits, and a check-in after two weeks. They could copy the matching. Published trial results are the part that is hard to copy, and we have none yet.
- **Limits of the product today**: rooms of two or three only, no link to any hostel system beyond CSV files, and links are sent with the college's own messages.
- **Kill criterion**: if a 10-question plain survey with simple rules performs as well in the trial, ship that and charge for workflow, not "AI matching".

---

## 16. Roadmap, exit criteria and team

| Phase | Duration | Deliverables | Exit criteria |
|---|---|---|---|
| **0. Foundations** (now) | 4–6 wks | Reference engine ✔, instrument v0 (EN/HI), cognitive interviews (n≈25), warden console prototype on fictional students, DPIA draft | Items pass comprehension bar; wardens complete a mock placement unaided in < 1 hour |
| **1. Shadow pilot** | 1 intake, 1 college | Run alongside the existing process; wardens compare. **Run the week-2 pulse with roommate reports in both groups**: it measures how far self-reports sit from reality per topic, which is the input robust scoring and survey revisions need most | ≥ 90% of suggestions placeable; staff time not higher; override reasons understood; per-topic self-vs-roommate gap measured |
| **2. Randomised trial** | 1–2 intakes, 2–3 colleges | Pool-split RCT, pre-registered; agreement + week-2 re-agreement + swap exchange **in both arms** (so the trial isolates the value of matching); stage-1 calibration trained on both arms afterwards | Pre-registered effect on recurring disruption, no guardrail regression. Else simplify or stop |
| **3. Learn and scale** | ongoing | Stage-1 calibration, then stage-2 model through §9.5; ERP integrations; regional languages | Each model version beats its predecessor prospectively |

**Team for phases 0–2 (≈6):**

- PM/founder
- 2 full-stack engineers
- 1 optimisation/ML engineer (owns `trach/`, experiments)
- 1 designer (student story + warden console)
- Part-time survey methodologist
- Part-time college-success lead

---

## 17. Risk register

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| **Students idealise themselves: the top risk.** In simulation it costs more than every other error source, and the optimiser turns small misreports into real dealbreaker crossings (§12.6, §12.9) | High | High | Anchored items; public commitments; robust scoring with a learned reporting-error prior; week-2 roommate reports and re-agreement; swap exchange; test–retest and predictive-validity checks per topic |
| Everyone marks everything firm | High without budget | High | Firm-limit budget; staff path for genuine needs |
| Matching rebuilds caste/region enclaves via proxies | Medium | Severe | No identity inputs; food held to firm limits and the lowest weight; segregation audit vs. random for every answer matching reads; drop or limit a topic that sorts groups (§13.3) |
| Shortlisting strands hard-to-match students | Medium | High | Keep all options for small lists; widening; exhaustive regression tests; subgroup coverage report |
| Rules are wrong and we can't tell | High | High | Logged randomisation; override-reason analytics; prospective evaluation |
| Low follow-up response biases outcomes | High | High | Phone-first micro-surveys, reminders, equal effort per arm, attrition bounds |
| Wardens don't trust or don't use drafts | Medium | Severe | Explanations, live validation, minimal-disruption reruns, approval control stays with them |
| Single-college pilot is mistaken for proof | High | Medium | Power analysis in sales material; multi-college trial design |
| Data breach / consent failure with minors | Low | Severe | DPDP compliance, parental consent flow, India residency, minimisation, pen-test |
| Seasonal load spike at intake | High | Medium | Queue-based jobs, pre-scaled capacity; the 2,000-student job (139–156 s) misses the 2-minute target until the coverage stage is sped up (§14) |

---

## 18. Open decisions

1. **Student completion screen.** *Decided in §19:* the product shows this summary and lets students fix it, then opens the private report. The original recommendation, for the summary: show a **room-preference summary with an edit option** ("Here's what we understood: light off by 12:30 am; firm limit: no alarms before 6 am; you can switch off an hour earlier"). It doubles as a data-quality check (students catch misreadings) and sets the expectation that the answers become house rules. Then a confirmation with dates. Avoid an example pairing: it invites gaming and creates expectations we can't control.
2. **Mutual friend requests**: allow, cap, or disallow? A per-college policy; we default to *allowed if both request and the room is feasible*.
3. **Fairness default γ**: start at 0.125; revisit after the first outcomes.
4. **Exploration ε**: 2% in the trial. Disclose in the college agreement that placements are chosen among equally good options at random.
5. **Which partner colleges** for the 2–3-college trial: drives languages and integrations.


---

## 19. The product: deck, report and chemistry

### 19.1 What the product adds

`trach/product/` turns the engine into one college's intake: student list, private links, survey, matching, approval, publishing and a two-week check-in. It uses the engine's scoring, limits and warden checks as they are, with robust scoring on. It adds these for students, and one for matching:

- a **deck** of 26 this-or-that cards and 3 Saturday picks after the room survey (§19.2);
- a **private report** at the end (§19.3);
- a **PIN**, so that holding a link isn't enough to read the answers (§19.5);
- a **room page** with the house rules, a short list for the first night, and a check-in after two weeks;
- a **chemistry** term for who lives well together (§19.4).

The room survey's length is estimated from seconds per screen (§12.10), and the deck adds a few minutes. No real student has been timed.

**After the match.** The first-night list has eight things to settle face to face, such as whose bed is okay to sit on and who sweeps on which day. It is the same for every room, so it tells nobody anything about anyone. The check-in asks how each house rule is going and two neutral questions: do you listen to each other when something comes up, and have smells in the room been a problem. Smell isn't in the survey, because nobody can answer it fairly about themselves.

**Food.** The survey asks what a student would keep or eat in the room, from nothing to non-veg or eggs, and what a roommate may (§13.3). The college can also write one food rule for every room, shown before the survey and on the room page. What a room agrees about food is shown to the roommates and left out of every staff screen.

### 19.2 The deck

**The problem.** People answer the way they think a judge would like. A card fails if one side sounds nicer, more mature or more "correct".

**The rules for a card** (`trach/persona/content.py`):

- Both sides are ends of the *same* trait, and both are someone you'd be glad to know. Two ends of one trait keep scores comparable between students. Choosing between two different traits would only rank traits within one student.
- Concrete moments in a hostel, in easy English. Reasons, if any, go on both sides or neither.
- Every trait has as many "+" ends on the left as on the right, within one, so always tapping the same side scores close to zero.
- Nothing about health, mood, religion, caste, region, language, money or gender.

| Trait | Ends | Cards | Used for matching |
|---|---|---|---|
| Making plans | goes with the flow / takes the lead | 5 | yes |
| Sharing a room | own space / open door | 5 | yes |
| When something annoys you | lets it settle / says it early | 4 | yes, and to word the agreement |
| Recharging | in the quiet / around people | 4 | rooms for three only: the risk of two against one |
| Getting things done | as it comes / by plan | 4 | report only |
| Looking out for people | shows it / says it | 4 | report only |

The Saturday picks offer one activity for each of Holland's six interest types. They feed career directions in the report and nothing else.

**Careless answers.** A deck answered almost entirely in one spot, or faster than anyone could read it, counts for a quarter in matching. An unfinished one counts in proportion. Neither is shown to anyone.

**Version 1.1** reworded 22 of the 26 cards after a desk review. The common faults were one side carrying the good reason, a caring or tidy side that sounded like the right answer, idioms, and settings that brought in something else: exams, a late night out (hostel curfews differ, often by gender), new food (diet), or a roommate's mood. A desk review finds obvious faults. It doesn't show that the sides are equally attractive (§19.6).

**Version 2.0** replaced the trait "finding things out" with "looking out for people": whether someone says sorry and thank you, or shows it. It says more about living together. It also evened out two cards and dropped one Saturday.

### 19.3 The report

After submitting, the student sees which of eight room objects their answers lean towards, six traits, strengths and their flip sides, small things to try, what a roommate would notice, and career directions.

**What it may say:** what the answers lean towards. Each strength has a flip side, and no type is written as better. **What it may not say:** a talent, a diagnosis, a fact about other people, or a prediction about a career. The student is told it describes today's answers and is not a psychological test.

**What it is for.** Enjoyment and finishing the survey. In a randomised trial inside a study of older adults in Berlin, personal feedback on Big Five answers raised satisfaction with the survey, while response behaviour differed only modestly ([Kühne & Kroh, 2018](https://www.diw.de/de/diw_01.c.774248.de/s_9651.html)). So the report is **not** proven to make answers honest, and we don't claim it. For honesty we rely mainly on cards without a good side, the promise that no one at the college reads the answers, and saying plainly that a flattering answer gets you the wrong roommate. Those are design choices too, still to be tested.

**Known limit.** The eight objects come from the sign of three scores, so two students with nearly the same answers can get different objects, and a middling score still gets an end. That is acceptable for a private keepsake. It is one reason the matcher never uses the object, only the scores.

### 19.4 Chemistry: who lives well together

House rules answer "can these two share a room without wearing each other down?". Chemistry chooses among the rooms that pass (`trach/chemistry.py`):

| Part | Preferred | Weight | Evidence, honestly |
|---|---|---|---|
| Making plans | one leads, one follows | 1.0 | Some, small and correlational |
| Closeness | both want the same amount | 1.25 | Some, indirect |
| Speaking up | not both silent | 0.5 | Our judgement |
| Interests | something in common, more if it's rare | 0.75 | Weak: helps a first conversation |

**The research.**

- [Ansell, Kurtz & Markey (2008)](https://pure.psu.edu/en/publications/gender-differences-in-interpersonal-complementarity-within-roomma/) studied 60 same-sex roommate pairs, 30 of women and 30 of men. For both, pairs closer to complementary on dominance were more cohesive. Women reported more complementarity than men.
- [Markey & Kurtz (2006)](https://pubmed.ncbi.nlm.nih.gov/16738024) followed 102 roommate pairs. Their behaviour styles were not complementary at week 2 but strongly were by week 15 (we have read the abstract, not the full paper). This cuts both ways. It may mean complementary styles suit pairs that have settled, but also that many **grow into it without being matched**.
- In a [survey of 503 residents of one US university](https://prsg.wiscweb.wisc.edu/wp-content/uploads/sites/1209/2019/09/Roommate-hassles.pdf) (Niu & Brown, a 2016 newsletter), the most common sources of conflict were personal space, sleep schedules, noise and cleanliness. Students also wanted different things: some a close companion, others someone who stays out of the way. That supports putting friction first and matching on the wish for closeness.

**What this doesn't show.** This is thin support. None of these studies assigned roommates by personality and measured what happened. The samples are small and from the US, and they measured behaviour or ratings by roommates, not our cards. "Closeness" here is a wish about the room, which is related to warmth but isn't the same thing. The weights are our judgement until there are outcomes.

**Limits on its power.** Each part is between 0 and 1, so chemistry is worth at most 3.5 compromise units per room, times a multiplier. Firm limits are constraints, not costs, so no amount of chemistry can buy a crossed one. The product's multiplier is `PRODUCT_WEIGHT` in `trach/chemistry.py`. Until a trial shows that chemistry helps, it is a tie-breaker and shouldn't be sold as more.

**What it costs on fictional students (§12.14).** The table there compares house rules alone with chemistry at each multiplier. No room crosses a reported limit at any of them. More chemistry means fewer pairs with opposite wishes for closeness, more shared interests and slightly more give and take. This shows the optimiser does what it's told. The simulated world knows nothing about chemistry, so it says nothing about whether real rooms get better.

### 19.5 Product and privacy rules

All of these are enforced on the server, in `trach/product/pages.py` and `service.py`. The browser is never trusted to hide something.

| Who | Sees | Never sees |
|---|---|---|
| The student | their answers (until sent, and as a report after), report, own promises, the college's food rule | anyone else's |
| The roommate | first name, interests both picked, house rules, topics to talk about | answers, traits, report, who caused a rule |
| Staff | who has finished, rooms, house rules, topics, a room-level comfort word, how many of the nine topics need no compromise, what came up in a room's check-in, help messages and requests to move | answers, traits, report, burden per student, whose limit blocks a change, who said what in a check-in, anything about a pair's personalities |

- **Nothing about personality reaches staff.** An earlier version told them why a pair suited each other ("one likes to lead, the other is easy about it") and flagged a risk of two against one. In a named pair both say something about a person, so both are gone. A test changes every student's deck and checks that no line staff read about a room moves with it.
- **The PIN.** Staff hold the links, so the student locks their answers with a PIN. Wrong tries soon cost a growing wait, up to a day, because four digits alone are easy to guess by machine. Replacing a link never opens old answers: an unfinished survey starts again, and a finished one stays in use with its report shut.
- **Consent first.** A student can say no and still gets a room. Under 18, answers aren't used until the office records a guardian's permission.
- **Small rooms leak a little.** Check-in notes for staff name the room, not the person, but in a room where one of two has checked in they can guess. In a room for two, a house rule you didn't need was probably needed by the other person. Staff can also learn something by trying swaps. A blocked swap says only that no house rules work for that room, never which topic or person, but we can't remove this entirely.
- **A dishonest staff member can still work answers out.** Someone with a staff login can add an invented student, answer the survey as them, and match again and again to see which rooms are possible. An independent review recovered one student's firm limits this way. The steps they need (adding, reopening, matching, editing) are in the activity log under their name, and the console can't change the log. Every staff member needs their own login, and someone outside the hostel office should read the log.
- **Someone runs the server.** The answers are readable in the database file. The promise covers the product's screens and downloads; `docs/DEPLOY.md` covers the machine.
- **Erasing.** One action at the end of the year removes answers, reports, check-ins and help messages. Backups must be deleted by hand.
- **Law.** India's DPDP Rules, 2025 need a lawyer's reading before launch (§13.1). Guardian permission is built in; whether a recorded tick is *verifiable* consent is a legal question. The exemption for schools and colleges is about tracking and behavioural monitoring for educational activities or children's safety. A roommate profile, or a report with career directions, for a 17-year-old may fit neither. Ask about the report as well as the matching.
- **Names.** `web/roomverse` uses Spider-Verse style names and looks. Don't sell it as it is. The product uses only its survey logic.

### 19.6 What must be tested with real students first

Everything about the deck is a design intent until these are done. The bars are starting proposals; fix them before looking at the data.

| Question | Test | Bar |
|---|---|---|
| Does one side look better? | 60 or more students rate each side alone: "how good would it look to pick this?" Add "answer to impress the warden" against "answer for yourself" | Small gap between sides (under 0.3 SD), and little shift under "impress". Rewrite any card that fails |
| Do both sides read as intended? | 20 to 30 interviews, including students from small towns and from schools that don't teach in English: "say this in your own words" | No card misread by more than 1 in 5 |
| Do cards of a trait belong together? | Item analysis with 300 or more students, for women's and men's hostels separately | Each card moves with its trait. Four or five short cards give modest reliability, so report it honestly |
| Are scores stable? | Same deck again after two weeks | Test–retest of 0.7 or more for the three matching traits; otherwise lower their weight |
| Do others see the same thing? | At week 6, the roommate rates the same three traits | Clearly positive agreement; if not, drop the trait from matching |
| Does the report change answers? | Random half are told about it at the start, half only at the end | Compare finishing, enjoyment and agreement with roommates. Also ask if they had heard about a type and wanted it |
| Is the report fair? | Ask students which lines felt wrong, judging or true of everyone. Give some a report meant for someone else | Their own report should be recognised more often. Cut lines that fit everyone |
| Does chemistry sort people by background? | Re-run the segregation audit (§13.3) with chemistry on. Interests can stand in for background, and §12.11 was measured without chemistry | No rise beyond the threshold agreed with the college |
| Does chemistry help? | In the trial (§10), chemistry on against off | Fewer recurring disruptions or better-rated rooms. If not, set it to 0 and keep the house rules |

Until the first four are done, the honest description is: *a promising questionnaire that hasn't been validated*.

---

### References

Previous draft's sources remain relevant: Niu & Brown (2023); Li et al. (2022); Wetzel et al. (1979); Kurtz & Sherker (2003); Furr & Wood (2013); Markey & Kurtz (2006); Canevello & Crocker (2010); Bahns et al. (2013); Foulkes et al.; Eisenberg et al. (2013); Roby et al. (1977); Roje et al.; Albuja et al. (2024); Soto & John (2017, BFI-2). Added here:

- Irving, R. W. (1985). An efficient algorithm for the "stable roommates" problem. *J. Algorithms*.
- Alcalde, J. (1995). Exchange-proofness or divorce-proofness? Stability in one-sided matching markets. *Economic Design*.
- Cechlárová, K. & Manlove, D. (2005). The exchange-stable marriage problem. *Discrete Applied Mathematics*.
- Louviere, J., Flynn, T. & Marley, A. (2015). *Best–Worst Scaling*. Cambridge University Press.
- King, G., Murray, C., Salomon, J. & Tandon, A. (2004). Enhancing the validity and cross-cultural comparability of measurement in survey research. *APSR*.
- Lakkaraju, H. et al. (2017). The selective labels problem. *KDD*.
- Dudík, M., Langford, J. & Li, L. (2011). Doubly robust policy evaluation and learning. *ICML*.
- Baum, A., Shapiro, A., Murray, D. & Wideman, M. (1979). Interpersonal mediation of perceived crowding and control in residential dyads and triads. *Journal of Applied Social Psychology*.
- Albuja, A., Gaither, S., Sanchez, D. & Nixon, J. (2024). Testing intergroup contact theory through a natural experiment of randomized college roommate assignments in the United States. *JPSP* 127(2), 277–290.
- Huangfu, Q. & Hall, J. (2018). Parallelizing the dual revised simplex method. *Math. Prog. Computation* (HiGHS).
- Digital Personal Data Protection Act, 2023 (India) and the DPDP Rules, 2025.
- Ansell, E. B., Kurtz, J. E. & Markey, P. M. (2008). Gender differences in interpersonal complementarity within roommate dyads. *Personality and Social Psychology Bulletin* 34(4), 502–512.
- Markey, P. M. & Kurtz, J. E. (2006). Increasing acquaintanceship and complementarity of behavioral styles and personality traits among college roommates. *Personality and Social Psychology Bulletin* 32(7), 907–916.
- Niu, A. & Brown, B. B. (2016). *Highlights* (newsletter on roommate hassles). Peer Relations Study Group, University of Wisconsin–Madison.
- Kühne, S. & Kroh, M. (2018). Personalized feedback in web surveys: does it affect respondents' motivation and data quality? *Social Science Computer Review* 36(6), 744–755.
