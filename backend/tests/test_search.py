"""Problem search: matching anywhere, typo tolerance (Levenshtein) and ranking."""

import itertools
import random

from app import models
from app.services.search import EXACT, PREFIX, SUBSTRING, TYPO, WORDS, has_pattern, levenshtein, max_typos, normalize, pattern_score, rank, score

from fastapi.testclient import TestClient

from app.routers.auth import reset_rate_limit

from .conftest import TestingSessionLocal, app, client

CATALOG = [
    (1, "Two Sum", "two-sum"),
    (2, "Two Sum II - Input Array Is Sorted", "two-sum-ii-input-array-is-sorted"),
    (3, "3Sum", "3sum"),
    (4, "Valid Palindrome", "valid-palindrome"),
    (5, "Palindromic Substrings", "palindromic-substrings"),
    (6, "Linked List Cycle", "linked-list-cycle"),
    (7, "Network Delay Time", "network-delay-time"),
    (8, "Combination Sum", "combination-sum"),
    (9, "Subsets", "subsets"),
    (10, "Sum of Two Integers", "sum-of-two-integers"),
    (11, "Path Sum", "path-sum"),
]
TITLES = {pid: title for pid, title, _ in CATALOG}


def titles(query, rows=CATALOG):
    return [TITLES[pid] for pid in rank(query, rows)]


# ---------- Levenshtein ----------

def _reference_distance(a, b):
    """Plain full-table Levenshtein with neighbour swaps costing 1."""
    d = [[0] * (len(b) + 1) for _ in range(len(a) + 1)]
    for i in range(len(a) + 1):
        d[i][0] = i
    for j in range(len(b) + 1):
        d[0][j] = j
    for i in range(1, len(a) + 1):
        for j in range(1, len(b) + 1):
            cost = 0 if a[i - 1] == b[j - 1] else 1
            d[i][j] = min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
            if i > 1 and j > 1 and a[i - 1] == b[j - 2] and a[i - 2] == b[j - 1]:
                d[i][j] = min(d[i][j], d[i - 2][j - 2] + 1)
    return d[-1][-1]


def test_levenshtein_known_values():
    assert levenshtein("kitten", "sitting", 10) == 3
    assert levenshtein("flaw", "lawn", 10) == 2
    assert levenshtein("", "abc", 10) == 3
    assert levenshtein("same", "same", 0) == 0
    assert levenshtein("lsit", "list", 2) == 1  # a swap is one edit


def test_levenshtein_stops_at_the_limit():
    assert levenshtein("abc", "xyz", 1) == 2
    assert levenshtein("a", "abcdef", 2) == 3


def test_levenshtein_matches_the_full_table_on_random_words():
    rng = random.Random(7)
    for _ in range(5000):
        a = "".join(rng.choice("abc") for _ in range(rng.randint(0, 7)))
        b = "".join(rng.choice("abc") for _ in range(rng.randint(0, 7)))
        limit = rng.randint(0, 8)
        full = _reference_distance(a, b)
        assert levenshtein(a, b, limit) == (full if full <= limit else limit + 1), (a, b, limit)


def test_typo_budget_grows_with_word_length():
    assert [max_typos("x" * n) for n in (1, 3, 4, 7, 8, 12)] == [0, 0, 1, 1, 2, 2]


# ---------- matching ----------

def test_normalize_ignores_case_and_punctuation():
    assert normalize("  Two Sum II - Input!  ") == "two sum ii input"


def test_exact_title_is_first():
    assert titles("two sum")[0] == "Two Sum"
    assert score("two sum", "Two Sum").tier == EXACT


def test_slug_counts_as_exact():
    assert score(normalize("two-sum-ii-input-array-is-sorted"), "Two Sum II - Input Array Is Sorted", "two-sum-ii-input-array-is-sorted").tier == EXACT


def test_words_in_any_order():
    found = titles("sum two")
    assert found == ["Two Sum", "Sum of Two Integers", "Two Sum II - Input Array Is Sorted"]
    assert "Sum of Two Integers" in found
    assert score("sum two", "Two Sum").tier == WORDS


def test_word_in_the_middle_or_end_matches():
    found = titles("sum")
    for t in ("Two Sum", "Combination Sum", "Path Sum", "Sum of Two Integers", "3Sum"):
        assert t in found
    assert "Subsets" not in found


def test_inside_a_word_matches():
    assert titles("ycle") == ["Linked List Cycle"]
    assert score("ycle", "Linked List Cycle").tier == SUBSTRING


def test_spaces_left_out_still_match():
    assert titles("twosum")[0] == "Two Sum"


def test_half_typed_words_match():
    assert titles("lin cyc") == ["Linked List Cycle"]
    assert titles("palindrom") == ["Palindromic Substrings", "Valid Palindrome"]


