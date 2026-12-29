from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, update
from sqlalchemy.orm import Session, selectinload
from typing import List, Optional
from datetime import date, timedelta, datetime, timezone
from ..core.dependencies import get_db
from ..core.auth import get_current_user
from ..services.activity import local_day, resolve_zone
from ..services.mastery import attempt_day, compute_mastery, clean_streak
from ..services.code_links import CodeLinkError, reanchor_links, validate_links
from ..core.mastery_config import (
    MAX_CLEAN_INTERVAL_DAYS,
    MAX_STREAK_MULTIPLIER,
    REDO_INTERVALS_SOLVED,
    REDO_INTERVALS_UNRESOLVED,
    WRONG_TRIES_CAP,
)
from .. import models, schemas
from .session_timer import take_seconds

router = APIRouter(prefix="/attempts", tags=["attempts"])

# --- Scheduling logic ---------------------------------------------------------
# Baseline per methodology:
#   Tier 0-1 -> 14 days
#   Tier 2   -> 7 days
#   Tier 3-4 -> 3 days and then 10 days

def _baseline_intervals(tier: int) -> List[int]:
    return list(REDO_INTERVALS_SOLVED.get(int(tier), REDO_INTERVALS_SOLVED[4]))

# Clean streak: each clean solve in a row (solved at T0-T1) spaces the next
# redo further out. Streak 1 keeps the interval, 2 doubles it, 3 triples it;
# the multiplier stops growing at MAX_STREAK_MULTIPLIER and no redo is
# scheduled more than MAX_CLEAN_INTERVAL_DAYS away (core/mastery_config.py).


def _streak_multiplier(streak: int) -> int:
    return max(1, min(int(streak or 1), MAX_STREAK_MULTIPLIER))


def compute_redo_dates(
    tier: int,
    attempt_date: date,
    outcome: str = "solved",
    clean_streak: int = 1,
) -> List[date]:
    """
    Returns the due dates for the next redo(s).

    - Baseline tier intervals (above).
    - unresolved / gave_up -> sooner (weak / needs return).
    - clean solve (solved, T0-T1) with a clean streak of N -> interval
      multiplied by min(N, 4), capped at 60 days.
    Confidence is deliberately not used: feeling sure does not change whether
    you can solve it. It only feeds the calibration insights.
    """
    intervals = _baseline_intervals(tier)

    # Unresolved is a first-class outcome: always schedule sooner.
    if outcome in ("unresolved", "gave_up"):
        intervals = REDO_INTERVALS_UNRESOLVED.get(int(tier), REDO_INTERVALS_UNRESOLVED[4])
        return [attempt_date + timedelta(days=d) for d in intervals]

    if outcome == "solved" and tier in (0, 1):
        m = _streak_multiplier(clean_streak)
        intervals = [min(d * m, MAX_CLEAN_INTERVAL_DAYS) for d in intervals]

    return [attempt_date + timedelta(days=d) for d in intervals]


# Clock drift allowed between the browser and the server before a supplied
# attempted_at counts as "in the future" (decision 76).
FUTURE_TOLERANCE = timedelta(minutes=5)


def effective_today(client_date: Optional[date]) -> date:
    """The user's own date when the browser sent it (within a day of the
    server's UTC date, to cover time zones), else the server's date."""
    server = datetime.now(timezone.utc).date()
    if client_date is not None and abs((client_date - server).days) <= 1:
        return client_date
    return server


def next_pending_due(db: Session, problem_id: int, user_id: int) -> Optional[date]:
    """Due date of the problem's next pending redo, or None."""
    row = (
        db.query(models.RedoSchedule.due_date)
        .join(models.Attempt, models.RedoSchedule.attempt_id == models.Attempt.id)
        .filter(models.Attempt.problem_id == problem_id, models.Attempt.user_id == user_id)
        .filter(models.RedoSchedule.status.in_(["active", "snoozed"]))
        .filter(models.RedoSchedule.completed_at.is_(None))
        .order_by(models.RedoSchedule.due_date.asc())
        .first()
    )
    return row[0] if row else None


