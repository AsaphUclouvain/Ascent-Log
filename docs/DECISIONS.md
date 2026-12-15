# Decisions

This file is updated with every new decision. Each entry says what was decided, why, and which alternatives were rejected. The newest decisions are at the top of their section.

---

## Mastery

### 1. Mastery weight formula and step values

**What.** Each problem has a mastery weight from 0 to 100. Every logged attempt does:

    new = old + r * (1 - old / 100)

r depends on the help needed: unaided (T0) 60, pattern only (T1) 45, one hint (T2) 30, approach video (T3) 15, full solution (T4) 10. An unsolved attempt adds nothing. Code: `backend/app/services/mastery.py`.

Reference traces, all covered by tests:
- unaided, unaided: 60, 84 (mastered)
- full, full, unaided, unaided: 10, 19, 67.6, 87.04 (mastered)
- full, full, unaided, full: 10, 19, 67.6, 70.84 (not mastered)

**Why.** The `(1 - old/100)` factor is the room left, so each step shrinks as the weight climbs and the weight approaches 100 without passing it. The whole history counts in order, so a setback after an earlier success costs less than needing the full solution on a first try. Two unaided solves in a row should be enough to master a problem; two full solutions should leave it far from mastery (19).

**Rejected.**
- **Unaided = 45** (what an earlier simulation of 288 combinations suggested): two unaided solves only reached about 70, which felt far too slow.
- **A separate percentage drop on a relapse:** the user's own trace (67.6, then a full solution, gives about 70.8) uses the same additive formula, so a relapse keeps progress and only adds its small step.
- **Pure arithmetic sequence (fixed +r each time):** this is where the idea started, but it overshoots 100 and treats the fifth solve like the first. The room-left factor keeps the steps-per-tier idea and bounds it.

### 2. Small gap bonus, only on good outcomes

**What.** A good solve (T0 to T2) done after its redo was due gets r multiplied by `1 + 0.03 * days_late`, at most 1.2. Weak outcomes (video, full solution, unsolved) never get it.

**Why.** Recalling a solution after a longer gap is stronger evidence of learning. Capping it at 1.2 means one late unaided solve after a full solution (10 to 74.8) can't master a problem on its own.

**Rejected.**
- **Days as n (the number of days directly in the formula):** waiting would then move the weight by itself, and a long gap would dominate the outcome. Time should count only modestly, never more than the quality of the solve or the history.
- **A bonus for any outcome:** waiting itself would be rewarded.

### 3. Mastery rule: weight >= 80 and a qualifying latest attempt

**What.** A problem is mastered when its weight is at least 80 **and** the latest attempt was unaided, pattern only or one hint. Mastery closes all pending redos.

**Why.** The threshold measures accumulated learning; the latest-attempt condition makes sure the last thing you did was solve it yourself.

**Rejected.**
- **100 as the threshold:** the formula approaches 100 but can never reach it.
- **Weight alone:** many full solutions could slowly push a problem over the line without you ever solving it yourself. Full solution and video never master a problem; it stays queued until a qualifying attempt.

### 4. Confidence is not part of the weight

**What.** The 1-to-5 confidence rating doesn't change the weight. It only feeds the Calibration insights.

**Why.** Feeling confident is not the same as being able to solve the problem. Confidence is useful for self-awareness (are you over- or under-confident?), not as a skill measure.

**Rejected.** Scaling r or the redo interval by confidence.

### 5. The back end decides; the front end mirrors the formula

**What.** The back end computes the weight and the mastery decision and stores the record. `frontend/src/lib/mastery.ts` repeats the same formula only to predict whether the next log would master the problem. When it would, the log button reads **Final submission**; otherwise it stays **Log ascent**.

**Why.** One source of truth for the record, while the user still sees, before pressing, that this attempt would finish the problem.

**Rejected.**
- **Computing mastery only in the browser:** anyone could change it, and two devices could disagree.
- **Asking the server for a preview on every tier change:** an extra request for something that is simple arithmetic. If the two copies ever disagree, the server's answer is what gets saved, and the popup only shows when the server says the problem was just mastered.

### 6. Celebration popup with a humble note

**What.** After an attempt that masters a problem, a popup (not a new page) appears over the done screen, in the flat grey and orange design. It says mastery is a progress metric, not a guarantee, and that more practice always helps. Escape, the close button, a click outside or "Nice, continue" closes it.

**Why.** A small moment of reward without leaving the flow, and without claiming more than the number can prove.

**Rejected.**
- **A separate celebration page:** it breaks the flow and needs its own navigation.
- **Green success colours:** the design uses one orange accent.

### 7. Redo lock and toast

**What.** While a problem has a pending redo that is not yet due, you can still open and practise it from the problem list, but it can't be logged. The session page shows a small toast ("Already in your redo queue", with the date it comes back) and the log button reads **Locked until** that date. The back end also refuses the log with HTTP 409 and the code `redo_locked`.

**Why.** Logging early would reset the spacing the redo is built on and could inflate the weight. Practising freely is still useful, so it isn't blocked.

**Rejected.**
- **Blocking the problem completely:** it stops harmless practice.
- **A front-end check only:** another client or a stale page could still log a duplicate.

---

## Redo scheduling

### 8. Redo rules (commit 67b4296), kept alongside the weight

**What.** These rules still apply; the weight model doesn't replace any of them, it only adds that mastery closes every pending redo.
- Baseline: T0 to T1 in 14 days (so the first redo after an unaided solve is 14 days out), T2 in 7 days, T3 to T4 a pair at 3 and 10 days.
- Logging the short redo of a T3 to T4 pair closes only that one; the 10-day follow-up stays if it is still in the future.
- Clean solves (T0 to T1) in a row space the next redo further out: 1x, 2x, 3x, at most 4x, never more than 60 days.
- Snoozes are capped by tier (7, 5 or 3 days) and at 3 per problem; logging an attempt starts the count over.

**Why.** The follow-up after a weak attempt shouldn't disappear just because the quick check went well, and snoozing shouldn't let a problem drift forever.

**Rejected.**
- **A 40-day first redo after an unaided solve:** too long; 14 days was chosen.
- **Wiping the 10-day follow-up on the next log:** the old behaviour, which lost the longer check.
- **Unlimited snoozes.**

---

## Session page

### 9. Link parameters override a saved draft; logging clears it

**What.** When the session page opens with parameters in the link (for example `?problem=12`), they win over a draft saved in local storage. Logging an attempt clears the saved draft; "Log another" then also clears the problem from the link.

**Why.** A link is a fresh, explicit choice; an old draft for another problem shouldn't override it. After logging, nothing from the finished attempt should come back.

**Rejected.** Letting the saved draft win, or keeping it after the log.

---

## Front end

### 10. Shared Markdown with marked and DOMPurify, plus code highlighting

**What.** All Markdown goes through one `Markdown` component built on `marked`, cleaned by `isomorphic-dompurify`. Code uses shared `CodeBlock` and `InlineCode` components with `highlight.js`. The session code tab is `solution.py`, or `query.sql` in SQL practice.

**Why.** One place to change how Markdown and code look everywhere, safe against scripts and unsafe links, and colours for the languages used most.

**Rejected.**
- **The old hand-written Markdown parser** (only bold, italic and images, and fragile).
- **A heavy editor library:** more weight than needed, and a crowded toolbar.

### 11. One shared Spinner

**What.** Every loading state uses `frontend/src/components/ui/Spinner.tsx` instead of text ending in three dots.

**Why.** One consistent look, changed in one file.

**Rejected.** Loading text with dots, and a spinner copied into each page.

---

## Accounts and deployment

### 12. Basic email and password accounts, no Google for now

**What.** Each user has their own account and progress, with email and password sign-in.

**Why.** Enough for individual accounts now, with nothing to configure at Google.

**Rejected for now.** Google sign-in; it can be added later.

### 13. Neon plus two Render services, with the web proxying /api

**What.** The database is on Neon. Render runs two services: the API (`ascent-log-api`) and the web front end (`ascent-log-web`). The web service forwards `/api` requests to the API (`rewrites` in `frontend/next.config`), so the browser only talks to the web hostname.

**Why.** The session cookie is first-party on the web hostname, so browsers don't block it as a third-party cookie, and the API needs no cross-origin setup. Both fit in the free tiers.

**Rejected.**
- **The browser calling the API hostname directly:** a cross-site cookie that browsers increasingly block, plus CORS setup.
- **Render's Redis slot:** already used by Z Plan, and this app doesn't need one.

---

## Workflow

### 25. Merge straight into `main` (replaces 14)

**What.** For Ascent Log, finished work is merged into `main` and `main` is pushed. It no longer waits on `ghost` for review. `ghost` is kept in step with `main`.

**Why.** The user's new rule: changes should land on `main` when they are done.

**Rejected.** Leaving changes only on `ghost` until the user merges them (decision 14 below, kept for the record).

### 14. One `ghost` branch, `main` untouched (replaced by 25)

**What.** All work goes onto one long-lived branch, `ghost`. `main` is never changed by the assistant. The user reviews and merges `ghost` into `main` personally, then a new `ghost` is made from `main`. Extra branches are deleted.

**Why.** Every change is in one place to review, and `main` only changes when the user decides.

**Rejected.** A branch per feature, which scattered changes and made them hard to track.

---

## Labels, Filters, and Platforms (Planned)

### 15. Replace "Daily" and "SQL Practice" with uniform filters and platform tags

**What.** Across the app (Problems, Session, Insights), replace the "Daily" tab with **All**, remove the standalone **SQL** tab/label, and replace "SQL Practice" / "LeetCode Practice" with:
- **List/filter tags** (multi-label per problem): `All`, `NeetCode 150`, and `Manual` (for hand-entered problems).
- **Platform** (single source per problem): `LeetCode` and `DataLemur` for now, extensible to more platforms later. DataLemur problems are added by pasting page HTML, which the parser converts into the same uniform problem layout.

**Why.** "Daily" suggested daily LeetCode problems instead of "everything outside NeetCode 150," and "SQL" was redundant once SQL problems lived under All and Manual. Separating list membership from platform makes filtering consistent everywhere.

**Rejected.** Keeping separate "Daily Practice" and "SQL Practice" buckets.

### 16. Manual entries are private to the creator; platform problems are shared

**What.** Manually entered problems are tied to the user account that created them, so only that user sees them under `Manual`. Platform-sourced problems (like LeetCode and DataLemur) are shared across all users.

**Why.** Users' custom manual entries are personal practice items, whereas curated/platform problems are common ground.

---

## Mastery Map

The newest decisions come first. 17 still holds; 18 is kept for its reasoning but replaced by 19 to 21. 22 is replaced by 27 for what the hover shows.

### 29. Bigger zoom buttons and a Reset button

**What.** The zoom controls are 40 px square buttons (−, Reset, +) with icons, in the top-left corner of the map. Reset puts the map back to its starting size and scrolls it back to the top-left. It is greyed out when the map is already at that size.

**Why.** The old 28 px buttons were hard to see and to tap, and the only way back was to tap the small percentage in the middle, which did not look like a button.

**Rejected.** Showing the zoom percentage as the reset control (unclear), and pinch-to-zoom only (no way back to the start on a computer).

### 28. More room between the labels and the outer ring

**What.** Pattern names and their percentage sit 34 map units outside the outer ring, and the map has more padding around it. Top labels grow upward, bottom labels grow downward, and side labels stay centred, so even a two-line name with "100%" under it does not reach the ring.

**Why.** The labels were placed on the outer ring itself, so names and three-digit percentages touched or crossed it.

**Rejected.** Making the font smaller (harder to read), and cutting long names short with "…" (the user loses the name).

### 27. Hover shows only the average weight, right at the pointer (replaces 22's panel)

**What.** Hovering anywhere on the map picks the nearest pattern: each pattern owns the slice of the circle around its axis. A small dark tip next to the pointer shows that pattern's average weight as a percentage (the mean of peak weights, untried problems as 0) and nothing else. With a list row hovered or a dot focused by keyboard, the tip sits on the pattern's dot. The panel under the map is gone.

**Why.** The user only wants the one number that says how well they master the pattern, and wants to see it where they are looking, not at the bottom of the page.

**Rejected.** The panel under the map with ring progress, counts and an explanation (decision 22): too much text. A popup over the labels was also rejected earlier because it covered pattern names; the small tip next to the pointer covers far less and moves with it.

### 26. No ring text anywhere; the list is a name and a bar

*The bar's number changed in decision 72: it now adds the partial credit of problems not mastered yet.*

**What.**
- The rings are still drawn but have no labels. Ring names ("Ring 2 → 3", "toward ring 1"), ranges ("0 to 1"), counts ("0/9", "X of Y mastered") and the text explaining how the rings work are removed from the map, the legend and the pattern list. The small dots marking each pattern's rings on its axis are removed too.
- The legend only explains the colours: grey not started, orange in progress, green mastered.
- Each row of the pattern list shows only the pattern name and a progress bar. The bar is the share of the pattern's (capped) problems mastered, never below the last passed ring, so it never moves backward.
- On the map, each pattern's label shows its name and that same progress percentage. Only a pattern on the outer ring shows 100%.

**Why.** The rings are how the app computes the shape; the user does not need their mechanics to read it. The extra text made the page cluttered.

**Rejected.** Keeping a percentage column in the list next to the bar (the user asked for name and bar only), and keeping ring ticks inside the bars (ring information again).

### 24. The toolbox stays out of the mastery map and the weights

**What.** Toolbox entries have no weight, never count on the mastery map and never create redos.

**Why.** The toolbox is a separate practice space for things users want to master on their own. Mixing it into the weights would blur what the map measures.

**Rejected.** Including the toolbox in the map and the weight logic. We considered it first, then chose to keep it separate.

### 23. Every mastery number lives in one config file

**What.** `backend/app/core/mastery_config.py` holds the weight steps, the mastery threshold of 80, the late-solve bonus, the redo intervals, the clean-streak caps, the snooze caps and limit, the map's problem cap of 100 and the ring percentages. The code imports them; nothing else hard-codes them. `frontend/src/lib/mastery.ts` keeps a copy of the weight rules only to change the button label, as in decision 5.

**Why.** The numbers will be tuned from real usage, and one file makes that a one-line change.

**Rejected.** Constants spread across the routers and services.

### 22. Hover shows the raw mastery: the average of peak weights

**What.** Hovering or tabbing to a pattern shows its ring progress, how many problems are mastered, and the **raw mastery**: the mean of the problems' peak weights (decision 17), with untried problems as 0. It uses the peak weights and nothing else. It is shown under the map with a one-line explanation, and it never moves the curve.

