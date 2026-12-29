from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, selectinload
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from typing import List, Optional
from datetime import date, datetime, timezone
from collections import defaultdict
import math
from ..core.dependencies import get_db
from ..core.auth import get_current_user
from .. import models, schemas
from ..core import groups as group_rules
from ..services.mastery import compute_mastery
from ..services.mastery_map import RING_COUNT, average_peak_weight, position
from ..services import activity as activity_service
from ..services.streak import compute_streak

router = APIRouter(prefix="/stats", tags=["stats"])

# --- helpers for defensible mastery & calibration ---

def _quality_score(attempt) -> float:
    """Outcome-aware quality 0..1. Unresolved/gave_up is 0 regardless of tier.
    Tier 0: 1.0 (no hint), 1: 0.85 (pattern tag only), 2: 0.55, 3: 0.20, 4: 0.05 (full solution).
    This is more evidence than raw tier 0-1 counts alone.
    """
    outcome = getattr(attempt, "outcome", None)
    # Handle both string and enum
    out = outcome.value if hasattr(outcome, "value") else str(outcome) if outcome is not None else "solved"
    if out in ("unresolved", "gave_up"):
        return 0.0
    tier = getattr(attempt, "tier_reached", 4)
    try:
        tier = int(tier)
    except Exception:
        tier = 4
    if tier == 0:
        return 1.0
    if tier == 1:
        return 0.85
    if tier == 2:
        return 0.55
    if tier == 3:
        return 0.20
    return 0.05  # tier 4


def _recency_weight(attempted_at: datetime | None, now: datetime) -> float:
    """Exponential recency weight with ~30-day decay (half-life ~21 days).
    Recent attempts matter more; principled and explainable.
    w = exp(-days_since / 30). 0 days -> 1.0, 30 days -> 0.37, 60 days -> 0.13.
    """
    if not attempted_at:
        return 0.1  # weak evidence if no timestamp
    # Normalize to aware UTC
    try:
        if attempted_at.tzinfo is None:
            attempted_at = attempted_at.replace(tzinfo=timezone.utc)
        else:
            attempted_at = attempted_at.astimezone(timezone.utc)
    except Exception:
        pass
    try:
        delta = now - attempted_at
        days = delta.total_seconds() / 86400.0
        if days < 0:
            days = 0
    except Exception:
        days = 0
    # Decay over 30 days; avoid underflow for very old
    return math.exp(-days / 30.0)


def _map_fields(db: Session, user, filter_key: str, problems, attempts) -> dict:
    """Mastery-map fields per pattern (see services/mastery_map.py).

    Each problem's personal bests (peak weight, ever mastered) come from its
    whole attempt history. The last ring passed is stored per user, list and
    pattern, and only ever moves outward."""
    by_problem = defaultdict(list)
    for a in attempts:
        by_problem[a.problem_id].append(a)
    best = {pid: compute_mastery(rows) for pid, rows in by_problem.items()}

    pattern_problems = defaultdict(list)
    for p in problems:
        for pat in (p.patterns or []):
            if p.id not in pattern_problems[pat]:
                pattern_problems[pat].append(p.id)

    stored = {
        r.pattern: r
        for r in db.query(models.PatternMapProgress).filter(
            models.PatternMapProgress.user_id == user.id,
            models.PatternMapProgress.filter_slug == filter_key,
        ).all()
    }

    out = {}
    changed = False
    for pat, pids in pattern_problems.items():
        states = [best[pid] for pid in pids if pid in best]
        mastered = sum(1 for st in states if st.ever_mastered)
        row = stored.get(pat)
        unmastered = [st.peak_weight for st in states if not st.ever_mastered]
        pos = position(len(pids), mastered, row.ring_index if row else 0, unmastered_peaks=unmastered)
        if row is None and pos.ring_index > 0:
            db.add(models.PatternMapProgress(user_id=user.id, filter_slug=filter_key, pattern=pat, ring_index=pos.ring_index))
            changed = True
        elif row is not None and pos.ring_index > (row.ring_index or 0):
            row.ring_index = pos.ring_index
            changed = True
        out[pat] = {
            "problem_count": pos.problem_count,
            "map_count": pos.count,
            "mastered_count": pos.mastered,
            "avg_peak_weight": round(average_peak_weight([st.peak_weight for st in states], len(pids)), 1),
            "rings": [schemas.MapRing(index=r.index, percent=r.percent, problems=r.problems) for r in pos.rings],
            "ring_index": pos.ring_index,
            "next_ring": schemas.MapRing(index=pos.next_ring.index, percent=pos.next_ring.percent, problems=pos.next_ring.problems) if pos.next_ring else None,
            "ring_fill": round(pos.ring_fill, 4),
            "map_level": round(pos.level, 4),
            "map_progress": round(pos.progress, 4),
            "ring_count": RING_COUNT,
            "at_ceiling": pos.at_ceiling,
        }
    if changed:
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
    return out


