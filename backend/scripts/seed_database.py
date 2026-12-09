"""Seed the entire database — orchestrates both problem and quote backfills.

Runs:
  1. LeetCode problems from Kaggle (alishohadaee/leetcode-problems-dataset) via `backfill_kaggle_leetcode_problems.py`
  2. Motivational quotes from HuggingFace (asuender/motivational-quotes) via `backfill_huggingface_quotes.py`

Follows the same idempotent pattern: safe to re-run without --force, --force drops and
re-seeds everything. Each backfill is independently guarded (SyncState for quotes,
count/cache checks for problems).

Usage:
  python seed_database.py           # idempotent — seeds missing data only
  python seed_database.py --force   # drops all tables and re-seeds everything
  python seed_database.py --skip-quotes   # only seed problems
  python seed_database.py --skip-problems # only seed quotes
"""
import os as _os
import sys as _sys

# Runnable as `python scripts/x.py` or `python -m scripts.x` from backend/.
_sys.path.insert(0, _os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))))
from app.core.database import SessionLocal, Base, engine, wait_for_db
from app.models import Problem, ProblemList, ProblemListMembership

def _fix_is_curated_type():
    # Early DBs created is_curated as INTEGER (SQLite compat per first model).
    # Current model expects BOOLEAN, Postgres rejects boolean->integer.
    # Alter once, ignore on SQLite or if already boolean.
    try:
        from sqlalchemy import text
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE problem_lists ALTER COLUMN is_curated TYPE BOOLEAN USING is_curated::boolean"))
            print("Migrated problem_lists.is_curated integer -> boolean")
    except Exception:
        pass

