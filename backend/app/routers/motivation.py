from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func
from datetime import date
from ..core.dependencies import get_db
from .. import models

router = APIRouter(prefix="/motivation", tags=["motivation"])

# Simple in-memory cache {iso_date: {quote, author, id}}
_cache: dict = {}

FALLBACK_QUOTES = [
    {"quote": "The tier you needed today is not the tier you'll need in six months.", "author": "this app"},
    {"quote": "Documented and slow beats fast and forgotten by next week.", "author": "this app"},
]

@router.get("/today")
def motivation_today(db: Session = Depends(get_db)):
    """Return one motivational quote for today. Deterministic per calendar day.
    Pools from the quotes table populated by backfill_huggingface_quotes.py (HF dataset).
    Falls back to small curated list if quotes table empty or DB error.
    Contract matches frontend/src/components/DailyMotivation.tsx expectation:
      { quote: string, author: string }
    """
    today = date.today().isoformat()
    if today in _cache:
        return _cache[today]

    # Try to pick deterministic quote for today: offset = day_index % total
    try:
        total = db.query(models.Quote).count()
        if total == 0:
            raise ValueError("no quotes in DB")
        # day_index stable per day
        day_index = (date.today() - date(2024, 1, 1)).days
        offset = day_index % total
        # deterministic selection by id order
        quote_obj = db.query(models.Quote).order_by(models.Quote.id.asc()).offset(offset).limit(1).first()
        if not quote_obj:
            # fallback to random
            quote_obj = db.query(models.Quote).order_by(func.random()).first()
        if quote_obj:
            result = {"quote": quote_obj.quote, "author": quote_obj.author or "unknown", "id": quote_obj.id}
            _cache[today] = result
            return result
        raise ValueError("no quote selected")
    except Exception as e:
        # fallback: random choice from curated list or random DB row
        try:
            fallback = db.query(models.Quote).order_by(func.random()).first()
            if fallback:
                result = {"quote": fallback.quote, "author": fallback.author or "unknown", "id": fallback.id}
                _cache[today] = result
                return result
        except Exception:
            pass
        # final fallback curated
        import random
        result = random.choice(FALLBACK_QUOTES)
        result = {**result, "id": None}
        _cache[today] = result
        return result

@router.get("/random")
def motivation_random(db: Session = Depends(get_db)):
    """Alias for quotes random but under motivation namespace for frontend compatibility."""
    q = db.query(models.Quote).order_by(func.random()).first()
    if not q:
        raise HTTPException(404, "No quotes available")
    return {"quote": q.quote, "author": q.author or "unknown", "id": q.id}
