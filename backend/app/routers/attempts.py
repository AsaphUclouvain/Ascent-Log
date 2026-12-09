from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import date, timedelta, datetime, timezone
from ..core.dependencies import get_db
from ..core.auth import get_current_user
from ..services.mastery import compute_mastery
from .. import models, schemas

router = APIRouter(prefix="/attempts", tags=["attempts"])

# --- Scheduling logic ---------------------------------------------------------
# Baseline per methodology:
#   Tier 0-1 -> 14 days
#   Tier 2   -> 7 days
#   Tier 3-4 -> 3 days and then 10 days

def _baseline_intervals(tier: int) -> List[int]:
    if tier in (0, 1):
        return [14]
    elif tier == 2:
        return [7]
    else:  # 3,4
        return [3, 10]

def compute_redo_dates(
    tier: int,
    attempt_date: date,
    outcome: str = "solved",
    confidence_before: Optional[int] = None,
) -> List[date]:
    """
    Returns list of due_dates per methodology, adaptively adjusted by review quality.

    - Baseline tier intervals are preserved.
    - Adaptive adjustments:
        * unresolved / gave_up -> sooner (weak / needs return)
        * solved + high confidence (4-5) -> extend interval (strong, push out)
        * solved + low confidence (1-2) -> shorten (weak, bring forward)
        * confidence 3 or missing -> baseline
    Missed items shift forward without resetting progress — that is handled
    at the queue/snooze level, not here; this function is pure calculation.
    """
    intervals = _baseline_intervals(tier)

    # Unresolved is a first-class outcome — always schedule sooner regardless of confidence.
    if outcome in ("unresolved", "gave_up"):
        if tier in (0, 1):
            intervals = [7]
        elif tier == 2:
            intervals = [3]
        else:
            intervals = [2, 7]
        return [attempt_date + timedelta(days=d) for d in intervals]

    if confidence_before is not None:
        if confidence_before >= 4 and outcome == "solved":
            # strong confidence: extend
            if tier in (0, 1):
                intervals = [21]          # 14 + 7
            elif tier == 2:
                intervals = [10]          # 7 + 3
            else:
                intervals = [3, 14]       # keep first light touch, push second review
        elif confidence_before <= 2:
            # weak confidence: sooner
            if tier in (0, 1):
                intervals = [7]
            elif tier == 2:
                intervals = [4]           # slightly sooner than 7
            else:
                intervals = [2, 7]        # bring both forward

    return [attempt_date + timedelta(days=d) for d in intervals]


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


def _owned_attempt(db: Session, attempt_id: int, user) -> Optional[models.Attempt]:
    return (
        db.query(models.Attempt)
        .filter(models.Attempt.id == attempt_id, models.Attempt.user_id == user.id)
        .first()
    )


def _mastery_for(db: Session, problem_id: int, user_id: int):
    rows = (
        db.query(models.Attempt)
        .filter(models.Attempt.problem_id == problem_id, models.Attempt.user_id == user_id)
        .all()
    )
    return compute_mastery(rows)


@router.get("/mastery", response_model=List[schemas.MasteryOut])
def list_mastery(problem_id: Optional[int] = None, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    """Per-problem progress toward the redo stopping point (see services/mastery.py)."""
    q = db.query(models.Attempt).filter(models.Attempt.user_id == user.id)
    if problem_id:
        q = q.filter(models.Attempt.problem_id == problem_id)
    by_problem: dict[int, list] = {}
    for a in q.all():
        by_problem.setdefault(a.problem_id, []).append(a)
    return [
        schemas.MasteryOut(problem_id=pid, **compute_mastery(rows).as_dict())
        for pid, rows in sorted(by_problem.items())
    ]


@router.get("/", response_model=List[schemas.AttemptOut])
def list_attempts(problem_id: Optional[int] = None, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    q = db.query(models.Attempt).filter(models.Attempt.user_id == user.id).order_by(models.Attempt.attempted_at.desc())
    if problem_id:
        q = q.filter(models.Attempt.problem_id == problem_id)
    return q.all()

@router.get("/{attempt_id}", response_model=schemas.AttemptOut)
def get_attempt(attempt_id: int, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    a = _owned_attempt(db, attempt_id, user)
    if not a:
        raise HTTPException(404, "Attempt not found")
    return a

@router.post("/", response_model=schemas.AttemptOut, status_code=201)
def create_attempt(payload: schemas.AttemptCreate, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    # validate problem exists
    prob = db.query(models.Problem).filter(models.Problem.id == payload.problem_id).first()
    if not prob:
        raise HTTPException(404, "Problem not found")

    data = payload.model_dump()
    # Extract attempted_at if client provided it (optional, for backfill/testing)
    attempted_at_override = data.pop("attempted_at", None)

    # handle thinking_log conversion
    if data.get("thinking_log"):
        data["thinking_log"] = [e if isinstance(e, dict) else e for e in data["thinking_log"]]

    # ensure attempted_at respects caller-provided value when present
    # so due-date calculation uses the true attempt moment, not wall-clock now.
    if attempted_at_override:
        # pydantic may parse as datetime or string; normalize
        if isinstance(attempted_at_override, str):
            try:
                attempted_at_override = datetime.fromisoformat(attempted_at_override.replace("Z", "+00:00"))
            except Exception:
                attempted_at_override = None
        if attempted_at_override:
            data["attempted_at"] = attempted_at_override

    obj = models.Attempt(**data, user_id=user.id)
    db.add(obj)
    db.flush()  # get id and attempted_at (server_default may populate)

    # Use actual attempt timestamp, not blind wall-clock today.
    # This matters for imported/backdated attempts and for test determinism.
    if obj.attempted_at:
        # ensure timezone-aware -> date
        attempt_date = obj.attempted_at.date() if isinstance(obj.attempted_at, datetime) else obj.attempted_at
        # if attempted_at is string (sqlite edge), parse
        if isinstance(attempt_date, str):
            try:
                attempt_date = datetime.fromisoformat(attempt_date).date()
            except Exception:
                attempt_date = date.today()
    else:
        attempt_date = date.today()

    # Deduplicate: supersede any existing active redo for same problem before creating new ones
    mastery = _mastery_for(db, payload.problem_id, user.id)
    if mastery.mastered:
        # Stopping point reached: close any pending redo and schedule nothing new.
        _deduplicate_active_for_problem(db, payload.problem_id, obj.id, user.id, reason=f"mastered at attempt {obj.id}")
        db.commit()
        db.refresh(obj)
        return obj
    _deduplicate_active_for_problem(db, payload.problem_id, obj.id, user.id)

    outcome_val = payload.outcome.value if hasattr(payload.outcome, "value") else str(payload.outcome)
    due_dates = compute_redo_dates(
        payload.tier_reached,
        attempt_date,
        outcome=outcome_val,
        confidence_before=payload.confidence_before,
    )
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
    return obj

@router.put("/{attempt_id}", response_model=schemas.AttemptOut)
def update_attempt(attempt_id: int, payload: schemas.AttemptUpdate, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    obj = _owned_attempt(db, attempt_id, user)
    if not obj:
        raise HTTPException(404, "Attempt not found")
    for k, v in payload.model_dump(exclude_unset=True).items():
        if k == "thinking_log" and v is not None:
            v = [e.model_dump() if hasattr(e, 'model_dump') else e for e in v]
        setattr(obj, k, v)
    db.commit()
    db.refresh(obj)
    return obj

@router.delete("/{attempt_id}", status_code=204)
def delete_attempt(attempt_id: int, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    obj = _owned_attempt(db, attempt_id, user)
    if not obj:
        raise HTTPException(404, "Attempt not found")
    db.delete(obj)
    db.commit()
    return None

@router.post("/{attempt_id}/debug-attempt")
def debug_attempt(attempt_id: int, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    """
    Increments debug_attempts_count with 5-min tracking implication.
    Enforces 2-try cap server-side.
    Returns flag when cap is hit so frontend can prompt escalation to Tier 4.
    """
    obj = _owned_attempt(db, attempt_id, user)
    if not obj:
        raise HTTPException(404, "Attempt not found")

    if obj.debug_attempts_count >= 2:
        return {
            "attempt_id": obj.id,
            "debug_attempts_count": obj.debug_attempts_count,
            "cap_reached": True,
            "message": "Debug cap reached (2/2). Escalate to Tier 4 — review solution and transcribe with narration.",
            "suggested_tier": 4
        }

    obj.debug_attempts_count += 1
    db.commit()
    db.refresh(obj)

    cap_reached = obj.debug_attempts_count >= 2

    return {
        "attempt_id": obj.id,
        "debug_attempts_count": obj.debug_attempts_count,
        "cap_reached": cap_reached,
        "message": "Debug attempt recorded (5 min). " + ("Cap reached — escalate to Tier 4." if cap_reached else f"{2 - obj.debug_attempts_count} debug attempt(s) remaining before Tier 4 escalation."),
        "suggested_tier": 4 if cap_reached else None
    }
