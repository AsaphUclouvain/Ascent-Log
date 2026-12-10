from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import List, Optional
from ..core.dependencies import get_db
from ..core.auth import get_admin_user, get_current_user, is_admin
from .. import models, schemas
from ..services import search as search_service
from datetime import datetime, timezone

router = APIRouter(prefix="/problems", tags=["problems"])

@router.get("/", response_model=List[schemas.ProblemOut])
def list_problems(
    skip: int = 0,
    limit: int = 100,
    difficulty: Optional[str] = None,
    pattern: Optional[str] = None,
    search: Optional[str] = None,
    list_slug: Optional[str] = Query(None, alias="list", description="Filter by problem list slug"),
    db: Session = Depends(get_db)
):
    q = db.query(models.Problem)
    if difficulty:
        q = q.filter(models.Problem.difficulty == difficulty)
    if list_slug:
        plist = db.query(models.ProblemList).filter(models.ProblemList.slug == list_slug).first()
        if not plist:
            raise HTTPException(404, f"List not found: {list_slug}")
        pids = [r[0] for r in db.query(models.ProblemListMembership.problem_id).filter(models.ProblemListMembership.list_id == plist.id).all()]
        if pids:
            q = q.filter(models.Problem.id.in_(pids))
        else:
            return []
    if search and search_service.normalize(search):
        # Ranked, typo-tolerant search (app/services/search.py): score every
        # candidate's title, then page through the ranked ids.
        rows = q.with_entities(models.Problem.id, models.Problem.title, models.Problem.leetcode_slug).all()
        page_ids = search_service.rank(search, rows)[skip:skip + limit]
        if not page_ids:
            return []
        by_id = {p.id: p for p in db.query(models.Problem).filter(models.Problem.id.in_(page_ids)).all()}
        problems = [by_id[pid] for pid in page_ids if pid in by_id]
    else:
        problems = q.order_by(models.Problem.title.asc(), models.Problem.id.asc()).offset(skip).limit(limit).all()
    # pattern filtering done in python for JSON compatibility across DBs
    if pattern:
        problems = [p for p in problems if p.patterns and pattern in p.patterns]
    return problems

def _slug_from_url(url: str) -> str:
    return url.rstrip("/").rsplit("/", 1)[-1].lower()


def _normalize_leetcode_url(url: str) -> str:
    url = url.strip()
    if not url.endswith("/"):
        url = url + "/"
    return url


