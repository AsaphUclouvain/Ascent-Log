import urllib.error
import urllib.request

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import or_
from typing import List, Optional
from ..core.dependencies import get_db
from ..core.auth import get_admin_user, get_current_user, get_optional_user, is_admin
from .. import models, schemas
from ..services import search as search_service
from ..core import groups as group_rules
from ..core import sources as source_rules
from datetime import datetime, timezone

router = APIRouter(prefix="/problems", tags=["problems"])

@router.get("/", response_model=List[schemas.ProblemOut])
def list_problems(
    skip: int = 0,
    limit: int = 100,
    difficulty: Optional[str] = None,
    pattern: Optional[str] = None,
    search: Optional[str] = None,
    group_slug: Optional[str] = Query(None, alias="group", description="Filter by group: all, neetcode-150, blind-75, all-sql or manual-entries"),
    db: Session = Depends(get_db),
    user: Optional[models.User] = Depends(get_optional_user),
):
    q = db.query(models.Problem)
    if difficulty:
        q = q.filter(models.Problem.difficulty == difficulty)
    q = group_rules.filter_by_group(q, db, user, group_slug)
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
    return attach_groups(db, user, problems)


def attach_groups(db: Session, user, problems):
    """Set ``groups`` on each problem (the groups it is in, for this user) for ProblemOut."""
    problems = list(problems)
    by_id = group_rules.groups_for(db, user, problems)
    for p in problems:
        p.groups = by_id.get(p.id, [])
    return problems


@router.get("/groups", response_model=List[schemas.GroupOut])
def list_groups():
    """The groups, in tab order. The session tabs and filters show "All" and then these."""
    return [schemas.GroupOut(slug=g.slug, name=g.name, per_user=g.per_user) for g in group_rules.GROUPS]


@router.get("/source-page")
def fetch_source_page(
    source: str = Query(..., description="A source whose pages the Add Problem page can parse"),
    slug: str = Query(..., pattern=r"^[A-Za-z0-9-]{1,120}$"),
    user: models.User = Depends(get_current_user),
):
    """Fetch a problem's page on its source and return the raw HTML for the Add Problem
    page to parse (browsers cannot read another site's pages themselves).
    Only fixed hosts: the URL is built here from the source and the slug, never taken
    from the request, so this cannot be pointed at any other site."""
    if source != source_rules.DATALEMUR:
        raise HTTPException(400, "Only DataLemur pages can be fetched")
    url = source_rules.canonical_url(source, slug.lower())
    request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (Ascent Log)", "Accept": "text/html"})
    try:
        with urllib.request.urlopen(request, timeout=10) as resp:
            html = resp.read(3_000_000).decode("utf-8", errors="replace")
    except urllib.error.HTTPError as e:
        raise HTTPException(404 if e.code == 404 else 502, f"DataLemur answered {e.code}")
    except Exception:
        raise HTTPException(502, "Could not reach DataLemur")
    return {"url": url, "html": html}


