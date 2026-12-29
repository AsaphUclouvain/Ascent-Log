"""Email + password sign-in with an httpOnly session cookie."""

import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..core.auth import get_current_user
from ..core.config import (
    ALLOW_SIGNUP,
    COOKIE_SECURE,
    RATE_LIMIT_MAX_KEYS,
    SESSION_COOKIE_NAME,
    SESSION_DAYS,
    TRUST_PROXY_HOPS,
    TRUSTED_PROXY_IPS,
)
from ..core.dependencies import get_db
from ..core.security import burn_password_check, hash_password, new_session_token, token_hash, verify_password
from .. import models
from ..schemas.user import LoginRequest, RegisterRequest, UserOut

router = APIRouter(prefix="/auth", tags=["auth"])

# Small in-process limiter: 10 auth attempts per IP per 5 minutes.
_WINDOW_S = 300
_MAX_HITS = 10
_hits: dict[tuple[str, str], deque[float]] = defaultdict(deque)
_last_prune = 0.0


def _client_ip(request: Request) -> str:
    peer = request.client.host if request.client else "unknown"
    fwd = request.headers.get("x-forwarded-for")
    if fwd and (peer in TRUSTED_PROXY_IPS or TRUST_PROXY_HOPS > 0):
        parts = [p.strip() for p in fwd.split(",") if p.strip()]
        if parts:
            # Read from the right so client-injected leading entries cannot spoof the IP.
            hops = max(1, TRUST_PROXY_HOPS)
            idx = max(0, len(parts) - hops)
            return parts[idx]
    return peer


def _prune_hits(now: float) -> None:
    global _last_prune
    if now - _last_prune < 60 and len(_hits) < RATE_LIMIT_MAX_KEYS:
        return
    _last_prune = now
    expired = [k for k, q in _hits.items() if not q or now - q[-1] > _WINDOW_S]
    for k in expired:
        del _hits[k]
    while len(_hits) >= RATE_LIMIT_MAX_KEYS:
        oldest = min(_hits.items(), key=lambda item: item[1][-1] if item[1] else 0.0)[0]
        del _hits[oldest]


def rate_limit(request: Request, scope: str = "auth") -> None:
    now = time.monotonic()
    _prune_hits(now)
    key = (scope, _client_ip(request))
    q = _hits[key]
    while q and now - q[0] > _WINDOW_S:
        q.popleft()
    if len(q) >= _MAX_HITS:
        raise HTTPException(429, "Too many attempts. Wait a few minutes and try again.")
    q.append(now)


def reset_rate_limit() -> None:
    _hits.clear()


def _start_session(db: Session, response: Response, user: models.User) -> None:
    token = new_session_token()
    expires = datetime.now(timezone.utc) + timedelta(days=SESSION_DAYS)
    db.add(models.UserSession(user_id=user.id, token_hash=token_hash(token), expires_at=expires))
    db.commit()
    response.set_cookie(
        SESSION_COOKIE_NAME,
        token,
        max_age=SESSION_DAYS * 86400,
        httponly=True,
        secure=COOKIE_SECURE,
        samesite="lax",
        path="/",
    )


@router.post("/register", response_model=UserOut, status_code=201)
def register(payload: RegisterRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    if not ALLOW_SIGNUP:
        raise HTTPException(403, "Sign-ups are closed")
    rate_limit(request, scope="register")
    if db.query(models.User).filter(models.User.email == payload.email).first():
        raise HTTPException(409, "An account with this email already exists")
    user = models.User(
        email=payload.email,
        display_name=(payload.display_name or "").strip() or None,
        password_hash=hash_password(payload.password),
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "An account with this email already exists")
    db.refresh(user)
    _start_session(db, response, user)
    return user


@router.post("/login", response_model=UserOut)
def login(payload: LoginRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    rate_limit(request, scope="login")
    user = db.query(models.User).filter(models.User.email == payload.email).first()
    if not user:
        burn_password_check(payload.password)
        raise HTTPException(401, "Wrong email or password")
    if not verify_password(payload.password, user.password_hash):
        raise HTTPException(401, "Wrong email or password")
    # Drop this user's expired sessions while we are here.
    now = datetime.now(timezone.utc)
    db.query(models.UserSession).filter(
        models.UserSession.user_id == user.id, models.UserSession.expires_at < now
    ).delete(synchronize_session=False)
    _start_session(db, response, user)
    return user


@router.post("/logout", status_code=204)
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    token = request.cookies.get(SESSION_COOKIE_NAME)
    if token:
        db.query(models.UserSession).filter(models.UserSession.token_hash == token_hash(token)).delete(
            synchronize_session=False
        )
        db.commit()
    response.delete_cookie(SESSION_COOKIE_NAME, path="/", secure=COOKIE_SECURE, httponly=True, samesite="lax")
    response.status_code = 204
    return response


@router.get("/me", response_model=UserOut)
def me(user: models.User = Depends(get_current_user)):
    return user
