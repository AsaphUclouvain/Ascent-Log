"""Walkthrough links: optimized explanation spans <-> code lines (services/code_links.py)."""
from datetime import datetime, timedelta, timezone

from tests.conftest import TestingSessionLocal, client, models
from app.services.code_links import reanchor_links

NOTES = "Use a hash map. For each number, look up target minus it. Return both indexes."
CODE = "def two_sum(nums, target):\n    seen = {}\n    for i, n in enumerate(nums):\n        if target - n in seen:\n            return [seen[target - n], i]\n        seen[n] = i"


def _problem(title):
    db = TestingSessionLocal()
    try:
        p = models.Problem(title=title, leetcode_slug=title.lower().replace(" ", "-"), difficulty="Easy")
        db.add(p)
        db.commit()
        return p.id
    finally:
        db.close()


def _span(text, words):
    s = NOTES.index(words) if text is None else text.index(words)
    return s, s + len(words)


def _link(words, lines, text=None):
    s, e = _span(text, words)
    return {"start": s, "end": e, "quote": words, "lines": lines}


def _post(pid, links, days_ago=0, **extra):
    when = (datetime.now(timezone.utc) - timedelta(days=days_ago)).isoformat()
    return client.post("/attempts/", json={
        "problem_id": pid, "mode": "all", "tier_reached": 0, "outcome": "solved",
        "attempted_at": when, "optimized_approach_notes": NOTES, "code_submission": CODE,
        "code_links": links, **extra,
    })


def test_links_are_saved_with_the_attempt_many_to_many():
    pid = _problem("Links Two Sum")
    links = [
        _link("Use a hash map.", [2, 6]),            # separate lines
        _link("look up target minus it", [4, 2]),    # line 2 in two links; unsorted
    ]
    r = _post(pid, links)
    assert r.status_code == 201, r.text
    saved = r.json()["code_links"]
    assert [l["lines"] for l in saved] == [[2, 6], [2, 4]]
    got = client.get(f"/attempts/{r.json()['id']}").json()
    assert got["code_links"] == saved


def test_attempt_without_links_reads_as_empty_list():
    pid = _problem("Links None")
    r = _post(pid, None)
    assert r.status_code == 201, r.text
    assert r.json()["code_links"] == []
    review = client.get(f"/problems/{pid}/review")
    assert review.status_code == 200, review.text
    assert review.json()["attempt"]["code_links"] == []


def test_invalid_links_are_refused():
    pid = _problem("Links Invalid")
    good = _link("Use a hash map.", [1])
    cases = [
        {**good, "quote": "something else"},                 # text does not match
        {**good, "end": len(NOTES) + 5},                      # past the explanation
        {**good, "lines": [7]},                               # code has 6 lines
        {**good, "lines": [0]},                               # lines are 1-based
        {**good, "lines": []},                                # a link needs a line
    ]
    for bad in cases:
        r = _post(pid, [bad])
        assert r.status_code == 422, (bad, r.text)
    s, _ = _span(None, "Use a hash map.")
    overlapping = [good, {"start": s + 4, "end": s + 10, "quote": NOTES[s + 4:s + 10], "lines": [2]}]
    assert _post(pid, overlapping).status_code == 422


def test_links_are_replaced_with_put_and_checked():
    pid = _problem("Links Put")
    aid = _post(pid, []).json()["id"]
    r = client.put(f"/attempts/{aid}", json={"code_links": [_link("Return both indexes.", [5])]})
    assert r.status_code == 200, r.text
    assert r.json()["code_links"][0]["lines"] == [5]
    assert client.put(f"/attempts/{aid}", json={"code_links": [_link("Return both indexes.", [99])]}).status_code == 422
    r = client.put(f"/attempts/{aid}", json={"code_links": []})
    assert r.json()["code_links"] == []


def test_editing_the_text_moves_or_drops_links():
    pid = _problem("Links Edit")
    aid = _post(pid, [_link("Use a hash map.", [2]), _link("Return both indexes.", [5, 6])]).json()["id"]
    new_notes = "Idea: " + NOTES.replace("Use a hash map.", "Use a dict.")
    r = client.put(f"/attempts/{aid}", json={"optimized_approach_notes": new_notes})
    links = r.json()["code_links"]
    # The first span's words are gone; the second moved 6 characters right with its words.
    assert len(links) == 1
    assert new_notes[links[0]["start"]:links[0]["end"]] == "Return both indexes."
    # Shorter code drops the lines past its end, and a link left with none.
    r = client.put(f"/attempts/{aid}", json={"code_submission": "def f():\n    pass"})
    assert r.json()["code_links"] == []


def test_other_users_cannot_change_links():
    pid = _problem("Links Owner")
    aid = _post(pid, []).json()["id"]
    db = TestingSessionLocal()
    try:
        other = models.User(email="links-other@example.com", password_hash="x")
        db.add(other)
        db.commit()
        db.query(models.Attempt).filter(models.Attempt.id == aid).update({"user_id": other.id})
        db.commit()
    finally:
        db.close()
    r = client.put(f"/attempts/{aid}", json={"code_links": []})
    assert r.status_code == 404


def test_reanchor_prefers_the_nearest_free_copy():
    text = "two pointers. x. two pointers."
    links = [
        {"start": 17, "end": 30, "quote": "two pointers.", "lines": [1]},   # still in place
        {"start": 2, "end": 15, "quote": "two pointers.", "lines": [2]},    # moved: nearest free copy is 0
    ]
    out = reanchor_links(links, text, "a\nb")
    assert [(l["start"], l["lines"]) for l in out] == [(0, [2]), (17, [1])]
