from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import func
from sqlalchemy.sql.expression import func as sql_func
from typing import List, Optional
import random
from ..core.dependencies import get_db
from ..core.auth import get_admin_user
from .. import models, schemas

router = APIRouter(prefix="/quotes", tags=["quotes"])

@router.get("/", response_model=List[schemas.QuoteOut])
def list_quotes(
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    author: Optional[str] = None,
    search: Optional[str] = None,
    dataset_config: Optional[str] = None,
    db: Session = Depends(get_db)
):
    q = db.query(models.Quote)
    if author:
        q = q.filter(models.Quote.author.ilike(f"%{author}%"))
    if dataset_config:
        q = q.filter(models.Quote.dataset_config == dataset_config)
    if search:
        # Search quote text prefix / substring — substring for usability
        # Keep indexed column scan reasonable with limit.
        q = q.filter(models.Quote.quote.ilike(f"%{search}%"))
    # deterministic order by id for pagination stability
    quotes = q.order_by(models.Quote.id.asc()).offset(skip).limit(limit).all()
    return quotes

@router.get("/random", response_model=schemas.QuoteOut)
def random_quote(
    author: Optional[str] = None,
    dataset_config: Optional[str] = None,
    db: Session = Depends(get_db)
):
    q = db.query(models.Quote)
    if author:
        q = q.filter(models.Quote.author.ilike(f"%{author}%"))
    if dataset_config:
        q = q.filter(models.Quote.dataset_config == dataset_config)
    # Use SQL random() for DB-side random, efficient and uniform
    # Supports both SQLite (RANDOM) and Postgres (RANDOM)
    quote = q.order_by(func.random()).first()
    if not quote:
        raise HTTPException(404, "No quotes found matching filter")
    return quote

@router.get("/{quote_id}", response_model=schemas.QuoteOut)
def get_quote(quote_id: int, db: Session = Depends(get_db)):
    q = db.query(models.Quote).filter(models.Quote.id == quote_id).first()
    if not q:
        raise HTTPException(404, "Quote not found")
    return q

@router.post("/", response_model=schemas.QuoteOut, status_code=201)
def create_quote(payload: schemas.QuoteCreate, db: Session = Depends(get_db), admin: models.User = Depends(get_admin_user)):
    # dedup on exact (quote, author) to keep idempotency with backfill
    existing = db.query(models.Quote).filter(
        models.Quote.quote == payload.quote,
        models.Quote.author == payload.author
    ).first()
    if existing:
        return existing
    obj = models.Quote(**payload.model_dump())
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj

@router.delete("/{quote_id}", status_code=204)
def delete_quote(quote_id: int, db: Session = Depends(get_db), admin: models.User = Depends(get_admin_user)):
    obj = db.query(models.Quote).filter(models.Quote.id == quote_id).first()
    if not obj:
        raise HTTPException(404, "Quote not found")
    db.delete(obj)
    db.commit()
    return None
