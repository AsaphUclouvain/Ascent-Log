from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
from ..core.dependencies import get_db
from ..core.auth import get_current_user
from .. import models, schemas
from ..toolbox.catalog import TOPICS, get_topic, topic_summary, topic_detail, compute_status
from ..toolbox.runner import run_tests

router = APIRouter(prefix="/toolbox", tags=["toolbox"])


def _attempt_dicts(db: Session, slug: str, user_id: int) -> list:
    rows = (
        db.query(models.ToolboxAttempt)
        .filter(models.ToolboxAttempt.topic_slug == slug, models.ToolboxAttempt.user_id == user_id)
        .order_by(models.ToolboxAttempt.created_at.desc(), models.ToolboxAttempt.id.desc())
        .all()
    )
    return [{"passed": r.passed, "confidence": r.confidence, "created_at": r.created_at} for r in rows]


def _status_for(db: Session, slug: str, user_id: int) -> dict:
    rows = _attempt_dicts(db, slug, user_id)
    info = compute_status(rows)
    # attempts_count needs a cheap extra query only for list/detail views
    return info


@router.get("/topics", response_model=List[schemas.ToolboxTopicSummary])
def list_topics(db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    user_id = user.id
    out = []
    for t in TOPICS:
        info = _status_for(db, t["slug"], user_id)
        count = db.query(models.ToolboxAttempt).filter(models.ToolboxAttempt.topic_slug == t["slug"], models.ToolboxAttempt.user_id == user_id).count()
        s = topic_summary(t)
        s.update(info)
        s["attempts_count"] = count
        out.append(schemas.ToolboxTopicSummary(**s))
    return out


@router.get("/topics/{slug}", response_model=schemas.ToolboxTopicDetail)
def get_topic_detail(slug: str, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    user_id = user.id
    t = get_topic(slug)
    if not t:
        raise HTTPException(404, "Topic not found")
    info = _status_for(db, slug, user_id)
    count = db.query(models.ToolboxAttempt).filter(models.ToolboxAttempt.topic_slug == slug, models.ToolboxAttempt.user_id == user_id).count()
    d = topic_detail(t, include_reference=True)
    d.update(info)
    d["attempts_count"] = count
    return schemas.ToolboxTopicDetail(**d)


@router.get("/topics/{slug}/attempts", response_model=List[schemas.ToolboxAttemptOut])
def list_topic_attempts(slug: str, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    user_id = user.id
    if not get_topic(slug):
        raise HTTPException(404, "Topic not found")
    return (
        db.query(models.ToolboxAttempt)
        .filter(models.ToolboxAttempt.topic_slug == slug, models.ToolboxAttempt.user_id == user_id)
        .order_by(models.ToolboxAttempt.created_at.desc(), models.ToolboxAttempt.id.desc())
        .all()
    )


@router.post("/topics/{slug}/run", response_model=schemas.ToolboxRunResult)
def run_topic_code(slug: str, payload: schemas.ToolboxRunRequest, user: models.User = Depends(get_current_user)):
    """Run submitted code against the topic's predefined tests (no persistence).

    Execution is isolated: static AST allowlist check in this process, then
    a one-shot restricted subprocess with timeout + resource limits.
    See toolbox_runner module docstring for documented limitations.
    """
    t = get_topic(slug)
    if not t:
        raise HTTPException(404, "Topic not found")
    result = run_tests(payload.code, t.get("prelude", ""), t["tests"])
    results = [schemas.ToolboxTestResult(**r) for r in result.get("results", [])]
    return schemas.ToolboxRunResult(
        status=result.get("status", "runtime_error"),
        message=result.get("message"),
        passed=result.get("passed", 0),
        total=result.get("total", len(t["tests"])),
        results=results,
    )


@router.post("/topics/{slug}/attempts", response_model=schemas.ToolboxAttemptOut, status_code=201)
def record_attempt(slug: str, payload: schemas.ToolboxAttemptCreate, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    """Persist a practice attempt. The server re-runs the code in the sandbox
    and derives pass/fail + test summary authoritatively (client cannot spoof)."""
    t = get_topic(slug)
    if not t:
        raise HTTPException(404, "Topic not found")
    result = run_tests(payload.code, t.get("prelude", ""), t["tests"])
    passed = result.get("status") == "ok" and result.get("passed") == result.get("total") and result.get("total", 0) > 0
    summary = {
        "status": result.get("status"),
        "passed": result.get("passed", 0),
        "total": result.get("total", len(t["tests"])),
        "results": result.get("results", []),
        "message": result.get("message"),
    }
    obj = models.ToolboxAttempt(
        user_id=user.id,
        topic_slug=slug,
        passed=passed,
        confidence=payload.confidence,
        submitted_code=payload.code,
        test_summary=summary,
        note=(payload.note or "").strip() or None,
    )
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj
