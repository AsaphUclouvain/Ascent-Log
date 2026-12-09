from datetime import date, datetime, timedelta
from typing import List, Optional


def compute_redo_dates(
    tier: int,
    attempt_date: datetime,
    outcome: str,
    confidence_before: Optional[int] = None,
) -> List[date]:
    if outcome in ("unresolved", "gave_up"):
        if tier <= 1:
            return [attempt_date.date() + timedelta(days=7)]
        elif tier == 2:
            return [attempt_date.date() + timedelta(days=3)]
        else:
            return [
                attempt_date.date() + timedelta(days=2),
                attempt_date.date() + timedelta(days=7),
            ]

    strong = confidence_before is not None and confidence_before >= 4 and outcome == "solved"
    weak = confidence_before is not None and confidence_before <= 2

    if tier <= 1:
        days = [21] if strong else [7] if weak else [14]
    elif tier == 2:
        days = [10] if strong else [4] if weak else [7]
    else:
        if strong:
            days = [3, 14]
        elif weak:
            days = [2, 7]
        else:
            days = [3, 10]

    return [attempt_date.date() + timedelta(days=d) for d in days]