def test_typos_match():
    # One swap from "palindrome"; "Palindromic" is two edits away, so it comes second.
    assert titles("palindorme") == ["Valid Palindrome", "Palindromic Substrings"]
    assert titles("lnked lsit") == ["Linked List Cycle"]
    assert titles("netwrok delay") == ["Network Delay Time"]
    assert titles("combinaton") == ["Combination Sum"]
    assert score("palindorme", "Valid Palindrome").tier == TYPO


def test_short_words_need_no_typos():
    # "sub" is three letters, so it must not match "Sum" with one edit.
    assert titles("sub") == ["Subsets", "Palindromic Substrings"]


def test_nonsense_finds_nothing():
    assert titles("xyzqw") == []
    assert titles("   ") == []
    assert titles("!!!") == []


# ---------- ranking ----------

def test_tiers_rank_in_order():
    rows = [
        (1, "Tree Paths", None),          # typo (trea -> tree)
        (2, "Trea", None),                # exact
        (3, "Treasure Map", None),        # prefix
        (4, "Hidden Treasure", None),     # word start
        (5, "Retreat Plan", None),        # inside a word
        (6, "Great Wall", None),          # typo (trea -> grea)
    ]
    tiers = {pid: score("trea", t).tier for pid, t, _ in rows}
    assert tiers == {1: TYPO, 2: EXACT, 3: PREFIX, 4: WORDS, 5: SUBSTRING, 6: TYPO}
    # The two one-typo titles have the same length, so they sort by title.
    assert rank("trea", rows) == [2, 3, 4, 5, 6, 1]


def test_fewer_typos_rank_first():
    rows = [(1, "Abcdefgh Zz", None), (2, "Abcdefxy Zz", None)]
    assert rank("abcdefgx", rows) == [1, 2]


def test_ranking_does_not_depend_on_row_order():
    expected = rank("sum", CATALOG)
    for perm in itertools.islice(itertools.permutations(CATALOG), 50):
        assert rank("sum", list(perm)) == expected


# ---------- API ----------

def _seed_search_list():
    db = TestingSessionLocal()
    try:
        group = db.query(models.Group).filter_by(slug="search-test").first()
        if group:
            return
        group = models.Group(name="Search test", slug="search-test")
        db.add(group)
        db.flush()
        for _, title, slug in CATALOG:
            p = models.Problem(title=title, leetcode_slug=f"search-test-{slug}", difficulty="Easy", patterns=[])
            db.add(p)
            db.flush()
            db.add(models.GroupMembership(problem_id=p.id, group_id=group.id))
        db.commit()
    finally:
        db.close()


def _api_titles(**params):
    r = client.get("/problems/", params={"group": "search-test", **params})
    assert r.status_code == 200, r.text
    return [p["title"] for p in r.json()]


def test_api_ranks_and_tolerates_typos():
    _seed_search_list()
    assert _api_titles(search="two sum")[0] == "Two Sum"
    assert _api_titles(search="palindorme") == ["Valid Palindrome", "Palindromic Substrings"]
    assert _api_titles(search="ycle") == ["Linked List Cycle"]
    assert _api_titles(search="xyzqw") == []


def test_api_pages_through_ranked_results():
    _seed_search_list()
    everything = _api_titles(search="sum")
    assert len(everything) == 6
    pages = _api_titles(search="sum", skip=0, limit=4) + _api_titles(search="sum", skip=4, limit=4)
    assert pages == everything


def test_api_blank_search_lists_alphabetically():
    _seed_search_list()
    listed = _api_titles(search="   ")
    assert listed == sorted(listed)
    assert len(listed) == len(CATALOG)


# ---------- patterns ----------

def test_pattern_names_match_without_typos():
    assert pattern_score("two pointers", ["Two Pointers"]) == EXACT
    assert pattern_score("sliding", ["Sliding Window"]) == PREFIX
    assert pattern_score("pointer two", ["Arrays", "Two Pointers"]) == WORDS
    assert pattern_score("help", ["Heap / Priority Queue"]) is None
    assert pattern_score("inters", ["Two Pointers"]) is None  # inside a word is not enough
    assert pattern_score("heap", None) is None
    assert has_pattern(["Heap / Priority Queue"], "heap priority queue")
    assert not has_pattern(["Heap / Priority Queue"], "heap")


def test_pattern_matches_rank_after_every_title_match():
    rows = [
        (1, "Trapping Rain Water", None, ["Two Pointers"]),
        (2, "Pointer Games", None, []),            # title word start
        (3, "Container With Most Water", None, ["Two Pointers"]),
        (4, "Two Sum", None, ["Arrays & Hashing"]),
        (5, "Pointr Puzzle", None, []),            # title typo
    ]
    assert rank("pointers", rows) == [2, 5, 1, 3]  # pattern matches: shorter title first
    # Rows without patterns still work (title-only callers).
    assert rank("pointers", [(r[0], r[1], r[2]) for r in rows]) == [2, 5]


