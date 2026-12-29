from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from sqlalchemy import func, or_
from typing import List, Optional
from ..core.dependencies import get_db
from ..core.auth import get_admin_user, get_current_user, get_optional_user, is_admin
from .. import models, schemas
from ..services import search as search_service
from ..services import source_fetch
from ..core import groups as group_rules
from ..core import sources as source_rules
from datetime import datetime, timezone

router = APIRouter(prefix="/problems", tags=["problems"])

@router.get("/", response_model=List[schemas.ProblemOut])
def list_problems(
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=200),
    difficulty: Optional[str] = None,
    pattern: Optional[str] = Query(None, max_length=120),
    search: Optional[str] = Query(None, max_length=120),
    group_slug: Optional[str] = Query(None, alias="group", description="Filter by group: all, neetcode-150, blind-75, all-sql or manual-entries"),
    db: Session = Depends(get_db),
    user: Optional[models.User] = Depends(get_optional_user),
):
    q = db.query(models.Problem)
    if difficulty:
        q = q.filter(models.Problem.difficulty == difficulty)
    q = group_rules.filter_by_group(q, db, user, group_slug)
    if pattern and search_service.normalize(pattern):
        # Patterns are a JSON list, so match them in Python (same on SQLite and
        # Postgres), and filter before searching and paging so no match is lost.
        rows = q.with_entities(models.Problem.id, models.Problem.patterns).all()
        q = q.filter(models.Problem.id.in_([pid for pid, pats in rows if search_service.has_pattern(pats, pattern)]))
    if search and search_service.normalize(search):
        # Ranked, typo-tolerant search (app/services/search.py): score every
        # candidate's title and patterns, then page through the ranked ids.
        rows = q.with_entities(models.Problem.id, models.Problem.title, models.Problem.leetcode_slug, models.Problem.patterns).all()
        page_ids = search_service.rank(search, rows)[skip:skip + limit]
        if not page_ids:
            return []
        by_id = {p.id: p for p in db.query(models.Problem).filter(models.Problem.id.in_(page_ids)).all()}
        problems = [by_id[pid] for pid in page_ids if pid in by_id]
    else:
        problems = q.order_by(models.Problem.title.asc(), models.Problem.id.asc()).offset(skip).limit(limit).all()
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
    return [schemas.GroupOut(slug=g.slug, name=g.name, per_user=g.per_user, on_map=g.slug not in group_rules.NOT_ON_MAP) for g in group_rules.GROUPS]


@router.get("/patterns", response_model=List[str])
def list_patterns(
    group_slug: Optional[str] = Query(None, alias="group", description="all or a group slug, as for GET /problems/"),
    db: Session = Depends(get_db),
    user: Optional[models.User] = Depends(get_optional_user),
):
    """The pattern names in this user's catalogue (or one group of it), A to Z, for
    the Problems page's pattern filter. Names that differ only in case or
    punctuation are listed once. Other users' manual entries are left out."""
    q = db.query(models.Problem.patterns).filter(group_rules.in_users_catalogue(db, user))
    names: dict[str, str] = {}
    for (pats,) in group_rules.filter_by_group(q, db, user, group_slug).all():
        for name in pats or []:
            if key := search_service.normalize(name):
                names.setdefault(key, name)
    return sorted(names.values(), key=str.casefold)


@router.get("/source-page")
def fetch_source_page(
    source: str = Query(..., description="The problem's source: leetcode, datalemur"),
    slug: str = Query(..., pattern=r"^[A-Za-z0-9-]{1,120}$"),
    user: models.User = Depends(get_current_user),
):
    """Fetch a problem from its source and return the raw answer for the Add Problem
    page to parse. Fixed hosts only (services/source_fetch.py)."""
    try:
        page = source_fetch.fetch(source, slug)
    except source_fetch.SourceFetchError as e:
        raise HTTPException(e.status, e.message)
    return {"url": page.url, "body": page.body}


@router.get("/sources", response_model=List[schemas.SourceOut])
def list_sources():
    """The sources the Add Problem page offers. Sources are never tabs or filters."""
    return [schemas.SourceOut(slug=s.slug, name=s.name) for s in source_rules.SOURCES]

def _norm_title(title: Optional[str]) -> str:
    """A title as the duplicate check compares it: case and spacing do not count."""
    return " ".join((title or "").split()).casefold()


