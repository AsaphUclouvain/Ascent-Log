from fastapi import APIRouter, Depends, HTTPException, Query, Body
from sqlalchemy.orm import Session, joinedload, selectinload
from sqlalchemy import case, and_, func, or_
from typing import List, Optional
from datetime import date, datetime, timezone
from ..core.dependencies import get_db
from ..core.auth import get_current_user
from ..services.mastery import compute_mastery
from ..core.mastery_config import MAX_SNOOZES_PER_PROBLEM, SNOOZE_DAY_CAP_DEFAULT, SNOOZE_DAY_CAPS
from .attempts import effective_today
from .. import models, schemas
from ..core import groups as group_rules

router = APIRouter(prefix="/redo-queue", tags=["redo"])

# Snooze caps and the per-problem snooze limit live in core/mastery_config.py.
# The limit covers every pending redo of the problem and starts over once you
# log an attempt, because that closes those redos.


def _problem_snoozes_used(db: Session, problem_id: int, user_id: int) -> int:
    rows = (
        db.query(models.RedoSchedule.snoozed_count)
        .join(models.Attempt, models.RedoSchedule.attempt_id == models.Attempt.id)
        .filter(models.Attempt.problem_id == problem_id, models.Attempt.user_id == user_id)
        .filter(or_(models.RedoSchedule.status.is_(None), models.RedoSchedule.status.in_(["active", "snoozed"])))
        .filter(models.RedoSchedule.completed_at.is_(None))
        .all()
    )
    return sum((r[0] or 0) for r in rows)


def _snoozes_used_by_problem(db: Session, problem_ids: set[int], user_id: int) -> dict[int, int]:
    if not problem_ids:
        return {}
    rows = (
        db.query(models.Attempt.problem_id, func.coalesce(func.sum(models.RedoSchedule.snoozed_count), 0))
        .join(models.Attempt, models.RedoSchedule.attempt_id == models.Attempt.id)
        .filter(models.Attempt.user_id == user_id, models.Attempt.problem_id.in_(problem_ids))
        .filter(or_(models.RedoSchedule.status.is_(None), models.RedoSchedule.status.in_(["active", "snoozed"])))
        .filter(models.RedoSchedule.completed_at.is_(None))
        .group_by(models.Attempt.problem_id)
        .all()
    )
    return {pid: int(total or 0) for pid, total in rows}


def _owned_redo(db: Session, redo_id: int, user) -> Optional[models.RedoSchedule]:
    return (
        db.query(models.RedoSchedule)
        .join(models.Attempt, models.RedoSchedule.attempt_id == models.Attempt.id)
        .filter(models.RedoSchedule.id == redo_id, models.Attempt.user_id == user.id)
        .first()
    )


def _cap_for_tier(tier: Optional[int]) -> int:
    if tier is None:
        return SNOOZE_DAY_CAP_DEFAULT
    return SNOOZE_DAY_CAPS.get(int(tier), SNOOZE_DAY_CAP_DEFAULT)