# NeetCode 150 list - curated 150
NEETCODE_150 = [
    # Arrays & Hashing
    ("Contains Duplicate", "https://leetcode.com/problems/contains-duplicate/", "Easy", ["Arrays & Hashing"]),
    ("Valid Anagram", "https://leetcode.com/problems/valid-anagram/", "Easy", ["Arrays & Hashing"]),
    ("Two Sum", "https://leetcode.com/problems/two-sum/", "Easy", ["Arrays & Hashing"]),
    ("Group Anagrams", "https://leetcode.com/problems/group-anagrams/", "Medium", ["Arrays & Hashing"]),
    ("Top K Frequent Elements", "https://leetcode.com/problems/top-k-frequent-elements/", "Medium", ["Arrays & Hashing"]),
    ("Product of Array Except Self", "https://leetcode.com/problems/product-of-array-except-self/", "Medium", ["Arrays & Hashing"]),
    ("Valid Sudoku", "https://leetcode.com/problems/valid-sudoku/", "Medium", ["Arrays & Hashing"]),
    ("Encode and Decode Strings", "https://leetcode.com/problems/encode-and-decode-strings/", "Medium", ["Arrays & Hashing"]),
    ("Longest Consecutive Sequence", "https://leetcode.com/problems/longest-consecutive-sequence/", "Medium", ["Arrays & Hashing"]),
    # Two Pointers
    ("Valid Palindrome", "https://leetcode.com/problems/valid-palindrome/", "Easy", ["Two Pointers"]),
    ("Two Sum II - Input Array Is Sorted", "https://leetcode.com/problems/two-sum-ii-input-array-is-sorted/", "Medium", ["Two Pointers"]),
    ("3Sum", "https://leetcode.com/problems/3sum/", "Medium", ["Two Pointers"]),
    ("Container With Most Water", "https://leetcode.com/problems/container-with-most-water/", "Medium", ["Two Pointers", "Greedy"]),
    ("Trapping Rain Water", "https://leetcode.com/problems/trapping-rain-water/", "Hard", ["Two Pointers", "Dynamic Programming"]),
    # Sliding Window
    ("Best Time to Buy And Sell Stock", "https://leetcode.com/problems/best-time-to-buy-and-sell-stock/", "Easy", ["Sliding Window"]),
    ("Longest Substring Without Repeating Characters", "https://leetcode.com/problems/longest-substring-without-repeating-characters/", "Medium", ["Sliding Window"]),
    ("Longest Repeating Character Replacement", "https://leetcode.com/problems/longest-repeating-character-replacement/", "Medium", ["Sliding Window"]),
    ("Permutation In String", "https://leetcode.com/problems/permutation-in-string/", "Medium", ["Sliding Window"]),
    ("Minimum Window Substring", "https://leetcode.com/problems/minimum-window-substring/", "Hard", ["Sliding Window"]),
    ("Sliding Window Maximum", "https://leetcode.com/problems/sliding-window-maximum/", "Hard", ["Sliding Window"]),
    # Stack
    ("Valid Parentheses", "https://leetcode.com/problems/valid-parentheses/", "Easy", ["Stack"]),
    ("Min Stack", "https://leetcode.com/problems/min-stack/", "Medium", ["Stack"]),
    ("Evaluate Reverse Polish Notation", "https://leetcode.com/problems/evaluate-reverse-polish-notation/", "Medium", ["Stack"]),
    ("Generate Parentheses", "https://leetcode.com/problems/generate-parentheses/", "Medium", ["Stack"]),
    ("Daily Temperatures", "https://leetcode.com/problems/daily-temperatures/", "Medium", ["Stack"]),
    ("Car Fleet", "https://leetcode.com/problems/car-fleet/", "Medium", ["Stack"]),
    ("Largest Rectangle In Histogram", "https://leetcode.com/problems/largest-rectangle-in-histogram/", "Hard", ["Stack"]),
    # Binary Search
    ("Binary Search", "https://leetcode.com/problems/binary-search/", "Easy", ["Binary Search"]),
    ("Search a 2D Matrix", "https://leetcode.com/problems/search-a-2d-matrix/", "Medium", ["Binary Search"]),
    ("Koko Eating Bananas", "https://leetcode.com/problems/koko-eating-bananas/", "Medium", ["Binary Search"]),
    ("Find Minimum In Rotated Sorted Array", "https://leetcode.com/problems/find-minimum-in-rotated-sorted-array/", "Medium", ["Binary Search"]),
    ("Search In Rotated Sorted Array", "https://leetcode.com/problems/search-in-rotated-sorted-array/", "Medium", ["Binary Search"]),
    ("Time Based Key Value Store", "https://leetcode.com/problems/time-based-key-value-store/", "Medium", ["Binary Search"]),
    ("Median of Two Sorted Arrays", "https://leetcode.com/problems/median-of-two-sorted-arrays/", "Hard", ["Binary Search"]),
    # Linked List
    ("Reverse Linked List", "https://leetcode.com/problems/reverse-linked-list/", "Easy", ["Linked List"]),
    ("Merge Two Sorted Lists", "https://leetcode.com/problems/merge-two-sorted-lists/", "Easy", ["Linked List"]),
    ("Reorder List", "https://leetcode.com/problems/reorder-list/", "Medium", ["Linked List"]),
    ("Remove Nth Node From End of List", "https://leetcode.com/problems/remove-nth-node-from-end-of-list/", "Medium", ["Linked List"]),
    ("Copy List With Random Pointer", "https://leetcode.com/problems/copy-list-with-random-pointer/", "Medium", ["Linked List"]),
    ("Add Two Numbers", "https://leetcode.com/problems/add-two-numbers/", "Medium", ["Linked List"]),
    ("Linked List Cycle", "https://leetcode.com/problems/linked-list-cycle/", "Easy", ["Linked List"]),
    ("Find The Duplicate Number", "https://leetcode.com/problems/find-the-duplicate-number/", "Medium", ["Linked List", "Binary Search"]),
    ("LRU Cache", "https://leetcode.com/problems/lru-cache/", "Medium", ["Linked List"]),
    ("Merge K Sorted Lists", "https://leetcode.com/problems/merge-k-sorted-lists/", "Hard", ["Linked List", "Heap"]),
    ("Reverse Nodes In K Group", "https://leetcode.com/problems/reverse-nodes-in-k-group/", "Hard", ["Linked List"]),
    # Trees
    ("Invert Binary Tree", "https://leetcode.com/problems/invert-binary-tree/", "Easy", ["Trees"]),
    ("Maximum Depth of Binary Tree", "https://leetcode.com/problems/maximum-depth-of-binary-tree/", "Easy", ["Trees"]),
    ("Diameter of Binary Tree", "https://leetcode.com/problems/diameter-of-binary-tree/", "Easy", ["Trees"]),
    ("Balanced Binary Tree", "https://leetcode.com/problems/balanced-binary-tree/", "Easy", ["Trees"]),
    ("Same Tree", "https://leetcode.com/problems/same-tree/", "Easy", ["Trees"]),
    ("Subtree of Another Tree", "https://leetcode.com/problems/subtree-of-another-tree/", "Easy", ["Trees"]),
    ("Lowest Common Ancestor of a BST", "https://leetcode.com/problems/lowest-common-ancestor-of-a-binary-search-tree/", "Medium", ["Trees"]),
    ("Binary Tree Level Order Traversal", "https://leetcode.com/problems/binary-tree-level-order-traversal/", "Medium", ["Trees"]),
    ("Binary Tree Right Side View", "https://leetcode.com/problems/binary-tree-right-side-view/", "Medium", ["Trees"]),
    ("Count Good Nodes In Binary Tree", "https://leetcode.com/problems/count-good-nodes-in-binary-tree/", "Medium", ["Trees"]),
    ("Validate Binary Search Tree", "https://leetcode.com/problems/validate-binary-search-tree/", "Medium", ["Trees"]),
    ("Kth Smallest Element In a BST", "https://leetcode.com/problems/kth-smallest-element-in-a-bst/", "Medium", ["Trees"]),
    ("Construct Binary Tree From Preorder And Inorder Traversal", "https://leetcode.com/problems/construct-binary-tree-from-preorder-and-inorder-traversal/", "Medium", ["Trees"]),
    ("Binary Tree Maximum Path Sum", "https://leetcode.com/problems/binary-tree-maximum-path-sum/", "Hard", ["Trees", "Dynamic Programming"]),
    ("Serialize And Deserialize Binary Tree", "https://leetcode.com/problems/serialize-and-deserialize-binary-tree/", "Hard", ["Trees"]),
    # Heap / Priority Queue
    ("Kth Largest Element In a Stream", "https://leetcode.com/problems/kth-largest-element-in-a-stream/", "Easy", ["Heap"]),
    ("Last Stone Weight", "https://leetcode.com/problems/last-stone-weight/", "Easy", ["Heap"]),
    ("K Closest Points to Origin", "https://leetcode.com/problems/k-closest-points-to-origin/", "Medium", ["Heap"]),
    ("Kth Largest Element In An Array", "https://leetcode.com/problems/kth-largest-element-in-an-array/", "Medium", ["Heap"]),
    ("Task Scheduler", "https://leetcode.com/problems/task-scheduler/", "Medium", ["Heap", "Greedy"]),
    ("Design Twitter", "https://leetcode.com/problems/design-twitter/", "Medium", ["Heap"]),
    ("Find Median From Data Stream", "https://leetcode.com/problems/find-median-from-data-stream/", "Hard", ["Heap"]),
    # Backtracking
    ("Subsets", "https://leetcode.com/problems/subsets/", "Medium", ["Backtracking"]),
    ("Combination Sum", "https://leetcode.com/problems/combination-sum/", "Medium", ["Backtracking"]),
    ("Permutations", "https://leetcode.com/problems/permutations/", "Medium", ["Backtracking"]),
    ("Subsets II", "https://leetcode.com/problems/subsets-ii/", "Medium", ["Backtracking"]),
    ("Combination Sum II", "https://leetcode.com/problems/combination-sum-ii/", "Medium", ["Backtracking"]),
    ("Word Search", "https://leetcode.com/problems/word-search/", "Medium", ["Backtracking"]),
    ("Palindrome Partitioning", "https://leetcode.com/problems/palindrome-partitioning/", "Medium", ["Backtracking"]),
    ("Letter Combinations of a Phone Number", "https://leetcode.com/problems/letter-combinations-of-a-phone-number/", "Medium", ["Backtracking"]),
    ("N Queens", "https://leetcode.com/problems/n-queens/", "Hard", ["Backtracking"]),
    # Tries
    ("Implement Trie Prefix Tree", "https://leetcode.com/problems/implement-trie-prefix-tree/", "Medium", ["Tries"]),
    ("Design Add And Search Words Data Structure", "https://leetcode.com/problems/design-add-and-search-words-data-structure/", "Medium", ["Tries"]),
    ("Word Search II", "https://leetcode.com/problems/word-search-ii/", "Hard", ["Tries", "Backtracking"]),
    # Graphs
    ("Number of Islands", "https://leetcode.com/problems/number-of-islands/", "Medium", ["Graphs"]),
    ("Max Area of Island", "https://leetcode.com/problems/max-area-of-island/", "Medium", ["Graphs"]),
    ("Clone Graph", "https://leetcode.com/problems/clone-graph/", "Medium", ["Graphs"]),
    ("Walls And Gates", "https://leetcode.com/problems/walls-and-gates/", "Medium", ["Graphs"]),
    ("Rotting Oranges", "https://leetcode.com/problems/rotting-oranges/", "Medium", ["Graphs"]),
    ("Pacific Atlantic Water Flow", "https://leetcode.com/problems/pacific-atlantic-water-flow/", "Medium", ["Graphs"]),
    ("Surrounded Regions", "https://leetcode.com/problems/surrounded-regions/", "Medium", ["Graphs"]),
    ("Course Schedule", "https://leetcode.com/problems/course-schedule/", "Medium", ["Graphs"]),
    ("Course Schedule II", "https://leetcode.com/problems/course-schedule-ii/", "Medium", ["Graphs"]),
    ("Graph Valid Tree", "https://leetcode.com/problems/graph-valid-tree/", "Medium", ["Graphs"]),
    ("Number of Connected Components In An Undirected Graph", "https://leetcode.com/problems/number-of-connected-components-in-an-undirected-graph/", "Medium", ["Graphs"]),
    ("Redundant Connection", "https://leetcode.com/problems/redundant-connection/", "Medium", ["Graphs"]),
    ("Word Ladder", "https://leetcode.com/problems/word-ladder/", "Hard", ["Graphs"]),
    # Advanced Graphs
    ("Reconstruct Itinerary", "https://leetcode.com/problems/reconstruct-itinerary/", "Hard", ["Graphs"]),
    ("Min Cost to Connect All Points", "https://leetcode.com/problems/min-cost-to-connect-all-points/", "Medium", ["Graphs", "Heap"]),
    ("Network Delay Time", "https://leetcode.com/problems/network-delay-time/", "Medium", ["Graphs", "Heap"]),
    ("Swim In Rising Water", "https://leetcode.com/problems/swim-in-rising-water/", "Hard", ["Graphs", "Heap"]),
    ("Alien Dictionary", "https://leetcode.com/problems/alien-dictionary/", "Hard", ["Graphs"]),
    ("Cheapest Flights Within K Stops", "https://leetcode.com/problems/cheapest-flights-within-k-stops/", "Medium", ["Graphs", "Dynamic Programming"]),
    # 1-D DP
    ("Climbing Stairs", "https://leetcode.com/problems/climbing-stairs/", "Easy", ["Dynamic Programming"]),
    ("Min Cost Climbing Stairs", "https://leetcode.com/problems/min-cost-climbing-stairs/", "Easy", ["Dynamic Programming"]),
    ("House Robber", "https://leetcode.com/problems/house-robber/", "Medium", ["Dynamic Programming"]),
    ("House Robber II", "https://leetcode.com/problems/house-robber-ii/", "Medium", ["Dynamic Programming"]),
    ("Longest Palindromic Substring", "https://leetcode.com/problems/longest-palindromic-substring/", "Medium", ["Dynamic Programming"]),
    ("Palindromic Substrings", "https://leetcode.com/problems/palindromic-substrings/", "Medium", ["Dynamic Programming"]),
    ("Decode Ways", "https://leetcode.com/problems/decode-ways/", "Medium", ["Dynamic Programming"]),
    ("Coin Change", "https://leetcode.com/problems/coin-change/", "Medium", ["Dynamic Programming"]),
    ("Maximum Product Subarray", "https://leetcode.com/problems/maximum-product-subarray/", "Medium", ["Dynamic Programming"]),
    ("Word Break", "https://leetcode.com/problems/word-break/", "Medium", ["Dynamic Programming"]),
    ("Longest Increasing Subsequence", "https://leetcode.com/problems/longest-increasing-subsequence/", "Medium", ["Dynamic Programming"]),
    ("Partition Equal Subset Sum", "https://leetcode.com/problems/partition-equal-subset-sum/", "Medium", ["Dynamic Programming"]),
    # 2-D DP
    ("Unique Paths", "https://leetcode.com/problems/unique-paths/", "Medium", ["Dynamic Programming"]),
    ("Longest Common Subsequence", "https://leetcode.com/problems/longest-common-subsequence/", "Medium", ["Dynamic Programming"]),
    ("Best Time to Buy And Sell Stock With Cooldown", "https://leetcode.com/problems/best-time-to-buy-and-sell-stock-with-cooldown/", "Medium", ["Dynamic Programming"]),
    ("Coin Change II", "https://leetcode.com/problems/coin-change-ii/", "Medium", ["Dynamic Programming"]),
    ("Target Sum", "https://leetcode.com/problems/target-sum/", "Medium", ["Dynamic Programming"]),
    ("Interleaving String", "https://leetcode.com/problems/interleaving-string/", "Medium", ["Dynamic Programming"]),
    ("Longest Increasing Path In a Matrix", "https://leetcode.com/problems/longest-increasing-path-in-a-matrix/", "Hard", ["Dynamic Programming", "Graphs"]),
    ("Distinct Subsequences", "https://leetcode.com/problems/distinct-subsequences/", "Hard", ["Dynamic Programming"]),
    ("Edit Distance", "https://leetcode.com/problems/edit-distance/", "Medium", ["Dynamic Programming"]),
    ("Burst Balloons", "https://leetcode.com/problems/burst-balloons/", "Hard", ["Dynamic Programming"]),
    ("Regular Expression Matching", "https://leetcode.com/problems/regular-expression-matching/", "Hard", ["Dynamic Programming"]),
    # Greedy
    ("Maximum Subarray", "https://leetcode.com/problems/maximum-subarray/", "Medium", ["Greedy", "Dynamic Programming"]),
    ("Jump Game", "https://leetcode.com/problems/jump-game/", "Medium", ["Greedy"]),
    ("Jump Game II", "https://leetcode.com/problems/jump-game-ii/", "Medium", ["Greedy"]),
    ("Gas Station", "https://leetcode.com/problems/gas-station/", "Medium", ["Greedy"]),
    ("Hand of Straights", "https://leetcode.com/problems/hand-of-straights/", "Medium", ["Greedy", "Heap"]),
    ("Merge Triplets to Form Target Triplet", "https://leetcode.com/problems/merge-triplets-to-form-target-triplet/", "Medium", ["Greedy"]),
    ("Partition Labels", "https://leetcode.com/problems/partition-labels/", "Medium", ["Greedy"]),
    ("Valid Parenthesis String", "https://leetcode.com/problems/valid-parenthesis-string/", "Medium", ["Greedy"]),
    # Intervals
    ("Insert Interval", "https://leetcode.com/problems/insert-interval/", "Medium", ["Intervals"]),
    ("Merge Intervals", "https://leetcode.com/problems/merge-intervals/", "Medium", ["Intervals"]),
    ("Non Overlapping Intervals", "https://leetcode.com/problems/non-overlapping-intervals/", "Medium", ["Intervals", "Greedy"]),
    ("Meeting Rooms", "https://leetcode.com/problems/meeting-rooms/", "Easy", ["Intervals"]),
    ("Meeting Rooms II", "https://leetcode.com/problems/meeting-rooms-ii/", "Medium", ["Intervals", "Heap"]),
    ("Minimum Interval to Include Each Query", "https://leetcode.com/problems/minimum-interval-to-include-each-query/", "Hard", ["Intervals", "Heap"]),
    # Math & Geometry
    ("Rotate Image", "https://leetcode.com/problems/rotate-image/", "Medium", ["Math & Geometry"]),
    ("Spiral Matrix", "https://leetcode.com/problems/spiral-matrix/", "Medium", ["Math & Geometry"]),
    ("Set Matrix Zeroes", "https://leetcode.com/problems/set-matrix-zeroes/", "Medium", ["Math & Geometry"]),
    ("Happy Number", "https://leetcode.com/problems/happy-number/", "Easy", ["Math & Geometry"]),
    ("Plus One", "https://leetcode.com/problems/plus-one/", "Easy", ["Math & Geometry"]),
    ("Pow(x, n)", "https://leetcode.com/problems/powx-n/", "Medium", ["Math & Geometry"]),
    ("Multiply Strings", "https://leetcode.com/problems/multiply-strings/", "Medium", ["Math & Geometry"]),
    ("Detect Squares", "https://leetcode.com/problems/detect-squares/", "Medium", ["Math & Geometry"]),
    # Bit Manipulation
    ("Single Number", "https://leetcode.com/problems/single-number/", "Easy", ["Bit Manipulation"]),
    ("Number of 1 Bits", "https://leetcode.com/problems/number-of-1-bits/", "Easy", ["Bit Manipulation"]),
    ("Counting Bits", "https://leetcode.com/problems/counting-bits/", "Easy", ["Bit Manipulation"]),
    ("Reverse Bits", "https://leetcode.com/problems/reverse-bits/", "Easy", ["Bit Manipulation"]),
    ("Missing Number", "https://leetcode.com/problems/missing-number/", "Easy", ["Bit Manipulation"]),
    ("Sum of Two Integers", "https://leetcode.com/problems/sum-of-two-integers/", "Medium", ["Bit Manipulation"]),
    ("Reverse Integer", "https://leetcode.com/problems/reverse-integer/", "Medium", ["Bit Manipulation"]),
]