**Why.** The average is useful data but a poor position: weights usually stop between 80 and 100 once mastered, so an average of them almost never reaches 100%.

**Rejected.** Using the average to place the curve (decision 18), and using current weights instead of peak weights.

### 21. Position: mastered problems count as 1, rings fill in even steps, passed rings stay passed

*Partly replaced by decision 72: inside a ring, problems not mastered yet now count their peak weight too.*

**What.**
- A problem counts as **1** once it has been mastered (weight >= 80 with an unaided, pattern-only or one-hint latest attempt), else 0. Like the peak weight, this is a personal best: a later relapse does not take it away.
- Inside the ring you are working on, the curve moves in even steps. With 100 problems, ring 1 needs 5: one mastered problem fills 20% of it. Ring 2 needs 10: problem 7 is 2 of 5 of the way from ring 1 to ring 2.
- When a ring is full, you step into the next one, and the rings behind you stay as the baseline.
- The last ring passed is stored per user, list and pattern. If a pattern gains problems later and a passed ring's target grows, the ring stays passed and the next ring fills from there. The curve never falls behind a ring it has passed.

**Why.** Counting mastered problems makes every step visible and lets a pattern actually reach 100%. Keeping passed rings means adding problems to the app never takes a user's progress away.

**Rejected.** Placing the curve by the average weight (decision 18). Recomputing rings from scratch each time, which could drop the curve when problems are added.

### 20. Each pattern counts at most 100 problems

**What.** A pattern's count is `min(its problems, 100)`. The 100 is `MAP_PROBLEM_CAP` in the config file. A pattern with 300 problems reaches the outer ring at 100 mastered.

**Why.** Without a cap, very large patterns would need hundreds of problems to fill, and their rings would be far apart from the others.

**Rejected.** No cap, and a cap per pattern.

### 19. Six fixed rings at 5, 10, 20, 40, 80 and 100% (replaces part of 18)

**What.** The map always draws six rings. For each pattern, ring i needs `floor(count × percent / 100)` mastered problems, with the percentages 5, 10, 20, 40, 80 and 100. A ring that rounds down to no more problems than the ring before it is skipped for that pattern. So a 1-problem pattern has only the outer ring and jumps straight to it; a 2-problem pattern has rings 5 and 6; a 10-problem pattern has rings 2 to 6 at 1, 2, 4, 8 and 10. Every pattern's last ring is the outer one, so every pattern can reach the edge. Rings are solid, patterns at the outer ring are green, and the map has zoom controls in its top-left corner (kept from 18).

**Why.** Fixed percentages treat a 5-problem pattern and a 100-problem pattern the same way, and the drawing never has to add rings. Early rings are close together, so the first solves show quickly.

**Rejected.**
- **Adding rings as a pattern nears the outer one (decision 18):** harder to read, and patterns of different sizes ended up on different scales. We first chose it, then switched to fixed rings.
- **Fixed problem targets 5, 10, 20, 40, 80 for every pattern:** small patterns could never fill the later rings.
- **Rounding up:** a 1-problem pattern would have to "pass" five rings with the same problem.

### 17. Peak weight per problem feeds the pattern mastery map

**What.** Each problem tracks a personal-best **peak weight** (0–100) alongside its current redo weight. Resets or bad attempts can lower the current redo weight, but the peak weight only ever goes up when the user beats their record. The mastery map reads from peak weights.

**Why.** Resetting a problem to practice it again should not erase the user's demonstrated progress on the mastery map.

**Rejected.** Driving the map directly from current redo weight (which drops on reset) or using a separate quality/recency scale that disagrees with problem weights.

### 18. Per-pattern milestone rings with ceilings and zoom controls (replaced by 19 to 22)

