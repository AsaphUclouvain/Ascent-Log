"""Current-user dependency backed by an httpOnly session cookie."""

from datetime import datetime, timezone

from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session

from .config import ADMIN_EMAILS, SESSION_COOKIE_NAME
from .dependencies import get_db
from .security import token_hash
from .. import models


def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def get_optional_user(request: Request, db: Session = Depends(get_db)):
    token = request.cookies.get(SESSION_COOKIE_NAME)
    if not token:
        return None
    sess = (
        db.query(models.UserSession)
        .filter(models.UserSession.token_hash == token_hash(token))
        .first()
    )
    if not sess:
        return None
    if _aware(sess.expires_at) <= datetime.now(timezone.utc):
        db.delete(sess)
        db.commit()
        return None
    return sess.user


def get_current_user(user=Depends(get_optional_user)):
    if user is None:
        raise HTTPException(status_code=401, detail="Not signed in")
    return user


def is_admin(user) -> bool:
    return bool(user) and user.email.lower() in ADMIN_EMAILS


def get_admin_user(user=Depends(get_current_user)):
    if not is_admin(user):
        raise HTTPException(status_code=403, detail="Only an admin can change shared catalog data")
    return user