@router.get("/sources", response_model=List[schemas.SourceOut])
def list_sources():
    """The sources the Add Problem page offers. Sources are never tabs or filters."""
    return [schemas.SourceOut(slug=s.slug, name=s.name) for s in source_rules.SOURCES]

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
    Add a LeetCode problem by URL — idempotent.
    - If the problem already exists (by slug), make sure it is labelled LeetCode and return it.
    - Else create it from the Kaggle dataset when the slug is there, or as a minimal stub.
    LeetCode is a source, not a list: no list membership is written.
    """
    norm_url = _normalize_leetcode_url(payload.leetcode_url)
    if source_rules.source_from_url(norm_url) != source_rules.LEETCODE or "/problems/" not in norm_url:
        raise HTTPException(400, "Invalid leetcode_url — must be https://leetcode.com/problems/<slug>/")
    slug = _slug_from_url(norm_url)

    existing = (
        db.query(models.Problem)
        .filter(or_(models.Problem.leetcode_slug == slug, models.Problem.leetcode_url == norm_url))
        .first()
    )
    if existing:
        if not existing.source:
            existing.source = source_rules.LEETCODE
            existing.source_url = existing.source_url or existing.leetcode_url
            db.commit()
            db.refresh(existing)
        return attach_groups(db, user, [existing])[0]

    title = slug.replace("-", " ").title()
    difficulty = "Medium"
    description_html = None
    fetched_tags = None
    fetched_difficulty = None
    fetch_source = "quick-add-kaggle"  # stub awaiting kaggle backfill
    try:
        from scripts.backfill_kaggle_leetcode_problems import load_dataset_records
        for rec in load_dataset_records():
            if rec.get("titleSlug") == slug:
                title = rec.get("title") or title
                difficulty = rec.get("difficulty") or difficulty
                description_html = rec.get("description")
                fetched_tags = rec.get("topics")
                fetched_difficulty = rec.get("difficulty")
                fetch_source = "kaggle_dataset"
                break
    except Exception:
        pass  # cache miss is fine — keep the minimal stub

    canonical = source_rules.canonical_url(source_rules.LEETCODE, slug)
    new_prob = models.Problem(
        title=title,
        leetcode_url=canonical,
        leetcode_slug=slug,
        source=source_rules.LEETCODE,
        source_url=canonical,
        difficulty=difficulty,
        patterns=[],
        constraints_text="",
        description_html=description_html,
        fetched_tags=fetched_tags,
        fetched_difficulty=fetched_difficulty,
        fetch_source=fetch_source,
        source_fetched_at=datetime.now(timezone.utc),
    )
    db.add(new_prob)
    db.commit()
    db.refresh(new_prob)
    if group_rules.is_sql_problem(new_prob):
        group_rules.add_to_group(db, new_prob.id, group_rules.ALL_SQL)
        db.commit()
    return attach_groups(db, user, [new_prob])[0]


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
def get_problem(problem_id: int, db: Session = Depends(get_db), user: Optional[models.User] = Depends(get_optional_user)):
    p = db.query(models.Problem).filter(models.Problem.id == problem_id).first()
    if not p:
        raise HTTPException(404, "Problem not found")
    return attach_groups(db, user, [p])[0]

@router.post("/", response_model=schemas.ProblemOut, status_code=201)
def create_problem(payload: schemas.ProblemCreate, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    obj = models.Problem(**payload.model_dump())
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.post("/add", response_model=schemas.ProblemOut, status_code=201)
@router.post("/manual-entry", response_model=schemas.ProblemOut, status_code=201, include_in_schema=False)
def add_problem(payload: schemas.AddProblemRequest, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    """
    The Add Problem page. The user picks the source (LeetCode or DataLemur) and the URL
    must belong to it. Every added problem is shared with everyone and stores its source
    as its source. The problem also goes into the user's own Manual entries group, and
    into All SQL when it is an SQL problem. Sources are never groups.
    - A problem that already exists (same source and slug) is only replaced with force=true,
      and only by an admin, because every account sees it.
    ("/manual-entry" is the old path of this endpoint, kept so old clients keep working.)
    """
    source = payload.source
    if source_rules.source_from_url(payload.url) != source:
        name = source_rules.SOURCES_BY_SLUG[source].name
        raise HTTPException(400, f"That URL is not a {name} problem page")
    slug = source_rules.slug_from_url(payload.url).lower()
    if not slug:
        raise HTTPException(400, "The URL has no problem name in it")
    url = source_rules.canonical_url(source, slug)

    if source == source_rules.LEETCODE:
        existing = (
            db.query(models.Problem)
            .filter(or_(models.Problem.leetcode_slug == slug, models.Problem.leetcode_url == url, models.Problem.source_url == url))
            .first()
        )
    else:
        existing = db.query(models.Problem).filter(models.Problem.source_url == url).first()

    now = datetime.now(timezone.utc)
    if existing:
        if not payload.force:
            raise HTTPException(409, "Problem already exists; confirm overwrite to replace its data")
        if not is_admin(user):
            raise HTTPException(403, "This problem already exists for everyone; only an admin can overwrite it")
        problem = existing
    else:
        problem = models.Problem(patterns=[], constraints_text="")
        db.add(problem)

    problem.title = payload.title
    problem.difficulty = payload.difficulty or "Medium"
    problem.description_html = payload.description_html
    problem.fetched_tags = payload.fetched_tags
    problem.fetched_difficulty = payload.fetched_difficulty or payload.difficulty
    problem.fetch_source = f"add-{source}"
    problem.source_fetched_at = now
    problem.source = source
    problem.source_url = url
    if source == source_rules.LEETCODE:
        problem.leetcode_url = url
        problem.leetcode_slug = slug
    db.flush()
    # The user keeps track of what they added in their own Manual entries group.
    group_rules.add_to_group(db, problem.id, group_rules.MANUAL_ENTRIES, user)
    if group_rules.is_sql_problem(problem, payload.category):
        group_rules.add_to_group(db, problem.id, group_rules.ALL_SQL)
    db.commit()
    db.refresh(problem)
    return attach_groups(db, user, [problem])[0]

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