**What.**
- Each concentric ring represents a non-linear milestone target, doubling each step: **5, 10, 20, 40, 80** (and continuing as needed up to the pattern's ceiling). A pattern's score on its current ring is `mean(peak weights) / current ring target`, with untried slots counting as 0.
- All rings are drawn as solid lines (not dotted). Patterns that have reached their ceiling are marked in green.
- Each pattern has a **ceiling** equal to its total problem count.
- The map starts with a bounded set of rings (e.g., 7). When a pattern nears its outer ring and has not reached its ceiling, new outer rings are added for it; patterns already at their ceiling stay pinned in place while new rings pass behind them.
- The mastery map box is larger on desktop and includes `+` / `-` zoom controls in the top-left corner.

**Why.** Averaging over all problems in a huge pattern (e.g., 40–300 problems) makes early progress look invisible, while a fixed core set locks out users who solve other problems. Milestone rings scale fairly like game levels without penalizing already-mastered patterns, and zoom keeps labels readable.

**Rejected.**
- **Global average over all problems in a pattern:** unfair to large patterns.
- **Fixed core set of 5–6 problems per pattern:** punishes users who practice different problems.
- **Sliding ring window:** hides earlier milestones instead of letting rings grow for uncapped patterns.
- **Linear ring spacing (5, 10, 15, 20, ...):** keeps early and later rings at the same spacing instead of keeping early milestones close and spreading later ones out.
- **Dotted lines for new rings:** solid rings are cleaner; ceiling-reached patterns are distinguished in green.

## Sources and groups

### 31. Sources and groups replace problem lists (carries out 15 and 16; renumbered from 26 when rebased onto the search work)

**What:** "Problem lists" are gone. Two separate ideas replace them:
- **Source**: the site a problem comes from (`problems.source`: LeetCode, DataLemur; HackerRank etc. later). One per problem. The user picks it **only** on the Add Problem page (`/problems/add`). Sources are never session tabs or filters. Rules: `backend/app/core/sources.py`, `frontend/src/lib/sources/`.
- **Group**: a study set (`groups` + `group_memberships`): NeetCode 150 (its 150 problems unchanged), Blind 75 (from NeetCode's own data file, `app/data/blind_75.json`), All SQL (LeetCode problems tagged Database + DataLemur SQL questions), Manual entries. A problem can be in several groups. Session tabs and every filter show **All + the groups**. Rules: `backend/app/core/groups.py`.
- **Manual entries** is a group, not a source, and is per user: each user sees only the problems they added on Add Problem. The problems themselves stay shared with everyone.
- "Daily", "Daily practice", "LeetCode practice" and "SQL practice" are removed everywhere. Old links (`daily`, `leetcode-practice`, `sql-practice`) still map to All / All SQL.
- DataLemur is parsed from the page HTML (`__NEXT_DATA__` JSON) in `frontend/src/lib/sources/datalemur.ts`; the API's `/problems/source-page` fetches only fixed DataLemur URLs. Pasting the whole page source also works.
- Migration `20261211_problem_sources`: fills sources from URLs, copies NeetCode 150, fills Blind 75 / All SQL / Manual entries, drops `problem_lists`, renames attempt modes and `pattern_map_progress.list_slug` → `filter_slug`. Nothing deleted.
**Why:** where a problem comes from and what you study it as are different questions; mixing them gave redundant labels.
**Rejected:** sources as filters/tabs (redundant with groups); a "Manual" source (it is a way of tracking, not a site); user-made groups (later, the design allows it); "NeetCode 75" (NeetCode publishes Blind 75, NeetCode 150 and 250, no 75 list, so Blind 75 is used).

## Search

### 30. Ranked search with Levenshtein typo tolerance (replaces prefix-only search)

**What.** The problem search (Problems page and the session picker, both through `GET /problems/?search=`) scores every problem title in Python (`backend/app/services/search.py`) and returns them best first. Each title gets a tier, and a lower tier ranks first:

1. **Exact:** the title (or its slug) equals the query. "two sum" → Two Sum.
2. **Prefix:** the title starts with the query. "two s".
3. **Word starts, any order:** every query word starts some title word. "sum two", "lin cyc".
4. **Inside a word:** every query word appears somewhere in the title, or the query appears with its spaces removed. "ycle", "twosum".
5. **Typo:** every query word is within a small Levenshtein distance of a title word, or of the start of one (for half-typed words). Words of 1 to 3 letters must be exact, 4 to 7 letters may be 1 edit off, 8 or more may be 2 off. A swap of two neighbouring letters counts as one edit ("lsit" → list), the optimal-string-alignment form of Levenshtein. "palindorme", "lnked lsit", "netwrok delay".

Inside a tier: fewer typos first, then an earlier match, then a shorter title, then alphabetical. Case and punctuation are ignored. Difficulty and group filters apply first; paging (`skip`, `limit`) runs over the ranked list. An empty search still lists A to Z.

**Why.** Prefix-only search missed the obvious cases: "sum" did not find Combination Sum, "cycle" did not find Linked List Cycle, and one typo found nothing. Tiers keep the best match on top, so typo tolerance never pushes a correct title down. Plain Levenshtein counts a swap as two edits, which is the most common typo, so a swap costs one here. The short-word rule stops "sub" from matching "sum". On the full LeetCode dataset (3,549 titles) a search takes about 20 to 65 ms; the distance between a query word and a title word is cached, since titles share most of their words.

**Rejected.**
- **Prefix only (old):** misses words in the middle of a title and any typo.
- **SQL `ILIKE '%q%'`:** finds substrings but no typos and no ranking.
- **Postgres `pg_trgm` trigram similarity:** good, but needs an extension on Neon and behaves differently from the SQLite the tests use.
- **A search service (Meilisearch, Elasticsearch, Typesense):** another service to host and keep in sync, for a catalog of a few thousand titles.
- **Subsequence ("fuzzy finder") scoring:** too loose on short queries; "sm" matches almost everything.
- **One combined score instead of tiers:** harder to explain, and a close typo could outrank an exact word.

## Refactor review (December 10)

### 32. Wrong tries: capped per attempt, kept across redos

**What.** "Wrong / TLE" tries are stored on each attempt (`attempts.debug_attempts_count`), capped at `WRONG_TRIES_CAP = 2` per attempt (`backend/app/core/mastery_config.py`, mirrored in `frontend/src/lib/mastery.ts`). The API now refuses a count below 0 or above the cap (422). A new `GET /attempts/history?problem_id=` sums the wrong tries of the user's earlier attempts on that problem. On the session page the Wrong tries row shows the current attempt's dots, then "N in total · M over K earlier attempts", so reopening a problem from the redo queue no longer looks like it starts from zero. The row now shows for Solved and Unresolved (it was only shown for Unresolved, so tries made before switching to Solved were invisible). Switching to another problem resets the current count, since tries belong to the problem they were made on.
**Why.** The reported bug was real: the session draft's count started at 0 on every redo, and nothing on screen showed the earlier tries, even though each attempt had saved them.
**Rejected.** Carrying the count itself into the next attempt: the cap would already be used up on the redo and force Tier 4 straight away. Summing on the client from the full attempts list: one small endpoint keeps the session page from loading every attempt.

### 33. "Retry timed" is disabled until the redo is due

**What.** On a problem's review page (opened from the redo queue), "Retry timed" stays visible but is disabled, with "Opens <date>" under it, while the problem's redo is not yet due. It uses the same `GET /attempts/lock` check as the session page. The session page's "Already in your redo queue" warning stays for anyone who opens the problem there.
**Why.** The button used to open the session, only for the session to say the attempt would not be logged.
**Rejected.** Hiding the button: a disabled button with its date says when it comes back.

### 34. The mastery map zooms inside its card; percentages move to the pattern list

**What.** The map's grid column and card are `min-w-0`, so a zoomed map scrolls inside its own box. Before, the zoomed SVG widened the grid column and the whole page grew (on a 390 px phone the map's 520 px minimum width did it even unzoomed). The percentage under each pattern name on the map is removed; each row of the pattern list ends with that pattern's percentage, coloured like its dot.
**Why.** Zoom should only zoom the map; the map reads more cleanly with names only.

### 35. Phone layout fixes from the phone-sized browser check

**What.** Page grids now use `grid-cols-1` / `minmax(0, …)` columns so a long title truncates instead of widening the page (home, review, toolbox topic, calibration, patterns, Add Problem). The redo-queue warning toast is centred by a wrapper: its slide-in animation replaced the centring transform, which pushed it off the right edge of a phone.

### 36. Dead code removed

**What.** Removed frontend code nothing called: `useQuickAdd`, `useFetchProblem`, `useProblems`, `useSources`, `useDebugAttempt`, the unused `api` calls behind them and the `/quotes` client, four unused skeletons, and a duplicate LeetCode HTML wrapper. Two copies of the date formatters (`shortDate`, `longDate`) moved into `lib/dates.ts`. The home quote's refresh button called the same "today" quote again, so it never changed; it now asks `/motivation/random`. The debug-attempt endpoint lost its leftover comments and uses the shared cap.

## Activity dashboard (December 10)

### 37. The Logbook home shows activity: a year heatmap, a month calendar, and what the attempts add up to

**What.** The home page (Logbook) gets an Activity section above Due and Recent ascents:
- **Year heatmap**, LeetCode-style: one square per day, one column per week (Monday on top), shaded by logged attempts that day (1, 2, 3–4, 5+), in the orange accent. A picker switches between the past 365 days and each calendar year from the user's first logged year. Above it: ascents, active days and solved attempts for that period.
- **Month calendar** with the same shading, previous/next month (next stops at the current month). Picking a day, on the heatmap or the calendar, lists that day's attempts with their tier, each linking to the problem.
- **Solved**: distinct problems solved in the period, split Easy / Medium / Hard.
- **Help needed**: one stacked bar of the period's attempts by tier reached (T0–T4, then unresolved or gave up), headed by the share solved unaided (T0).

One endpoint feeds all of it: `GET /stats/activity?start&end&tz` (`backend/app/services/activity.py`). It counts the signed-in user's attempts only, by day in the user's own time zone (the browser sends its IANA zone; unknown zones fall back to UTC), lists active days only, and refuses ranges over 400 days. Toolbox practice is not counted, as it is not counted for mastery.
**Why.** Users asked for one place that shows how everything is going and their activity over a month and a year. Counting days on the server in the user's zone keeps an attempt at 00:30 on the day the user saw; one range endpoint serves both the year and the month views.
**Rejected.**
- **A streak counter as a headline.** A strict streak breaks on one missed day and punishes rest; "active days" in the period shows consistency without that. Can come back later as something softer.
- **A weight-evolution graph.** There is no meaningful overall weight to plot yet, so the line would not say anything.
- **Counting days in UTC.** Late-evening attempts would land on the wrong day for anyone outside UTC.
- **Building the heatmap from the full attempts list on the client.** Fine today, but it grows with every attempt; the endpoint returns at most one row per active day. (The picked day's list does reuse the attempts list the home page already loads for its stats and recent ascents.)

### 38. Shared card and difficulty helpers

**What.** `components/ui/Card.tsx` is the white card with a one-line header (icon, title, action) used by every home card. The difficulty list and colours live in `lib/difficulty.ts`; the Problems page, the problem picker and Add Problem now import them instead of keeping their own copies. `lib/dates.ts` gains `addDays`, `dayOf` and an exported `fromIsoDay` (now noon-anchored so day arithmetic does not slip across daylight-saving changes); `lib/activity.ts` holds the heatmap and calendar day maths.
**Why.** The home cards repeated the same header markup, and the difficulty colours were copied in three files.

### 39. Refactor review of the activity dashboard

**What.** The tier colours were written in two places (the badge CSS and the new tier bar), and the `--tier-0…4` CSS variables held an old palette nothing used. The variables now hold the badge text colours; the `.tier-N` badges and the tier bar both read them. The day tooltip text (`dayTitle`) moved from the heatmap component into `lib/activity.ts`, so the month calendar no longer imports from the heatmap.
**Why.** One source for each colour and each piece of day logic; components only draw.

## Calibration page (December 10)

### 40. Calibration aims for a positive correlation and leads with the well-calibrated rate

**What.** The Calibration card's hint now says "aim for 0.4 to 0.7" (it said −0.4 to −0.7) and, below 5 ascents, "needs 5 ascents". A new first card, **Well calibrated**, shows `well_calibrated_rate` as a percentage: the share of ascents where the confidence guess (1–5 scaled to 0–1) lands within 0.25 of the outcome-aware quality, with the hint "aim above 60%". The stat row is two cards per row on phones and four in one row from large screens.
**Why.** The backend correlates confidence with *quality* (higher is better), so a good guesser gets a positive number; the old hint came from an earlier tier-based correlation, where lower tiers are better and the sign flips. A percentage of good guesses is easier to read at a glance than a correlation.
**Rejected.** Flipping the backend back to a negative tier correlation to match the old text: quality already counts unresolved and gave-up attempts as zero, which the raw tier cannot.

### 41. Refactor review: one quality score

**What.** `calibration_stats` copied the tier → quality table inline; it now calls `_quality_score`, the same function the pattern stats use. The unused `_effective_tier_for_correlation` (left from the tier-based correlation) and the docstring line claiming a legacy correlation is still kept are removed.
**Why.** One table for quality, so calibration and pattern stats cannot drift apart.

## Problem history drawer height (December 13)

### 42. The problem drawer fits the screen: no transform left on `<main>`, drawer outside the page's spacing stack

**What.** Two causes made the drawer on the Problems page as tall as the whole list (about 14,500 px), so after scrolling deep into the list its Review and Start session buttons sat thousands of pixels above the screen:
- `.page-enter` (the fade-in on `<main>`) used `animation-fill-mode: both`, which keeps `transform: translateY(0)` on `<main>` after the animation. Any transform makes the element the containing block of its `position: fixed` children, so `fixed inset-0` sized the drawer to `<main>`, not the screen. The fill mode is now `backwards`: the start frame still applies during the delay, and nothing is left behind once it ends.
- The drawer was a child of the page's `space-y-4` stack, whose top margin pushed the fixed overlay 16 px down and cut 16 px off its bottom. It now renders beside the stack, in a fragment.

The drawer itself is unchanged: header, Review / Start session row, and the attempts list scrolling on its own below them. The duplicated `slide-in-right` keyframes (the later copy overrode the first) and the unused `slide-out-right` are removed.
**Why.** Keeps the side-panel design and fixes the cause rather than the symptom, which also fixes every other fixed element under `<main>` (the nav drawer, the session page's phone bottom bar, the redo lock toast) that was anchored to the page instead of the screen.
**Rejected.**
- **A React portal for the drawer.** Works, but leaves the containing-block trap in place for every other fixed element on every page.
- **`height: 100dvh` / `top: scrollY` on the drawer.** Patches one element and breaks again with any change to the shell.
- **Dropping the page fade-in.** The animation is fine; only the fill mode was wrong.

## Locked Retry timed (December 13)

### 43. "Opens …" moves from under Retry timed into a bubble on hover, focus or tap

**What.** On a problem's review page (opened from the redo queue), a redo that is not due yet showed "Opens Dec 20" as a second line under the greyed-out Retry timed button, which made the header's button column taller than the button and broke the row. The line is gone. `components/ui/LockedButton.tsx` draws the greyed-out button and a small dark bubble under it, "Opens Sun, Dec 20 · in 7 days" (or "tomorrow"). The bubble floats over the page (absolute, right-aligned to the button), so it never moves anything. It shows while the mouse is over the button or the button has keyboard focus, and on a tap or click, after which it closes by itself after 4 seconds; Escape closes it. `daysUntil` in `lib/dates.ts` gives the day count.
**Why.** The date is only needed when someone wants to retry, which is exactly when they point at or press the button. Phones have no hover, so a tap has to show it too.
**Rejected.**
- **A native `title` tooltip only** (what the button had besides the line). It never appears on a phone or tablet, and on desktop it takes about a second to show.
- **A real `disabled` button.** A disabled button receives no hover, focus or click events, so it could never explain itself. The button is `aria-disabled="true"` and does nothing when pressed except show the bubble.
- **Keeping the line but placing it beside the button.** Still costs header width on phones, where the title already truncates.

## Session page on phones (December 13)

### 44. Phones and tablets stack the session panes in the order the work happens

**What.** Below the desktop breakpoint (1024 px) the session page is one scrolling column: timer, problem, intake (Input / Output / Constraints / Examples), scratchpad, Brute force / Optimized / Code, outcome. Before, it was the desktop's left column followed by its right column, so Brute force / Optimized / Code sat straight under the problem, before the intake. The page builds each pane once as a constant; the desktop branch places them in its two columns exactly as before (screenshot identical pixel for pixel), the phone branch in one vertical group with its own saved sizes (`session.stack`).
**Why.** A session starts by writing down the input, output, constraints and examples, then thinking in the scratchpad, then the approach and code, then logging the outcome. The column should follow those steps instead of the desktop's columns.
**Rejected.** CSS `order` on the existing two nested groups: the panes live in two separate groups (left and right), so `order` cannot interleave them. Dropping the drag handles on phones: kept, so a pane can still be made taller.

### 45. Editors focus the intake on load, not whichever editor mounts last

**What.** `TabbedMarkdownEditor` no longer always autofocuses its field. A new `focusOnMount` prop (set on the intake editor only) focuses it on load; switching tabs still focuses the new tab's field. The unused `height` and `showPreview` props, and the approach editor's `defaultTabId="input"` (no such tab there), are removed.
**Why.** Both editors autofocused, so the last one mounted won. With the new phone order that was Brute force, and the page opened scrolled about 1,000 px down past the problem and the intake. Desktop focus is unchanged: Input on load, as before.
**Rejected.** Keeping the old mount order on phones just for focus: it would tie the visual order to a side effect.

## Mastery map patterns list (December 14)

### 46. The Patterns list scrolls inside its own card

**What.** On the Mastery map page the Patterns list is a scrolling box under a fixed header that now also shows how many patterns the group has. Side by side (xl, 1280 px and up) the card is exactly as tall as the map card, and follows it when the map is zoomed: the list is positioned out of the flow, so only the map sets the row height. Stacked (tablet, phone) the card stops at 70% of the screen, at most 640 px. Hovering or focusing a pattern on the map scrolls its row into view inside the list (only the list moves, never the page; a row already in view stays put); hovering a row in the list never scrolls it. Changing the group remounts the list, so it starts at the top. A `.scroll-thin` class gives the list the app's thin beige scrollbar in Firefox and current Chrome.
**Why.** With "All" selected the list has every pattern, and it made the page four to five screens long, pushing everything under the map far away. The map-to-row scroll is needed because the highlighted row could otherwise be hidden in the scrolled part.
**Rejected.** A fixed pixel height on desktop: it would leave a gap or a mismatch next to the map, which changes height with zoom. Scrolling the row with `scrollIntoView`: on phones it can scroll the whole page too. Showing only the first N patterns with a "Show all" button: it hides most of a long group behind a click, and the page grows long again once opened.

## Logbook greeting quote on phones (December 14)

### 47. The day's quote wraps instead of truncating; Start session wraps under the greeting on phones

**What.** `components/motivation/DailyMotivation.tsx` drew the quote on one line with `truncate`, so on phones only the start of it showed, followed by "…". The quote now wraps (`break-words`, 20 px line height) and always shows in full with its author; a non-breaking space keeps "— Author" together. The refresh button aligns with the first line. On the Logbook page the greeting column grows from a 20rem basis (`basis-80`), so on screens too narrow for it plus the button (phones), Start session wraps under the greeting at full width instead of squeezing the quote into a narrow column. Tablets and desktop keep the button beside the greeting. The `title` tooltip that repeated the quote is removed, since nothing is hidden any more.
**Why.** The quote is the only thing in that line, and a cut-off quote reads as broken. On a 390 px phone, wrapping alone left the quote in a 220 px column beside the button (five lines for a long quote); with the button underneath it takes three.
**Rejected.**
- **`line-clamp-2` with tap to expand.** Still hides the end of the quote by default, and adds a control for one sentence.
- **Wrap only below a breakpoint, truncate on desktop.** A long quote can still overflow a desktop column next to the button; wrapping costs nothing when it fits.
- **Moving the quote under the whole header row.** Separates it from the greeting it belongs to; the wrap of the button gives the same width on phones only.

## Fetching problems on Add Problem (December 14)

### 48. Every source fetches by itself; pasting the page is only the last resort

**What.** On Add Problem (`/problems/add`) the form fills by itself as soon as the URL names a problem, for every source: LeetCode and DataLemur (before, only DataLemur had a Fetch button, and only when pressed). A pasted URL from the other source switches the source. The Fetch button stays, for every source, to read the problem again. When the fetch cannot read a problem, a dialog asks the user to copy the statement (or, on a computer, the whole page source) and paste it. For a LeetCode Premium problem the dialog says it is locked and asks the user to log in to LeetCode before copying; the public title, difficulty and tags are already filled.
- **API:** `GET /problems/source-page?source=&slug=` now serves every source and returns `{url, body}` (was `{url, html}`). The requests are built in `backend/app/services/source_fetch.py` from the source and the slug only, so the endpoint still cannot be pointed at any other host. LeetCode is asked through its public GraphQL endpoint (`question(titleSlug)`: title, difficulty, `isPaidOnly`, content HTML, topic tags); DataLemur still through its question page.
- **Parsers:** one per source in `frontend/src/lib/sources/` (`leetcode.ts`, `datalemur.ts`), each returning the same `ParseResult` (`problem.ts`): ok with the fields, `locked` with the public fields, or `unreadable`. The same parser reads the API's answer and whatever the user pastes. The LeetCode one reads the GraphQL JSON, a page source (`__NEXT_DATA__`, merging the question parts spread over several cached queries) and a copy of the open page (`description_content`). Each `SourceInfo` carries its parser and its URL path marker, so adding a source is one entry plus a parser.
- **Behaviour details:** one URL is fetched by itself once (a restored draft is not fetched again, so edits survive a reload); a late answer for an older URL is dropped; when a fetch fails or is locked for a new problem, the fields filled from the previous problem are cleared so its statement cannot be saved under the new title.
- **Tests:** `frontend/tests/sources.test.mts` runs the parsers with Node's own test runner (`npm test`) against real answers saved in `tests/fixtures/` (LeetCode two-sum, a Premium problem, a DataLemur question cut down to its JSON).
**Why.** The fetch is what makes Add Problem worth keeping: pasting a URL should be enough, without DevTools or page source. LeetCode's problem page is behind a bot check (403 to the API), but its GraphQL endpoint answers, with the statement already as HTML. Premium statements are only sent to a signed-in Premium account, which the API cannot be, so only the user can get them.
**Rejected.**
- **Scraping LeetCode's problem page:** 403 (bot check) from a server.
- **Calling LeetCode from the browser:** blocked by CORS.
- **Third-party LeetCode APIs** (alfa-leetcode-api and similar): another service that can disappear or rate-limit; LeetCode's own endpoint is as easy.
- **Sending the user's LeetCode session cookie to the API for Premium problems:** handing a login to our server; copy and paste is enough for the few locked problems.
- **Fetch only on the button:** one more step for the common case. **Paste box always visible:** it made pasting look like the normal path.
- **Vitest or Jest for the parser tests:** a framework for eight pure-function tests; Node's runner needs no dependency.

### 49. A duplicate problem shows the overwrite prompt again

**What.** `api.addProblem` checks `error instanceof ApiError && error.status === 409` for an existing problem. It checked the message for a leading "409 ", which `ApiError` messages never have, so adding a problem that already exists showed "Couldn't reach the server" instead of the "Overwrite its data?" prompt.
**Why.** Found while testing the fetch: fetching a problem that is already in the catalog is now the easy path, so the prompt matters more.
**Rejected.** Matching the backend's message text: breaks when the wording changes; the status is the contract.


## Loading skeletons (December 14)

### 50. A page's loading state draws the page's own layout, with bones only where data goes

**What.** Every loading skeleton now draws the real page: the same cards, headings, tab bars, table headers, grids and row padding as the loaded page, with a grey bone only where data will appear. Static text (card titles like "Due", "Solved", "Description", tab names) stays real text. The Logbook, Mastery map, Calibration, Problems, Redo, problem review, Toolbox, a Toolbox drill and the Session page (route loading, the picker, and the statement while a `?problem=` link loads) were all redone.
- **Primitives** (`components/ui/Skeleton.tsx`): `Bone` (one shape, sized by classes), `BoneText` (a text line that takes the real text's classes, so it is exactly that line's height, with a bar about as tall as the letters), `boneWidth` (varied widths so rows don't look stamped) and `Loading` (one `role="status"` region for screen readers; bones are `aria-hidden`). The old `SkeletonBox` / `SkeletonList` / `SkeletonRadar` are gone.
- **One sweep of light:** `.skeleton-bone` in `globals.css` fixes its highlight to the viewport (`background-attachment: fixed`), so one band crosses every bone together instead of each block shimmering on its own. Real chrome drawn empty while its numbers load (the activity heatmap, the calibration grid, the mastery map's rings) pulses instead. Reduced motion turns both off (existing global rule).
- **Shared row classes:** each list's row (`ROW`, column templates, card classes) is one constant used by both the loaded rows and the loading rows, so they can't drift apart. `StatCard` replaces the two copies of `Stat` (Logbook, Calibration) and draws its own loading state. The activity panel's cards take optional data and draw bones when it is missing, instead of a separate skeleton.
- **Session:** `useProblemSelection` now reports `selecting` while the problem named by the URL or draft is being fetched, so the problem pane shows the statement's skeleton instead of flashing the picker.
**Why.** The old skeletons were a few generic boxes (`h-[188px]`, three thin lines) that matched neither the size nor the shape of the sections, so the page jumped when data arrived. Measured at 1440 px before the change, the first screen's blocks moved by up to 567 px when data landed (toolbox drill 567, toolbox 487, calibration 384, Logbook 357). After it, on desktop, tablet and phone, the Logbook, Mastery map, Calibration and Session have 0 px movement; lists keep their header and first rows in place and only grow downward with more rows.
**Rejected.**
- **One generic skeleton per page shape:** it is what we had; it can't match each page.
- **Each bone with its own shimmer animation:** many blocks shimmering out of step looked noisy.
- **Rendering the real components with fake data and blurring them:** fake numbers can be read as real ones, and every component would need a fake-data path.
- **Matching the exact height of variable content** (a problem's statement, a drill's Learn text): it depends on the problem; the skeletons use a typical length.

## Problem links and duplicate checks on Add Problem (December 15)

### 51. A problem link is cut to its root link before it is checked or stored

**What.** Any link to a problem page becomes the problem's root link: the site, the source's marker segment, and the problem's name, nothing after it. `https://leetcode.com/problems/two-sum/description/?envType=study-plan-v2#top` becomes `https://leetcode.com/problems/two-sum/`; `datalemur.com/questions/sql-page-with-no-likes/?tab=solution` becomes `https://datalemur.com/questions/sql-page-with-no-likes`. Only the segment right after `/problems/` (LeetCode) or `/questions/` (DataLemur) counts, so `/solutions/1234/...`, `/editorial/`, a contest path and `www.` all give the same root, and a link with no name after the marker is refused. The API does it in `core/sources.py` (`canonicalize`) for `/problems/add` and `/problems/manual`; the page does the same in `lib/sources` (`canonicalProblemUrl`) when a link is pasted (the field shows the root link at once), when the field loses focus, when a saved draft is restored, and on submit.
**Why.** The same problem pasted from its Description, Solutions or a study-plan link was a different string, so it passed the duplicate check and was stored with its tail. The root forms are what each site itself links to, checked on December 15: LeetCode's problem list links to `/problems/two-sum/` with the trailing slash (and the API's existing rows and seeded catalog use it), while DataLemur links to `/questions/<name>` with no slash and redirects the slash form there (308).
**Rejected.**
- **Dropping LeetCode's trailing slash** (as in `leetcode.com/problems/two-sum`): it is not the form LeetCode links to, and every stored LeetCode row would need a migration for no gain.
- **Cutting the tail only on the API:** the field would show one link and store another.
- **A migration to rewrite old rows:** the duplicate check reads old rows through `canonicalize`, so a row stored with a tail still matches; nothing else depends on the stored string.

### 52. Add checks for a duplicate by link and by title, and says which matched

**What.** `find_conflicts` looks for problems with the same root link (also in `leetcode_url`, `leetcode_slug`, and in old rows stored with a tail) or the same title, ignoring case and spacing. A 409 now carries `matches` (id, title, source, link, and whether `link`, `title` or both matched) and `can_overwrite`. The prompt lists each match with a link to it. An admin may overwrite only when one problem matched; when a link matches one problem and the title another, there is no Overwrite, because replacing one would leave the other a duplicate. A user who is not an admin sees the match without Overwrite (force still answers 403). Overwriting a title match from another source turns that row into the new problem and clears its old LeetCode link and slug. The title is stored with its spacing collapsed.
**Why.** The check looked only at the exact link, so the same problem under a different link tail, or the same title on a different link, was added twice to the shared catalog.
**Rejected.**
- **Checking the slug against titles** ("two-sum" vs "Two Sum"): the root link already covers the same problem; a slug-to-title guess adds false matches.
- **A unique index on title:** two sources can legitimately share a title after an admin decides so, and old data may already hold duplicates that would block the migration; the check is in Add, where the user can act on it.
- **Overwriting the first of several matches:** silently leaves a duplicate.

## Toolbox hidden, practice streak (December 15)

### 53. The unfinished Toolbox stays in the code but has no route and no link

**What.** The Toolbox link is gone from the nav (desktop and the phone drawer share one list in `components/ui/Nav.tsx`), and its pages moved from `app/toolbox` to `app/_toolbox`. A folder starting with `_` is private in the Next.js app router, so `/toolbox` and `/toolbox/<topic>` now answer 404, while the pages still type-check and lint with the rest of the app. The API (`/toolbox/*`), the model and the data are unchanged. `app/_toolbox/README.md` says how to bring it back: rename the folder and add the link.
**Why.** The Toolbox is not ready for users. Hiding the link alone would leave the pages reachable by URL; deleting them would throw the work away.
**Rejected.**
- **Only removing the nav link:** the pages would still be served to anyone with the URL.
- **A feature flag:** more code for one switch that only the developer flips; renaming the folder is the switch.
- **Deleting the pages and keeping them in git history:** harder to pick up again, and they would stop being type-checked as the shared components change.
- **Unregistering the backend router too:** nothing links to it, and keeping it keeps its tests running, so the Toolbox still works when it comes back.

### 54. A practice streak counts every day you worked on a problem, solved or not

**What.** A day counts toward the streak when the user logged an attempt that day with any outcome (solved, unresolved or gave up), or started work in a session: pressing Start on a problem (the session timer running) marks the day. It is trust-based: no minimum time, no check of what was typed. Days are the user's own calendar days, like the activity dashboard (decision 37).
- **Backend:** `practice_days` (one row per user and day, migration `20261215_practice_days`) holds the session days. `services/streak.py` (`compute_streak`) folds the attempt days and the session days into the current run and the best run. `GET /stats/streak?tz=` returns `{current, best, today_counted, last_day}`; `POST /stats/practice-days?tz=` marks today (a second mark the same day changes nothing, also from two tabs at once) and returns the new streak.
- **Today not counted yet does not break the streak:** until the day is over, the current streak is the run that ended yesterday. A missed full day starts it again at 0; the best run stays.
- **Frontend:** `hooks/usePracticeDay.ts` marks the day once per page the first time the session timer runs on a selected problem, including a problem whose redo is not due yet (it can be practised, not logged). The Logbook gets a fifth figure card, "Streak": the current run in days, and under it "Today counts · best N days", "Not yet today · best N days", "Best N days" once a run ended, or "Any session counts" before the first one. It sits last: a fifth column on desktop, full width under the 2×2 cards on tablets and phones. Logging an attempt refreshes it.
- **The heatmap and calendar still count logged attempts only.** A day with a started session but no logged attempt counts for the streak and stays blank on the heatmap.
**Why.** The app is for coming back to problems and checking whether the learning lasted, without judging a failed attempt. A streak that only counted solves would reward picking easy problems and punish an honest "unresolved". Counting the day you sat down and worked shows consistency, which is what a streak is for. This is the softer streak decision 37 left for later: it is a figure among the others, not a headline, and an unfinished day never shows as broken.
**Rejected.**
- **Counting solved attempts only:** the opposite of the app's purpose, as above.
- **A minimum time or a check that real work was done:** the user's choice is trust-based; policing it would add rules and false misses for nothing.
- **Marking the day when the Session page opens:** opening a page is not working on a problem; pressing Start is the smallest step that is.
- **Counting the day on the client only (local storage):** the streak would differ between the phone and the computer.
- **Adding session days to the heatmap:** the heatmap's shades are attempts per day; a day with no attempt has no count to shade.
- **Rest days or a grace day that keep a streak alive:** not asked for; the best run stays visible, so a missed day costs nothing that was earned.

### 55. A test keeps the migration history to one head

**What.** `backend/tests/test_migrations.py` fails when Alembic has more than one head.
**Why.** Render runs `alembic upgrade head` on every deploy, and that command fails with two heads. Several branches were adding migrations on the same parent at once (`20261215_practice_days` here, the walkthrough's `20261215_attempt_code_links`); the backend tests build the schema with `create_all`, so nothing caught it before a deploy. When the test fails after a merge, point the newer migration's `down_revision` at the other head.
**Rejected.** A merge migration for every collision: an empty revision each time, where re-pointing one line keeps the history straight.

## Quick sketch in the notes (December 15)

### 56. A quick sketch tool in the markdown toolbar, inserted into the notes as a PNG image

**What.** Every markdown notes editor has a Quick sketch button (the shapes icon) next to Image. It opens a dialog with four tools: Move, Circle, Square and Line. A circle is a node: it holds a value of up to 24 characters ("8" or "3, 7"), grows to fit its value, and resizes with − / + or by dragging its handle. A square is an array cell with a fixed size of 44 px. A square dropped or dragged within about half a cell of another one snaps flush to its side, and "+ Cell" adds one at the end of the row. A line joins two shapes (tap one, then the other), ends on their outlines, and can have an arrow. Any shape can be highlighted (orange) for the current node, a pointer or a visited cell. There are also Undo (Ctrl/Cmd+Z, one step per drag or per round of typing), Clear and Delete. "Insert into notes" draws the sketch to a PNG at 2x pixels, cropped to the drawing with a 16 px margin, and passes it to the editor's existing image path (`useMarkdownImages.addImage`), so it is stored, uploaded and shown like a pasted image. The snippet goes on its own line where the cursor was, at the sketch's own width. The drawing is kept as a draft in this browser (`ascent.sketch.draft.v1`) until it is cleared, so the next sketch can start from the last one (a tree after one more insert, an array with one more step done).
**Why.** Drawing trees and array states is how most DSA reasoning is written down, and leaving the app for a drawing tool breaks the session. Going through the existing image path means no new storage, upload or rendering code, and the image shows anywhere markdown is shown, including outside Ascent Log.
**How it is built.** `lib/sketch.ts` holds the model as plain data and pure functions (add, snap, connect, hit testing, the outline end points, the SVG markup, the crop and draft parsing). The editor and the export both draw from `drawingMarkup`, so the image matches what was drawn. `lib/sketchImage.ts` turns the SVG into a PNG in the browser. `components/sketch/SketchDialog.tsx` is the editor and is loaded only when it is first opened (`next/dynamic`), so the notes editor does not carry it. `tests/sketch.test.mts` covers the model with 12 tests.
**Rejected.**
- **Storing the sketch in the note as JSON or SVG, editable later:** the note would need a new block type and a renderer, and the markdown would stop reading anywhere else. A note keeps a picture, and the draft keeps the last drawing.
- **Inline SVG data in the markdown:** large unreadable text in the note, and the sanitiser removes SVG for good reason.
- **A drawing library (Excalidraw, tldraw, Konva):** hundreds of KB for four shapes, a look that doesn't match the app, and freehand drawing that makes neat trees harder to draw.
- **A grid that every shape snaps to:** trees look wrong on a coarse grid and are hard to place on a fine one; only array cells snap, and only to each other.
- **Opening the keyboard after each new shape on phones:** it covers the canvas, so on touch screens you tap the Value field; on a computer it is focused for you.

## Walkthrough: optimized explanation linked to code (December 15)

### 57. A link is one span of the explanation's raw text and a set of code lines, stored on the attempt

**What.** `attempts.code_links` (JSON, migration `20261215_attempt_code_links`) holds a list of `{start, end, quote, lines}`: `optimized_approach_notes[start:end]` (the raw markdown, so the indexes don't depend on how it renders) explains the code lines in `lines` (1-based, any set, so separate lines are fine). Many to many: one span can point at several lines, and a line can be in several links. Spans never overlap, which keeps "tap a span" unambiguous. `quote` is the span's text when it was made. The API checks every link against the attempt's text (`services/code_links.py`, 422 when a span is out of range, doesn't match its quote, overlaps another, or points at a line the code doesn't have). `PUT /attempts/{id}` with `code_links` replaces them; old attempts read as `[]`.
**Why.** The user's design: an explanation range plus code lines that need not be contiguous, saved to the backend. Storing it on the attempt keeps it with the exact text it indexes into, and every attempt keeps its own walkthrough.
**Rejected.**
- **One contiguous code range per link** (start and end line). The user wants to link a sentence to lines that aren't next to each other.
- **A separate `code_links` table.** Links are only ever read and written all together with their attempt, and a table adds joins and cascades for nothing.
- **Indexes into the rendered text.** Rendering can change (markdown library, a new block type) and silently move every link.

### 58. When the text under a link changes, the link follows its words or is dropped

**What.** When the explanation or the code changes without new links being sent (editing an attempt, or editing a session draft after linking), each link is checked: a span whose words are still at its indexes stays; otherwise it moves to the copy of its `quote` nearest its old start that overlaps no other span; with no copy it is dropped. Lines past the end of the code are dropped, and a link left with no line is dropped. The same algorithm is in `services/code_links.py` (authority) and `lib/codeLinks.ts` (the page shows the result while you edit, and the session sends links fitted to the text that is finally submitted, after image uploads rewrite links in it). Both have tests on the same cases.
**Why.** Without it, a small edit before the span would shift every index and point links at the wrong words, or the API would refuse the whole attempt.
**Rejected.** Dropping all links on any edit: loses work for a typo fix. A diff-based remap: more code, and still guesses when the words themselves change.

### 59. The walkthrough is its own page, opened from the session editor and from the review

**What.** `/walkthrough` (the session in progress, reading and writing the session draft, saved with the attempt when it is logged) and `/problems/{id}/walkthrough?attempt_id=` (a logged attempt, with Save links / Discard and a warning on leaving with unsaved changes). Both are the same `Walkthrough` component: the explanation and the code side by side on desktop, stacked with each pane scrolling on its own below 1024 px. Two modes. **Review:** tap a linked span and its lines turn green and scroll into view; tap a linked line (marked with a green dot) and every span that explains it turns green. **Link:** select words, tap the lines (they turn orange), Add link; tap a linked span to change its lines or delete it; a list under the panes shows every link. It opens in Link mode when nothing is linked yet, else in Review. The entry points are a "Walkthrough" button at the right of the Brute force / Optimized / Code tab bar in the session, and next to the Notes / Code tabs in the review; both show the link count. The session draft is now also saved when the session page unmounts, so going to the walkthrough and back loses nothing typed in the last half second.
**Why.** Two panes side by side need the full width; inside the session's editor pane there is no room on any screen. One component for both places keeps the behaviour identical. Line-level code rendering (`highlightLines`) highlights the whole code once and splits it per line, so multi-line tokens keep their colour.
**Rejected.**
- **Linking inside the session editor.** No room for two panes, and the editor's textarea can't show highlights on spans.
- **Brute force links.** Out of scope by the user's choice: brute force is reference only; a best approach that is brute force goes under Optimized.
- **Drag from a span to a line to link.** Doesn't work with touch, and selecting several separate lines would need repeated drags.
- **Rendered markdown in the walkthrough.** The links index the raw text, and mapping a selection in rendered HTML back to raw markdown offsets is fragile (escapes, list markers, images). The explanation is shown as the plain text you typed, wrapped.

## The AL logo and the page-wave loader (December 15)

### 60. The hand-drawn AL replaces the three-bar mark, and the page-wave loader replaces the ring for page and section loading

**What.** The logo is the user's sketch: the A and the L as the two covers of a book, with its pages fanned between them. `components/ui/Logo.tsx` holds the letter and page paths once. `LogoMark` (nav, mobile menu, sign-in card) draws them white on the existing ink tile, with the pages stepping from faint white to the accent; tiles of 20 px or less draw two thick pages, up to 36 px three, larger four, so the pages stay apart at small sizes. The favicon (`app/icon.svg`) is the three-page tile. `LogoLoader` in `components/ui/Spinner.tsx` is the page-wave loader: the letters in the ink colour, four pages in the accent at rising strength, each page leaning back toward the A, swinging toward the L and settling, 0.12 s after the one before, one wave every 1.5 s (`.al-loader` / `al-page-wave` in `globals.css`). It is used for the session check before a private page shows (56 px) and in `CenteredSpinner` (32 px, the "loading more problems" row). With reduced motion on, the app's global rule stops the wave and the logo stays still. Colours are unchanged: ink `#1F2328` and accent `#E8590C`; the loader draws in `text-ink` / `text-accent`, so it follows the theme colours if they change.
**Why.** The user drew the mark and approved the page-wave loader ("perfect"). Keeping the paths in one module means the icon, the nav and the loader can't drift apart.
**Rejected.**
- **The logo loader inside buttons and fields** (Sign in, Fetch, image upload, the done screen's progress line, 12 to 16 px): at that size the letters and pages blur into a blot. Those keep the small ring (`Spinner`, `ButtonBusy`).
- **One four-page tile at every size:** at 16 to 26 px the four 3-unit lines merge into one orange block.
- **An `<img>` of the SVG file:** the loader's pages need to be separate elements to animate, and inline SVG takes the theme colours.

## Settings, dark theme and the business homepage (December 15)

### 61. One Settings page at `/settings`, reached from an Account menu (desktop) and the menu drawer (phones)

**What.** Sections in this order: Appearance (System / Light / Dark), Account (email and join date, display name, change password, sign out other browsers), Your data (JSON export, clear unsaved drafts, reset the session layout), Keyboard shortcuts (the ones the app already has, listed by hand in `ShortcutsSection.tsx`), Delete account. The server side is `routers/account.py`: `PATCH /account/profile`, `GET /account/sessions`, `POST /account/sessions/sign-out-others`, `POST /account/password` (needs the current password and signs out every other browser), `GET /account/export` (everything the user owns as one JSON file, including practice days and walkthrough links), `DELETE /account` (needs the password; deletes the user's rows explicitly because SQLite doesn't enforce cascades; shared catalog problems stay). Password checks use the sign-in rate limit.
**Why.** The user asked for basic settings (theme, account information). Export and delete come with holding someone's data; password change and "sign out other browsers" are what an account page is expected to have.
**Rejected.**
- **Several settings pages or tabs:** five short sections fit one page, and one page is easier to scan on a phone.
- **Deleting without the password:** one stolen cookie would be enough to wipe the account.

### 62. Dark theme through colour variables, chosen per browser, with no light flash

**What.** Every app colour is a CSS variable in `globals.css` (light under `:root`, dark under `:root.dark`), and Tailwind's names (`ink`, `surface`, `line`, `accent`, ...) point at the variables, so components never name a hex value. The choice lives in localStorage (`lib/theme.ts`); "System" follows the device and updates live. A small inline script in the root layout adds the `dark` class before the first paint. The code pane stays dark in both themes. The page-wave loader and the logo draw in `text-ink` / `text-accent` and so follow the theme. The Walkthrough's span highlights have their own dark shades.
**Why.** One place to change a colour, and dark mode can't miss a component that uses the theme names. Without the boot script, a dark-mode user sees the page flash white on every load.
**Rejected.**
- **Saving the theme on the account:** the homepage and sign-in pages are shown before we know who you are, so they'd flash; a per-browser choice is also what a phone set to dark mode expects.
- **Tailwind `dark:` variants on every component:** doubles every colour class and is easy to forget on new code.

### 63. The business homepage is its own section at `/`, and the Logbook moves to `/logbook`

**What.** `app/(marketing)/` has its own layout, header, footer and stylesheet (`components/marketing/`, `marketing.css`), and shares no page or layout with the app in `app/(app)/`. Sections: hero ("You solved it once. Could you solve it again?") with a sample redo queue and mastery ring, How it works with the hint ladder, Features, Pricing, an honest "what it measures" section, and a closing call to action. Signed-in visitors see **Open app**; others see Start your log and Sign in. `/` is public; signing in sends you to `/logbook` or to the page in `next`.
**Why.** The user asked for a separate, product-focused homepage. Keeping it apart means a marketing change can't break the app and the app's nav never shows on the homepage.
**Rejected.**
- **A separate site or repo:** a second deploy and a second sign-in check to keep in step, for a few pages.
- **The Logbook staying at `/` with the homepage only for visitors:** one URL showing two different pages is confusing to share and to test.

### 64. The homepage sizes everything with `clamp()` between 360 and 1280 px

**What.** Type, spacing and layout sizes in `marketing.css` are steps like `clamp(min, intercept + slope·vw, max)`, with the formula written above them. Below 360 px they stay at the minimum, above 1280 px at the maximum. Layout changes (one column to two) still use breakpoints, but the sizes don't jump at them: the browser test checks the heading grows steadily from 340 to 1440 px with no step over 2 px per 40 px.
**Why.** Smooth scaling on every width without a list of breakpoint overrides.
**Rejected.** Breakpoint-only sizes: visible jumps, and three or four values to keep in step for each size.

### 65. Every path in `lib/routes.ts`, every homepage text in `config/marketing.ts`, the site name in `config/site.ts`

**What.** `ROUTES` plus helpers (`problemReviewPath`, `problemWalkthroughPath`, `sessionPath`, `loginPath`, `isPublicPath`, `safeNext`) are the only place a path is written; links, redirects and the sign-in guard use them, as does the API client's redirect on a 401. The homepage components take their words, plans and features from `config/marketing.ts`.
**Why.** The user wants the codebase easy to change: a renamed page or a reworded hero is one edit, and the public/private rule has one definition with tests.
**Rejected.** Hardcoded strings with a search-and-replace when they change: this branch had to fix several that had drifted.

### 66. Pricing shows one plan, "Free while it's in early access" (not decided by the user)

**What.** The Pricing section shows a single free plan with that wording, from `config/marketing.ts`.
**Why.** A placeholder so the page is complete. **The user hasn't decided pricing yet**; change the plan in `config/marketing.ts` when they do.
**Rejected.** Paid tiers on the page now: they would promise something that doesn't exist.

### 67. A redo starts from your latest saved solution, not from empty editors

**What.** When a session opens a problem that already has a logged attempt with any brute force, optimized explanation or code, the three editors start with the newest such attempt's text (`GET /attempts/latest-solution`). A line under the approach tabs says "Started from version #N · date", with **Start blank** and a link to the problem's versions. Editors that already hold text you typed are never overwritten: the line then offers **Start from it**, which asks before replacing. The choice is made once per problem in the session draft (`settledFor`), so a reload or a "Start blank" isn't undone. Opening another problem swaps the loaded version only if you haven't edited it. Attempts logged with empty notes and code are skipped when picking the version to start from. Notes in the scratchpad and the problem's input/constraints tabs are not part of a version.
**Why.** The user found retyping the whole solution on every redo boring and skipped redos because of it. Editing the previous version keeps the redo about what you remember and what you'd change.
**Rejected.**
- **Starting from the latest version only when you press a button:** the user asked for every redo to start from it; blank stays one tap away.
- **Starting from the first or best version:** the newest one is what you last understood; older ones stay readable on the review page.
- **Overwriting a draft you already typed in:** it would throw away work silently.

### 68. Every attempt keeps its own version; `based_on_attempt_id` records where it started

**What.** Nothing changes in how an attempt stores its solution: each logged attempt already keeps its own copy of the three fields and its walkthrough links, and older attempts are never edited by a redo. A new nullable column `attempts.based_on_attempt_id` (migration `20261215_attempt_based_on`, after the walkthrough-links migration; foreign key with `ON DELETE SET NULL` on Postgres) records which version the editors started from. The API only accepts an earlier attempt of yours on the same problem and stores null otherwise. Deleting an attempt clears the column on later ones.
**Why.** The user wants to see how a solution evolved and remember past mistakes, so each version has to stay as it was. The link makes "what did I change this time" exact even when the user pressed Start blank or loaded an older draft.
**Rejected.**
- **A separate `solution_versions` table:** a second copy of the same text the attempt already holds, to keep in step.
- **Storing only a diff per redo:** every version would depend on all earlier ones, and deleting one would break the chain.

### 69. Versions on the review page: a "Version #N" picker and a Changes tab

**What.** The review page's attempt picker is now labelled **Version #N (latest)**, and the attempt line shows "started from #N". A third tab, **Changes**, shows what this version changed: for optimized, code and brute force, a line diff of the raw text (`+` added in green, `−` removed in red and struck through), or "no change". It compares with the version it started from, else with the attempt just before it, and isn't shown on the first version. The diff is a plain longest-common-subsequence over lines in `lib/solutionVersions.ts`, with unit tests; inputs over 400,000 line pairs fall back to "all removed, all added".
**Why.** The user asked for a clear, uncluttered way to see earlier versions. The picker already listed attempts, so versions reuse it; one tab answers "what did I change" without a new page.
**Rejected.**
- **A separate versions page or timeline:** more navigation for the same content.
- **A side-by-side diff:** too wide for phones.
- **A diff library:** a few dozen lines do it, with no new dependency.

### 70. Walkthrough links come along with the version

**What.** When a redo starts from a version, that version's walkthrough links are copied into the draft too. As you edit, they follow their words and lines the same way they already do (D57–D59): a link whose words are gone is dropped, line numbers past the end of the code are dropped. Each attempt saves its own links, so editing them on a redo never changes the older version's. Start blank clears them.
**Why.** The links describe that text; carrying them over saves re-linking an explanation that barely changed, and the existing re-anchoring already handles edits.
**Rejected.** Starting every redo with no links: the user would redo the same linking each time, which is the retyping this change removes.

### 71. A mastery weight reads out of 100; 80 is a mark on the bar, and mastered keeps its number

**What.** Every weight label is written out of 100: the meter shows "60 / 100", and a mastered problem shows "84 / 100 · mastered" instead of the bare word "mastered". The done screen's headline reads "mastery 42 of 100 (+32.4)", and a mastered one reads "Mastered: off the redo queue · mastery 82 of 100 (+21.6)". The tick at 80 on the bar stays where it was. The wording lives in `lib/mastery.ts` (`weightLabel`, `weightPhrase`, `WEIGHT_SCALE`), with unit tests. The threshold, the formula and the backend rules are unchanged.
**Why.** The bar already ran to 100, but the label said "of 80", which made 80 look like the maximum. The user agreed: show the weight out of 100 with a marker where mastery starts, and keep the number once a problem is mastered.
**Rejected.**
- **Keeping "of 80":** the label and the bar disagreed about the scale.
- **Replacing the number with "mastered":** hides how far past the line the problem is.

### 72. Inside a ring, problems not mastered yet move the curve by their peak weight

**What.** Only mastered problems pass a ring, as before (decision 21). Inside the ring you are working on, a problem not mastered yet now counts `min(peak weight / 80, 0.9)`: an unaided first solve (60) counts 0.75, a full solution (10) counts 0.125. Toward the next ring, which still needs k more mastered problems, the k unmastered problems with the most credit add theirs. Example: 100 problems, 7 mastered and one more at 60 sit (7 − 5 + 0.75) / 5 = 55% of the way from ring 1 to ring 2. The list's bar and the map label use mastered + the best credit over the whole capped count (`map_progress` in the API), still never below the last passed ring and 100 only at the outer ring. *Since decision 73 the backend applies that floor; the app shows `map_progress` as it comes.* The cap, 0.9, is `MAP_PARTIAL_CREDIT_CAP` in `mastery_config.py`. Mastery maths, the threshold, the qualifying outcomes and redo scheduling are unchanged. The hover average (decision 22) is unchanged.
**Why.** The user solved problems and saw the weights rise, but the map did not move: mastering needs a second good solve, and the redo lock holds that back for days, so only the hover average changed. The user approved making the progress inside each ring show those gains while mastered counts keep deciding the rings.
**How it stays honest.**
- Every unmastered credit is below 1, so the curve only reaches a ring when enough problems are mastered, never early.
- Only the k problems the next ring still needs count toward it, so three problems at 60 do not push a ring that needs one problem past 75%.
- Peaks and "mastered at some point" never drop, so the curve and the bar never move inward on their own.
**Rejected.**
- **Shortening the redo lock:** the map would still show nothing until mastery.
- **Plain average of peak weights as the position:** it ignores the rings and can show a ring as reached before anything is mastered.
- **Uncapped credit (peak / 80, up to 1.25):** a problem above 80 but not mastered (full solutions only) would count as a full problem, and could fill a ring without a mastered problem.
- **Counting every unmastered problem toward the next ring:** the curve could reach the next ring with none of its problems mastered.

### 73. The backend owns the map bar's floor; the mastery meter never guesses mastery

**What.**
- `map_progress` now comes from the backend already floored at what the last passed ring needed (`position()` in `services/mastery_map.py`). `lib/masteryMap.ts` only turns it into a percentage; its own copy of the floor (`lockedMastered`) and the fallback to `mastered_count` are gone.
- `masteryPercent` and `averageWeight` are imported from `lib/masteryMap.ts` directly; `MasteryMap.tsx` no longer re-exports them.
- The redo list (`GET /redo`) sends `mastered` with `mastery_weight`. The mastery meter shows "mastered" only when the server says so; when it does not know, it reads as not mastered. Before, the redo cards and the Logbook's redo rows treated any weight of 80 or more as mastered, which decision 3 rules out (the latest solve must be good).
**Why.** Found in the refactor review of decisions 71 and 72: the floor rule lived in both the backend and the app, so the two could drift, and the meter's tooltip could call a problem pushed past 80 by full solutions "mastered".
**Rejected.**
- **Keeping the floor in the app:** the same rule in two places, against "the backend is authoritative for mastery".
- **Hiding the meter's mastered state in the redo list:** the server already knows it; sending one boolean is simpler and honest.

### 74. The late bonus only counts a redo that was still open

**What.** A good solve gets the late bonus (decision 4) only against a redo that was still open when it was logged. A redo closed with "Mark done" on the Redo page is over: a later solve is not late for it. `_due_before` in `services/mastery.py` skips a redo whose `completed_at` is at or before the attempt's moment; a redo closed after the attempt still counts for it when the history is replayed. `create_attempt` now stamps `attempted_at` itself, to the microsecond, so "Mark done, then log" always sorts in that order.
**Why.** Audit step A (A4, A7): after "Mark done", the session page sees no open redo (`GET /attempts/lock` returns no due date), so its preview adds no bonus and the button reads "Log ascent". The backend still counted the closed redo's due date and could master the problem anyway (unaided, Mark done, pattern only 30 days late: 81.6 and the celebration, while the preview said 78). The backend is the source of truth, but the user agreed it should follow the rule the preview shows.
**Rejected.**
- **Sending the closed redo's due date to the preview instead:** it would reward waiting after you said you were done with that redo, and decision 4 rewards a solve after a redo was due, not after it was dismissed.
- **Comparing by day instead of by moment:** "Mark done" and the next log can fall on the same day.

### 75. Days count in the user's own time zone

**What.** Each attempt stores the user's IANA time zone (`attempts.time_zone`, sent by the app with every log from `userTimeZone()`, now in `lib/dates.ts`). The attempt's day comes from `attempt_day()` in `services/mastery.py`: its moment in that zone. Redo dates count from that day, the late bonus counts days between that day and the redo's date, and the redo lock compares against the user's own today. An unknown zone name is dropped. Older attempts have no zone and keep their UTC days, so the redo dates already scheduled from them and their saved weights don't move. Migration `20261215_attempt_time_zone` adds the column.
**Why.** Audit step A (A6, A7): the backend counted UTC dates while the session page counts Brussels dates. Between midnight and 1 AM (2 AM in summer) the two disagreed by a day: an unaided solve at 00:30 on Nov 11 got its redo on Nov 24 instead of Nov 25, and a pattern-only solve at 00:30 on Nov 28 previewed 80.16 ("Final submission") while the backend saved 79.6, not mastered. The audit found 156 such histories with up to four earlier attempts.
**Rejected.**
- **A time zone on the user's account:** the app has no settings for it yet, and a zone per attempt keeps history right if the user travels: each solve counts the day the user actually saw.
- **Making the preview count UTC days:** the user lives by their own calendar, and the redo dates on screen are calendar days.
- **Rewriting old attempts to Brussels:** it would move redo dates and weights the user has already seen.

### 76. An attempt can't be dated in the future

**What.** `POST /attempts/` refuses an `attempted_at` more than 5 minutes ahead of the server's clock (`FUTURE_TOLERANCE`) with a 422 and saves nothing. Backdating is still allowed. When the app sends a real time zone (decision 75), the server works out the user's today itself instead of trusting `client_date`, which is allowed a day either side and could open a redo due tomorrow. Tests that logged a redo "in the future" now backdate the first attempt or move the test's due date to today, the way the live checks do.
**Why.** Audit step A (A6): the redo lock compared the pending redo's date with the attempt's own date. Anyone calling the API directly could date an attempt 60 days ahead: it was accepted, got the full late bonus and mastered the problem (88.8) on the day of the first solve. The app never sends a date, so only direct calls could do it, but the backend is the source of truth for mastery.
**Rejected.**
- **Dropping `attempted_at` from the API:** backfilling old solves and the tests rely on backdating.
- **A tolerance of a whole day:** that is what let `client_date` open tomorrow's redo; 5 minutes covers clock drift.
**Left as is, for the user to decide.** A backdated attempt on any problem, mastered or not, is accepted and slots into the middle of the history: the replay recomputes the weight with it in date order. See the step B report.

### 77. A session never shows a problem's patterns or topic tags

**What.** In a session, the opened problem's header line shows only the difficulty and the link to the source (LeetCode, DataLemur); the comma-separated list of patterns or fetched topic tags is gone. The problem picker in the session no longer shows a tag column either. There is no reveal button. Cleanup in the same files: the picker's unused `listLabel` and `isFiltered` props and the `tabConfig` helper are gone, so the panel passes the picker only what it renders; the header looks the source link up once instead of three times. The data is untouched: `patterns` and `fetched_tags` stay in the database and the API, and the mastery map, Patterns page, grouping and classification still use them.
**Why.** The user found that every problem opened in a session showed its patterns whether they wanted them or not. Seeing "Two pointers" before starting gives the approach away, so "unaided" and "pattern only" stop meaning anything when an attempt is logged. Ascent Log already shows no hints, so it should not show topics either; anyone who wants them can open the source link.
**Rejected.**
- **Hide the tags behind a reveal button that logs "pattern only":** the user preferred removing them; one more control for something the source page already offers.
- **Removing the stored tags:** the map, the Patterns page and grouping need them.

### 78. The menu drawer has no homepage link and no "Signed in as" line

**What.** The phone menu drawer ends with Settings and Sign out. The "Ascent Log home" link under Settings and the "Signed in as <name>" line above Sign out are gone. The desktop Account menu loses its "Ascent Log home" item too, so it reads: the account's name, Settings, Sign out. The logo in the top bar still links to the homepage, and the account's name, email and join date stay on the Settings page.
**Why.** The user found both lines out of place: app menus on other sites don't carry a link back to their own homepage (the logo already does that), and the name in the drawer repeats what Settings shows.
**Rejected.**
- **Keeping the homepage link on desktop only:** the same link the user asked to remove, just in another menu; the logo covers it on every screen size.
- **Removing the name at the top of the desktop Account menu:** the user asked about the drawer; a name under an "Account" button tells you which account you're in before you open Settings, and it is not a "Signed in as" line. Easy to remove if the user wants.

### 79. Every API endpoint the app calls is listed in one object: `frontend/src/config/api.ts`

**What.** `ENDPOINTS` in `frontend/src/config/api.ts` names every backend path the frontend calls, grouped the way the backend routers are (`auth`, `account`, `problems`, `attempts`, `redo`, `stats`, `images`, `motivation`, `toolbox`, `health`). A path with an id or a query is a one-line function (`ENDPOINTS.attempts.lock(problemId, today)`); a fixed path is a string. The same file holds the base (`/api`, or `NEXT_PUBLIC_API_URL`) and `apiUrl(path)` for the two places that need a full URL (the export link in Settings and uploaded images in Markdown). `lib/api.ts` keeps the calling: cookies, error messages, the sign-in redirect and the typed `api.*` functions, now with no path strings in it. The query-string helper that `lib/routes.ts` already had moved to `lib/url.ts`, and both files use it, so query encoding is written once. `tests/endpoints.test.mts` pins each built path to the string the old inline code produced.
**Cleanup on the way.** The unused `API_URL` export, the `ACCOUNT_EXPORT_URL` constant and the `imageUrl` wrapper are gone (their callers use `apiUrl` directly), as are the hand-written `URLSearchParams` blocks in `redoQueue`, `listProblems`, `patternStats` and `calibration`. The Redo card built a review-page link by hand; it now uses `problemReviewPath`.
**Why.** The user found it harder to keep track of features as the app grew and asked for one place that shows every endpoint the app requests, as a JavaScript object. The paths were all in `lib/api.ts` already, but mixed into the calling code with three different ways of building query strings.
**Rejected.**
- **A JSON file:** path builders need parameters and encoding, which JSON can't hold; the user asked for a JavaScript object.
- **One wrapper function per endpoint in the config (method, body, types):** that duplicates `lib/api.ts`. The config says where; `lib/api.ts` says how.
- **Putting API paths in `lib/routes.ts`:** those are pages the browser opens, and the middleware imports that file; keeping the two lists apart avoids confusing a page link with an API call.
- **Listing the backend's paths from its OpenAPI schema at build time:** more machinery than one hand-kept object, for 40 paths.

### 80. Every code box shows line numbers, and they are never part of the code

**What.**
- **Code blocks** (the review page, fenced code in Markdown notes, anywhere `codeBlockHtml` renders): each line is a `span.code-line`, numbered by a CSS counter in `::before`. The pre's left padding is the number column; numbers hang into it, so wrapped lines stay under their text, and they stick to the left edge while long lines scroll sideways. The column is as wide as the largest number (`lineNumberWidth`, at least two digits), so it does not jump at line 10.
- **The code editor** (session, edit forms): a number column beside the textarea, its numbers counted from the text (`lineCount`), moved with the textarea's vertical scroll, using the editor's own `.code-editor__layer` class so font, size and line height can't drift from the code's.
- **Changes tab:** each diff line shows its number in the earlier and in this version (`numberDiff`); a removed line has only the first, an added line only the second. Line-through now marks only the removed text, not the numbers.
- The walkthrough already had numbers in its own gutter and is unchanged. Code-surface colours and the font stack are now one set of CSS variables (`--code-font`, `--code-bg`, `--code-line-number`) instead of five repeated literals.
**Why.** The user found code without line numbers confusing, first on the session page, and asked for them on every code box.
**How it stays safe.** The numbers are generated content or `aria-hidden`, `user-select: none` text outside the code, so selecting, the Copy button and the saved code never contain them; `tests/highlight.test.mts` checks the block's text equals the code, and the live checks select and copy it.
**Rejected.**
- **A code editor library (CodeMirror, Monaco):** line numbers alone don't justify a large dependency and a rewrite of the editor and its keyboard handling.
- **Writing the numbers into the code block's text:** Copy and selection would pick them up.
- **A separate number column next to code blocks:** with wrapping, its rows stop lining up with the code's; per-line counters can't drift.
- **CSS counters for the editor:** a textarea has no per-line elements to number.
### 81. A Solved bar is solved out of that difficulty's problems in your catalogue

**What.** On the Logbook, each difficulty bar under Solved is the problems you solved in the period divided by the problems of that difficulty in your catalogue: members of a shared group (NeetCode 150, Blind 75, All SQL) or of your own Manual entries. The count beside it reads "1/412". `GET /stats/activity` returns `total_by_difficulty`; a solved problem outside every group still counts, so the bar never passes 100%. The catalogue filter is `groups.in_users_catalogue()`, which shares `_visible_memberships()` with `groups_for()`.
**Why.** Audit (Logbook): each bar was sized against the biggest of the three solved counts, so one easy solve filled the Easy bar. The user asked for it to be fixed; solved out of available is how LeetCode's profile reads, the reference the user practises on.
**Rejected.**
- **A fixed scale (e.g. 100 problems):** arbitrary, and it overflows.
- **Out of every problem in the database:** that includes other users' manual entries.

### 82. The mastery map leaves out SQL and Manual entries, and "All" is your catalogue

**What.** The Patterns page's filter offers All, NeetCode 150 and Blind 75. `GET /stats/patterns` refuses `all-sql` and `manual-entries` (422, `groups.NOT_ON_MAP`). "All" counts your catalogue (decision 81) without SQL problems, and only your attempts on those problems.
**Why.** The user saw SQL on the map, and SQL problems have no algorithm patterns; Manual entries is a mix of anything. The audit had also flagged that "All" counted every user's problems (Stack showed 3%): it used the whole problems table and every attempt of the user, even on problems outside it.
**Rejected.**
- **Hiding only the "SQL" pattern name:** SQL problems would still sit in "All" and in counts.

## Quick sketch: selection, groups, arrows, colours, tables (December 15)

### 83. The quick sketch works on selections, and draws what DSA explanations draw: directed and weighted edges, tables with indices, pointer labels, colour states

**What.**
- **Select tool and area selection.** Dragging on empty canvas with Select draws a dashed box and selects every shape it touches, plus every line whose two ends are selected, so a dragged-over tree comes with its lines. Shift-click adds or removes one item; Ctrl/Cmd+A selects everything. An area drag never adds a shape; the shape tools still add one per tap.
- **Group actions.** A selection moves as one (relative positions kept; lines join shapes, not points, so they follow), deletes in one step (Delete, or the bin), scales from its top-left corner with the corner handle (positions and sizes together, so an array stays joined; each size stops at its own limit), copies, cuts, pastes and duplicates (Ctrl/Cmd+C, X, V, D; a copy keeps the lines between copied shapes and gets new ids; each paste lands 24 px further on). Arrow keys nudge it 1 px, with Shift one grid step. Each of these is one Undo step; Redo is Ctrl/Cmd+Shift+Z or Ctrl/Cmd+Y.
- **Arrowheads.** A line's `head` is none, end, start or both, set before drawing (in the Line tool's bar) and changeable on existing lines, one or many at once. A one-way arrow may get a one-way arrow back (A→B and B→A in a directed graph); the pair is drawn 5 px apart so both arrows show. A line can also carry a short label (a weight, `next`) beside its middle, with a white halo, and be dashed (a pointer, an optional link).
- **Colours.** Six palette colours (orange, blue, green, red, purple, gray; five since D84) plus none, for shapes, text and lines; each fills softly with a darker outline, and an arrowhead takes its line's colour. A table cell can be tinted on its own (the current DP cell, a path).
- **Tables.** One shape for a matrix, a DP table or an array with indices: rows × columns up to 20, cells typed in the bar (Enter goes down a column, Tab along a row, like a spreadsheet), row and column numbers from 0 drawn outside (togglable).
- **Text.** A free label for pointer names (`i`, `left`, `head`) and short notes.
- **Layers.** Bring to front / send to back (`]` / `[`) reorder shapes; lines always sit under shapes, so a line never cuts through a node.
- **Grid snap** is an optional toggle (off by default): new shapes and dragged shapes land on the 16 px grid the canvas dots show. A single array cell still snaps to its neighbours instead.
- The bar above the canvas is one row that scrolls sideways, so the canvas never jumps when the selection changes (it wrapped onto two or three rows on phones and moved the shapes under the finger).

**Why.** The user found the first version poor: deleting 20 circles meant 20 taps, and directed graphs, colours and tables were missing. They asked for the tool to follow how people draw these pictures, for example in LeetCode solution posts: directed and weighted edges, arrays and DP tables with indices, pointer names, and colour for state (current, visited, in the answer).

**How it is built.** `lib/sketch.ts` became `lib/sketch/`: `model.ts` (types, palette, geometry, hit tests, `itemsInBox`), `edit.ts` (pure edits, each returning a new sketch), `draw.ts` (the one SVG used by the editor and the PNG), `parse.ts` (reading drafts of any version). In `components/sketch/`, `SketchDialog.tsx` keeps the canvas, pointer and keyboard handling; `SketchInspector.tsx` is the bar for the selection; `useSketchHistory.ts` is Undo/Redo; `selection.ts` the selection state; `clipboard.ts` the copy buffer, kept for the page so a part can be pasted into the next sketch. `tests/sketch.test.mts` has 12 new tests (24 in all).

**Old drafts.** Drafts saved before this change still load: `mark: true` becomes orange, `arrow: true` becomes a head at the end, a missing `head`, `color`, `size` or `label` keeps the old look. A test loads an old draft, and a browser check opens the dialog on one.

**Rejected.**
- **A drawing library (Excalidraw, tldraw, Konva):** still the D56 reasons; the selection, groups and tables here are about 1,700 lines (model, edits, drawing, editor) that we own and test.
- **Lines with free end points (an arrow to nowhere):** lines stay shape-to-shape so they follow moves and scaling; a pointer is drawn as a text label with a line to the cell.
- **Any colour (a colour picker):** six fixed colours keep pictures readable and consistent, and work on the white canvas the notes get.
- **A table made of separate squares:** rows, columns and indices would have to be kept in step by hand; one table shape resizes and keeps each value in its row and column.
- **Grid snap always on** (D56 rejected it): it stays a toggle, off by default, because trees look wrong on a coarse grid.
- **A wrapping selection bar:** it changed height with the selection and moved the canvas.

## Quick sketch: five highlight colours (December 15)

### 84. The sketch palette is five highlight colours: gray is dropped

**What.** The palette is orange, blue, green, red and purple, plus no colour. Gray is gone from `COLORS` in `lib/sketch/model.ts`, so it is gone from the swatches, the arrowhead markers and the stored-draft check in one place. A draft saved with gray reads as no colour (black on white). The "No colour" swatch now takes `INK` and `PAPER` from the model instead of repeating their hex values.

**Why.** The user asked for several highlight colours instead of the one orange highlight, then settled on three to five: enough to show states (current, visited, in the answer), not a paint box. D83 had already turned the highlight into a palette of six, so this trims that palette instead of adding a second colour system. Gray was the one that does not read as a highlight: on a white canvas it looks like a disabled shape.

**Rejected.**
- **A separate highlight control beside the shape colours:** two colour systems for the same idea, more code, and two places to keep in step.
- **Ten to sixteen colours:** the user's first idea, withdrawn for three to five.
- **Keeping gray and dropping another:** each of the other five is a common state colour in solution diagrams; gray is not a highlight.
- **Mapping a stored gray to another colour:** gray meant "muted", and no colour is the closest look left.

## Finding problems by pattern (December 15)

### 85. Problems can be found by pattern: a filter that runs before paging, and a search that matches pattern names

**What.**
- **Filter:** `GET /problems/?pattern=` keeps only problems with that pattern, ignoring case and punctuation ("two pointers" = "Two Pointers"). It runs with the difficulty and group filters, before the search ranks and before `skip`/`limit` page, so every match is on some page. The Problems page has a pattern dropdown beside the group filter ("All patterns", then the names), and the pattern is part of the problems query key, so each filter combination is cached on its own.
- **Pattern names:** `GET /problems/patterns?group=` lists the pattern names in the user's catalogue (shared groups and their own manual entries, `groups.in_users_catalogue`), or in one group of it, A to Z, each name once. `ENDPOINTS.problems.patterns`, `api.listPatterns`, `usePatterns`.
- **Search:** typing a pattern name in any problem search (Problems page and the session picker) also finds problems whose pattern matches, after every title match (`search.PATTERN` tier). A pattern name must match exactly, by its start ("sliding") or by word starts ("pointer two"); no typos and no letters inside a word, so "help" doesn't list every Heap problem.
- The Problems table's Pattern column shows all of a problem's patterns (with the full list on hover), not only the first, so a row found through its second pattern shows why.
**Why.** The user couldn't find problems by pattern. Search only scored titles and slugs. The old `pattern` parameter was exact and case-sensitive, nothing in the app sent it, and it filtered each page after paging, so a page could come back short or empty while matches sat on later pages.
**Spoilers.** A session still never shows a problem's patterns (decision 77): the session picker's rows and the opened problem show no tags. Searching a pattern in the picker is the user choosing to practise that pattern, not the app revealing one.
**Rejected.**
- **Filtering in SQL on the JSON column:** SQLite (tests) and Postgres need different JSON operators; the catalogue is a few thousand rows, already scanned in Python by the search.
- **Typo-tolerant pattern matching:** pattern names are short and shared by hundreds of problems, so one typo would pull in a whole unrelated pattern.
- **Mixing pattern matches in with title matches:** a problem named in the query should stay on top.
- **A pattern filter in the session picker:** the search already finds a pattern there, and a dropdown of patterns next to the problems would sit against decision 77.
- **Taking the pattern list from `GET /stats/patterns`:** it needs a sign-in, refuses SQL and Manual entries, and computes mastery the list doesn't need.

## Refactor review of D77 to D85 (December 15)

### 86. One owner for each rule the review found written twice; no behaviour change

**What.** A review of the merges for decisions 77 to 85 (session tags, menu, API endpoints, line numbers, Solved bars, map filters, quick sketch, five-colour palette, finding problems by pattern). D77, D78, D79, D80, D84 and D85 needed nothing. Changes:
- **Map groups:** which groups the mastery map leaves out was written in the backend (`groups.NOT_ON_MAP`) and again as slugs in the Patterns page. `GET /problems/groups` now sends `on_map` per group, and `GroupSelect` takes `mapOnly` instead of a list of slugs. The Patterns page's copy, which also sat between its imports, is gone.
- **Solved bars:** the server already keeps solved ≤ total (D81); the bar no longer clamps it a second time.
- **Sketch:** the four arrowhead names were listed in `model.ts` (`ARROW_HEADS`, unused) and again in `parse.ts`; reading a stored line now checks against `ARROW_HEADS`. The unused `ShapeKind` type is removed. The five `add…` edits share one `withShape` helper, and the dialog's two "select this shape (and table cell)" lines share `selectOnly`.
- The old `/manual-entry` redirect uses `ROUTES.addProblem` instead of a typed path.
**Why.** The user wants an automatic refactor review after every change and less code than AI tends to write: a rule written in two places drifts apart (as D73 found for the map).
**Rejected.**
- **Splitting `SketchDialog.tsx` (about 470 lines) further:** its parts already sit in `selection`, `clipboard`, `useSketchHistory` and `SketchInspector`; what is left is the pointer and key handling that shares the dialog's state, and splitting it would pass that state through more props without removing code.
- **Removing exports used only inside their own sketch module:** they are part of the module's tested surface through `index.ts`; making them private changes no behaviour and only churns imports.
- **Making `search.rank` take only four-column rows (D85):** the app always sends the patterns column, but the tests build three-column title rows throughout; the optional column costs one `*rest` and keeps those tests readable.

## Session timers kept by the server (December 15)

### 87. The intake and solve timers are a server clock; the time logged comes from it, never from the browser

**What.**
- **Server clock:** `session_timers` (one row per user, migration `20261215_session_timers`) holds the problem, the phase (`idle` = paused, `intake`, `solve`), the seconds banked in each phase and `running_since`, the server moment the running phase started. `services/session_clock.py`: time in a running phase is its banked seconds plus now minus `running_since`; a move or a pause banks the running stretch first. Nothing ticks.
- **Endpoints:** `GET /session-timer` (the clock at that moment, or null), `PUT /session-timer {problem_id, phase}` (start, move on to solve, pause, resume; the server stamps the moment, and another problem starts a new clock from 0:00), `DELETE /session-timer` (reset). `POST /attempts/` takes `intake_seconds`/`solve_seconds` from the clock for that problem and deletes it in the same commit; with no clock for that problem it logs 0:00. A redo-locked attempt is refused before that, so its clock keeps running.
- **No browser durations:** `AttemptCreate` and `AttemptUpdate` no longer have `intake_seconds`/`solve_seconds`; a request that sends them has them ignored. `AttemptOut` still returns them.
- **Session page:** the timers left the local draft (an old draft keeps its notes; its phase and seconds are dropped). `useSessionTimer(problemId)` reads the clock with React Query (`qk.sessionTimer`, asked again whenever the tab comes back) and shows `lib/sessionClock.ts` `shownClock`: the server's seconds plus the time since they arrived, while a phase runs. The one-second interval only redraws. The buttons are requests (disabled while one is on its way); a failure shows "Timer: …" in the bar. The draft's 2-second save while a timer ran is gone: the draft no longer changes every second.

**Why.** The user reported that the countdowns stopped when they left the session page. The page counted by adding 1 to the draft each second from a `setInterval` in the page, so leaving the page stopped it, and a background tab (LeetCode open in front, which is how the app is used) slowed it. The user then asked for requests when a problem starts and ends, with the server's timestamps deciding the time, so that changing what the page shows (or local storage) cannot change the time an attempt records.

**Rejected.**
- **A start time in the local draft:** fixes leaving the page, but the browser would still decide the time logged, and the user asked for the server to.
- **The browser sending timestamps:** the device clock can be wrong or changed; the server stamps every move instead.
- **One clock per problem:** the session page works on one problem at a time; one row per user also keeps two tabs or two devices on the same clock.
- **Automatic phase changes when a budget runs out:** the 5-minute intake budget and 20-minute solve cap stay soft (the bar turns red and offers "mark unresolved"); time over them keeps counting.
- **Keeping the duration fields on edits for corrections:** nothing in the app edits them, and the user asked that the logged time be the server's.

## Quick sketch: moving a group from anywhere inside its frame (December 15)

### 88. A press anywhere inside a selected group's frame moves the whole group; outside the frame clears it

**What.**
- **The rule:** with the Select tool and two or more shapes selected, a press anywhere inside the frame drawn around them (the empty space between shapes, a line, a selected or unselected shape, the frame's margin) grabs the whole selection and moves it. A press outside the frame clears the selection and starts an area selection, as before. A finger gets 8 px of slack around the frame, as it already does for shapes.
- **One box for both:** `lib/sketch/edit.ts` `groupFrame(sketch, ids)` is the frame (the shapes' box plus `GROUP_PAD` = 8, or null for fewer than two shapes) and `insideGroup(...)` hit-tests it. The dialog draws the frame from `groupFrame` and tests presses with `insideGroup`, so what you see and what grabs cannot drift apart. The resize handle uses `GROUP_PAD` instead of a typed 8.
- **Unchanged:** the resize handle is checked first, so it still scales. Shift-click still adds or removes one item (it skips the group grab). A single selected shape has no frame and keeps its own hit test, so single-shape moves, table cells and a lone selected line behave as before. Double-click still edits the label of the shape under the pointer. Other tools (Circle, Square, Line…) still add or join shapes inside the frame; only Select grabs.
- **Moving:** the group move moves the selected shapes once each through `moveShapes`; lines follow their ends, so nothing is moved twice. The frame shows a move cursor.

**Why.** The user selected a subtree (several nodes and their lines) and could only drag it by pressing exactly on a node. Pressing the empty space inside the selection, or a line between nodes, cleared the selection: the press handler only knew shapes, then lines (which selected that one line alone), then empty canvas (which started a new area selection and dropped the old one). The user asked for a strict rule: inside the selection moves the group, outside clears it.

**Rejected.**
- **Grabbing only on selected items (nodes and selected lines):** still misses the empty space between nodes, which is where the user pressed.
- **Letting an unselected shape inside the frame take the press:** breaks the strict rule; to pick one shape out of a group, click outside first or Shift-click.
- **A grab inside the frame in every tool:** Circle, Square, Table and Text add a shape where you tap; taking those taps would stop you drawing next to a selected group.

## Quick sketch: typing into the selected shape or table cell (December 15)

### 89. With one shape, line or table cell selected, a typed character replaces its value, as in a spreadsheet cell

**What.**
- **The rule:** with exactly one circle, square, text, line or table cell selected and no text field focused, a key that types a character (a digit, a letter, a sign, Space, an AltGr character such as `@`) replaces that item's value and moves focus into the inspector's value field, so the rest of the word goes on there. Enter or F2 opens the field with the value kept and the cursor at its end. In the field, Enter finishes and hands the keys back to the canvas, so the next key replaces again; in a table, Enter and Tab move to the next cell (down a column, along a row) and select its value, so typing replaces it. A dead key or an input method (`ê`, `你`) clears the value and lets the browser write the composed character into the field.
- **Where:** `components/sketch/typeToEdit.ts` holds the pure rules: `keyIntent` (which keys type, open or are left alone), `editValue` (the one value the selection has, or null) and `writeValue`. The dialog's key handler asks them before its shortcuts. The "one Undo step per round of typing" state moved from the inspector up to the dialog (`typed`), so a round started by a key on the canvas and carried on in the field is one Undo step, and a new key on the canvas starts a new round.
- **Shortcuts unchanged:** Ctrl/Cmd+Z, Y, C, X, V, D and A; Delete and Backspace (remove the selection); arrows (nudge); Escape; `[` and `]` (send to back, bring to front). Ctrl+Alt is read as AltGr, a character, so Belgian and French keyboards can type `@`, `#` and `€`. Enter and Space on a focused button still press the button. Inside any text field (the value field, the notes editor) keys are plain text entry; the canvas handler already skips focused inputs.
- **Nothing ambiguous:** with several items selected, a table with no cell picked, or nothing selected, characters do nothing.
- The settings page's shortcut list names the new keys.

**Why.** The user had to click into the Value field before every value, which is slow when filling a tree's nodes or a DP table. They asked for Excel's behaviour: type on the selected cell and the value goes in.

**Rejected.**
- **Typing `[` or `]` as the first character:** they already reorder shapes and are listed in the shortcuts; inside the field, once typing has started, they type normally. A value that starts with a bracket is typed after Enter or a click into the field.
- **Delete or Backspace clearing the value instead of removing the shape (as Excel does):** they remove the selection today, which the user relies on; a value is cleared by typing over it or in the field.
- **Appending the key to the old value:** a spreadsheet replaces; Enter or F2 is there to append.
- **Writing the same text into every selected shape:** ambiguous, as the goal said; multi-selection ignores characters.
- **Escape reverting the round of typing:** Escape already blurs the field, deselects, then closes; Ctrl/Cmd+Z after it takes the round back in one step.

## Quick sketch: lines of their own (December 15)

### 90. A line's end is a shape or a point, so a line can stand alone, point at a shape, or join two shapes

**What.**
- **Model:** each end of a line has exactly one of a shape (`from` / `to`, as before) or its own point (`fromPoint` / `toPoint`). No hidden shapes stand in for free ends. Lines saved before keep their two shapes and read back unchanged; a stored end that is neither a shape still there nor a valid point drops that line, as a missing shape always did.
- **Drawing with Line:** tap two shapes to join them, as before. Press on empty space: a flat line 96 px long appears there, with the arrowhead picked in the toolbar; drag instead of tapping and its other end follows the pointer. A drag that ends on a shape joins that end to it.
- **Turning and stretching:** one selected line shows a round handle at each end (a 14 px ring a finger can find). Dragging a handle moves that end anywhere, which turns, flips or stretches the line. Let go on a shape and the end joins it (outlined while you hover); let go on space and it is a point. An end never joins the shape at the line's other end.
- **Straight lines:** a dragged end within 6 degrees of flat, upright or 45 degrees settles on it; Shift settles it always. Snap puts ends on the grid.
- **Everything else a line has:** arrowheads (none, start, end, both), colour, label and dashes work the same through the inspector. A line with a free end moves when you drag it, moves and scales with a group (`moveItems` / `scaleItems`, renamed from `moveShapes` / `scaleShapes` since they now move lines too), is taken by an area drag that crosses it (`segmentTouchesBox`), and is part of a group frame (D88's `groupFrame` now counts free lines). Copy, paste, Duplicate and Delete work on lines; Copy and Duplicate now show for a selected line too. A line copied without its shapes lands as a free line where it was drawn. A sketch of only lines can be inserted into notes, and the export crops around free lines and their arrowheads.
- **Code:** `addLine` (any two ends; two shapes go through `connect` and its rules) and `setLineEnd` in `lib/sketch/edit.ts`; `edgeEnds`, `endOf`, `hasFreeEnd` in `model.ts`; `readEnd` in `parse.ts`; `movableIds` replaces `shapeIds` (shapes plus free lines, the things a move changes).

**Why.** Lines could only join two shapes, so the user could not draw a pointer arrow, a divider or an axis. The user asked for a line drawn on empty space that behaves like every other line and can be turned to any direction, while a tap on a shape still means a connection.

**Rejected.**
- **Invisible point shapes at free ends:** every shape list (layers, area selection, export, the inspector) would need to skip them, and saved sketches would carry fake shapes.
- **A separate Arrow tool:** two tools for one thing; where you press already says which you mean.
- **Rotating with a rotation handle and an angle field:** moving an end already turns, flips and stretches the line in one gesture, and the angle settling gives exact flat, upright and 45 degree lines.
- **Moving a connector between two shapes by dragging its body:** it has no ends of its own; it moves with its shapes, as before. Its handles detach or re-join an end instead.

## Long lists inside sections (December 15)

### 91. A list inside a section scrolls in its own box with a device-sized cap; full-page lists keep the page scroll

**What.** One class, `SECTION_SCROLL` (`components/ui/scrollArea.ts`), caps a list that shares a page with other cards: at most 60% of the screen height and 20rem on a phone, 24rem on a tablet, 28rem on a desktop (about 7, 8 and 10 rows). Past that the list scrolls inside its card. It is used by:
- **Logbook Due:** showed the first 6 queue items and dropped the rest without saying so; it now lists every due redo, with the count in the title ("Due · 100").
- **Logbook Recent ascents:** same, every attempt newest first, with the count.
- **Logbook Calendar, the selected day's list:** had no cap, so a busy day stretched the Calendar card and the whole row.
- **Calibration Recent:** showed 12 of the attempts in no set order behind a fixed 340px box; it now lists every one, newest first, in the shared box.
- **Walkthrough Links (Link mode):** grew with each link below the panes.
- **Session scratchpad:** the whole card scrolled, so with many notes the input scrolled out of sight; now only the notes scroll and the input stays in the card.
Full-page lists keep the page scroll and get no inner box: the Problems table (already paged, 50 a page) and the Redo queue. The Redo Completed tab was cut at 50 without saying so; it now shows every completed redo, and the All tab keeps its five-item preview with "Show all N completed".
The box is `relative` so absolute children (each Due row's `sr-only` mastery label) stay inside its clip; without it they still stretched the page by the list's full height (found in testing: 7355px instead of 1965px with 100 due).
**Why.** The user saw that the pages only look balanced with a handful of entries: with 100 due problems or ascents the Logbook would become very long and lose its layout. A cap tied to the device keeps every card in proportion on phone, tablet and desktop while keeping every entry reachable, instead of hiding entries past an arbitrary count.
**Rejected.**
- **One fixed height in pixels everywhere:** too tall on a phone, too short on a desktop. The user asked for a cap that adapts to the device.
- **Keeping the previews (first 6 or 12) with "see all" links:** Due already links to the queue, but Recent ascents and the Calibration list have no full page to link to, and a silent cut is what the user flagged.
- **Pagination inside the cards:** more controls in a small card for lists people skim; scrolling keeps them one gesture away.
- **Inner scroll boxes on the Problems and Redo pages:** those pages are the list, and two scrollbars on one screen make the page harder to use. The user asked for the page scroll there.
- **`overscroll-contain` on the boxes:** on a phone it would trap the page scroll inside a card once the list ends.

### 92. On a phone, the sketch's colour is one button that opens a small palette

**What.**
- **Phone (under 640px, Tailwind `sm`):** the inspector shows one round button with the current colour (or a mixed dot when the selected shapes differ). Tapping it opens a small 3×2 palette under it, the same six choices as before: No colour, Orange, Blue, Green, Red, Purple, with the current one ringed and focused. Picking a colour applies it, closes the palette and puts focus back on the button. A tap outside closes it with no change; Escape closes only the palette, not the dialog. The palette is placed on screen (moved sideways at the edges, above the button when there is no room below) and follows the button when the bar scrolls or the screen turns. Buttons are 40px and swatches 44px, for fingers.
- **Tablet and desktop (640px and up):** unchanged: every colour sits in the bar, one click each.
- **Where:** `components/sketch/ColorPicker.tsx` replaces the inspector's `Swatches` and serves every colour control (shape, line, cell colour). The pure placement rule is `components/sketch/placePopup.ts`, tested in `tests/placePopup.test.mts`. The palette renders in a portal on `document.body`, because the inspector bar scrolls sideways and would clip it.
- No change to the colour system or to saved sketches: the same `ColorKey` values are written.

**Why.** On a phone, the six swatches made the inspector bar long enough that the user had to scroll it to reach everything. They asked for a Paint-style colour box: see only the current colour, tap it to see the rest, pick one and the box goes away.

**Rejected.**
- **The popup on desktop too:** the user said desktop is fine, and there one click beats two.
- **A native `<select>` or `<input type="color">`:** a select cannot show swatches, and a colour input allows any colour, not the palette.
- **Closing the palette on scroll:** the bar scrolls sideways while the palette is open (the browser scrolls the button into view), so the palette moves with it instead.
- **Wrapping the inspector onto two lines on phones:** the canvas would jump in height each time the selection changes. Not done here: the other controls (layer order, copy, duplicate, delete) still make the bar scroll on a phone.

## Walkthrough: exact code pieces, stepping and hiding code (December 15)

### 93. A walkthrough link can point at any piece of the code, Review steps through links with Previous / Next, and the code can hide or show only the selected code

**What.**
- **Pieces of code.** A link's explanation span now points at whole lines (as before), at exact pieces of the code (`ranges`: `code[start:end]`, any run of characters, a variable, part of a line or several lines), or both. In Link mode you select code the way you select text: a mouse drag adds the piece at once; on touch, or with the keyboard, the bar shows a `+ "piece"` button. Selecting the same piece again removes it; a piece touching or overlapping one already picked merges with it. A whole line is a tap on its line number (or Enter on the line). Pieces are drawn inside highlight.js's token spans, so syntax colours stay, and only the piece is marked, not its line.
- **Stored shape.** `CodeLink.ranges: [{start, end, quote, before, after}]`, `lines` now defaults to `[]`; a link needs at least one of the two. The server checks each piece against the code, sorts them, refuses overlapping pieces within one link, and fills `before` / `after` (16 characters of code on each side) itself. Links saved earlier have no `ranges` and read as `[]`: nothing to migrate, they keep working. Indexes are UTF-16 units on both sides (the backend counts like the browser), so an emoji before a piece doesn't shift it.
- **When the code changes.** A piece moves only to a copy of its text in the same surroundings: both sides unchanged, else one side; among several such copies, the one at its old index; otherwise it is dropped, not guessed. With no surroundings left it goes to the only copy of its text, if there is exactly one. A link that loses all its code is dropped; the explanation side moves as before. The same rule runs in `lib/codeLinks.ts` (the draft) and `services/code_links.py` (the authority), so redo copies and solution versions, which already carry `code_links` through the reanchor, carry pieces too.
- **Previous / Next.** In Review, a sticky bar under the panes shows the active part's words and what it points at, with Previous and Next (Start before the first). Steps follow the explanation's order. Each step lights its span and its code, and scrolls the code pane to its first piece (or first line). Stacked on a phone, it keeps the code in view above the bar; on desktop it also brings the span into view in the explanation pane. `scrollIntoView({block: "nearest"})` with `scroll-margin` moves the pane first and the page only when the pane can't show it; smooth unless the user asks for reduced motion. ← / → step and Esc clears, but only while focus is inside the walkthrough and not in a field, so selecting or typing is never taken over. Previous is off on the first part and Next on the last. With no links the bar is not shown; the hint says to switch to Link. Tapping a linked piece in the code lights its part of the explanation, and tapping a span still lights its code, as before.
- **All / Hide / Only.** Next to the code. Hide leaves the selected code out of the page, each run replaced by a `⋯`; Only leaves out everything else, and lines with nothing selected fold into rows like "Lines 7–48 hidden" (tapping one shows all). "Selected" is the active step (or the tapped line's links) in Review, the link being made in Link, else every linked piece. Line numbers and offsets stay those of the code, and a selection made around a hidden run still maps to the right characters (`data-len`). It is display only: the code and links are never changed. Hide and Only are disabled when nothing is selected.
- **No link count.** The Walkthrough tab on the review page and the Walkthrough button in a session no longer show " · N".

**Why.** The user found the walkthrough not very helpful yet: what matters is often one variable or an expression, not a whole line, and selecting code should feel like selecting text. They asked for the Previous / Next review proposed earlier, informed by similar tools, and for a toggle near the code that hides the selected code or everything but it (recall practice). They asked why the links were counted; the count told them nothing.
Inspiration, from the tools' own pages: CodeTour (Microsoft) steps through a tour with Previous / Next, each step tied to a file, a line or a selection, with keyboard shortcuts; Code Hike's scrollycoding steps through prose and moves the code with it, with `mark` and `focus` annotations for exact ranges. Taken: steps in the text's order, a persistent step bar, exact-range marks, focus on the selected code. Not taken: the steps' own titles and a separate tour list (the explanation is the tour).

**Rejected.**
- **Pieces as (line, column) pairs:** two numbers per end to keep in step with edits, and multiline pieces get awkward; character offsets are what the browser's selection and the explanation side already use.
- **Pieces as whole tokens from highlight.js:** the user asked for any run of characters, like text selection; tokens split `nums[i]` in three.
- **Moving a piece to the copy of its text nearest its old index:** with `i` or `n` that silently lands on the wrong variable. Dropping it is visible; a wrong mark is not.
- **Drawing the code selection as a mark while dragging:** redrawing the line drops the browser's own selection. Lines' HTML is memoized so a render that doesn't change a line leaves its DOM alone.
- **Dimming instead of hiding:** the user asked for the code to disappear; dimmed code can still be read.
- **Stepping in the order links were made, or a step counter ("2 of 3"):** the explanation's order is the order the reasoning goes; the count was what the user asked to remove.
- **Scrolling the page on every step:** jumps the whole page when only the code pane needs to move.

## Quick sketch: line ends join a shape near them (December 15)

### 94. A dragged line end joins the shape within reach of its outline; Ctrl/Cmd keeps it free

**What.**
- **Reach:** a line end you drag (a fresh line drawn from empty space, or a selected line's round handle) joins a shape when you let go on it or within 14 px of its outline (22 px with a finger). A shape under the pointer wins, the top-most first; otherwise the nearest one. Before, D90 joined only when the pointer was exactly on the shape.
- **You see it before letting go:** within reach, the end already sits on the shape's outline and the shape is outlined, so what you see while dragging is what you get. Let go and the line stays joined and follows the shape, as in D90.
- **Opt-out:** hold Ctrl (⌘ on a Mac) while dragging and the end stays a free point even next to a shape. Drag a joined end away from the shape to free it again, as before.
- **Unchanged:** angles stay free (flat, upright and 45° settle only within 6°, or always with Shift, D90); an end never joins the shape at the line's other end; tapping two shapes with Line still joins them; the start of a line drawn on empty space stays a point.
- **Shortcuts list:** Settings → Keyboard shortcuts now lists Shift (keep a dragged end flat, upright or 45°, already in D90 but never listed) and Ctrl/⌘ (keep it off a nearby shape).
- **Code:** `joinTargetAt`, `distanceToShape`, `JOIN_REACH`, `JOIN_REACH_TOUCH` in `lib/sketch/bind.ts`, pure and unit-tested (`tests/sketchBind.test.mts`). The editor joins during the drag (`dragEnd`), so `onPointerUp` no longer repeats the lookup.

**Why.** The user approved line ends that snap to a shape when dragged near one, so nobody has to hunt for the exact pixels of a small circle, and gave freedom to add what similar tools do. Excalidraw binds an arrow end dragged to a shape and lets you hold Ctrl/Cmd while creating or dragging the end to keep it unbound (its keyboard help, and maintainers in excalidraw issue #10538). tldraw binds an arrow dragged onto a shape and, unless you pause on a point, aims it at the shape's centre and stops it at the edge (tldraw.dev, Arrow binding options), which is how Ascent Log lines already meet a shape. Ascent Log takes the same pattern on its own small scale.

**Rejected.**
- **Fixed connection points (top, right, bottom, left):** more handles on small nodes, and the line already meets the outline on the way to the shape's centre, which is what tree and graph sketches need.
- **Snapping the start of a line drawn near a shape:** a press on empty space draws a free line (D90); taking presses near shapes would make it harder to draw a pointer arrow next to a node.
- **Alt as the opt-out key:** Ctrl/⌘ is what Excalidraw uses for the same thing, so people who know it find it where they expect.
- **A setting to turn joining off:** one more control for something a held key already covers per drag.
- **A larger reach:** 14 px is about a third of a node's diameter, so an end let go between two close nodes still goes to the nearer one and a free arrow can still point at a shape from a short distance.
