"""Settings → Account: profile, password, other sessions, data export, account deletion.

Every route acts on the signed-in user only. The routes that take a password
share the sign-in rate limit, so they cannot be used to guess it.
"""

from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session, joinedload

from ..core.auth import get_current_user
from ..core.config import COOKIE_SECURE, SESSION_COOKIE_NAME
from ..core.dependencies import get_db
from ..core.security import hash_password, token_hash, verify_password
from .. import models
from ..schemas.user import PasswordChange, PasswordConfirm, ProfileUpdate, SessionsOut, UserOut
from .auth import rate_limit

router = APIRouter(prefix="/account", tags=["account"])

EXPORT_VERSION = 1

# Rows that belong to one user through a user_id column. Redo rows belong to
# the user through their attempt. Uploaded image bytes are left out of the
# export (their ids and names are in it); notes refer to them as /images/<id>.
_OWNED = (
    ("practice_days", models.PracticeDay),
    ("session_timers", models.SessionTimer),
    ("mastery_map_progress", models.PatternMapProgress),
    ("toolbox_attempts", models.ToolboxAttempt),
)


def _current_token_hash(request: Request) -> str | None:
    token = request.cookies.get(SESSION_COOKIE_NAME)
    return token_hash(token) if token else None


def _other_sessions(db: Session, user: models.User, request: Request):
    q = db.query(models.UserSession).filter(models.UserSession.user_id == user.id)
    current = _current_token_hash(request)
    if current:
        q = q.filter(models.UserSession.token_hash != current)
    return q


def _check_password(request: Request, user: models.User, password: str) -> None:
    rate_limit(request, scope="password")
    if not verify_password(password, user.password_hash):
        raise HTTPException(403, "That password isn't right")


def _row(obj) -> dict:
    """Every column of a row, so columns added later are exported without a change here."""
    out = {}
    for col in obj.__table__.columns:
        v = getattr(obj, col.key)
        if isinstance(v, (datetime, date)):
            v = v.isoformat()
        elif isinstance(v, bytes):
            continue
        out[col.key] = v
    out.pop("user_id", None)
    return out


@router.patch("/profile", response_model=UserOut)
def update_profile(payload: ProfileUpdate, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    user.display_name = (payload.display_name or "").strip() or None
    db.commit()
    db.refresh(user)
    return user


@router.get("/sessions", response_model=SessionsOut)
def sessions(request: Request, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    now = datetime.now(timezone.utc)
    return {"others": _other_sessions(db, user, request).filter(models.UserSession.expires_at > now).count()}


@router.post("/sessions/sign-out-others", response_model=SessionsOut)
def sign_out_others(request: Request, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    _other_sessions(db, user, request).delete(synchronize_session=False)
    db.commit()
    return {"others": 0}


@router.post("/password", status_code=204)
def change_password(
    payload: PasswordChange, request: Request, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)
):
    _check_password(request, user, payload.current_password)
    user.password_hash = hash_password(payload.new_password)
    # A new password signs out every other browser; this one stays signed in.
    _other_sessions(db, user, request).delete(synchronize_session=False)
    db.commit()
    return Response(status_code=204)


@router.get("/export")
def export(db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    attempts = (
        db.query(models.Attempt)
        .options(joinedload(models.Attempt.problem))
        .filter(models.Attempt.user_id == user.id)
        .order_by(models.Attempt.id)
        .all()
    )
    ids = [a.id for a in attempts]
    problems = {a.problem_id: a.problem for a in attempts if a.problem is not None}
    redos = (
        db.query(models.RedoSchedule).filter(models.RedoSchedule.attempt_id.in_(ids)).order_by(models.RedoSchedule.id).all()
        if ids
        else []
    )
    images = db.query(models.MarkdownImage).filter(models.MarkdownImage.user_id == user.id).all()
    body = {
        "format": "ascent-log-export",
        "version": EXPORT_VERSION,
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "account": {"email": user.email, "display_name": user.display_name,
                    "created_at": user.created_at.isoformat() if user.created_at else None},
        "problems": [
            {"id": p.id, "title": p.title, "source": p.source, "url": p.source_url or p.leetcode_url,
             "difficulty": p.difficulty, "patterns": p.patterns or []}
            for p in sorted(problems.values(), key=lambda p: p.id)
        ],
        "attempts": [_row(a) for a in attempts],
        "redos": [_row(r) for r in redos],
        "images": [{"id": i.id, "filename": i.filename, "content_type": i.content_type, "size_bytes": i.size_bytes}
                   for i in images],
    }
    for key, model in _OWNED:
        body[key] = [_row(r) for r in db.query(model).filter(model.user_id == user.id).order_by(model.id).all()]
    name = f"ascent-log-export-{datetime.now(timezone.utc).date().isoformat()}.json"
    return JSONResponse(body, headers={"Content-Disposition": f'attachment; filename="{name}"'})


@router.delete("", status_code=204)
def delete_account(
    payload: PasswordConfirm, request: Request, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)
):
    """Delete the account and everything it owns. Shared catalog problems stay.

    Rows are deleted here rather than left to ON DELETE CASCADE, because SQLite
    (local runs) does not enforce foreign keys unless asked to.
    """
    _check_password(request, user, payload.password)
    attempt_ids = [a for (a,) in db.query(models.Attempt.id).filter(models.Attempt.user_id == user.id)]
    if attempt_ids:
        db.query(models.RedoSchedule).filter(models.RedoSchedule.attempt_id.in_(attempt_ids)).delete(
            synchronize_session=False
        )
    for model in (models.Attempt, models.MarkdownImage, models.GroupMembership, models.UserSession,
                  *(m for _, m in _OWNED)):
        db.query(model).filter(model.user_id == user.id).delete(synchronize_session=False)
    db.delete(user)
    db.commit()
    response = Response(status_code=204)
    response.delete_cookie(SESSION_COOKIE_NAME, path="/", secure=COOKIE_SECURE, httponly=True, samesite="lax")
    return response
