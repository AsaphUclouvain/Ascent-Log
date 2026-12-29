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
os.environ["ADMIN_EMAILS"] = "tester@example.com"
os.environ["ENABLE_TOOLBOX"] = "true"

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

# Every API test runs as one signed-in account (also an admin, so catalog
# edits work). Rows that tests insert straight into the DB without an owner
# are attributed to that account, so they show up in its scoped queries.
TEST_EMAIL = "tester@example.com"
TEST_PASSWORD = "correct horse battery"
_r = client.post("/auth/register", json={"email": TEST_EMAIL, "password": TEST_PASSWORD})
assert _r.status_code == 201, _r.text
TEST_USER_ID = _r.json()["id"]

from sqlalchemy import event  # noqa: E402

for _owned in (models.Attempt, models.ToolboxAttempt, models.MarkdownImage):
    @event.listens_for(_owned, "before_insert")
    def _default_owner(mapper, connection, target):
        if target.user_id is None:
            target.user_id = TEST_USER_ID

# Ensure default lists exist
def _ensure_lists():
    db = TestingSessionLocal()
    try:
        for slug, name, curated in [
            ("neetcode-150", "NeetCode 150", True),
            ("blind-75", "Blind 75", False),
            ("all-sql", "All SQL", False),
            ("manual-entries", "Manual entries", False),
            ("test-list", "Test List", False),
        ]:
            if not db.query(models.Group).filter(models.Group.slug == slug).first():
                db.add(models.Group(name=name, slug=slug))
        db.commit()
    finally:
        db.close()

_ensure_lists()
