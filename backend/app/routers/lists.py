from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
from ..core.dependencies import get_db
from .. import models, schemas

router = APIRouter(prefix="/problem-lists", tags=["problem_lists"])


@router.get("/", response_model=List[schemas.ProblemListOut])
def list_problem_lists(db: Session = Depends(get_db)):
    return db.query(models.ProblemList).order_by(models.ProblemList.id).all()


@router.get("/{slug}", response_model=schemas.ProblemListOut)
def get_problem_list(slug: str, db: Session = Depends(get_db)):
    pl = db.query(models.ProblemList).filter(models.ProblemList.slug == slug).first()
    if not pl:
        raise HTTPException(404, f"List not found: {slug}")
    return pl
