"""One-time migration: load the FULL Kaggle dataset directly into the DB,
permanently. Every problem in the dataset gets a row — not just NeetCode
150 — classified into NeetCode 150 vs LeetCode Practice via a slug check.

No local JSON cache file. kagglehub already caches its own download under
its own cache dir, so calling load_dataset again doesn't re-hit the network
— there's no reason for this script to duplicate that with a second cache
layer. This script goes dataframe -> DB directly, in one pass.

Idempotent — safe to interrupt and rerun. Once run, this data lives in the
DB permanently: the Daily-add flow becomes "look it up in the DB by slug;
if it's there, use it; if not, open the manual-entry form" — no live API
call needed for anything already covered by this migration.

Run once:      python backfill_kaggle_leetcode_problems.py
Rerun/update:  python backfill_kaggle_leetcode_problems.py --force

DATABASE_URL handling (fixes Docker vs dev.db confusion):
  - Default is taken from env DATABASE_URL, or app.database.DATABASE_URL
    (which defaults to postgresql://leetcode:leetcode@localhost:5432/leetcode_tracker).
  - For local dev (SQLite):  DATABASE_URL=sqlite:////path/to/dev.db python backend/backfill_kaggle_leetcode_problems.py
    or via Makefile: make migrate / make migrate-force
  - For Docker Postgres (recommended):
      Host-side (via exposed port, no docker exec needed):
        DATABASE_URL=postgresql://leetcode:leetcode@localhost:5432/leetcode_tracker python backend/backfill_kaggle_leetcode_problems.py --force
        or: make migrate-docker / make migrate-docker-force
      Container-side (inside Docker network, host 'db'):
        docker compose exec backend python backfill_kaggle_leetcode_problems.py --force
        or: make migrate-exec / make migrate-exec-force
"""
import os as _os
import sys as _sys

# Runnable as `python scripts/x.py` or `python -m scripts.x` from backend/.
_sys.path.insert(0, _os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))))
import ast
import os
from datetime import datetime, timezone

import kagglehub
from kagglehub import KaggleDatasetAdapter

from app.core.config import DATABASE_URL as _DB_URL
from app.core.database import SessionLocal, engine, wait_for_db, Base
from app.models import Problem, ProblemList, ProblemListMembership

DATASET = "alishohadaee/leetcode-problems-dataset"
RAW_FILE = "leetcode_problems.csv"

# Strict allowlist, enforced the moment the dataframe is loaded — before
# a single row is looked at. The raw dataset also has: solution,
# solution_code_python/java/cpp, solution_url, solution_code_url, hints,
# likes, dislikes, stats, similar_questions, category, acceptance_rate,
# description_url. None of those columns are ever read past this line.
ALLOWED_COLUMNS = ["frontendQuestionId", "title", "titleSlug", "url", "difficulty", "paidOnly", "description", "topics"]

NEETCODE_150_LIST_NAME = "NeetCode 150"
PRACTICE_LIST_NAME = "LeetCode Practice"