def _pending_for_problem(db: Session, problem_id: int, user_id: int, exclude_attempt_id: int) -> List[models.RedoSchedule]:
    return (
        db.query(models.RedoSchedule)
        .join(models.Attempt, models.RedoSchedule.attempt_id == models.Attempt.id)
        .filter(models.Attempt.problem_id == problem_id, models.Attempt.user_id == user_id)
        .filter(models.RedoSchedule.status.in_(["active", "snoozed"]))
        .filter(models.RedoSchedule.completed_at.is_(None))
        .filter(models.RedoSchedule.attempt_id != exclude_attempt_id)
        .order_by(models.RedoSchedule.due_date.asc(), models.RedoSchedule.id.asc())
        .all()
    )


def _supersede(rows, note: str):
    now = datetime.now(timezone.utc)
    for rs in rows:
        rs.status = "superseded"
        rs.reason = (rs.reason or "") + ("; " if rs.reason else "") + note
        rs.updated_at = now


def _settle_pending_for_new_attempt(db: Session, problem_id: int, new_attempt_id: int, user_id: int, attempt_date: date) -> List[models.RedoSchedule]:
    """Close the redo this attempt fulfils; keep a later Tier 3-4 follow-up.

    A Tier 3-4 attempt schedules a pair: a short check (about 3 days) and a
    longer one (about 10 days). Logging the short redo must not wipe out the
    long one. So the earliest pending redo is the one this attempt did and is
    superseded; any other pending redo from a Tier 3-4 attempt that is still
    after this attempt's date stays active. Everything else is superseded.
    Returns the redos kept.
    """
    pending = _pending_for_problem(db, problem_id, user_id, new_attempt_id)
    if not pending:
        return []
    fulfilled, rest = pending[0], pending[1:]
    kept = [rs for rs in rest if rs.tier_at_creation in (3, 4) and rs.due_date > attempt_date]
    dropped = [fulfilled] + [rs for rs in rest if rs not in kept]
    _supersede(dropped, f"superseded by attempt {new_attempt_id}")
    for rs in kept:
        rs.updated_at = datetime.now(timezone.utc)
    db.flush()
    return kept


def _deduplicate_active_for_problem(db: Session, problem_id: int, new_attempt_id: int, user_id: int, reason: Optional[str] = None):
    """
    Prevent duplicate active redo entries for the same problem.
    Keeps historical data (auditability) by marking previous active entries
    as 'superseded' rather than deleting them. They are excluded from the
    active queue via status filter.
    """
    # find active redo entries for this problem (via join attempts -> problem_id)
    # that are still pending (completed_at is null, status active/snoozed)
    active = (
        db.query(models.RedoSchedule)
        .join(models.Attempt, models.RedoSchedule.attempt_id == models.Attempt.id)
        .filter(models.Attempt.problem_id == problem_id, models.Attempt.user_id == user_id)
        .filter(models.RedoSchedule.status.in_(["active", "snoozed"]))
        .filter(models.RedoSchedule.completed_at.is_(None))
        .filter(models.RedoSchedule.attempt_id != new_attempt_id)
        .all()
    )
    for rs in active:
        rs.status = "superseded"
        note = reason or f"superseded by attempt {new_attempt_id}"
        rs.reason = (rs.reason or "") + ("; " if rs.reason else "") + note
        rs.updated_at = datetime.now(timezone.utc)
        # keep due_date for audit, but it will not appear in active queue
    if active:
        db.flush()


def _checked_links(links, notes, code) -> List[dict]:
    """Walkthrough links checked against the explanation and code they point into (422 if not)."""
    try:
        return validate_links(links or [], notes, code)
    except CodeLinkError as e:
        raise HTTPException(422, str(e))


def _owned_attempt(db: Session, attempt_id: int, user) -> Optional[models.Attempt]:
    return (
        db.query(models.Attempt)
        .filter(models.Attempt.id == attempt_id, models.Attempt.user_id == user.id)
        .first()
    )


def _load_problem_attempts(db: Session, problem_id: int, user_id: int) -> List[models.Attempt]:
    return (
        db.query(models.Attempt)
        .options(selectinload(models.Attempt.redo_schedules))
        .filter(models.Attempt.problem_id == problem_id, models.Attempt.user_id == user_id)
        .all()
    )


def _mastery_for(db: Session, problem_id: int, user_id: int):
    return compute_mastery(_load_problem_attempts(db, problem_id, user_id))


