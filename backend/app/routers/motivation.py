from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func
from datetime import date, datetime, timezone
from ..core.dependencies import get_db
from .. import models

router = APIRouter(prefix="/motivation", tags=["motivation"])

# Simple in-memory cache {iso_date: {quote, author, id}}
_cache: dict[str, dict] = {}
_MAX_CACHE_DAYS = 7

FALLBACK_QUOTES = [
    {"quote": "The tier you needed today is not the tier you'll need in six months.", "author": "this app"},
    {"quote": "Documented and slow beats fast and forgotten by next week.", "author": "this app"},
]


def _cache_set(key: str, value: dict) -> None:
    if len(_cache) >= _MAX_CACHE_DAYS:
        for old_key in sorted(_cache.keys())[: len(_cache) - _MAX_CACHE_DAYS + 1]:
            _cache.pop(old_key, None)
    _cache[key] = value


@router.get("/today")
def motivation_today(db: Session = Depends(get_db)):
    """Return one motivational quote for today. Deterministic per UTC calendar day.
    Pools from the quotes table populated by backfill_huggingface_quotes.py (HF dataset).
    Falls back to small curated list if quotes table empty or DB error (never caches failures).
    Contract matches frontend/src/components/DailyMotivation.tsx expectation:
      { quote: string, author: string }
    """
    today_date = datetime.now(timezone.utc).date()
    today = today_date.isoformat()
    if today in _cache:
        return _cache[today]

    # Try to pick deterministic quote for today: offset = day_index % total
    try:
        total = db.query(models.Quote).count()
        if total == 0:
            raise ValueError("no quotes in DB")
        # day_index stable per day
        day_index = (today_date - date(2024, 1, 1)).days
        offset = day_index % total
        # deterministic selection by id order
        quote_obj = db.query(models.Quote).order_by(models.Quote.id.asc()).offset(offset).limit(1).first()
        if not quote_obj:
            quote_obj = db.query(models.Quote).order_by(func.random()).first()
        if quote_obj:
            result = {"quote": quote_obj.quote, "author": quote_obj.author or "unknown", "id": quote_obj.id}
            _cache_set(today, result)
            return result
        raise ValueError("no quote selected")
    except Exception:
        # fallback: try a random DB row, else curated list — do not cache failure fallbacks
        try:
            fallback = db.query(models.Quote).order_by(func.random()).first()
            if fallback:
                return {"quote": fallback.quote, "author": fallback.author or "unknown", "id": fallback.id}
        except Exception:
            pass
        import random
        result = random.choice(FALLBACK_QUOTES)
        return {**result, "id": None}

@router.get("/random")
def motivation_random(db: Session = Depends(get_db)):
    """Alias for quotes random but under motivation namespace for frontend compatibility."""
    q = db.query(models.Quote).order_by(func.random()).first()
    if not q:
        raise HTTPException(404, "No quotes available")
    return {"quote": q.quote, "author": q.author or "unknown", "id": q.id}