# slug -> NeetCode's own pattern grouping (used for the pattern-radar feature).
# This is the full 150 — the same set from the original hand-curated seed,
# reduced to just slug + category since title/url/difficulty now come from
# the dataset instead of being retyped by hand (removes a whole class of
# transcription-mismatch risk the old seed_database.py had).
NEETCODE_150_PATTERNS = {
    "contains-duplicate": ["Arrays & Hashing"], "valid-anagram": ["Arrays & Hashing"],
    "two-sum": ["Arrays & Hashing"], "group-anagrams": ["Arrays & Hashing"],
    "top-k-frequent-elements": ["Arrays & Hashing"], "product-of-array-except-self": ["Arrays & Hashing"],
    "valid-sudoku": ["Arrays & Hashing"], "encode-and-decode-strings": ["Arrays & Hashing"],
    "longest-consecutive-sequence": ["Arrays & Hashing"],
    "valid-palindrome": ["Two Pointers"], "two-sum-ii-input-array-is-sorted": ["Two Pointers"],
    "3sum": ["Two Pointers"], "container-with-most-water": ["Two Pointers", "Greedy"],
    "trapping-rain-water": ["Two Pointers", "Dynamic Programming"],
    "best-time-to-buy-and-sell-stock": ["Sliding Window"],
    "longest-substring-without-repeating-characters": ["Sliding Window"],
    "longest-repeating-character-replacement": ["Sliding Window"], "permutation-in-string": ["Sliding Window"],
    "minimum-window-substring": ["Sliding Window"], "sliding-window-maximum": ["Sliding Window"],
    "valid-parentheses": ["Stack"], "min-stack": ["Stack"], "evaluate-reverse-polish-notation": ["Stack"],
    "generate-parentheses": ["Stack"], "daily-temperatures": ["Stack"], "car-fleet": ["Stack"],
    "largest-rectangle-in-histogram": ["Stack"],
    "binary-search": ["Binary Search"], "search-a-2d-matrix": ["Binary Search"],
    "koko-eating-bananas": ["Binary Search"], "find-minimum-in-rotated-sorted-array": ["Binary Search"],
    "search-in-rotated-sorted-array": ["Binary Search"], "time-based-key-value-store": ["Binary Search"],
    "median-of-two-sorted-arrays": ["Binary Search"],
    "reverse-linked-list": ["Linked List"], "merge-two-sorted-lists": ["Linked List"],
    "reorder-list": ["Linked List"], "remove-nth-node-from-end-of-list": ["Linked List"],
    "copy-list-with-random-pointer": ["Linked List"], "add-two-numbers": ["Linked List"],
    "linked-list-cycle": ["Linked List"], "find-the-duplicate-number": ["Linked List", "Binary Search"],
    "lru-cache": ["Linked List"], "merge-k-sorted-lists": ["Linked List", "Heap"],
    "reverse-nodes-in-k-group": ["Linked List"],
    "invert-binary-tree": ["Trees"], "maximum-depth-of-binary-tree": ["Trees"],
    "diameter-of-binary-tree": ["Trees"], "balanced-binary-tree": ["Trees"], "same-tree": ["Trees"],
    "subtree-of-another-tree": ["Trees"], "lowest-common-ancestor-of-a-binary-search-tree": ["Trees"],
    "binary-tree-level-order-traversal": ["Trees"], "binary-tree-right-side-view": ["Trees"],
    "count-good-nodes-in-binary-tree": ["Trees"], "validate-binary-search-tree": ["Trees"],
    "kth-smallest-element-in-a-bst": ["Trees"],
    "construct-binary-tree-from-preorder-and-inorder-traversal": ["Trees"],
    "binary-tree-maximum-path-sum": ["Trees", "Dynamic Programming"],
    "serialize-and-deserialize-binary-tree": ["Trees"],
    "kth-largest-element-in-a-stream": ["Heap"], "last-stone-weight": ["Heap"],
    "k-closest-points-to-origin": ["Heap"], "kth-largest-element-in-an-array": ["Heap"],
    "task-scheduler": ["Heap", "Greedy"], "design-twitter": ["Heap"], "find-median-from-data-stream": ["Heap"],
    "subsets": ["Backtracking"], "combination-sum": ["Backtracking"], "permutations": ["Backtracking"],
    "subsets-ii": ["Backtracking"], "combination-sum-ii": ["Backtracking"], "word-search": ["Backtracking"],
    "palindrome-partitioning": ["Backtracking"], "letter-combinations-of-a-phone-number": ["Backtracking"],
    "n-queens": ["Backtracking"],
    "implement-trie-prefix-tree": ["Tries"], "design-add-and-search-words-data-structure": ["Tries"],
    "word-search-ii": ["Tries", "Backtracking"],
    "number-of-islands": ["Graphs"], "max-area-of-island": ["Graphs"], "clone-graph": ["Graphs"],
    "walls-and-gates": ["Graphs"], "rotting-oranges": ["Graphs"], "pacific-atlantic-water-flow": ["Graphs"],
    "surrounded-regions": ["Graphs"], "course-schedule": ["Graphs"], "course-schedule-ii": ["Graphs"],
    "graph-valid-tree": ["Graphs"], "number-of-connected-components-in-an-undirected-graph": ["Graphs"],
    "redundant-connection": ["Graphs"], "word-ladder": ["Graphs"],
    "reconstruct-itinerary": ["Graphs"], "min-cost-to-connect-all-points": ["Graphs", "Heap"],
    "network-delay-time": ["Graphs", "Heap"], "swim-in-rising-water": ["Graphs", "Heap"],
    "alien-dictionary": ["Graphs"], "cheapest-flights-within-k-stops": ["Graphs", "Dynamic Programming"],
    "climbing-stairs": ["Dynamic Programming"], "min-cost-climbing-stairs": ["Dynamic Programming"],
    "house-robber": ["Dynamic Programming"], "house-robber-ii": ["Dynamic Programming"],
    "longest-palindromic-substring": ["Dynamic Programming"], "palindromic-substrings": ["Dynamic Programming"],
    "decode-ways": ["Dynamic Programming"], "coin-change": ["Dynamic Programming"],
    "maximum-product-subarray": ["Dynamic Programming"], "word-break": ["Dynamic Programming"],
    "longest-increasing-subsequence": ["Dynamic Programming"], "partition-equal-subset-sum": ["Dynamic Programming"],
    "unique-paths": ["Dynamic Programming"], "longest-common-subsequence": ["Dynamic Programming"],
    "best-time-to-buy-and-sell-stock-with-cooldown": ["Dynamic Programming"], "coin-change-ii": ["Dynamic Programming"],
    "target-sum": ["Dynamic Programming"], "interleaving-string": ["Dynamic Programming"],
    "longest-increasing-path-in-a-matrix": ["Dynamic Programming", "Graphs"],
    "distinct-subsequences": ["Dynamic Programming"], "edit-distance": ["Dynamic Programming"],
    "burst-balloons": ["Dynamic Programming"], "regular-expression-matching": ["Dynamic Programming"],
    "maximum-subarray": ["Greedy", "Dynamic Programming"], "jump-game": ["Greedy"], "jump-game-ii": ["Greedy"],
    "gas-station": ["Greedy"], "hand-of-straights": ["Greedy", "Heap"],
    "merge-triplets-to-form-target-triplet": ["Greedy"], "partition-labels": ["Greedy"],
    "valid-parenthesis-string": ["Greedy"],
    "insert-interval": ["Intervals"], "merge-intervals": ["Intervals"],
    "non-overlapping-intervals": ["Intervals", "Greedy"], "meeting-rooms": ["Intervals"],
    "meeting-rooms-ii": ["Intervals", "Heap"], "minimum-interval-to-include-each-query": ["Intervals", "Heap"],
    "rotate-image": ["Math & Geometry"], "spiral-matrix": ["Math & Geometry"],
    "set-matrix-zeroes": ["Math & Geometry"], "happy-number": ["Math & Geometry"], "plus-one": ["Math & Geometry"],
    "powx-n": ["Math & Geometry"], "multiply-strings": ["Math & Geometry"], "detect-squares": ["Math & Geometry"],
    "single-number": ["Bit Manipulation"], "number-of-1-bits": ["Bit Manipulation"],
    "counting-bits": ["Bit Manipulation"], "reverse-bits": ["Bit Manipulation"],
    "missing-number": ["Bit Manipulation"], "sum-of-two-integers": ["Bit Manipulation"],
    "reverse-integer": ["Bit Manipulation"],
}


