"""Every number behind mastery, redos and the mastery map, in one place.

Tune these from real usage later. Nothing else in the backend hard-codes them.
The frontend keeps a copy of the weight rules in frontend/src/lib/mastery.ts
(it only previews the "Final submission" label); keep the two in step.
The map's rings are computed here and sent to the frontend ready to draw.
"""

# --- Wrong tries (routers/attempts.py, session page) ------------------------
# "Mark wrong" tries allowed in one attempt before it escalates to Tier 4.
# The cap is per attempt; the problem's earlier wrong tries are kept on their
# attempts and summed by GET /attempts/history (see docs/DECISIONS.md).
WRONG_TRIES_CAP = 2

# --- Problem weight (services/mastery.py) -----------------------------------
# Step r for the help you needed. An attempt you did not solve earns 0.
STEP_BY_TIER = {
    0: 60.0,  # Unaided
    1: 45.0,  # Pattern only
    2: 30.0,  # One hint
    3: 15.0,  # Approach video
    4: 10.0,  # Full solution
}
# Mastered = weight >= MASTERY_THRESHOLD and the latest attempt is a good solve.
MASTERY_THRESHOLD = 80.0
# Late good solve: 1 + GAP_BONUS_PER_DAY per day after the redo was due, at most GAP_BONUS_MAX.
GAP_BONUS_PER_DAY = 0.03
GAP_BONUS_MAX = 1.2

# --- Redo scheduling (routers/attempts.py) ----------------------------------
# Days until the next redo, by tier, after a solve.
REDO_INTERVALS_SOLVED = {0: [14], 1: [14], 2: [7], 3: [3, 10], 4: [3, 10]}
# Days until the next redo, by tier, after an unresolved attempt or giving up.
REDO_INTERVALS_UNRESOLVED = {0: [7], 1: [7], 2: [3], 3: [2, 7], 4: [2, 7]}
# Clean streak: N clean solves in a row multiply the interval by min(N, this).
MAX_STREAK_MULTIPLIER = 4
MAX_CLEAN_INTERVAL_DAYS = 60

# --- Snoozes (routers/redo.py) ----------------------------------------------
# Most days one snooze may push a redo, by the tier it was created at.
SNOOZE_DAY_CAPS = {0: 7, 1: 7, 2: 5, 3: 3, 4: 3}
SNOOZE_DAY_CAP_DEFAULT = 5
# Total snoozes on a problem's pending redos.
MAX_SNOOZES_PER_PROBLEM = 3

# --- Mastery map (services/mastery_map.py) ----------------------------------
# A pattern counts at most this many problems: count = min(problems, cap).
MAP_PROBLEM_CAP = 100
# The rings, as percentages of that count, rounded down. A ring that adds no
# new problem over the ring before it is skipped.
MAP_RING_PERCENTAGES = [5, 10, 20, 40, 80, 100]
# Inside a ring, a problem not mastered yet counts min(peak / MASTERY_THRESHOLD,
# this). Below 1, so only mastered problems pass a ring (decision 72).
MAP_PARTIAL_CREDIT_CAP = 0.9
