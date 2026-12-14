"""Sources (where a problem comes from) and groups (what the session tabs show) stay apart."""
from fastapi.testclient import TestClient

from tests.conftest import TestingSessionLocal, app, client, models
from app.core import groups as group_rules
from app.core import sources as source_rules
from app.routers.auth import reset_rate_limit


def _clear():
    db = TestingSessionLocal()
    try:
        db.query(models.RedoSchedule).delete()
        db.query(models.Attempt).delete()
        db.query(models.GroupMembership).delete()
        db.query(models.Problem).delete()
        db.commit()
    finally:
        db.close()


def _add(source, url, title="A Problem", **extra):
    return client.post("/problems/add", json={"source": source, "url": url, "title": title, "difficulty": "Easy", **extra})


def _slugs(resp):
    return sorted(p["title"] for p in resp.json())


# --- the lists the UI reads -------------------------------------------------

def test_groups_endpoint_lists_groups_only_never_sources():
    slugs = [g["slug"] for g in client.get("/problems/groups").json()]
    assert slugs == ["neetcode-150", "blind-75", "all-sql", "manual-entries"]
    assert not set(slugs) & {s.slug for s in source_rules.SOURCES}


def test_sources_endpoint_lists_leetcode_and_datalemur():
    assert client.get("/problems/sources").json() == [
        {"slug": "leetcode", "name": "LeetCode"},
        {"slug": "datalemur", "name": "DataLemur"},
    ]


def test_a_source_is_not_a_group_filter():
    assert client.get("/problems/?group=leetcode").status_code == 404
    assert client.get("/problems/?group=datalemur").status_code == 404


# --- source rules -----------------------------------------------------------

def test_source_from_url_and_slug():
    assert source_rules.source_from_url("https://leetcode.com/problems/two-sum/description/") == "leetcode"
    assert source_rules.source_from_url("datalemur.com/questions/sql-page-with-no-likes") == "datalemur"
    assert source_rules.source_from_url("https://www.hackerrank.com/challenges/x") is None
    assert source_rules.source_from_url("https://notleetcode.com/problems/x") is None
    assert source_rules.slug_from_url("https://leetcode.com/problems/two-sum/description/") == "two-sum"
    assert source_rules.slug_from_url("https://datalemur.com/questions/sql-page-with-no-likes?x=1") == "sql-page-with-no-likes"


# --- Add Problem ------------------------------------------------------------

def test_add_datalemur_problem_stores_source_and_joins_all_sql_and_manual_entries():
    _clear()
    r = _add("datalemur", "https://datalemur.com/questions/sql-page-with-no-likes", "Page With No Likes", category="SQL",
             description_html="<p>Assume you're given two tables</p>")
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["source"] == "datalemur"
    assert body["source_url"] == "https://datalemur.com/questions/sql-page-with-no-likes"
    assert body["leetcode_url"] is None
    assert body["groups"] == ["all-sql", "manual-entries"]
    assert "datalemur" not in body["groups"]


def test_datalemur_python_question_does_not_join_all_sql():
    _clear()
    r = _add("datalemur", "https://datalemur.com/questions/python-some-question", "Py", category="Python")
    assert r.status_code == 201, r.text
    assert r.json()["groups"] == ["manual-entries"]


def test_add_leetcode_problem_with_database_tag_joins_all_sql():
    _clear()
    r = _add("leetcode", "https://leetcode.com/problems/combine-two-tables/description/", "Combine Two Tables",
             fetched_tags=["Database"])
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["source"] == "leetcode"
    assert body["leetcode_url"] == "https://leetcode.com/problems/combine-two-tables/"
    assert body["groups"] == ["all-sql", "manual-entries"]


def test_url_must_match_the_chosen_source():
    _clear()
    r = _add("datalemur", "https://leetcode.com/problems/two-sum/")
    assert r.status_code == 400
    assert "DataLemur" in r.json()["detail"]
    assert _add("hackerrank", "https://hackerrank.com/x").status_code == 422