def find_conflicts(db: Session, source: str, slug: str, title: str) -> list[tuple[models.Problem, list[str]]]:
    """The problems a new one would duplicate, each with what matched: "link" (the same
    problem on the same source, compared by root link, so an old row stored with
    /description/ or a query still matches) and/or "title" (case and spacing ignored).
    Link matches come first."""
    url = source_rules.canonical_url(source, slug)
    title_key = _norm_title(title)
    link_filters = [models.Problem.source_url.ilike(f"%/{slug}%"), models.Problem.leetcode_url.ilike(f"%/{slug}%")]
    if source == source_rules.LEETCODE:
        link_filters.append(models.Problem.leetcode_slug == slug)
    filters = link_filters + ([func.lower(func.trim(models.Problem.title)) == title_key] if title_key else [])
    conflicts = []
    for p in db.query(models.Problem).filter(or_(*filters)).order_by(models.Problem.id).all():
        fields = []
        if (
            source_rules.canonicalize(p.source_url) == url
            or source_rules.canonicalize(p.leetcode_url) == url
            or (source == source_rules.LEETCODE and p.leetcode_slug == slug)
        ):
            fields.append("link")
        if title_key and _norm_title(p.title) == title_key:
            fields.append("title")
        if fields:
            conflicts.append((p, fields))
    conflicts.sort(key=lambda c: "link" not in c[1])
    return conflicts


@router.post("/quick-add", response_model=schemas.ProblemOut, status_code=201)
def quick_add(payload: schemas.QuickAddRequest, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    """
    Add a LeetCode problem by URL — idempotent.
    - If the problem already exists (by slug), make sure it is labelled LeetCode and return it.
    - Else create it from the Kaggle dataset when the slug is there, or as a minimal stub.
    LeetCode is a source, not a list: no list membership is written.
    """
    norm_url = source_rules.canonicalize(payload.leetcode_url)
    if not norm_url or source_rules.source_from_url(norm_url) != source_rules.LEETCODE:
        raise HTTPException(400, "Invalid leetcode_url — must be https://leetcode.com/problems/<slug>/")
    slug = source_rules.slug_from_url(norm_url)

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
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = (
            db.query(models.Problem)
            .filter(or_(models.Problem.leetcode_slug == slug, models.Problem.leetcode_url == canonical))
            .first()
        )
        if existing:
            return attach_groups(db, user, [existing])[0]
        raise HTTPException(409, "Problem already exists")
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
def create_problem(payload: schemas.ProblemCreate, db: Session = Depends(get_db), admin: models.User = Depends(get_admin_user)):
    data = payload.model_dump()
    if hasattr(data.get("difficulty"), "value"):
        data["difficulty"] = data["difficulty"].value
    obj = models.Problem(**data)
    db.add(obj)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Problem already exists")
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
    - The URL is cut to the problem's root link (core/sources.py) before anything else, so
      the check and the stored link never carry /description, a query or a fragment.
    - A problem that already exists, by root link or by title (find_conflicts), answers 409
      with what matched. It is only replaced with force=true, only by an admin (every
      account sees it), and only when one problem matched: replacing one of two would
      leave the other a duplicate.
    ("/manual-entry" is the old path of this endpoint, kept so old clients keep working.)
    """
    source = payload.source
    if source_rules.source_from_url(payload.url) != source:
        name = source_rules.SOURCES_BY_SLUG[source].name
        raise HTTPException(400, f"That URL is not a {name} problem page")
    slug = source_rules.slug_from_url(payload.url)
    if not slug:
        raise HTTPException(400, "The URL has no problem name in it")
    url = source_rules.canonical_url(source, slug)
    title = " ".join(payload.title.split())
    if not title:
        raise HTTPException(400, "The problem needs a title")

    conflicts = find_conflicts(db, source, slug, title)
    now = datetime.now(timezone.utc)
    if conflicts:
        can_overwrite = is_admin(user) and len(conflicts) == 1
        if payload.force and not is_admin(user):
            raise HTTPException(403, "This problem already exists for everyone; only an admin can overwrite it")
        if not payload.force or not can_overwrite:
            raise HTTPException(409, {
                "code": "problem_exists",
                "message": "Problem already exists; confirm overwrite to replace its data" if can_overwrite
                else "Problem already exists",
                "can_overwrite": can_overwrite,
                "matches": [
                    {"id": p.id, "title": p.title, "source": p.source,
                     "url": p.source_url or p.leetcode_url, "fields": fields}
                    for p, fields in conflicts
                ],
            })
        problem = conflicts[0][0]
    else:
        problem = models.Problem(patterns=[], constraints_text="")
        db.add(problem)

    diff_val = payload.difficulty.value if hasattr(payload.difficulty, "value") else payload.difficulty
    problem.title = title
    problem.difficulty = diff_val or "Medium"
    problem.description_html = payload.description_html
    problem.fetched_tags = payload.fetched_tags
    problem.fetched_difficulty = payload.fetched_difficulty or diff_val
    problem.fetch_source = f"add-{source}"
    problem.source_fetched_at = now
    problem.source = source
    problem.source_url = url
    # A title match from another source becomes this problem, so no old LeetCode link stays.
    problem.leetcode_url = url if source == source_rules.LEETCODE else None
    problem.leetcode_slug = slug if source == source_rules.LEETCODE else None
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Problem already exists")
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
        if hasattr(v, "value"):
            v = v.value
        setattr(obj, k, v)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Problem update conflicts with an existing problem")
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