def _ensure_lists(db):
    _fix_is_curated_type()
    nc = db.query(ProblemList).filter(ProblemList.slug == "neetcode-150").first()
    if not nc:
        nc = ProblemList(name="NeetCode 150", slug="neetcode-150", is_curated=True)
        db.add(nc)
        db.commit()
        db.refresh(nc)
    daily = db.query(ProblemList).filter(ProblemList.slug == "leetcode-practice").first()
    if not daily:
        daily = ProblemList(name="LeetCode Practice", slug="leetcode-practice", is_curated=False)
        db.add(daily)
        db.commit()
    sql = db.query(ProblemList).filter(ProblemList.slug == "sql-practice").first()
    if not sql:
        sql = ProblemList(name="SQL Practice", slug="sql-practice", is_curated=False)
        db.add(sql)
        db.commit()
    return nc, daily


def _has_kaggle_cache() -> bool:
    """Check if kagglehub's own cache for the dataset exists (no second JSON cache)."""
    import os
    candidates = []
    try:
        from kagglehub.config import get_cache_folder
        candidates.append(os.path.join(get_cache_folder(), "datasets", "alishohadaee", "leetcode-problems-dataset", "versions", "1", "leetcode_problems.csv"))
    except:
        pass
    candidates.append(os.path.expanduser("~/.cache/kagglehub/datasets/alishohadaee/leetcode-problems-dataset/versions/1/leetcode_problems.csv"))
    candidates.append(os.path.expanduser("~/.cache/kagglehub/datasets/alishohadaee/leetcode-problems-dataset/versions/1/leetcode_problems.csv"))
    candidates.append(os.path.join(os.path.dirname(__file__), "..", ".cache", "kagglehub", "datasets", "alishohadaee", "leetcode-problems-dataset", "versions", "1", "leetcode_problems.csv"))
    # Also check the host path that is mounted into Docker at /root/.cache
    candidates.append("/root/.cache/kagglehub/datasets/alishohadaee/leetcode-problems-dataset/versions/1/leetcode_problems.csv")
    candidates.append("/home/asaph/.cache/kagglehub/datasets/alishohadaee/leetcode-problems-dataset/versions/1/leetcode_problems.csv")
    return any(os.path.exists(p) for p in candidates)


