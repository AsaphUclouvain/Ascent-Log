"""Toolbox (Python Fundamentals) backend tests: catalog, sandbox, endpoints."""
import sys
sys.path.insert(0, "backend")

from tests.conftest import TestingSessionLocal, client, models, Base, test_engine  # noqa: F401
from app.toolbox.catalog import TOPICS, get_topic, compute_status
from app.toolbox.runner import run_tests, validate_submission

# Ensure toolbox_attempts table exists in the shared test DB
Base.metadata.create_all(bind=test_engine)


def _clear_toolbox():
    db = TestingSessionLocal()
    try:
        db.query(models.ToolboxAttempt).delete()
        db.commit()
    finally:
        db.close()


def test_catalog_has_expected_topics():
    assert 30 <= len(TOPICS) <= 40, f"unexpected topic count {len(TOPICS)}"
    assert get_topic("prefix-suffix-arrays") is not None
    slugs = [t["slug"] for t in TOPICS]
    assert len(set(slugs)) == len(slugs), "slugs must be unique"
    for t in TOPICS:
        for key in ("slug", "name", "category", "description", "recognition",
                    "contract", "invariant", "complexity", "reference",
                    "signature", "starter", "prompt", "examples", "tests", "mistakes"):
            assert t.get(key), f"{t.get('slug')}: missing {key}"
        assert len(t["tests"]) >= 3, f"{t['slug']}: need >=3 tests"


def test_reference_implementations_pass():
    failures = []
    for t in TOPICS:
        r = run_tests(t["reference"], t.get("prelude", ""), t["tests"])
        if not (r.get("status") == "ok" and r.get("passed") == r.get("total")):
            failures.append((t["slug"], r))
    assert not failures, f"references failing: {failures}"


def test_sandbox_rejects_dangerous_code():
    assert validate_submission("import os\nx = 1") is not None
    assert validate_submission("x = open('/etc/passwd')") is not None
    assert validate_submission("x = eval('1')") is not None
    r = run_tests("import os\ndef binary_search(a, t):\n return -1", "", get_topic("binary-search")["tests"])
    assert r["status"] == "rejected"


def test_sandbox_reports_syntax_and_timeout():
    t = get_topic("binary-search")
    r = run_tests("def binary_search(a, t)\n  return 1", "", t["tests"])
    assert r["status"] == "syntax_error"
    r = run_tests("while True:\n pass", "", t["tests"])
    assert r["status"] == "timeout"
    # wrong logic -> ok status but not all passed
    r = run_tests("def binary_search(nums, target):\n return 0", "", t["tests"])
    assert r["status"] == "ok" and r["passed"] < r["total"]


def test_status_transitions():
    assert compute_status([])["status"] == "New"
    assert compute_status([{"passed": False, "confidence": 5, "created_at": None}])["status"] == "Needs review"
    assert compute_status([{"passed": True, "confidence": 5, "created_at": None}])["status"] == "Reliable"
    assert compute_status([{"passed": True, "confidence": 3, "created_at": None}])["status"] == "Practiced"


def test_endpoints_list_detail_run_attempt():
    _clear_toolbox()
    resp = client.get("/toolbox/topics")
    assert resp.status_code == 200, resp.text
    topics = resp.json()
    assert len(topics) == len(TOPICS)
    assert all(s["status"] == "New" for s in topics)

    slug = "binary-search"
    d = client.get(f"/toolbox/topics/{slug}").json()
    assert d["slug"] == slug and "reference" in d and d["signature"]

    assert client.get("/toolbox/topics/nope").status_code == 404

    # run correct code (no persistence)
    t = get_topic(slug)
    r = client.post(f"/toolbox/topics/{slug}/run", json={"code": t["reference"]})
    assert r.status_code == 200, r.text
    assert r.json()["passed"] == r.json()["total"] > 0

    # run wrong code -> failures reported
    r = client.post(f"/toolbox/topics/{slug}/run", json={"code": "def binary_search(nums, target):\n return 0"})
    assert r.json()["passed"] < r.json()["total"]

    # run dangerous code -> rejected, not executed
    r = client.post(f"/toolbox/topics/{slug}/run", json={"code": "import os\ndef binary_search(a,t):\n return -1"})
    assert r.json()["status"] == "rejected"

    # record attempt (server derives pass/fail)
    a = client.post(f"/toolbox/topics/{slug}/attempts", json={"code": t["reference"], "confidence": 5, "note": "felt automatic"})
    assert a.status_code == 201, a.text
    assert a.json()["passed"] is True and a.json()["confidence"] == 5

    # status flips to Reliable
    topics = client.get("/toolbox/topics").json()
    entry = next(s for s in topics if s["slug"] == slug)
    assert entry["status"] == "Reliable", entry

    # failing attempt -> Needs review
    b = client.post(f"/toolbox/topics/{slug}/attempts", json={"code": "def binary_search(nums, target):\n return 0", "confidence": 2})
    assert b.status_code == 201 and b.json()["passed"] is False
    entry = next(s for s in client.get("/toolbox/topics").json() if s["slug"] == slug)
    assert entry["status"] == "Needs review", entry

    # history shows newest first with code + summary + note
    hist = client.get(f"/toolbox/topics/{slug}/attempts").json()
    assert len(hist) == 2 and hist[0]["passed"] is False
    assert hist[1]["note"] == "felt automatic"
    assert hist[1]["test_summary"]["total"] > 0

    # confidence validation
    bad = client.post(f"/toolbox/topics/{slug}/attempts", json={"code": t["reference"], "confidence": 9})
    assert bad.status_code == 422