def load_dataset_records():
    print("Loading dataset via kagglehub (network only if not already cached by kagglehub itself)...")
    import pandas as pd
    cache_candidates = []
    try:
        from kagglehub.config import get_cache_folder
        cache_candidates.append(os.path.join(get_cache_folder(), "datasets", "alishohadaee", "leetcode-problems-dataset", "versions", "1", "leetcode_problems.csv"))
    except Exception:
        pass
    # Host / container shared candidates — order matters: most specific first.
    # KAGGLE_CACHE env is what docker-compose.yml mounts as ${KAGGLE_CACHE}.
    if os.getenv("KAGGLE_CACHE"):
        cache_candidates.append(os.path.join(os.getenv("KAGGLE_CACHE"), "datasets", "alishohadaee", "leetcode-problems-dataset", "versions", "1", "leetcode_problems.csv"))
    cache_candidates.append(os.path.expanduser("~/.cache/kagglehub/datasets/alishohadaee/leetcode-problems-dataset/versions/1/leetcode_problems.csv"))
    cache_candidates.append("/root/.cache/kagglehub/datasets/alishohadaee/leetcode-problems-dataset/versions/1/leetcode_problems.csv")
    cache_candidates.append("/home/asaph/.cache/kagglehub/datasets/alishohadaee/leetcode-problems-dataset/versions/1/leetcode_problems.csv")
    # Also handle legacy host mount path if running inside container with ro mount:
    # docker-compose mounts host ~/.cache/kagglehub at /root/.cache/kagglehub:ro
    # so /root/... is primary inside Docker, ~/.cache is fallback for host.

    # Read an existing cache before calling kagglehub. This matters when the
    # cache is mounted read-only in Docker: kagglehub tries to create its
    # directory before it can discover that the requested file is cached.
    cached_path = next((path for path in cache_candidates if os.path.exists(path)), None)
    if cached_path:
        print(f"  reading cached CSV at {cached_path}")
        df = pd.read_csv(cached_path)
    else:
        try:
            df = kagglehub.dataset_load(KaggleDatasetAdapter.PANDAS, DATASET, RAW_FILE)
        except Exception as e:
            raise RuntimeError(f"Dataset not found in kagglehub cache and load failed: {e}") from e
    # Strict allowlist check
    missing = [c for c in ALLOWED_COLUMNS if c not in df.columns]
    if missing:
        raise ValueError(f"Dataset missing expected columns {missing}, got {list(df.columns)}")
    slim = df[ALLOWED_COLUMNS]
    # Robust NaN -> None (where(...None) leaves NaN for float cols, so iterate)
    import pandas as pd
    records = []
    for _, row in slim.iterrows():
        rec = {}
        for col in ALLOWED_COLUMNS:
            val = row[col]
            if pd.isna(val):
                rec[col] = None
            elif col == "topics" and isinstance(val, str):
                # topics stored as "['Array', 'Hash Table']" -> parse to list
                try:
                    rec[col] = ast.literal_eval(val)
                except:
                    rec[col] = None
            else:
                rec[col] = val
        records.append(rec)
    return records


