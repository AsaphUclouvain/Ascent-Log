from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import models
from ..core.auth import get_current_user
from ..core.dependencies import get_db
from ..schemas.session_timer import SessionPhaseIn, SessionTimerOut
from ..services.session_clock import elapsed, switch_phase

router = APIRouter(prefix="/session-timer", tags=["session-timer"])


def _out(timer: models.SessionTimer, now: datetime) -> SessionTimerOut:
    intake, solve = elapsed(timer, now)
    return SessionTimerOut(problem_id=timer.problem_id, phase=timer.phase, intake_seconds=intake, solve_seconds=solve)


def _timer(db: Session, user_id: int) -> Optional[models.SessionTimer]:
    return db.query(models.SessionTimer).filter(models.SessionTimer.user_id == user_id).first()


@router.get("", response_model=Optional[SessionTimerOut])
def get_timer(db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    """The user's session clock, or null when no problem has been started."""
    timer = _timer(db, user.id)
    return _out(timer, datetime.now(timezone.utc)) if timer else None


@router.put("", response_model=SessionTimerOut)
def set_phase(body: SessionPhaseIn, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    """Start (intake or solve), move on, or pause (idle), at the server's moment.
    Another problem than the clock's starts a new clock from 0:00."""
    if not db.query(models.Problem.id).filter(models.Problem.id == body.problem_id).first():
        raise HTTPException(404, "Problem not found")
    now = datetime.now(timezone.utc)
    timer = _timer(db, user.id)
    if timer is None:
        timer = models.SessionTimer(
            user_id=user.id,
            problem_id=body.problem_id,
            phase="idle",
            intake_seconds=0.0,
            solve_seconds=0.0,
            running_since=None,
        )
        switch_phase(timer, body.phase, now)
        db.add(timer)
        try:
            db.commit()
            return _out(timer, now)
        except IntegrityError:
            db.rollback()
            timer = _timer(db, user.id)
            if timer is None:
                raise
    if timer.problem_id != body.problem_id:
        timer.problem_id = body.problem_id
        timer.phase, timer.intake_seconds, timer.solve_seconds, timer.running_since = "idle", 0.0, 0.0, None
    switch_phase(timer, body.phase, now)
    db.commit()
    return _out(timer, now)


@router.delete("", status_code=204)
def reset_timer(db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    """Both timers back to 0:00 (the clock is removed)."""
    db.query(models.SessionTimer).filter(models.SessionTimer.user_id == user.id).delete(synchronize_session=False)
    db.commit()
    return Response(status_code=204)


def take_seconds(db: Session, user_id: int, problem_id: int, now: datetime) -> tuple:
    """The whole seconds the server counted on this problem, for the attempt being logged,
    and the clock removed with it (not committed here). (0, 0) without a clock for it."""
    timer = _timer(db, user_id)
    if timer is None or timer.problem_id != problem_id:
        return 0, 0
    intake, solve = elapsed(timer, now)
    db.delete(timer)
    return int(intake), int(solve)