@router.post("/quick-add", response_model=schemas.ProblemOut, status_code=201)
def quick_add(payload: schemas.QuickAddRequest, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    """
    Quick-add for Daily problems — idempotent.
    - If Problem with leetcode_url already exists: ensure membership, return it.
    - Else create a minimal Problem from slug (kaggle dataset is the source of truth;
      no live LeetCode GraphQL fetch — use kaggle/huggingface backfills for enrichment).
    Rejects curated lists (is_curated=true) — curated grows only via re-seed.
    """
    # validate list
    plist = db.query(models.ProblemList).filter(models.ProblemList.slug == payload.list_slug).first()
    if not plist:
        raise HTTPException(404, f"List not found: {payload.list_slug}")
    if plist.is_curated:
        raise HTTPException(400, "Cannot quick-add to curated list; use re-seed for NeetCode 150")

    # normalize URL and slug
    norm_url = _normalize_leetcode_url(payload.leetcode_url)
    if "leetcode.com/problems/" not in norm_url:
        raise HTTPException(400, "Invalid leetcode_url — must be https://leetcode.com/problems/<slug>/")
    slug = _slug_from_url(norm_url)

    # check existing by URL (exact) or by slug-derived URL
    existing = db.query(models.Problem).filter(models.Problem.leetcode_url == norm_url).first()
    if not existing:
        # also check by slug (handles trailing slash / http vs https inconsistencies)
        # we compare slug extracted from stored URLs
        for p in db.query(models.Problem).all():
            if p.leetcode_url and _slug_from_url(p.leetcode_url) == slug:
                existing = p
                break

    if existing:
        # ensure membership idempotent
        has_mem = db.query(models.ProblemListMembership).filter(
            models.ProblemListMembership.problem_id == existing.id,
            models.ProblemListMembership.list_id == plist.id,
        ).first()
        if not has_mem:
            mem = models.ProblemListMembership(problem_id=existing.id, list_id=plist.id)
            db.add(mem)
            db.commit()
        return existing

    # Not in DB — create minimal stub. Enrichment comes from kaggle backfill (backfill_kaggle_leetcode_problems.py)
    # or huggingface quotes backfill, not live GraphQL.
    # Try to enrich from kaggle cache if available (optional, best-effort).
    title = slug.replace("-", " ").title()
    difficulty = "Medium"
    description_html = None
    fetched_tags = None
    fetched_difficulty = None
    fetch_source = "quick-add-kaggle"  # indicates stub awaiting kaggle backfill
    source_fetched_at = datetime.now(timezone.utc)
    # best-effort kaggle lookup — if cache present, populate from it (kaggle/huggingface only)
    try:
        from scripts.backfill_kaggle_leetcode_problems import load_dataset_records  # kaggle source of truth
        records = load_dataset_records()
        for rec in records:
            if rec.get("titleSlug") == slug:
                title = rec.get("title") or title
                difficulty = rec.get("difficulty") or difficulty
                description_html = rec.get("description")
                fetched_tags = rec.get("topics")
                fetched_difficulty = rec.get("difficulty")
                fetch_source = "kaggle_dataset"
                break
    except Exception:
        pass  # cache miss is fine — keep minimal stub

    new_prob = models.Problem(
        title=title,
        leetcode_url=norm_url,
        leetcode_slug=slug,
        difficulty=difficulty,
        patterns=[],
        constraints_text="",
        description_html=description_html,
        fetched_tags=fetched_tags,
        fetched_difficulty=fetched_difficulty,
        fetch_source=fetch_source,
        source_fetched_at=source_fetched_at,
    )
    db.add(new_prob)
    db.commit()
    db.refresh(new_prob)

    mem = models.ProblemListMembership(problem_id=new_prob.id, list_id=plist.id)
    db.add(mem)
    db.commit()

    return new_prob


@router.get("/{problem_id}/review", response_model=schemas.ReviewResponse)
def get_review(
    problem_id: int,
    attempt_id: Optional[int] = None,
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    """
    Combined endpoint for Review Mode — read-only refresh without logging a new attempt.
    Returns problem + selected attempt (most recent by default) + ids for selector.
    Kept fast for rapid multi-problem cram sessions.
    """
    problem = db.query(models.Problem).filter(models.Problem.id == problem_id).first()
    if not problem:
        raise HTTPException(404, "Problem not found")

    # all attempts for this problem, most-recent-first
    all_attempts = (
        db.query(models.Attempt)
        .filter(models.Attempt.problem_id == problem_id, models.Attempt.user_id == user.id)
        .order_by(models.Attempt.attempted_at.desc(), models.Attempt.id.desc())
        .all()
    )
    all_ids = [a.id for a in all_attempts]
    attempt_count = len(all_ids)

    selected = None
    if attempt_count == 0:
        selected = None
    elif attempt_id is not None:
        selected = db.query(models.Attempt).filter(models.Attempt.id == attempt_id, models.Attempt.problem_id == problem_id, models.Attempt.user_id == user.id).first()
        if not selected:
            raise HTTPException(404, "Attempt not found for this problem")
    else:
        selected = all_attempts[0]

    return schemas.ReviewResponse(
        problem=problem,
        attempt=selected,
        attempt_count=attempt_count,
        all_attempt_ids=all_ids,
    )


@router.get("/{problem_id}", response_model=schemas.ProblemOut)
def get_problem(problem_id: int, db: Session = Depends(get_db)):
    p = db.query(models.Problem).filter(models.Problem.id == problem_id).first()
    if not p:
        raise HTTPException(404, "Problem not found")
    return p

@router.post("/", response_model=schemas.ProblemOut, status_code=201)
def create_problem(payload: schemas.ProblemCreate, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    obj = models.Problem(**payload.model_dump())
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.post("/manual-entry", response_model=schemas.ProblemOut, status_code=201)
def manual_entry(payload: schemas.ManualEntryRequest, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    """
    Manual entry for problems not in the dataset.
    - Existing fetched data requires force=true before it can be replaced.
    - Add the problem to the requested list only when that list is writable.
    """
    plist = None
    if payload.list_slug:
        plist = db.query(models.ProblemList).filter(models.ProblemList.slug == payload.list_slug).first()
        if not plist:
            raise HTTPException(404, f"List not found: {payload.list_slug}")
        if plist.is_curated:
            raise HTTPException(400, "Cannot add manual entries to a curated list")

    existing = db.query(models.Problem).filter(models.Problem.leetcode_url == payload.leetcode_url).first()
    if existing:
        if existing.fetch_source != "manual" and not payload.force:
            raise HTTPException(409, "Problem already exists; confirm overwrite to replace its data")
        if not is_admin(user):
            # Problems are shared by every account; only an admin may replace one.
            raise HTTPException(403, "This problem already exists in the shared catalog; only an admin can overwrite it")
        existing.title = payload.title
        existing.difficulty = payload.difficulty or "Medium"
        existing.description_html = payload.description_html
        existing.fetched_tags = payload.fetched_tags
        existing.fetched_difficulty = payload.fetched_difficulty or payload.difficulty
        existing.fetch_source = "manual"
        existing.source_fetched_at = datetime.now(timezone.utc)
        existing.patterns = []
        existing.constraints_text = ""
        db.commit()
        db.refresh(existing)
        new_prob = existing
    else:
        new_prob = models.Problem(
            title=payload.title,
            leetcode_url=payload.leetcode_url,
            difficulty=payload.difficulty or "Medium",
            patterns=[],
            constraints_text="",
            description_html=payload.description_html,
            fetched_tags=payload.fetched_tags,
            fetched_difficulty=payload.fetched_difficulty or payload.difficulty,
            fetch_source="manual",
            source_fetched_at=datetime.now(timezone.utc),
        )
        db.add(new_prob)
        db.commit()
        db.refresh(new_prob)

    # Curated lists grow through reseeding, not manual entry.
    if plist:
        has_mem = db.query(models.ProblemListMembership).filter(
            models.ProblemListMembership.problem_id == new_prob.id,
            models.ProblemListMembership.list_id == plist.id,
        ).first()
        if not has_mem:
            db.add(models.ProblemListMembership(problem_id=new_prob.id, list_id=plist.id))
            db.commit()

    return new_prob

@router.put("/{problem_id}", response_model=schemas.ProblemOut)
def update_problem(problem_id: int, payload: schemas.ProblemUpdate, db: Session = Depends(get_db), admin: models.User = Depends(get_admin_user)):
    obj = db.query(models.Problem).filter(models.Problem.id == problem_id).first()
    if not obj:
        raise HTTPException(404, "Problem not found")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(obj, k, v)
    db.commit()
    db.refresh(obj)
    return obj

@router.delete("/{problem_id}", status_code=204)
def delete_problem(problem_id: int, db: Session = Depends(get_db), admin: models.User = Depends(get_admin_user)):
    obj = db.query(models.Problem).filter(models.Problem.id == problem_id).first()
    if not obj:
        raise HTTPException(404, "Problem not found")
    db.delete(obj)
    db.commit()
    return None