def _attempt_out(obj, before, mastery) -> schemas.AttemptOut:
    """The new attempt, with how it moved the problem's mastery weight.
    `before` is the problem's mastery state before this attempt."""
    out = schemas.AttemptOut.model_validate(obj)
    return out.model_copy(update={
        "mastery_weight_before": round(before.weight, 1),
        "mastery_weight": round(mastery.weight, 1),
        "mastered": mastery.mastered,
        "just_mastered": mastery.mastered and not before.mastered,
    })


@router.get("/lock", response_model=schemas.RedoLockOut)
def redo_lock(problem_id: int, today: Optional[date] = None, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    """Whether logging an attempt on this problem is blocked by a redo not due yet,
    and the date of its next pending redo."""
    due = next_pending_due(db, problem_id, user.id)
    t = effective_today(today)
    locked = due is not None and due > t
    # due_date is the next pending redo even when it is already due: the
    # frontend uses it to preview the late-solve bonus.
    return schemas.RedoLockOut(problem_id=problem_id, locked=locked, due_date=due)


@router.get("/history", response_model=schemas.ProblemHistoryOut)
def problem_history(problem_id: int, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    """Earlier logged attempts on one problem and the wrong tries they used,
    so a redo shows the problem's whole history, not only the current attempt."""
    rows = (
        db.query(models.Attempt.debug_attempts_count)
        .filter(models.Attempt.user_id == user.id, models.Attempt.problem_id == problem_id)
        .all()
    )
    return schemas.ProblemHistoryOut(
        problem_id=problem_id,
        attempts=len(rows),
        wrong_tries=sum(r[0] or 0 for r in rows),
    )


@router.get("/mastery", response_model=List[schemas.MasteryOut])
def list_mastery(problem_id: Optional[int] = None, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    """Per-problem progress toward the redo stopping point (see services/mastery.py)."""
    q = (
        db.query(models.Attempt)
        .options(selectinload(models.Attempt.redo_schedules))
        .filter(models.Attempt.user_id == user.id)
    )
    if problem_id:
        q = q.filter(models.Attempt.problem_id == problem_id)
    by_problem: dict[int, list] = {}
    for a in q.all():
        by_problem.setdefault(a.problem_id, []).append(a)
    return [
        schemas.MasteryOut(problem_id=pid, **compute_mastery(rows).as_dict())
        for pid, rows in sorted(by_problem.items())
    ]


@router.get("/summary", response_model=List[schemas.AttemptSummaryOut])
def list_attempt_summaries(db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    """Per-problem attempt count and best tier without loading notes or code."""
    rows = (
        db.query(
            models.Attempt.problem_id,
            func.count(models.Attempt.id),
            func.min(models.Attempt.tier_reached),
        )
        .filter(models.Attempt.user_id == user.id)
        .group_by(models.Attempt.problem_id)
        .order_by(models.Attempt.problem_id.asc())
        .all()
    )
    return [
        schemas.AttemptSummaryOut(problem_id=pid, attempts=int(cnt), best_tier=int(best))
        for pid, cnt, best in rows
    ]


def _has_solution(a: models.Attempt) -> bool:
    return any((t or "").strip() for t in (a.brute_force_notes, a.optimized_approach_notes, a.code_submission))


@router.get("/latest-solution", response_model=Optional[schemas.SolutionVersionOut])
def latest_solution(problem_id: int, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    """The newest saved solution on this problem (an attempt with any notes or code):
    the version a redo's editors start from. null when there is none."""
    attempts = (
        db.query(models.Attempt)
        .filter(models.Attempt.problem_id == problem_id, models.Attempt.user_id == user.id)
        .order_by(models.Attempt.attempted_at.asc(), models.Attempt.id.asc())
        .all()
    )
    for number in range(len(attempts), 0, -1):
        a = attempts[number - 1]
        if _has_solution(a):
            return schemas.SolutionVersionOut(
                attempt_id=a.id,
                number=number,
                attempted_at=a.attempted_at,
                brute_force_notes=a.brute_force_notes,
                optimized_approach_notes=a.optimized_approach_notes,
                code_submission=a.code_submission,
                code_links=a.code_links,
            )
    return None


@router.get("/", response_model=List[schemas.AttemptOut])
def list_attempts(
    problem_id: Optional[int] = None,
    skip: int = Query(0, ge=0),
    limit: Optional[int] = Query(None, ge=1, le=1000),
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    q = (
        db.query(models.Attempt)
        .options(selectinload(models.Attempt.problem))
        .filter(models.Attempt.user_id == user.id)
        .order_by(models.Attempt.attempted_at.desc())
    )
    if problem_id:
        q = q.filter(models.Attempt.problem_id == problem_id)
    if skip:
        q = q.offset(skip)
    if limit is not None:
        q = q.limit(limit)
    return q.all()

@router.get("/{attempt_id}", response_model=schemas.AttemptOut)
def get_attempt(attempt_id: int, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    a = _owned_attempt(db, attempt_id, user)
    if not a:
        raise HTTPException(404, "Attempt not found")
    return a

@router.post("/", response_model=schemas.AttemptOut, status_code=201)
def create_attempt(payload: schemas.AttemptCreate, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    # Serialize concurrent submissions per user on Postgres so two simultaneous
    # requests cannot both pass the redo_locked check.
    if db.bind and db.bind.dialect.name == "postgresql":
        db.query(models.User.id).filter(models.User.id == user.id).with_for_update().first()

    # validate problem exists
    prob = db.query(models.Problem).filter(models.Problem.id == payload.problem_id).first()
    if not prob:
        raise HTTPException(404, "Problem not found")

    data = payload.model_dump()
    data["code_links"] = _checked_links(payload.code_links, payload.optimized_approach_notes, payload.code_submission)
    # attempted_at is optional (backfill and tests); client_date is the user's own date.
    override = data.pop("attempted_at", None)
    client_date = data.pop("client_date", None)
    # Keep the zone only if it is a real one; without it, days count in UTC.
    tz_name = data.pop("time_zone", None)
    zone = resolve_zone(tz_name)
    data["time_zone"] = zone.key if tz_name and zone.key == tz_name else None

    # Only an earlier attempt of this user on this problem can be the starting version.
    base_id = data.get("based_on_attempt_id")
    if base_id is not None:
        base = _owned_attempt(db, base_id, user)
        if not base or base.problem_id != payload.problem_id:
            data["based_on_attempt_id"] = None

    # Stamp the moment here, to the microsecond: the database default can be
    # coarser, and a redo closed with "Mark done" a moment earlier must sort
    # before this attempt (services/mastery.py, decision 74).
    now = datetime.now(timezone.utc)
    if override is not None:
        attempted_at = override if override.tzinfo else override.replace(tzinfo=timezone.utc)
        # A future moment would be checked against the redo lock as "today"
        # and could skip it (decision 76). Backdating stays allowed.
        if attempted_at > now + FUTURE_TOLERANCE:
            raise HTTPException(status_code=422, detail="An attempt can't be dated in the future.")
        today = local_day(attempted_at, zone)
    else:
        attempted_at = now
        # With a real zone the server knows the user's day exactly; client_date
        # (allowed a day either side) is only the fallback for callers without one.
        today = local_day(now, zone) if data["time_zone"] else effective_today(client_date)
    data["attempted_at"] = attempted_at

    # The redo queue decides when a problem comes back. Before its redo is due
    # you can open the problem and practise all you like, but the attempt is
    # not logged (the frontend shows a warning first).
    due = next_pending_due(db, payload.problem_id, user.id)
    if due is not None and due > today:
        raise HTTPException(
            409,
            detail={
                "code": "redo_locked",
                "due_date": due.isoformat(),
                "message": f"This problem is in your redo queue until {due.isoformat()}. "
                           "You can practise it, but this attempt won't be logged.",
            },
        )

    # The time comes from the server's session clock, which this attempt closes
    # (decision 87). The browser sends no durations; without a clock it is 0:00.
    data["intake_seconds"], data["solve_seconds"] = take_seconds(db, user.id, payload.problem_id, now)

    prior_attempts = _load_problem_attempts(db, payload.problem_id, user.id)
    before = compute_mastery(prior_attempts)

    obj = models.Attempt(**data, user_id=user.id)
    db.add(obj)
    db.flush()  # get id and attempted_at (server_default may populate)

    # The user's own day: redo dates count from it, like the late bonus (decision 75).
    attempt_date = attempt_day(obj)

    history = [*prior_attempts, obj]
    mastery = compute_mastery(history)
    if mastery.mastered:
        # Stopping point reached: close any pending redo and schedule nothing new.
        _deduplicate_active_for_problem(db, payload.problem_id, obj.id, user.id, reason=f"mastered at attempt {obj.id}")
        db.commit()
        db.refresh(obj)
        return _attempt_out(obj, before, mastery)
    kept = _settle_pending_for_new_attempt(db, payload.problem_id, obj.id, user.id, attempt_date)

    outcome_val = payload.outcome.value if hasattr(payload.outcome, "value") else str(payload.outcome)
    due_dates = compute_redo_dates(
        payload.tier_reached,
        attempt_date,
        outcome=outcome_val,
        clean_streak=clean_streak(history),
    )
    if kept:
        # A kept Tier 3-4 follow-up is already the next review; only add
        # dates that come before it. Later ones are rescheduled when that
        # follow-up is logged.
        next_kept = min(rs.due_date for rs in kept)
        due_dates = [d for d in due_dates if d < next_kept]
    now = datetime.now(timezone.utc)
    for due in due_dates:
        rs = models.RedoSchedule(
            attempt_id=obj.id,
            due_date=due,
            tier_at_creation=payload.tier_reached,
            status="active",
            snoozed_count=0,
            created_at=now,
            updated_at=now,
        )
        db.add(rs)

    db.commit()
    db.refresh(obj)
    return _attempt_out(obj, before, mastery)

@router.put("/{attempt_id}", response_model=schemas.AttemptOut)
def update_attempt(attempt_id: int, payload: schemas.AttemptUpdate, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    obj = _owned_attempt(db, attempt_id, user)
    if not obj:
        raise HTTPException(404, "Attempt not found")
    changes = payload.model_dump(exclude_unset=True)
    links = changes.pop("code_links", None)
    for k, v in changes.items():
        setattr(obj, k, v)
    if "code_links" in payload.model_fields_set:
        obj.code_links = _checked_links(links, obj.optimized_approach_notes, obj.code_submission)
    elif obj.code_links and ({"optimized_approach_notes", "code_submission"} & changes.keys()):
        # The text under the links changed: keep each link on its words, or drop it.
        obj.code_links = reanchor_links(obj.code_links, obj.optimized_approach_notes, obj.code_submission)
    db.commit()
    db.refresh(obj)
    return obj

@router.delete("/{attempt_id}", status_code=204)
def delete_attempt(attempt_id: int, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    obj = _owned_attempt(db, attempt_id, user)
    if not obj:
        raise HTTPException(404, "Attempt not found")
    # Later versions that started from this one now read as written from scratch
    # (the foreign key does this too where the database enforces it).
    db.query(models.Attempt).filter(models.Attempt.based_on_attempt_id == obj.id).update(
        {models.Attempt.based_on_attempt_id: None}, synchronize_session=False
    )
    db.delete(obj)
    db.commit()
    return None

@router.post("/{attempt_id}/debug-attempt")
def debug_attempt(attempt_id: int, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    """Record one wrong try on an attempt, up to WRONG_TRIES_CAP.
    cap_reached tells the frontend to suggest escalating to Tier 4."""
    obj = _owned_attempt(db, attempt_id, user)
    if not obj:
        raise HTTPException(404, "Attempt not found")

    res = db.execute(
        update(models.Attempt)
        .where(
            models.Attempt.id == attempt_id,
            models.Attempt.user_id == user.id,
            func.coalesce(models.Attempt.debug_attempts_count, 0) < WRONG_TRIES_CAP,
        )
        .values(debug_attempts_count=func.coalesce(models.Attempt.debug_attempts_count, 0) + 1)
    )
    if res.rowcount:
        db.commit()
        db.refresh(obj)

    cap_reached = (obj.debug_attempts_count or 0) >= WRONG_TRIES_CAP
    left = max(0, WRONG_TRIES_CAP - (obj.debug_attempts_count or 0))
    return {
        "attempt_id": obj.id,
        "debug_attempts_count": obj.debug_attempts_count or 0,
        "cap_reached": cap_reached,
        "message": (
            f"Wrong-try cap reached ({WRONG_TRIES_CAP}/{WRONG_TRIES_CAP}). Escalate to Tier 4."
            if cap_reached
            else f"Wrong try recorded. {left} left before Tier 4."
        ),
        "suggested_tier": 4 if cap_reached else None,
    }
