import os
import sys
import warnings
import pathlib
from datetime import date, timedelta, datetime, timezone

# Suppress httpx deprecation warning from TestClient's internal use of `app` shortcut
warnings.filterwarnings("ignore", category=DeprecationWarning, message="The 'app' shortcut is now deprecated.*")
warnings.filterwarnings("ignore", category=DeprecationWarning, module="httpx")

# Ensure backend dir is on path for imports
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
os.environ["DATABASE_URL"] = "sqlite:///:memory:"

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from fastapi.testclient import TestClient

from app.core.database import Base
from app.core.dependencies import get_db
from app.main import app  # noqa: F401
from app import models
from app.routers.attempts import compute_redo_dates  # noqa: F401

# Single shared file-based DB for all tests to avoid override conflicts
TEST_DB_URL = "sqlite:////tmp/test_all.db"
pathlib.Path("/tmp/test_all.db").unlink(missing_ok=True)
pathlib.Path("/tmp/test_redo_queue.db").unlink(missing_ok=True)
pathlib.Path("/tmp/test_stats.db").unlink(missing_ok=True)
test_engine = create_engine(TEST_DB_URL, connect_args={"check_same_thread": False})
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)
Base.metadata.create_all(bind=test_engine)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db
client = TestClient(app)

# Ensure default lists exist
def _ensure_lists():
    db = TestingSessionLocal()
    try:
        for slug, name, curated in [
            ("neetcode-150", "NeetCode 150", True),
            ("leetcode-practice", "LeetCode Practice", False),
            ("sql-practice", "SQL Practice", False),
            ("test-list", "Test List", False),
        ]:
            if not db.query(models.ProblemList).filter(models.ProblemList.slug == slug).first():
                db.add(models.ProblemList(name=name, slug=slug, is_curated=curated))
        db.commit()
    finally:
        db.close()

_ensure_lists()