def test_existing_problem_needs_force_and_admin():
    _clear()
    assert _add("datalemur", "https://datalemur.com/questions/sql-dup", "Dup", category="SQL").status_code == 201
    assert _add("datalemur", "https://datalemur.com/questions/sql-dup", "Dup again").status_code == 409
    r = _add("datalemur", "https://datalemur.com/questions/sql-dup", "Dup v2", category="SQL", force=True)
    assert r.status_code == 201 and r.json()["title"] == "Dup v2"


def test_old_manual_entry_path_still_works():
    _clear()
    r = client.post("/problems/manual-entry", json={"source": "leetcode", "url": "https://leetcode.com/problems/old-path/", "title": "Old Path"})
    assert r.status_code == 201, r.text


# --- group filters ----------------------------------------------------------

def test_manual_entries_is_per_user_and_problems_stay_shared():
    _clear()
    reset_rate_limit()
    assert _add("datalemur", "https://datalemur.com/questions/sql-mine", "Mine", category="SQL").status_code == 201
    other = TestClient(app)
    assert other.post("/auth/register", json={"email": "groups-other@example.com", "password": "longenough1"}).status_code == 201

    assert _slugs(client.get("/problems/?group=manual-entries")) == ["Mine"]
    assert other.get("/problems/?group=manual-entries").json() == []
    # The problem itself is shared: the other user sees it under All and All SQL.
    assert _slugs(other.get("/problems/?group=all")) == ["Mine"]
    assert _slugs(other.get("/problems/?group=all-sql")) == ["Mine"]
    assert other.get("/problems/?group=all").json()[0]["groups"] == ["all-sql"]
    reset_rate_limit()


def test_all_and_legacy_filters():
    _clear()
    _add("leetcode", "https://leetcode.com/problems/lc-one/", "LC One")
    _add("datalemur", "https://datalemur.com/questions/sql-one", "DL One", category="SQL")
    assert _slugs(client.get("/problems/")) == ["DL One", "LC One"]
    assert _slugs(client.get("/problems/?group=all")) == ["DL One", "LC One"]
    # Saved links from before groups keep working.
    assert _slugs(client.get("/problems/?group=daily")) == ["DL One", "LC One"]
    assert _slugs(client.get("/problems/?group=leetcode-practice")) == ["DL One", "LC One"]
    assert _slugs(client.get("/problems/?group=sql-practice")) == ["DL One"]


def test_problem_can_be_in_several_groups():
    _clear()
    db = TestingSessionLocal()
    try:
        p = models.Problem(title="Two Sum", leetcode_slug="two-sum", leetcode_url="https://leetcode.com/problems/two-sum/",
                           source="leetcode", source_url="https://leetcode.com/problems/two-sum/", difficulty="Easy",
                           patterns=["Arrays & Hashing"], constraints_text="")
        db.add(p)
        db.commit()
        group_rules.add_to_group(db, p.id, group_rules.NEETCODE_150)
        group_rules.add_to_group(db, p.id, group_rules.BLIND_75)
        assert group_rules.add_to_group(db, p.id, group_rules.BLIND_75) is False
        db.commit()
    finally:
        db.close()
    rows = client.get("/problems/?group=blind-75").json()
    assert [r["groups"] for r in rows] == [["neetcode-150", "blind-75"]]
    assert len(client.get("/problems/?group=neetcode-150").json()) == 1


def test_redo_and_stats_accept_group_filter():
    _clear()
    assert client.get("/redo-queue/?group=all-sql").status_code == 200
    assert client.get("/stats/patterns?group=blind-75").status_code == 200
    assert client.get("/stats/calibration?group=manual-entries").status_code == 200
    assert client.get("/stats/patterns?group=leetcode").status_code == 404