PATTERN_ROWS = [
    # (title, difficulty, patterns)
    ("Pat A Pairs", "Easy", ["Two Pointers"]),
    ("Pat B Pairs", "Medium", ["Two Pointers"]),
    ("Pat C Window", "Medium", ["Sliding Window"]),
    ("Pat D Pairs", "Hard", ["two pointers"]),       # other spelling, same pattern
    ("Pat E Heap", "Medium", ["Heap / Priority Queue"]),
    ("Pat F Pairs", "Medium", ["Arrays", "Two Pointers"]),
    ("Pat G Plain", "Easy", []),
    ("Pat H Pairs", "Medium", ["Two Pointers"]),
]


def _seed_pattern_list():
    db = TestingSessionLocal()
    try:
        if db.query(models.Group).filter_by(slug="pattern-test").first():
            return
        group = models.Group(name="Pattern test", slug="pattern-test")
        db.add(group)
        db.flush()
        for title, diff, pats in PATTERN_ROWS:
            p = models.Problem(title=title, leetcode_slug=title.lower().replace(" ", "-"), difficulty=diff, patterns=pats)
            db.add(p)
            db.flush()
            db.add(models.GroupMembership(problem_id=p.id, group_id=group.id))
        db.commit()
    finally:
        db.close()


def _pattern_titles(**params):
    r = client.get("/problems/", params={"group": "pattern-test", **params})
    assert r.status_code == 200, r.text
    return [p["title"] for p in r.json()]


def test_api_pattern_filter_runs_before_paging():
    _seed_pattern_list()
    # The old filter ran on each page after paging: page 1 (A, B) kept both, but
    # page 2 (C, D) dropped C and later matches were spread over pages.
    pairs = ["Pat A Pairs", "Pat B Pairs", "Pat D Pairs", "Pat F Pairs", "Pat H Pairs"]
    assert _pattern_titles(pattern="Two Pointers") == pairs
    paged = [t for skip in (0, 2, 4) for t in _pattern_titles(pattern="Two Pointers", skip=skip, limit=2)]
    assert paged == pairs
    assert _pattern_titles(pattern="Two Pointers", skip=4, limit=2) == ["Pat H Pairs"]
    assert _pattern_titles(pattern="Two Pointers", skip=6, limit=2) == []


def test_api_pattern_filter_combines_with_difficulty_and_search():
    _seed_pattern_list()
    assert _pattern_titles(pattern="two pointers", difficulty="Medium") == ["Pat B Pairs", "Pat F Pairs", "Pat H Pairs"]
    assert _pattern_titles(pattern="Two Pointers", search="pat f") == ["Pat F Pairs"]
    assert _pattern_titles(pattern="Two Pointers", search="window") == []
    assert _pattern_titles(pattern="Graphs") == []
    assert _pattern_titles(pattern="   ") == [t for t, _, _ in PATTERN_ROWS]  # blank = no filter


def test_api_search_finds_problems_by_pattern_name():
    _seed_pattern_list()
    # "window" is in Pat C's title; "sliding" only in its pattern.
    assert _pattern_titles(search="sliding window") == ["Pat C Window"]
    assert _pattern_titles(search="heap priority") == ["Pat E Heap"]
    found = _pattern_titles(search="two pointers")
    assert sorted(found) == ["Pat A Pairs", "Pat B Pairs", "Pat D Pairs", "Pat F Pairs", "Pat H Pairs"]
    paged = [t for skip in (0, 3) for t in _pattern_titles(search="two pointers", skip=skip, limit=3)]
    assert paged == found


def test_api_lists_pattern_names_of_the_users_catalogue():
    _seed_pattern_list()
    r = client.get("/problems/patterns", params={"group": "pattern-test"})
    assert r.status_code == 200, r.text
    assert r.json() == ["Arrays", "Heap / Priority Queue", "Sliding Window", "Two Pointers"]
    assert client.get("/problems/patterns", params={"group": "nope"}).status_code == 404

    # Another user's manual entry: its pattern stays out of my list, and in theirs.
    reset_rate_limit()
    other = TestClient(app)
    assert other.post("/auth/register", json={"email": "patterns-other@example.com", "password": "longenough1"}).status_code == 201
    r = other.post("/problems/add", json={"source": "leetcode", "url": "https://leetcode.com/problems/pattern-private-x/",
                                           "title": "Pattern Private X", "difficulty": "Easy"})
    assert r.status_code == 201, r.text
    db = TestingSessionLocal()
    try:
        db.get(models.Problem, r.json()["id"]).patterns = ["Zebra Private"]
        db.commit()
    finally:
        db.close()
    assert "Zebra Private" in other.get("/problems/patterns").json()
    assert "Zebra Private" not in client.get("/problems/patterns").json()
    reset_rate_limit()
