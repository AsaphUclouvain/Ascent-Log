from tests.conftest import TestingSessionLocal, client, models


def test_manual_entry_create_conflict_and_overwrite():
    url = "https://leetcode.com/problems/manual-entry-integration-test/"
    db = TestingSessionLocal()
    try:
        existing = db.query(models.Problem).filter(models.Problem.leetcode_url == url).first()
        if existing:
            db.delete(existing)
            db.commit()
    finally:
        db.close()

    payload = {
        "leetcode_url": url,
        "title": "Manual Entry Integration Test",
        "difficulty": "Easy",
        "description_html": "<p>A sufficiently long problem statement.</p>",
        "fetched_tags": ["Array"],
        "list_slug": "leetcode-practice",
    }
    created = client.post("/problems/manual-entry", json=payload)
    assert created.status_code == 201, created.text
    assert created.json()["fetched_tags"] == ["Array"]
    problem_id = created.json()["id"]

    db = TestingSessionLocal()
    try:
        problem = db.query(models.Problem).filter(models.Problem.id == problem_id).first()
        problem.fetch_source = "kaggle_dataset"
        db.commit()
    finally:
        db.close()

    conflict = client.post("/problems/manual-entry", json={**payload, "title": "Replacement"})
    assert conflict.status_code == 409, conflict.text

    replaced = client.post(
        "/problems/manual-entry",
        json={**payload, "title": "Replacement", "fetched_tags": ["Hash Table"], "force": True},
    )
    assert replaced.status_code == 201, replaced.text
    assert replaced.json()["id"] == problem_id
    assert replaced.json()["title"] == "Replacement"
    assert replaced.json()["fetched_tags"] == ["Hash Table"]


def test_sql_manual_entry_can_be_selected_in_session():
    url = "https://leetcode.com/problems/manual-sql-integration-test/"
    db = TestingSessionLocal()
    try:
        existing = db.query(models.Problem).filter_by(leetcode_url=url).first()
        if existing:
            db.delete(existing)
            db.commit()
    finally:
        db.close()

    payload = {
        "leetcode_url": url,
        "title": "Manual SQL Integration Test",
        "difficulty": "Easy",
        "description_html": "<p>A sufficiently long SQL problem statement.</p>",
        "list_slug": "sql-practice",
    }

    created = client.post("/problems/manual-entry", json=payload)
    assert created.status_code == 201, created.text
    problem_id = created.json()["id"]

    db = TestingSessionLocal()
    try:
        sql_list = db.query(models.ProblemList).filter_by(slug="sql-practice").one()
        membership = (
            db.query(models.ProblemListMembership)
            .filter_by(problem_id=problem_id, list_id=sql_list.id)
            .first()
        )
        assert membership is not None
    finally:
        db.close()

    listed = client.get("/problems/?list=sql-practice")
    assert listed.status_code == 200, listed.text
    assert any(problem["id"] == problem_id for problem in listed.json())

    attempt = client.post(
        "/attempts/",
        json={
            "problem_id": problem_id,
            "mode": "sql_practice",
            "tier_reached": 0,
            "outcome": "solved",
        },
    )
    assert attempt.status_code == 201, attempt.text
    assert attempt.json()["mode"] == "sql_practice"


def test_manual_entry_rejects_unknown_list_without_creating_problem():
    response = client.post(
        "/problems/manual-entry",
        json={
            "leetcode_url": "https://leetcode.com/problems/manual-entry-unknown-list/",
            "title": "Unknown list",
            "list_slug": "missing-list",
        },
    )
    assert response.status_code == 404, response.text

    db = TestingSessionLocal()
    try:
        assert (
            db.query(models.Problem)
            .filter_by(leetcode_url="https://leetcode.com/problems/manual-entry-unknown-list/")
            .first()
            is None
        )
    finally:
        db.close()