def test_blind_75_file_has_75_slugs_all_in_neetcode_150():
    from scripts.backfill_kaggle_leetcode_problems import NEETCODE_150_PATTERNS

    slugs = group_rules.blind_75_slugs()
    assert len(slugs) == 75 == len(set(slugs))
    assert set(slugs) <= set(NEETCODE_150_PATTERNS)


def test_fill_shared_groups_seeds_neetcode_blind_and_sql():
    _clear()
    db = TestingSessionLocal()
    try:
        for slug, tags in (("two-sum", ["Array"]), ("combine-two-tables", ["Database"]), ("not-in-any", [])):
            db.add(models.Problem(title=slug, leetcode_slug=slug, source="leetcode", difficulty="Easy",
                                  patterns=[], constraints_text="", fetched_tags=tags))
        db.commit()
        from scripts.seed_groups import fill_shared_groups

        added = fill_shared_groups(db, {"two-sum"})
        assert added == {"neetcode-150": 1, "blind-75": 1, "all-sql": 1}
        assert fill_shared_groups(db, {"two-sum"}) == {"neetcode-150": 0, "blind-75": 0, "all-sql": 0}
    finally:
        db.close()


def test_source_page_only_fetches_fixed_hosts():
    assert client.get("/problems/source-page?source=hackerrank&slug=two-sum").status_code == 400
    assert client.get("/problems/source-page?source=leetcode&slug=two%20sum").status_code == 422
    assert client.get("/problems/source-page?source=datalemur&slug=../../etc").status_code == 422
    assert client.get("/problems/source-page?source=datalemur&slug=http:").status_code == 422


class _FakeResponse:
    def __init__(self, body):
        self.body = body.encode()

    def read(self, _limit):
        return self.body

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


def _capture_urlopen(monkeypatch, body="{}", error=None):
    """Replace urlopen; return the list of requests the API made."""
    from app.services import source_fetch
    sent = []

    def fake(request, timeout):
        sent.append(request)
        if error:
            raise error
        return _FakeResponse(body)

    monkeypatch.setattr(source_fetch.urllib.request, "urlopen", fake)
    return sent


def test_source_page_leetcode_asks_graphql_for_the_slug(monkeypatch):
    sent = _capture_urlopen(monkeypatch, body='{"data":{"question":{"title":"Two Sum"}}}')
    resp = client.get("/problems/source-page?source=leetcode&slug=Two-Sum")
    assert resp.status_code == 200
    assert resp.json() == {"url": "https://leetcode.com/problems/two-sum/", "body": '{"data":{"question":{"title":"Two Sum"}}}'}
    req = sent[0]
    assert req.full_url == "https://leetcode.com/graphql"
    assert req.get_method() == "POST"
    import json
    assert json.loads(req.data)["variables"] == {"titleSlug": "two-sum"}


def test_source_page_datalemur_reads_the_question_page(monkeypatch):
    sent = _capture_urlopen(monkeypatch, body="<html></html>")
    resp = client.get("/problems/source-page?source=datalemur&slug=sql-page-with-no-likes")
    assert resp.status_code == 200
    assert resp.json()["body"] == "<html></html>"
    assert sent[0].full_url == "https://datalemur.com/questions/sql-page-with-no-likes"
    assert sent[0].get_method() == "GET"


def test_source_page_reports_source_failures(monkeypatch):
    import urllib.error
    _capture_urlopen(monkeypatch, error=urllib.error.HTTPError("u", 403, "Forbidden", {}, None))
    resp = client.get("/problems/source-page?source=leetcode&slug=two-sum")
    assert resp.status_code == 502 and resp.json()["detail"] == "LeetCode answered 403"
    _capture_urlopen(monkeypatch, error=urllib.error.HTTPError("u", 404, "Not found", {}, None))
    assert client.get("/problems/source-page?source=datalemur&slug=nope").status_code == 404
    _capture_urlopen(monkeypatch, error=TimeoutError())
    resp = client.get("/problems/source-page?source=datalemur&slug=x")
    assert resp.status_code == 502 and resp.json()["detail"] == "Could not reach DataLemur"