@router.get("/patterns", response_model=List[schemas.PatternStat])
def pattern_stats(
    group_slug: str = Query("neetcode-150", alias="group", description="Filter: all or a group, except all-sql and manual-entries (group_rules.NOT_ON_MAP); default neetcode-150"),
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    """
    Per-pattern mastery is **recency-weighted, outcome-aware quality** (0..1),
    not raw tier counts. Each attempt contributes quality * recency_weight:

    - quality: tier 0=1.0, 1=0.85, 2=0.55, 3=0.20, 4=0.05; unresolved/gave_up=0.0
    - recency: exp(-days_since/30) (half-life ~21d) so recent evidence dominates
    - mastery = sum(quality * weight) / sum(weight)  (weighted average)
    - decay_score is the same weighted mastery (faded axis = decaying mastery)
    - tier_0_1_rate is now solved-tier0-1 / total (penalizes unresolved), kept for compat
    Sorting by decay_score surfaces “what’s decaying” vs vanity totals.
    """
    # resolve the group filter (all or one group)
    group_slug = group_rules.normalize_slug(group_slug)
    if group_slug in group_rules.NOT_ON_MAP:
        raise HTTPException(422, f"The mastery map has no {group_slug} filter")
    q = db.query(models.Problem)
    if group_slug == group_rules.ALL:
        # All = this user's catalogue, not every user's manual entries, and
        # without SQL problems, which have no patterns (decision 82).
        sql = group_rules.problem_ids_for_group(db, user, group_rules.ALL_SQL)
        q = q.filter(group_rules.in_users_catalogue(db, user))
        if sql:
            q = q.filter(~models.Problem.id.in_(sql))
    problems = (
        group_rules.filter_by_group(q, db, user, group_slug)
        .with_entities(models.Problem.id, models.Problem.patterns)
        .all()
    )
    pids = [p.id for p in problems]
    attempts = (
        db.query(models.Attempt)
        .options(selectinload(models.Attempt.redo_schedules))
        .filter(models.Attempt.user_id == user.id, models.Attempt.problem_id.in_(pids))
        .all()
    ) if pids else []

    # map problem_id -> patterns
    problem_patterns = {p.id: (p.patterns or []) for p in problems}

    # aggregate per pattern
    pattern_to_attempts = defaultdict(list)
    for a in attempts:
        pats = problem_patterns.get(a.problem_id, [])
        for pat in pats:
            pattern_to_attempts[pat].append(a)

    result = []
    now = datetime.now(timezone.utc)
    for pattern, atts in pattern_to_attempts.items():
        total = len(atts)
        # outcome-aware tier 0-1 rate (only solved counts as success)
        solved_tier01 = 0
        solved_count = 0
        for x in atts:
            out = x.outcome.value if hasattr(x.outcome, "value") else str(x.outcome)
            if out == "solved":
                solved_count += 1
                if x.tier_reached in (0, 1):
                    solved_tier01 += 1
        tier01_rate = (solved_tier01 / total) if total else 0
        solved_rate = (solved_count / total) if total else 0

        avg_intake = sum(x.intake_seconds or 0 for x in atts) / total if total else 0
        avg_solve = sum(x.solve_seconds or 0 for x in atts) / total if total else 0
        last_at = max((x.attempted_at for x in atts if x.attempted_at), default=None)

        # --- single clear mastery signal ---
        # 1) recency-weighted quality
        weighted_sum = 0.0
        weight_sum = 0.0
        for x in atts:
            q = _quality_score(x)
            w = _recency_weight(x.attempted_at, now)
            weighted_sum += q * w
            weight_sum += w
        mastery = (weighted_sum / weight_sum) if weight_sum else 0.0

        # 2) recency fading for time since last attempt
        last_weight = _recency_weight(last_at, now) if last_at else 0.0
        # days since last for evidence checks
        if last_at:
            try:
                la = last_at.replace(tzinfo=timezone.utc) if last_at.tzinfo is None else last_at.astimezone(timezone.utc)
                days_since_last = max(0, (now - la).total_seconds() / 86400.0)
            except Exception:
                days_since_last = 999
        else:
            days_since_last = None

        # 3) evidence confidence: low sample should not look mastered
        # evidence_factor 0..1, needs ~3 recent attempts for full confidence
        # weighted_evidence is sum(w); for 1 recent attempt => 1.0 => factor ~0.49 (downgraded)
        # for 3 recent => ~0.86, 1 old (0.13) => factor ~0.08 (very low)
        evidence_factor = 1 - math.exp(-weight_sum / 1.5) if weight_sum else 0.0
        # Single honest map score: quality * recency * evidence
        raw_map = mastery * last_weight if last_at else 0.0
        map_score = raw_map * evidence_factor if last_at else 0.0

        # 4) low-confidence determination: honest about weak evidence
        is_low = False
        note = None
        if total == 0:
            is_low = True
            note = "no data — not enough evidence"
        elif weight_sum < 1.0:
            is_low = True
            note = f"low data — only {total} attempt{'s' if total!=1 else ''} with weak recency (weighted_evidence {weight_sum:.1f} < 1.0)"
        elif total < 2:
            is_low = True
            note = "low data — single attempt, need ≥2 recent solves for reliability"
        elif days_since_last is not None and days_since_last > 45:
            is_low = True
            note = f"stale — last attempt {int(days_since_last)}d ago, evidence faded"
        elif mastery < 0.35 and weight_sum < 1.8:
            # weak mastery with limited evidence is not trustworthy
            is_low = True
            note = "weak evidence — mostly high-tier or unresolved attempts"
        else:
            note = "recent, outcome-aware evidence"

        # decay_score is kept for frontend compat but now equals the single clear map_score
        decay_score = map_score

        result.append(
            schemas.PatternStat(
                pattern=pattern,
                total_attempts=total,
                tier_0_1_rate=round(tier01_rate, 3),
                avg_intake_seconds=round(avg_intake, 1),
                avg_solve_seconds=round(avg_solve, 1),
                last_attempted_at=last_at,
                decay_score=round(decay_score, 3),
                mastery_score=round(mastery, 3),
                weighted_evidence=round(weight_sum, 2),
                solved_rate=round(solved_rate, 3),
                map_score=round(map_score, 3),
                is_low_confidence=is_low,
                confidence_note=note,
                days_since_last=int(days_since_last) if days_since_last is not None else None,
            )
        )

    # also include patterns with zero attempts
    all_patterns = set()
    for p in problems:
        for pat in (p.patterns or []):
            all_patterns.add(pat)
    for pat in all_patterns:
        if pat not in pattern_to_attempts:
            result.append(
                schemas.PatternStat(
                    pattern=pat,
                    total_attempts=0,
                    tier_0_1_rate=0,
                    avg_intake_seconds=None,
                    avg_solve_seconds=None,
                    last_attempted_at=None,
                    decay_score=0,
                    mastery_score=0,
                    weighted_evidence=0,
                    solved_rate=0,
                    map_score=0,
                    is_low_confidence=True,
                    confidence_note="no data — not enough evidence",
                    days_since_last=None,
                )
            )

    filter_key = group_slug
    map_fields = _map_fields(db, user, filter_key, problems, attempts)
    result = [r.model_copy(update=map_fields.get(r.pattern, {})) for r in result]

    result.sort(key=lambda x: x.decay_score or 0)
    return result


@router.get("/calibration", response_model=schemas.CalibrationStats)
def calibration_stats(
    group_slug: str | None = Query(None, alias="group", description="Optional filter by group; default all"),
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    """
    Confidence calibration vs **outcome-aware quality** (0..1), not raw tier.
    - quality: tier 0=1.0,1=0.85,2=0.55,3=0.20,4=0.05, unresolved/gave_up=0.0
    - conf_norm = (confidence-1)/4 in 0..1
    - mean_abs_error = mean|conf_norm - quality| (0 = perfect, <0.20 well calibrated)
    - well_calibrated_rate = fraction with |error|<=0.25
    - over/under-confidence rates use 0.30 threshold
    - correlation is Pearson(confidence, quality) (positive = good, ~0.4-0.7 well calibrated).
    - avg_confidence_when_tier01/34 are now **solved-only** to avoid mixing unresolved.
    Requires n>=5 for correlation to avoid false precision; else null.
    """
    q = (
        db.query(
            models.Attempt.id,
            models.Attempt.problem_id,
            models.Problem.title,
            models.Attempt.confidence_before,
            models.Attempt.tier_reached,
            models.Attempt.outcome,
            models.Attempt.attempted_at,
        )
        .join(models.Problem, models.Problem.id == models.Attempt.problem_id)
        .filter(models.Attempt.user_id == user.id, models.Attempt.confidence_before.isnot(None))
    )
    group_slug = group_rules.normalize_slug(group_slug)
    if group_slug != group_rules.ALL:
        pids = group_rules.problem_ids_for_group(db, user, group_slug)
        q = q.filter(models.Attempt.problem_id.in_(pids)) if pids else q.filter(False)
    rows = q.all()

    points = [
        schemas.CalibrationPoint(
            attempt_id=r[0],
            problem_id=r[1],
            problem_title=r[2],
            confidence_before=r[3],
            tier_reached=r[4],
            outcome=r[5].value if hasattr(r[5], "value") else str(r[5]),
            attempted_at=r[6],
        )
        for r in rows
    ]

    n = len(points)
    total_points = n

    # Outcome-aware quality for each point
    qualities = []
    confs = []
    conf_norms = []
    for p in points:
        qualities.append(_quality_score(p))
        confs.append(int(p.confidence_before))
        conf_norms.append((int(p.confidence_before) - 1) / 4.0)

    # Correlation: Pearson between confidence (1-5) and quality (0-1), positive is good
    corr = None
    if n >= 5:
        xs = confs
        ys = qualities
        mx = sum(xs) / n
        my = sum(ys) / n
        num = sum((x - mx) * (y - my) for x, y in zip(xs, ys))
        den_x = sum((x - mx) ** 2 for x in xs)
        den_y = sum((y - my) ** 2 for y in ys)
        den = math.sqrt(den_x * den_y)
        if den != 0:
            # Round to 2 decimals to avoid false precision; requires n>=5
            corr = round(num / den, 2)
        else:
            corr = 0.0
    else:
        corr = None

    # MAE and rates
    mean_abs_error = None
    well_rate = None
    over_rate = None
    under_rate = None
    if n >= 1:
        abs_errors = [abs(cn - q) for cn, q in zip(conf_norms, qualities)]
        mean_abs_error = round(sum(abs_errors) / n, 2)
        well = sum(1 for e in abs_errors if e <= 0.25)
        over = sum(1 for cn, q in zip(conf_norms, qualities) if (cn - q) > 0.30)
        under = sum(1 for cn, q in zip(conf_norms, qualities) if (q - cn) > 0.30)
        well_rate = round(well / n, 2)
        over_rate = round(over / n, 2)
        under_rate = round(under / n, 2)

    # avg confidence when tier01 / tier34, but solved-only to avoid mixing unresolved
    tier01_conf = []
    tier34_conf = []
    for p in points:
        out = str(p.outcome)
        if out != "solved":
            continue
        if p.tier_reached in (0, 1):
            tier01_conf.append(p.confidence_before)
        if p.tier_reached in (3, 4):
            tier34_conf.append(p.confidence_before)

    avg01 = round(sum(tier01_conf) / len(tier01_conf), 2) if tier01_conf else None
    avg34 = round(sum(tier34_conf) / len(tier34_conf), 2) if tier34_conf else None

    explanation = (
        "Calibration compares confidence (1-5 → 0-1) vs outcome-aware quality "
        "(solved tier0=1.0,1=0.85,2=0.55,3=0.20,4=0.05, unresolved/gave_up=0.0). "
        "Positive correlation (~0.4-0.7) means high confidence → high quality is good. "
        "Mean abs error <0.20 and well-calibrated rate >0.6 indicate good self-assessment. "
        "Overconfidence = high confidence with low quality; underconfidence = low confidence with high quality. "
        "Requires ≥5 points for correlation to avoid false precision; tier averages are solved-only."
    )

    return schemas.CalibrationStats(
        points=points,
        correlation=corr,
        avg_confidence_when_tier01=avg01,
        avg_confidence_when_tier34=avg34,
        mean_abs_error=mean_abs_error,
        well_calibrated_rate=well_rate,
        overconfidence_rate=over_rate,
        underconfidence_rate=under_rate,
        total_points=total_points,
        explanation=explanation,
    )


@router.get("/activity", response_model=schemas.ActivityOut)
def activity(
    start: date,
    end: date,
    tz: Optional[str] = Query(None, description="IANA time zone of the user, e.g. Europe/Brussels; UTC if missing"),
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    """The signed-in user's logged attempts per day from `start` to `end`
    (inclusive, the user's own days), with what they add up to. Feeds the home
    dashboard's year heatmap, month calendar, solved-by-difficulty and tier mix."""
    if end < start:
        raise HTTPException(status_code=422, detail="end is before start")
    if (end - start).days + 1 > activity_service.MAX_RANGE_DAYS:
        raise HTTPException(status_code=422, detail=f"Range longer than {activity_service.MAX_RANGE_DAYS} days")
    zone = activity_service.resolve_zone(tz)
    lo, hi = activity_service.utc_bounds(start, end, zone)

    rows = (
        db.query(
            models.Attempt.attempted_at,
            models.Attempt.problem_id,
            models.Attempt.outcome,
            models.Attempt.tier_reached,
            models.Problem.difficulty,
        )
        .join(models.Problem, models.Problem.id == models.Attempt.problem_id)
        .filter(
            models.Attempt.user_id == user.id,
            models.Attempt.attempted_at >= lo,
            models.Attempt.attempted_at < hi,
        )
        .all()
    )
    facts = [
        activity_service.AttemptFact(attempted_at=r[0], problem_id=r[1], outcome=r[2], tier=r[3], difficulty=r[4])
        for r in rows
        if r[0] is not None
    ]
    summary = activity_service.summarize(facts, start, end, zone)

    first = (
        db.query(func.min(models.Attempt.attempted_at))
        .filter(models.Attempt.user_id == user.id)
        .scalar()
    )
    totals = dict(
        db.query(models.Problem.difficulty, func.count(models.Problem.id))
        .filter(group_rules.in_users_catalogue(db, user))
        .group_by(models.Problem.difficulty)
        .all()
    )
    return schemas.ActivityOut(
        start=start,
        end=end,
        tz=zone.key,
        first_day=activity_service.local_day(first, zone) if first else None,
        # A solved problem outside the catalogue still counts, so solved <= total.
        total_by_difficulty={
            d: max(totals.get(d, 0), summary.solved_by_difficulty.get(d, 0)) for d in activity_service.DIFFICULTIES
        },
        **summary.__dict__,
    )


# --- practice streak ---------------------------------------------------------

def _streak_out(db: Session, user: models.User, zone) -> schemas.StreakOut:
    """Days with a logged attempt (any outcome) or a started session, on the
    user's calendar, folded into the current and best streak."""
    attempt_days = {
        activity_service.local_day(at, zone)
        for (at,) in db.query(models.Attempt.attempted_at).filter(models.Attempt.user_id == user.id)
        if at is not None
    }
    session_days = {
        day for (day,) in db.query(models.PracticeDay.day).filter(models.PracticeDay.user_id == user.id)
    }
    today = datetime.now(zone).date()
    return schemas.StreakOut(**compute_streak(attempt_days | session_days, today).__dict__)


@router.get("/streak", response_model=schemas.StreakOut)
def streak(
    tz: Optional[str] = Query(None, description="IANA time zone of the user; UTC if missing"),
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    """The signed-in user's practice streak: consecutive days with a logged
    attempt, solved or not, or a session started."""
    return _streak_out(db, user, activity_service.resolve_zone(tz))


@router.post("/practice-days", response_model=schemas.StreakOut)
def mark_practice_day(
    tz: Optional[str] = Query(None, description="IANA time zone of the user; UTC if missing"),
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    """Today, in the user's zone, counts toward the streak: the user started work
    in a session. Trust-based, no minimum time. Calling it again the same day
    changes nothing. Returns the streak after the mark."""
    zone = activity_service.resolve_zone(tz)
    today = datetime.now(zone).date()
    exists = (
        db.query(models.PracticeDay.id)
        .filter(models.PracticeDay.user_id == user.id, models.PracticeDay.day == today)
        .first()
    )
    if not exists:
        db.add(models.PracticeDay(user_id=user.id, day=today))
        try:
            db.commit()
        except IntegrityError:  # the same day marked by a second tab at the same moment
            db.rollback()
    return _streak_out(db, user, zone)