def fetch_and_cache(refresh: bool = False):
    """Backward-compat stub for old seed_database.py — now a no-op because kagglehub
    already caches its own download. Kept so `from migrate_seed... import fetch_and_cache` doesn't break."""
    # Just verify dataset is loadable; don't create a second JSON cache.
    if refresh:
        print("  --refresh-cache ignored: kagglehub cache is managed internally (delete ~/.cache/kagglehub to force re-download)")
    try:
        # trigger load to verify cache / download
        _ = load_dataset_records()
        print("  dataset verified (kagglehub cache)")
    except Exception as e:
        print(f"  fetch_and_cache stub failed: {e}")
        raise


def get_or_create_list(db, name: str, is_curated: bool) -> ProblemList:
    existing = db.query(ProblemList).filter_by(name=name).first()
    if existing:
        return existing
    new_list = ProblemList(name=name, slug=name.lower().replace(" ", "-"), is_curated=is_curated)
    db.add(new_list)
    db.commit()
    return new_list


def ensure_membership(db, problem_id, list_id):
    existing = (
        db.query(ProblemListMembership)
        .filter_by(problem_id=problem_id, list_id=list_id)
        .first()
    )
    if not existing:
        db.add(ProblemListMembership(problem_id=problem_id, list_id=list_id, added_at=datetime.now(timezone.utc)))


