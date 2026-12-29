from collections import defaultdict
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .. import models, schemas
from ..core import config
from ..core.auth import get_current_user
from ..core.dependencies import get_db
from ..toolbox.catalog import TOPICS, compute_status, get_topic, topic_detail, topic_summary
from ..toolbox.runner import run_tests

router = APIRouter(prefix="/toolbox", tags=["toolbox"])


def _require_toolbox_enabled(user: models.User = Depends(get_current_user)) -> models.User:
    """Keep toolbox disabled unless explicitly opted in via ENABLE_TOOLBOX=true."""
    if not config.ENABLE_TOOLBOX:
        raise HTTPException(404, "Toolbox is disabled")
    return user


def _attempt_dicts(db: Session, slug: str, user_id: int) -> list:
    rows = (
        db.query(
            models.ToolboxAttempt.passed,
            models.ToolboxAttempt.confidence,
            models.ToolboxAttempt.created_at,
        )
        .filter(models.ToolboxAttempt.topic_slug == slug, models.ToolboxAttempt.user_id == user_id)
        .order_by(models.ToolboxAttempt.created_at.desc(), models.ToolboxAttempt.id.desc())
        .all()
    )
    return [{"passed": r[0], "confidence": r[1], "created_at": r[2]} for r in rows]


@router.get("/topics", response_model=List[schemas.ToolboxTopicSummary])
def list_topics(db: Session = Depends(get_db), user: models.User = Depends(_require_toolbox_enabled)):
    rows = (
        db.query(
            models.ToolboxAttempt.topic_slug,
            models.ToolboxAttempt.passed,
            models.ToolboxAttempt.confidence,
            models.ToolboxAttempt.created_at,
        )
        .filter(models.ToolboxAttempt.user_id == user.id)
        .order_by(models.ToolboxAttempt.created_at.desc(), models.ToolboxAttempt.id.desc())
        .all()
    )
    by_slug: dict[str, list[dict]] = defaultdict(list)
    for slug, passed, confidence, created_at in rows:
        by_slug[slug].append({"passed": passed, "confidence": confidence, "created_at": created_at})

    out = []
    for t in TOPICS:
        attempts = by_slug.get(t["slug"], [])
        s = topic_summary(t)
        s.update(compute_status(attempts))
        s["attempts_count"] = len(attempts)
        out.append(schemas.ToolboxTopicSummary(**s))
    return out


@router.get("/topics/{slug}", response_model=schemas.ToolboxTopicDetail)
def get_topic_detail(slug: str, db: Session = Depends(get_db), user: models.User = Depends(_require_toolbox_enabled)):
    t = get_topic(slug)
    if not t:
        raise HTTPException(404, "Topic not found")
    rows = _attempt_dicts(db, slug, user.id)
    d = topic_detail(t, include_reference=True)
    d.update(compute_status(rows))
    d["attempts_count"] = len(rows)
    return schemas.ToolboxTopicDetail(**d)


@router.get("/topics/{slug}/attempts", response_model=List[schemas.ToolboxAttemptOut])
def list_topic_attempts(slug: str, db: Session = Depends(get_db), user: models.User = Depends(_require_toolbox_enabled)):
    if not get_topic(slug):
        raise HTTPException(404, "Topic not found")
    return (
        db.query(models.ToolboxAttempt)
        .filter(models.ToolboxAttempt.topic_slug == slug, models.ToolboxAttempt.user_id == user.id)
        .order_by(models.ToolboxAttempt.created_at.desc(), models.ToolboxAttempt.id.desc())
        .all()
    )


@router.post("/topics/{slug}/run", response_model=schemas.ToolboxRunResult)
def run_topic_code(slug: str, payload: schemas.ToolboxRunRequest, user: models.User = Depends(_require_toolbox_enabled)):
    """Run submitted code against the topic's predefined tests (no persistence).

    Disabled by default unless ENABLE_TOOLBOX=true. Execution is isolated in a
    one-shot restricted subprocess with timeout + resource limits.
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
def record_attempt(slug: str, payload: schemas.ToolboxAttemptCreate, db: Session = Depends(get_db), user: models.User = Depends(_require_toolbox_enabled)):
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