@router.get("/", response_model=List[schemas.RedoOut])
def get_redo_queue(
    due_before: Optional[date] = None,
    include_completed: bool = False,
    include_superseded: bool = Query(False, description="Include superseded audit rows; default false"),
    status: Optional[str] = Query(None, description="Optional status filter: active|snoozed|completed|superseded"),
    group_slug: Optional[str] = Query(None, alias="group", description="Filter by group: all, neetcode-150, blind-75, all-sql or manual-entries"),
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    """
    What's due, sorted deterministically:
      1. active due items first (due_date <= today and still actionable)
      2. higher tier first (needs more attention)
      3. earlier due_date first

    Default excludes completed/superseded; set include_completed or status to surface them.
    Missed days shift forward conceptually — we don't penalize, just sort by tier then due_date.
    Calm, non-shaming: no 'overdue' labeling, just 'ready to revisit'.
    """
    q = (
        db.query(models.RedoSchedule)
        .options(joinedload(models.RedoSchedule.attempt).joinedload(models.Attempt.problem))
        .join(models.Attempt, models.RedoSchedule.attempt_id == models.Attempt.id)
        .join(models.Problem, models.Attempt.problem_id == models.Problem.id)
        .filter(models.Attempt.user_id == user.id)
    )

    # status filtering
    if status:
        # explicit status filter takes precedence over include_* flags
        q = q.filter(models.RedoSchedule.status == status)
    else:
        if not include_completed and not include_superseded:
            # default: only actionable items (active + snoozed with no completed_at)
            # keep historic rows out of the active view without deleting them
            q = q.filter(models.RedoSchedule.completed_at.is_(None))
            # exclude superseded unless caller opted in
            # handle legacy rows where status is NULL -> treat as active if completed_at null
            q = q.filter(or_(models.RedoSchedule.status.is_(None), models.RedoSchedule.status.notin_(["completed", "superseded"])))
        elif include_completed and not include_superseded:
            q = q.filter(or_(models.RedoSchedule.status.is_(None), models.RedoSchedule.status != "superseded"))
        elif include_superseded and not include_completed:
            # include superseded but not completed? combine
            q = q.filter(or_(models.RedoSchedule.status.is_(None), models.RedoSchedule.status != "completed"))
        # both true -> no status filter

    if due_before:
        q = q.filter(models.RedoSchedule.due_date <= due_before)

    if group_slug:
        q = group_rules.filter_by_group(q, db, user, group_slug)

    # Deterministic ordering: actionable due first, then tier desc, then due_date asc, then created_at
    today = datetime.now(timezone.utc).date()
    # actionable = due_date <= today and still not completed/superseded
    # Use CASE for priority: 0 = due and active/snoozed, 1 = everything else (upcoming or completed)
    priority_case = case(
        (
            and_(
                models.RedoSchedule.due_date <= today,
                or_(
                    models.RedoSchedule.status.is_(None),
                    models.RedoSchedule.status.in_(["active", "snoozed"])
                ),
                models.RedoSchedule.completed_at.is_(None)
            ),
            0
        ),
        else_=1
    )
    q = q.order_by(
        priority_case.asc(),
        models.RedoSchedule.tier_at_creation.desc(),
        models.RedoSchedule.due_date.asc(),
        models.RedoSchedule.created_at.asc(),
        models.RedoSchedule.id.asc()
    )

    rows = q.all()

    # Deduplicate active queue by problem to keep it predictable and calm.
    if not include_completed and not include_superseded and status is None:
        seen_problem_ids: set[int] = set()
        deduped = []
        for rs in rows:
            prob_id = None
            try:
                if rs.attempt and rs.attempt.problem:
                    prob_id = rs.attempt.problem.id
                elif rs.attempt:
                    prob_id = rs.attempt.problem_id
            except Exception:
                prob_id = None
            if prob_id is not None:
                if prob_id in seen_problem_ids:
                    continue
                seen_problem_ids.add(prob_id)
            deduped.append(rs)
        rows = deduped

    pids = {rs.attempt.problem_id for rs in rows if rs.attempt}
    by_problem: dict[int, list] = {}
    if pids:
        attempts_rows = (
            db.query(models.Attempt)
            .options(selectinload(models.Attempt.redo_schedules))
            .filter(models.Attempt.user_id == user.id, models.Attempt.problem_id.in_(pids))
            .all()
        )
        for a in attempts_rows:
            by_problem.setdefault(a.problem_id, []).append(a)
    mastery = {pid: compute_mastery(items) for pid, items in by_problem.items()}
    snoozes_used = _snoozes_used_by_problem(db, pids, user.id)

    result = []
    for rs in rows:
        attempt = rs.attempt
        m = mastery.get(attempt.problem_id) if attempt else None
        problem = attempt.problem if attempt else None
        result.append(schemas.RedoOut(
            id=rs.id,
            attempt_id=rs.attempt_id,
            due_date=rs.due_date,
            completed_at=rs.completed_at,
            tier_at_creation=rs.tier_at_creation,
            status=getattr(rs, "status", None) or ("completed" if rs.completed_at else "active"),
            created_at=getattr(rs, "created_at", None),
            updated_at=getattr(rs, "updated_at", None),
            last_reviewed_at=getattr(rs, "last_reviewed_at", None),
            snoozed_count=getattr(rs, "snoozed_count", 0) or 0,
            reason=getattr(rs, "reason", None),
            problem_id=problem.id if problem else None,
            problem_title=problem.title if problem else None,
            difficulty=problem.difficulty if problem else None,
            patterns=problem.patterns if problem else [],
            mastery_weight=round(m.weight, 1) if m else None,
            mastered=m.mastered if m else None,
            snoozes_left=(
                max(0, MAX_SNOOZES_PER_PROBLEM - snoozes_used.get(attempt.problem_id, 0))
                if attempt and rs.completed_at is None and (rs.status or "active") in ("active", "snoozed")
                else None
            ),
        ))
    return result

@router.post("/{redo_id}/complete")
def complete_redo(
    redo_id: int,
    today: Optional[date] = Query(None, description="The user's own date, YYYY-MM-DD"),
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    rs = _owned_redo(db, redo_id, user)
    if not rs:
        raise HTTPException(404, "Redo entry not found")
    if rs.completed_at is not None or rs.status == "completed":
        return {"status": "already_completed", "id": rs.id, "completed_at": rs.completed_at}
    # A redo opens on its due date; it cannot be ticked off before then.
    if rs.due_date > effective_today(today):
        raise HTTPException(409, f"This redo opens on {rs.due_date.isoformat()}. It can't be marked done before then.")
    now = datetime.now(timezone.utc)
    rs.completed_at = now
    rs.status = "completed"
    rs.last_reviewed_at = now
    rs.updated_at = now
    db.commit()
    return {"status": "completed", "id": rs.id, "completed_at": rs.completed_at}

@router.post("/{redo_id}/snooze")
def snooze_redo(
    redo_id: int,
    days: Optional[int] = Query(None, ge=1, le=30, description="Days to snooze (legacy query param)"),
    body: Optional[schemas.SnoozeRequest] = Body(None),
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    """
    Missed days shift redo dates forward — they never reset progress.
    Intentional snoozing: requires a reason, capped per tier so high-need items
    return sooner. Logs snoozed_count for auditability.
    Tier caps: 0-1 -> 7d, 2 -> 5d, 3-4 -> 3d (and absolute max 14d).
    """
    rs = _owned_redo(db, redo_id, user)
    if not rs:
        raise HTTPException(404, "Redo entry not found")
    if rs.completed_at is not None or rs.status == "completed":
        raise HTTPException(400, "Cannot snooze a completed entry")
    if rs.status == "superseded":
        raise HTTPException(400, "Cannot snooze a replaced entry")

    if db.bind and db.bind.dialect.name == "postgresql":
        db.query(models.User.id).filter(models.User.id == user.id).with_for_update().first()

    problem_id = rs.attempt.problem_id
    used = _problem_snoozes_used(db, problem_id, user.id)
    if used >= MAX_SNOOZES_PER_PROBLEM:
        raise HTTPException(
            409,
            f"Snooze limit reached: this problem has already been snoozed {used} of "
            f"{MAX_SNOOZES_PER_PROBLEM} times. Do the redo, or mark it done.",
        )

    # Resolve days/reason from either JSON body or query param (backward compat)
    req_days = None
    reason = None
    if body is not None:
        req_days = body.days
        reason = body.reason
    if req_days is None and days is not None:
        req_days = days
    if req_days is None:
        req_days = 1
        # if no explicit days, keep old default 1
    if reason is None:
        # query-param callers may not send reason; use generic but still log
        reason = f"snoozed {req_days}d via query"

    # Enforce intentionality: reason should be non-empty; allow generic fallback but log it
    reason = (reason or "").strip()[:500]
    if not reason:
        reason = f"snoozed {req_days}d"

    # Cap delay by tier
    cap = _cap_for_tier(rs.tier_at_creation)
    capped_days = min(req_days, cap)
    was_capped = capped_days != req_days

    from datetime import timedelta
    # Shift due_date forward; never reset progress
    original_due = rs.due_date
    rs.due_date = rs.due_date + timedelta(days=capped_days)
    rs.snoozed_count = (rs.snoozed_count or 0) + 1
    # Track reason audit trail incrementally, bounded to avoid unbounded column growth
    prev_reason = rs.reason or ""
    audit_entry = f"[{datetime.now(timezone.utc).isoformat()} snoozed {capped_days}d: {reason}]"
    combined = (prev_reason + " " + audit_entry).strip() if prev_reason else audit_entry
    rs.reason = combined[-4000:]
    rs.status = "snoozed"
    rs.updated_at = datetime.now(timezone.utc)
    # last_reviewed_at stays as last actual review; snooze is not a review

    db.commit()
    return {
        "status": "snoozed",
        "id": rs.id,
        "original_due_date": original_due,
        "new_due_date": rs.due_date,
        "requested_days": req_days,
        "applied_days": capped_days,
        "was_capped": was_capped,
        "cap_for_tier": cap,
        "snoozed_count": rs.snoozed_count,
        "problem_snoozes_used": used + 1,
        "snoozes_left": max(0, MAX_SNOOZES_PER_PROBLEM - used - 1),
        "max_snoozes": MAX_SNOOZES_PER_PROBLEM,
        "reason": rs.reason,
    }