def migrate(force: bool = False):
    # Log which DB we're actually writing to — fixes confusion between dev.db (sqlite)
    # and Docker postgres (postgresql://.../leetcode_tracker).
    # DATABASE_URL is resolved at import time in app.database, but we re-read env to
    # reflect any override passed by Makefile or docker-compose.
    db_url = os.getenv("DATABASE_URL") or _DB_URL
    # Mask password for log but keep host/db visible for debugging Docker vs local:
    safe_url = db_url
    try:
        if "@" in safe_url and "://" in safe_url:
            prefix, rest = safe_url.split("://", 1)
            if "@" in rest:
                creds, hostpart = rest.rsplit("@", 1)
                if ":" in creds:
                    user = creds.split(":")[0]
                    safe_url = f"{prefix}://{user}:***@{hostpart}"
    except Exception:
        pass
    print(f"Target DATABASE_URL: {safe_url}")
    print(f"Engine dialect: {engine.dialect.name if hasattr(engine, 'dialect') else 'unknown'}")
    # Wait for DB (handles Docker cold-start DNS race: 'could not translate host name db')
    wait_for_db(retries=30, interval=2)
    # Ensure tables exist (idempotent)
    try:
        Base.metadata.create_all(bind=engine)
    except Exception as e:
        print(f"WARN create_all failed: {e}")

    records = load_dataset_records()
    db = SessionLocal()
    try:
        # Log existing count before migration for verification (Docker vs SQLite)
        try:
            before = db.query(Problem).count()
            print(f"DB currently has {before} problems before migration (force={force})")
        except Exception as e:
            print(f"Could not count before: {e}")
            before = 0

        neetcode_list = get_or_create_list(db, NEETCODE_150_LIST_NAME, is_curated=True)
        practice_list = get_or_create_list(db, PRACTICE_LIST_NAME, is_curated=False)

        created = updated = skipped = no_description = 0

        # Preload once instead of 2-3 queries per row: on a remote DB (Neon) the
        # old per-row query + commit loop took well over 10 minutes for ~3k rows.
        by_slug = {p.leetcode_slug: p for p in db.query(Problem).filter(Problem.leetcode_slug.isnot(None))}
        no_slug = db.query(Problem).filter(Problem.leetcode_slug.is_(None)).all()
        members = {(m.problem_id, m.list_id) for m in db.query(ProblemListMembership)}
        BATCH = 200
        pending = []  # (problem, list_id, is_update)

        def flush():
            nonlocal created, updated
            if not pending:
                return
            try:
                db.commit()  # assigns ids to new problems
                for prob, list_id, _ in pending:
                    if (prob.id, list_id) not in members:
                        db.add(ProblemListMembership(problem_id=prob.id, list_id=list_id, added_at=datetime.now(timezone.utc)))
                        members.add((prob.id, list_id))
                db.commit()
                for _, _, is_update in pending:
                    if is_update:
                        updated += 1
                    else:
                        created += 1
                print(f"  committed {len(pending)} rows (created {created}, updated {updated})", flush=True)
            except Exception as e:
                db.rollback()
                print(f"  ERROR committing batch of {len(pending)}: {e}", flush=True)
            pending.clear()

        for rec in records:
            slug = rec["titleSlug"]
            if not slug:
                continue
            existing = by_slug.get(slug)
            if not existing:
                # fallback for pre-migration rows where leetcode_slug is still NULL
                existing = next((p for p in no_slug if p.leetcode_url and f"/{slug}/" in p.leetcode_url), None)
                if existing and not existing.leetcode_slug:
                    existing.leetcode_slug = slug
            if existing and not force:
                skipped += 1
                continue

            p = existing or Problem(leetcode_slug=slug)
            p.title = rec["title"]
            p.leetcode_url = rec["url"]
            p.difficulty = rec["difficulty"]
            p.is_premium = bool(rec["paidOnly"]) if rec["paidOnly"] is not None else False
            p.description_html = rec["description"]  # None for some premium rows
            p.fetched_tags = rec["topics"]
            p.patterns = NEETCODE_150_PATTERNS.get(slug) or rec["topics"] or []  # always an array — never null
            p.fetch_source = "kaggle_dataset"
            p.source_fetched_at = datetime.now(timezone.utc)
            if not rec["description"]:
                no_description += 1

            db.add(p)
            by_slug[slug] = p
            target_list = neetcode_list if slug in NEETCODE_150_PATTERNS else practice_list
            pending.append((p, target_list.id, existing is not None))
            if len(pending) >= BATCH:
                flush()
        flush()

        print(f"\nDone. created={created} updated={updated} skipped_existing={skipped} no_description={no_description}")
        print(f"NeetCode 150 membership: {len(NEETCODE_150_PATTERNS)} slugs matched")
        print(f"Everything else classified into: {PRACTICE_LIST_NAME}")
        # Verify final count on the same DB we wrote to (Docker vs SQLite)
        try:
            after = db.query(Problem).count()
            print(f"DB now has {after} total problems (target: {safe_url})")
            if after < 1000 and not force:
                print("Hint: small DB count suggests only NeetCode 150 — run with --force to backfill full 3549 if cache available")
        except Exception as e:
            print(f"Could not count after: {e}")
    finally:
        db.close()


if __name__ == "__main__":
    import sys
    # Support both --force and explicit DATABASE_URL via CLI for Docker convenience:
    # e.g. python backfill_kaggle_leetcode_problems.py --force --database-url postgresql://...
    _force = "--force" in sys.argv
    # Optional --database-url flag (overrides env) for one-off Docker fills without Makefile:
    if "--database-url" in sys.argv:
        try:
            idx = sys.argv.index("--database-url")
            _url = sys.argv[idx + 1]
            os.environ["DATABASE_URL"] = _url
            from app.core.database import _make_engine
            import app.database as _dbmod
            _dbmod.engine = _make_engine(_url)
            _dbmod.DATABASE_URL = _url
            _dbmod.SessionLocal = __import__("sqlalchemy.orm", fromlist=["sessionmaker"]).sessionmaker(autocommit=False, autoflush=False, bind=_dbmod.engine)
            # rebind local references for this process
            globals()["engine"] = _dbmod.engine
            globals()["SessionLocal"] = _dbmod.SessionLocal
            globals()["_DB_URL"] = _url
            # also update Base metadata bind if needed (create_all will use new engine)
            globals()["Base"] = _dbmod.Base
            print(f"Overrode DATABASE_URL via --database-url flag: { _url.split('@')[-1] if '@' in _url else _url }")
        except Exception as e:
            print(f"Failed to handle --database-url: {e}")
    migrate(force=_force)