def _try_kaggle_migration(force: bool = False) -> bool:
    """Run the single-pass Kaggle migration (dataframe -> DB directly)."""
    try:
        from scripts.backfill_kaggle_leetcode_problems import migrate
        migrate(force=force)
        return True
    except Exception as e:
        print(f"Full LeetCode dataset migration failed: {e}")
        import traceback
        traceback.print_exc()
        return False


def _try_quotes_backfill(force: bool = False) -> bool:
    """Run the HuggingFace quotes backfill (asuender/motivational-quotes)."""
    try:
        from scripts.backfill_huggingface_quotes import run as run_quotes
        result = run_quotes(force=force)
        # run_quotes already handles SyncState wall; treat already_complete as success
        if result and result.get("already_complete"):
            print("Quotes backfill already complete — skipping")
        return True
    except Exception as e:
        print(f"Quotes backfill failed: {e}")
        import traceback
        traceback.print_exc()
        return False


def _ensure_fallback_seed():
    """One-time hand-curated NeetCode 150 fallback — only when Kaggle dataset is unavailable."""
    db = SessionLocal()
    try:
        nc_list, _ = _ensure_lists(db)
        existing = db.query(Problem).count()
        if existing > 0:
            print(f"DB already has {existing} problems, skipping fallback seed (use --force to re-seed).")
            all_pids = [r[0] for r in db.query(Problem.id).all()]
            existing_mems = set(r[0] for r in db.query(ProblemListMembership.problem_id).filter(ProblemListMembership.list_id == nc_list.id).all())
            missing = [pid for pid in all_pids if pid not in existing_mems]
            total_mems = db.query(ProblemListMembership).count()
            if total_mems == 0 and missing:
                print(f"Backfilling {len(missing)} NeetCode 150 memberships...")
                for pid in missing:
                    db.add(ProblemListMembership(problem_id=pid, list_id=nc_list.id))
                db.commit()
                print("  -> backfilled")
            return
        for title, url, diff, patterns in NEETCODE_150:
            p = Problem(
                title=title,
                leetcode_url=url,
                difficulty=diff,
                patterns=patterns,
                constraints_text=""
            )
            db.add(p)
            db.flush()
            db.add(ProblemListMembership(problem_id=p.id, list_id=nc_list.id))
        db.commit()
        print(f"Seeded {len(NEETCODE_150)} problems with NeetCode 150 memberships (fallback, one-time).")
    finally:
        db.close()


