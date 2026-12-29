"""Ascent Log — FastAPI entrypoint.

Startup is deterministic and side-effect free:
- No schema mutation at import/startup.
- Schema is managed explicitly via Alembic migrations:
    DATABASE_URL=... alembic upgrade head
  (or `make db-upgrade`).
- Fresh DBs can be initialized with:
    alembic upgrade head   (the base revision creates every table on an empty DB)

The startup hook below is read-only: it logs counts to guide the operator
toward seeding if needed, but never mutates schema.
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware


def _hide_process_environ() -> None:
    """Defense in depth for the toolbox runner: mark this process non-dumpable so
    a child process cannot read /proc/<api pid>/environ (DATABASE_URL etc.)."""
    try:
        import ctypes
        PR_SET_DUMPABLE = 4
        ctypes.CDLL("libc.so.6", use_errno=True).prctl(PR_SET_DUMPABLE, 0, 0, 0, 0)
    except Exception:
        pass


_hide_process_environ()
import os
from contextlib import asynccontextmanager

from .core.config import CORS_ORIGINS
from .core.database import engine
from .routers import account, auth, problems, attempts, redo, stats, quotes, motivation, toolbox, images, session_timer


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Read-only startup check: no schema mutation, no seeding.
    # Schema is managed via Alembic (backend/alembic). Run:
    #   alembic upgrade head
    # to ensure redo_schedule state fields exist (status, created_at, etc.).
    try:
        with engine.connect() as conn:
            result = conn.execute(__import__("sqlalchemy").text("SELECT COUNT(*) FROM problems"))
            count = result.scalar() or 0
            if count == 0:
                print(
                    "No problems found — run `python -m scripts.seed_database` (tries full Kaggle dataset, falls back to NeetCode 150) "
                    "or `python -m scripts.backfill_kaggle_leetcode_problems --force`"
                )
            elif count == 150:
                print(
                    f"Found {count} problems (NeetCode 150 only) — run `python -m scripts.backfill_kaggle_leetcode_problems --force` "
                    "to backfill full Kaggle dataset (3549) if cache available"
                )
            else:
                print(f"Found {count} problems (full dataset)")
            try:
                qcount = conn.execute(__import__("sqlalchemy").text("SELECT COUNT(*) FROM quotes")).scalar() or 0
                if qcount == 0:
                    print(
                        "No quotes found — run `python -m scripts.backfill_huggingface_quotes` to populate from huggingface.co/datasets/asuender/motivational-quotes"
                    )
                else:
                    print(f"Found {qcount} quotes")
            except Exception:
                pass
    except Exception as e:
        print(f"Startup check skipped (DB not ready): {e}")
    yield
    # No shutdown actions needed


app = FastAPI(
    title="Ascent Log",
    description="Methodology-driven practice tracker: tiered hint ladder, dual timers, redo scheduling by tier, no streak-shaming.",
    version="0.1.0",
    lifespan=lifespan,
)

origins = [o.strip() for o in CORS_ORIGINS.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(account.router)
app.include_router(problems.router)
app.include_router(attempts.router)
app.include_router(redo.router)
app.include_router(stats.router)
app.include_router(quotes.router)
app.include_router(motivation.router)
app.include_router(toolbox.router)
app.include_router(images.router)
app.include_router(session_timer.router)


@app.get("/")
def root():
    return {
        "name": "Ascent Log API",
        "docs": "/docs",
        "endpoints": [
            "POST /auth/register",
            "POST /auth/login",
            "POST /auth/logout",
            "GET /auth/me",
            "GET /problems",
            "POST /problems",
            "POST /attempts",
            "GET /attempts?problem_id=",
            "GET /attempts/mastery",
            "GET /redo-queue?due_before=today",
            "GET /stats/patterns",
            "GET /stats/calibration",
            "POST /attempts/{id}/debug-attempt",
            "GET /quotes",
            "GET /quotes/random",
            "GET /quotes/{id}",
            "GET /motivation/today",
            "GET /motivation/random",
            "POST /images/",
            "GET /images/{id}",
        ],
    }


@app.get("/health/live")
def health_live():
    return {"status": "ok"}


@app.get("/health")
def health():
    from fastapi.responses import JSONResponse
    from sqlalchemy import text

    db_ok = True
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception:
        db_ok = False
    body = {"status": "ok" if db_ok else "degraded", "db": "up" if db_ok else "down"}
    return JSONResponse(content=body, status_code=200 if db_ok else 503)
