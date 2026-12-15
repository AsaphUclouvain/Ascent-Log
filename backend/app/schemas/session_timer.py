from typing import Literal

from pydantic import BaseModel

Phase = Literal["idle", "intake", "solve"]


class SessionPhaseIn(BaseModel):
    """Start, move on or pause: only the phase. The server stamps the moment."""
    problem_id: int
    phase: Phase


class SessionTimerOut(BaseModel):
    """The clock at the moment of the response: seconds so far in each phase. While a
    phase runs, the browser adds the time since it received this, for display only."""
    problem_id: int
    phase: Phase
    intake_seconds: float
    solve_seconds: float