def _seed_problems(force: bool = False):
    """Seed LeetCode problems (Kaggle dataset + curated fallback)."""
    # One-time full migration: try Kaggle dataset (dataframe -> DB directly, no JSON cache).
    # This is idempotent and checks DB count internally. If it fails (no cache, no creds, 404),
    # fall back to hand-curated NeetCode 150 so the app always starts.
    # Subsequent launches see count>150 and skip (see _has_kaggle_cache / _try_kaggle_migration guards).
    db_check = SessionLocal()
    try:
        existing_count = db_check.query(Problem).count()
        if not force and existing_count > 150:
            print(f"DB already has {existing_count} problems (full dataset), skipping one-time migration")
            return True
        if not force and existing_count == 150 and not _has_kaggle_cache():
            print(f"DB has {existing_count} problems (NeetCode 150) and no kagglehub cache — skipping one-time full migration, keeping 150")
            # ensure lists/memberships are consistent for 150-only DB
            db_check.close()
            db_check = None
            _ensure_fallback_seed()
            return True
        if not force and existing_count == 0 and not _has_kaggle_cache():
            # try anyway — _try_kaggle_migration will fallback internally, but we can avoid network hit
            # if no cache and no creds, go straight to fallback
            import os
            has_creds = os.environ.get("KAGGLE_USERNAME") or os.path.exists(os.path.expanduser("~/.kaggle/kaggle.json"))
            if not has_creds:
                print("No kagglehub cache and no Kaggle creds — seeding NeetCode 150 (one-time)")
                db_check.close()
                db_check = None
                _ensure_fallback_seed()
                return True
    except Exception:
        pass
    finally:
        try:
            if db_check:
                db_check.close()
        except:
            pass

    if _try_kaggle_migration(force=force):
        return True
    # Full dataset failed — fall back to NeetCode 150 (one-time)
    print("Full dataset migration failed or not available — falling back to NeetCode 150 (one-time)")
    _ensure_fallback_seed()
    return True


