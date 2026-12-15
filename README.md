# Ascent Log — LeetCode Practice Tracker

**Methodology-driven practice tracker** for LeetCode / NeetCode 150. Not a generic "mark as solved" dashboard — the digital backbone of a deliberate-practice protocol with tiered hint ladders, dual timers, and redo scheduling by *need*, not guilt.

Stack: **Next.js 14** (frontend) + **FastAPI** (backend) + **PostgreSQL 16** (docker) or **SQLite** (local, zero-setup). Single-user local first; auth intentionally deferred.

---

## RUN IT — 1 command (no Docker needed)

```bash
chmod +x dev.sh && ./dev.sh
# → Frontend http://localhost:3000
# → Backend  http://localhost:8000/docs
# → Health   curl http://localhost:8000/health
# logs: tail -f backend.log frontend.log
# stop: ./stop.sh    (or Ctrl+C if run manually)
```

`dev.sh` does everything: creates `backend/.venv`, `pip install`, downloads and seeds the complete LeetCode dataset into `dev.db` (SQLite), starts backend + frontend, and waits for health. The NeetCode 150 problems remain available as a curated list; all other imported problems are in LeetCode Practice. Uses Node 20 via `nvm` if available.

**Manual alternative (same, step-by-step):**
```bash
# backend
cd backend && python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
DATABASE_URL=sqlite:////home/asaph/AsaphProjects/LeetCodeDataBase/dev.db python seed_database.py
DATABASE_URL=sqlite:////home/asaph/AsaphProjects/LeetCodeDataBase/dev.db uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload &

# frontend (in another terminal)
cd frontend
npm install
echo "NEXT_PUBLIC_API_URL=http://localhost:8000" > .env.local
npm run dev   # http://localhost:3000
```

