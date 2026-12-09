import math
from datetime import datetime


def quality_score(tier: int, outcome: str) -> float:
    if outcome == "unresolved" or outcome == "gave_up":
        return 0.0
    scores = {0: 1.0, 1: 0.85, 2: 0.55, 3: 0.20, 4: 0.05}
    return scores.get(tier, 0.0)


def recency_weight(attempted_at: datetime, now: datetime) -> float:
    days = (now - attempted_at).days
    return math.exp(-days / 30.0)