def _seed_quotes(force: bool = False):
    """Seed motivational quotes (HuggingFace asuender/motivational-quotes)."""
    print("\n--- Seeding motivational quotes (HuggingFace) ---")
    return _try_quotes_backfill(force=force)


def seed(force: bool = False, skip_problems: bool = False, skip_quotes: bool = False):
    # wait for DB to be ready (handles docker startup race)
    print("Waiting for DB...")
    wait_for_db(retries=30, interval=2)
    Base.metadata.create_all(bind=engine)
    _fix_is_curated_type()

    if not skip_problems:
        print("\n=== Seeding LeetCode problems (Kaggle) ===")
        _seed_problems(force=force)
    else:
        print("Skipping problems seed (--skip-problems)")

    if not skip_quotes:
        print("\n=== Seeding motivational quotes (HuggingFace) ===")
        _seed_quotes(force=force)
    else:
        print("Skipping quotes seed (--skip-quotes)")

    # Final summary
    try:
        db = SessionLocal()
        try:
            pcount = db.query(Problem).count()
            from app.models import Quote
            qcount = db.query(Quote).count()
            print(f"\nSeed complete: {pcount} problems, {qcount} quotes")
        finally:
            db.close()
    except Exception:
        pass

if __name__ == "__main__":
    import sys
    force = "--force" in sys.argv
    skip_problems = "--skip-problems" in sys.argv
    skip_quotes = "--skip-quotes" in sys.argv
    if force:
        print("Force reseed — waiting for DB then dropping...")
        wait_for_db(retries=30, interval=2)
        Base.metadata.drop_all(bind=engine)
        Base.metadata.create_all(bind=engine)
    seed(force=force, skip_problems=skip_problems, skip_quotes=skip_quotes)