**Tests:** `cd backend && pytest` for the API; `cd frontend && npm test` for the source parsers and the quick sketch model (Node's own test runner, no framework), plus `npx tsc --noEmit`, `npm run lint` and `npm run build`.

**Docker (Postgres) — if you prefer:**
```bash
# if you see "permission denied while trying to connect to the docker API":
#   sudo docker compose up --build
#   or: sudo usermod -aG docker $USER && newgrp docker
./run-docker.sh
# same as: docker compose up --build -d && docker compose exec backend python seed_database.py
# frontend http://localhost:3000  backend http://localhost:8000/docs
```

---

## The methodology this app encodes

Every attempt is graded by **which tier of the hint ladder was needed**, not pass/fail:

| Tier | Meaning | Redo interval |
|------|---------|---------------|
| **T0** | Solved from understanding alone, no hint | 14 days |
| **T1** | Needed pattern tag only (e.g. "Sliding Window") | 14 days |
| **T2** | Needed one hint sentence / key insight | 7 days |
| **T3** | Watched approach video up to statement, then coded alone | 3d + 10d |
| **T4** | Needed full solution, transcribed with narration | 3d + 10d |

How the redo schedule follows your history:
* **T3–T4 pair:** logging the 3-day redo closes only that one. The 10-day follow-up stays as your next review; the new attempt adds a redo only if it falls before the follow-up (for example when the 3-day redo went badly). A follow-up that is already past is replaced.
* **Clean streak:** each clean solve (solved at T0–T1) in a row spaces the next redo further out: 1× the interval, then 2×, 3×, at most 4×, and never more than 60 days.
* **Snooze limit:** each snooze is capped by tier (7d / 5d / 3d), and a problem can be snoozed **3 times in total** across its pending redos. Logging an attempt starts the count over.

Mastery (`backend/app/services/mastery.py`, mirrored in `frontend/src/lib/mastery.ts`):
* Each problem has a **weight from 0 to 100**. Every logged attempt does `new = old + r × (1 − old/100)`, with r = 60 unaided (T0), 45 pattern only (T1), 30 one hint (T2), 15 video (T3), 10 full solution (T4), and 0 when unsolved.
* A good solve (T0–T2) done after its redo was due gets a small bonus: +3% of r per day late, at most +20%. Weak outcomes never get it.
* **Mastered** = weight ≥ 80 **and** the latest attempt was T0–T2. Unaided twice: 60 → 84, mastered. Full, full, unaided, unaided: 10 → 19 → 67.6 → 87.04, mastered. Full, full, unaided, full: 70.84, not mastered.
* Mastering a problem closes all its pending redos. Confidence never changes the weight; it only feeds Calibration.
* While a problem has a redo that is not yet due, you can open and practise it, but the backend refuses to log it (409 `redo_locked`) and the session page shows a toast and a locked button.

Mastery map (`backend/app/services/mastery_map.py`, Insights → Mastery map):
* Each pattern counts `min(problems, 100)` problems. Six fixed rings need 5, 10, 20, 40, 80 and 100% of that count, rounded down; a ring that adds no new problem is skipped (a 1-problem pattern has only the outer ring).
* A problem counts as 1 once it has been mastered. Inside the current ring the curve moves in even steps; passed rings are stored and stay passed, even when a pattern gains problems.
* Hover shows the raw mastery: the average of the problems' peak weights, untried ones as 0. It never moves the curve. The toolbox is not part of the map or the weights.
* Every number above, and the weight and redo numbers, lives in `backend/app/core/mastery_config.py`.

Two clocks run **independently** per attempt:
* **Intake** — reading + extracting Input / Output / Constraints / Examples
* **Solve** — from finished intake to working code

Wrong-answer / TLE → exactly **2 debug attempts (~5 min each)** before Tier 4. Tier 4 soft **20-min cap** → “unresolved — revisit tomorrow” is first-class, not failure. Missed days **shift forward**, never reset. **No streak-shaming UI.**

**Practice streak:** the Logbook shows how many days in a row you worked on a problem: a logged attempt with any outcome, or a session you started (pressing Start). Solving is not required and there is no minimum time. A day that is not over yet never shows the streak as broken (`GET /stats/streak`, decision 54).

---

## Data model

```sql
problems(id, title, leetcode_url, difficulty, patterns[] JSON, constraints_text, created_at)
attempts(id, problem_id FK, attempted_at, mode, intake_seconds, solve_seconds, tier_reached 0-4, debug_attempts_count, outcome, brute_force_notes, optimized_approach_notes, thinking_log JSONB, confidence_before 1-5, code_submission)
redo_schedule(id, attempt_id FK, due_date, completed_at, tier_at_creation)
```

## Backend (FastAPI) — `backend/app/`

* `database.py:12` engine with `pool_pre_ping` + `wait_for_db()` retry (fixes `could not translate host name "db"` race)
* `main.py:9` startup `wait_for_db` + `create_all` retry (no crash on cold start)
* `routers/attempts.py:12` `compute_redo_dates()` auto-creates redo rows
* `routers/attempts.py:71` `POST /attempts/{id}/debug-attempt` 2-try cap
* `routers/redo.py:10` `GET /redo-queue` sorted tier desc
* `routers/stats.py:12` decay `rate*exp(-days/45)`, `stats.py:49` calibration

Swagger: `http://localhost:8000/docs`  Health: `/health`

## Frontend (Next.js, field-journal aesthetic)

*Not a SaaS dashboard.* Paper `#FDFBF7`, restrained tier tints, no green squares.

* **Session** (`/session`) — dual timers, intake gate (Input/Output/Constraints/Examples must be filled before Solve), scratchpad `thinking_log`, Tier selector, debug 2/2, T4 20-min cap surfaces “unresolved” equally.
* **Problems** (`/problems`) — approach diff brute vs optimized side-by-side.
* **Patterns** (`/patterns`) — SVG radar `decay_score`, faded = forgotten.
* **Redo** (`/redo`) — to-do not debt, snooze = shift forward (3 snoozes per problem).
* **Calibration** (`/calibration`) — scatter confidence vs tier + correlation.
* **Logbook** (`/`) — overview.

---

## Troubleshooting — errors you saw

**`FATAL: database "leetcode" does not exist`**
→ healthcheck used `pg_isready -U leetcode` (defaults to DB `leetcode`). Fixed to `pg_isready -U leetcode -d leetcode_tracker` (`docker-compose.yml:10`). If you still see it: `docker compose down -v && docker compose up --build`

**`psycopg2.OperationalError: could not translate host name "db"`**
→ backend started before DB DNS ready + `create_all` crashed process. Fixed with `wait_for_db` retry + `restart: unless-stopped` + `depends_on: condition: service_healthy` + `start_period:10s`. Local dev now uses SQLite (`dev.db`) so no Postgres needed. Use `./dev.sh`.

**`permission denied while trying to connect to the docker API`**
→ user not in `docker` group. Fix:
```bash
sudo usermod -aG docker $USER && newgrp docker
# or just use sudo:
sudo docker compose up --build
# or use no-Docker: ./dev.sh
```

**`next: not found` / Node 26 build hang**
→ project needs Node 20 (Next 14). `dev.sh` auto `nvm use 20`. Manual: `nvm install 20 && nvm use 20 && npm install`.

---

## API examples

```bash
curl -s http://localhost:8000/health
curl -s "http://localhost:8000/problems/?limit=2" | head

curl -X POST http://localhost:8000/attempts/ -H "Content-Type: application/json" -d '{
  "problem_id": 1, "mode": "neetcode_learning",
  "intake_seconds": 90, "solve_seconds": 480,
  "tier_reached": 2, "outcome": "solved",
  "brute_force_notes": "O(n^2)", "optimized_approach_notes": "hashmap O(n)",
  "thinking_log": [{"timestamp":"2026-08-30T00:00:00Z","note":"try two pointers"}],
  "confidence_before": 3, "code_submission": "def twoSum(...):"
}'

curl -X POST http://localhost:8000/attempts/1/debug-attempt
curl -s http://localhost:8000/redo-queue/ | head
curl -s http://localhost:8000/stats/patterns | head
curl -s http://localhost:8000/stats/calibration | head
```

## Project layout

```
LeetCodeDataBase/
  dev.sh / stop.sh / run-docker.sh / Makefile
  docker-compose.yml  # db healthcheck fixed, backend wait_for_db
  .env / .env.example # sqlite default for local
  backend/
    app/{main,database,models,schemas,routers/*}.py
    seed_database.py  # --force reseeds 150
    requirements.txt
  frontend/
    src/app/{page,session,redo,problems,patterns,calibration}/
    src/components/{Nav,TierBadge}.tsx
    src/lib/api.ts
```

## Build order

1. Postgres schema + FastAPI CRUD + seed 150
2. Session view dual timers + intake gate
3. Redo queue
4. Approach diff
5. Pattern radar + calibration

*No streak flames, XP, badges — only deliberate practice. The one streak counts days worked, not solves.*
# Ascent-Log
