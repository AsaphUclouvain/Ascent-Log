"""The session clock's arithmetic (decision 87): a running phase is its banked seconds
plus the time since the server stamped its start. Nothing ticks, so time passes while
the browser is away, and nothing the browser sends can change it."""
from datetime import datetime, timezone
from typing import Tuple

PHASES = ("idle", "intake", "solve")


def _aware(moment: datetime) -> datetime:
    # SQLite returns naive datetimes; they were stored as UTC.
    return moment if moment.tzinfo else moment.replace(tzinfo=timezone.utc)


def elapsed(timer, now: datetime) -> Tuple[float, float]:
    """Seconds in intake and in solve at `now`, the running stretch included."""
    intake, solve = timer.intake_seconds or 0.0, timer.solve_seconds or 0.0
    if timer.phase != "idle" and timer.running_since is not None:
        running = max(0.0, (now - _aware(timer.running_since)).total_seconds())
        if timer.phase == "intake":
            intake += running
        else:
            solve += running
    return intake, solve


def switch_phase(timer, phase: str, now: datetime) -> None:
    """Bank the running stretch into its phase, then run `phase` from `now` (idle: paused)."""
    timer.intake_seconds, timer.solve_seconds = elapsed(timer, now)
    timer.phase = phase
    timer.running_since = None if phase == "idle" else now
