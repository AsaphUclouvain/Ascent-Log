"""Python Fundamentals Toolbox — static topic catalog.

Data-driven: the frontend never hardcodes per-topic markup; it renders
whatever this module lists. Database stores only practice attempts
(see models.ToolboxAttempt), never topic content.
"""

LIST_NODE_PRELUDE = """
class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next

def build_list(vals):
    head = None
    for v in reversed(vals):
        head = ListNode(v, head)
    return head

def to_list(head):
    out = []
    while head:
        out.append(head.val)
        head = head.next
    return out
"""

TREE_NODE_PRELUDE = """
class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right

def build_tree(level_list):
    # LeetCode-style level order: None marks a missing child, and a None
    # entry contributes no children slots of its own.
    if not level_list or level_list[0] is None:
        return None
    root = TreeNode(level_list[0])
    queue = [root]
    i = 1
    n = len(level_list)
    while queue and i < n:
        node = queue.pop(0)
        if i < n:
            v = level_list[i]; i += 1
            if v is not None:
                node.left = TreeNode(v)
                queue.append(node.left)
        if i < n:
            v = level_list[i]; i += 1
            if v is not None:
                node.right = TreeNode(v)
                queue.append(node.right)
    return root
"""

TOPICS = [
    {
        "slug": "binary-search",
        "name": "Binary search (classic)",
        "category": "Searching",
        "description": "Find a target in a sorted array in O(log n), or report that it is absent.",
        "recognition": "Sorted input + 'find' or 'first/last position' + O(log n) expected. Each comparison discards half of the remaining range.",
        "contract": "Implement binary_search(nums, target) -> int: an index of target in ascending nums, or -1.",
        "invariant": "If target is in nums, it lies in nums[lo..hi]. Loop while lo <= hi; move lo = mid + 1 or hi = mid - 1 so the range always shrinks.",
        "complexity": "Time O(log n), space O(1).",
        "reference": "def binary_search(nums, target):\n    lo, hi = 0, len(nums) - 1\n    while lo <= hi:\n        mid = (lo + hi) // 2\n        if nums[mid] == target:\n            return mid\n        if nums[mid] < target:\n            lo = mid + 1\n        else:\n            hi = mid - 1\n    return -1",
        "signature": "def binary_search(nums, target):",
        "starter": "def binary_search(nums, target):\n    pass",
        "prompt": "Write binary_search(nums, target) on an ascending array. Return the index of target, or -1.",
        "prelude": "",
        "examples": [
            {"title": "Found", "code": "binary_search([1, 3, 5, 7, 9], 7)  # -> 3"},
            {"title": "Absent", "code": "binary_search([1, 3, 5], 4)  # -> -1"},
        ],
        "tests": [
            {"name": "middle", "run": "binary_search([1,3,5,7,9], 5)", "expected": 2},
            {"name": "last", "run": "binary_search([1,3,5,7,9], 9)", "expected": 4},
            {"name": "first", "run": "binary_search([1,3,5,7,9], 1)", "expected": 0},
            {"name": "absent", "run": "binary_search([1,3,5,7,9], 4)", "expected": -1},
            {"name": "empty", "run": "binary_search([], 1)", "expected": -1},
            {"name": "single", "run": "binary_search([2], 2)", "expected": 0},
        ],
        "mistakes": [
            "Using while lo < hi with hi = mid - 1, which skips the last candidate.",
            "Setting lo = mid (not mid + 1), which loops forever on two elements.",
            "Starting hi at len(nums) while also using lo <= hi (index out of range).",
        ],
    },
    {
        "slug": "prefix-suffix-arrays",
        "name": "Prefix & suffix arrays",
        "category": "Arrays",
        "description": "Precompute running products from the left and from the right so each answer is O(1): product of the array except self, without division.",
        "recognition": "'For each index, combine everything to its left and everything to its right', range sums asked many times, or 'without division'. Build prefix[i] (all before i) and suffix[i] (all after i) once, then combine.",
        "contract": "Implement product_except_self(nums) -> list[int]: out[i] is the product of every element except nums[i]. No division, O(n) time.",
        "invariant": "prefix[i] = nums[0] * ... * nums[i-1] (1 for i = 0) and suffix[i] = nums[i+1] * ... * nums[n-1] (1 for i = n-1). Then out[i] = prefix[i] * suffix[i]. The same idea with sums gives range sums: sum(l..r) = P[r+1] - P[l].",
        "complexity": "Time O(n). Space O(n) with two arrays, or O(1) extra by storing prefixes in the output and keeping the suffix as a running variable.",
        "reference": "def product_except_self(nums):\n    n = len(nums)\n    out = [1] * n\n    left = 1\n    for i in range(n):\n        out[i] = left\n        left *= nums[i]\n    right = 1\n    for i in range(n - 1, -1, -1):\n        out[i] *= right\n        right *= nums[i]\n    return out",
        "signature": "def product_except_self(nums):",
        "starter": "def product_except_self(nums):\n    pass",
        "prompt": "Write product_except_self(nums) with a prefix pass and a suffix pass. Do not use division.",
        "prelude": "",
        "examples": [
            {"title": "Basic", "code": "product_except_self([1, 2, 3, 4])  # -> [24, 12, 8, 6]"},
            {"title": "Range sum with a prefix array", "code": "P = [0]\nfor x in [3, 1, 4, 1]:\n    P.append(P[-1] + x)\n# sum of nums[1..2] = P[3] - P[1] = 5"},
        ],
        "tests": [
            {"name": "basic", "run": "product_except_self([1,2,3,4])", "expected": [24, 12, 8, 6]},
            {"name": "one zero", "run": "product_except_self([-1,1,0,-3,3])", "expected": [0, 0, 9, 0, 0]},
            {"name": "two zeros", "run": "product_except_self([0,4,0])", "expected": [0, 0, 0]},
            {"name": "two elements", "run": "product_except_self([5,7])", "expected": [7, 5]},
            {"name": "negatives", "run": "product_except_self([-2,-3,4])", "expected": [-12, -8, 6]},
        ],
        "mistakes": [
            "Including nums[i] in its own prefix (off by one: prefix must stop at i-1).",
            "Dividing the total product by nums[i], which breaks on zeros.",
            "Forgetting that the empty prefix/suffix is 1 for products (0 for sums).",
        ],
    },
    # ---------- Searching ----------
    {
        "slug": "binary-search-rotated",
        "name": "Search in rotated sorted array",
        "category": "Searching",
        "description": "Binary search on a sorted array that's been rotated at an unknown pivot, distinct values.",
        "recognition": "'Rotated sorted array' + O(log n) search. One half of any split is always properly sorted — use that half to decide direction.",
        "contract": "Implement search_rotated(nums, target) -> int: index of target, or -1.",
        "invariant": "At each mid, exactly one of [lo, mid] or [mid, hi] is sorted. Check which half is sorted, then check if target lies in that half's range to decide which side to keep.",
        "complexity": "Time O(log n), space O(1).",
        "reference": "def search_rotated(nums, target):\n    lo, hi = 0, len(nums) - 1\n    while lo <= hi:\n        mid = (lo + hi) // 2\n        if nums[mid] == target:\n            return mid\n        if nums[lo] <= nums[mid]:\n            if nums[lo] <= target < nums[mid]:\n                hi = mid - 1\n            else:\n                lo = mid + 1\n        else:\n            if nums[mid] < target <= nums[hi]:\n                lo = mid + 1\n            else:\n                hi = mid - 1\n    return -1",
        "signature": "def search_rotated(nums, target):",
        "starter": "def search_rotated(nums, target):\n    pass",
        "prompt": "Write search_rotated(nums, target) in O(log n) on a rotated sorted array of distinct values.",
        "prelude": "",
        "examples": [{"title": "Rotated", "code": "search_rotated([4,5,6,7,0,1,2], 0)  # -> 4"}],
        "tests": [
            {"name": "found in rotated part", "run": "search_rotated([4,5,6,7,0,1,2], 0)", "expected": 4},
            {"name": "absent", "run": "search_rotated([4,5,6,7,0,1,2], 3)", "expected": -1},
            {"name": "single element", "run": "search_rotated([1], 1)", "expected": 0},
            {"name": "empty", "run": "search_rotated([], 5)", "expected": -1},
        ],
        "mistakes": ["Deciding which half is sorted with strict < instead of <= (breaks on 2-element ranges).", "Checking target range with the wrong inequality direction on the unsorted half.", "Assuming nums[lo] < nums[mid] always means left half sorted, without handling lo == mid."],
    },
    {
        "slug": "binary-search-on-answer",
        "name": "Binary search on the answer space",
        "category": "Searching",
        "description": "Koko eating bananas: find the minimum integer eating speed to finish all piles within h hours.",
        "recognition": "'Minimum/maximum X such that condition holds' where the condition is monotonic in X — binary search the answer, not the input.",
        "contract": "Implement min_eating_speed(piles, h) -> int: smallest speed k such that sum(ceil(p/k) for p in piles) <= h.",
        "invariant": "hours_needed(k) is monotonically non-increasing in k. Binary search [1, max(piles)] on that predicate: if feasible at mid, shrink hi; else raise lo.",
        "complexity": "Time O(n log(max(piles))), space O(1).",
        "reference": "def min_eating_speed(piles, h):\n    lo, hi = 1, max(piles)\n    while lo < hi:\n        mid = (lo + hi) // 2\n        hours = sum(-(-p // mid) for p in piles)\n        if hours <= h:\n            hi = mid\n        else:\n            lo = mid + 1\n    return lo",
        "signature": "def min_eating_speed(piles, h):",
        "starter": "def min_eating_speed(piles, h):\n    pass",
        "prompt": "Write min_eating_speed(piles, h). Search the speed space, not the piles.",
        "prelude": "",
        "examples": [{"title": "Basic", "code": "min_eating_speed([3,6,7,11], 8)  # -> 4"}],
        "tests": [
            {"name": "basic", "run": "min_eating_speed([3, 6, 7, 11], 8)", "expected": 4},
            {"name": "tight deadline", "run": "min_eating_speed([30, 11, 23, 4, 20], 5)", "expected": 30},
            {"name": "looser deadline", "run": "min_eating_speed([30, 11, 23, 4, 20], 6)", "expected": 23},
        ],
        "mistakes": ["Using regular division instead of ceiling division for hours per pile.", "Binary searching over pile values instead of over the speed range.", "Off-by-one: using lo <= hi with this half-open update style causes an infinite loop."],
    },

    # ---------- Sliding window / two pointers ----------
    {
        "slug": "sliding-window-variable",
        "name": "Longest substring without repeating characters",
        "category": "Sliding window",
        "description": "Variable-size window: track the longest run of unique characters.",
        "recognition": "'Longest/shortest substring with property X' where the window can grow and shrink — dynamic sliding window, not fixed-size.",
        "contract": "Implement longest_unique_substring(s) -> int: length of the longest substring with no repeated characters.",
        "invariant": "last[c] = most recent index of c. When c repeats inside the current window, jump start to last[c] + 1 rather than shrinking one step at a time.",
        "complexity": "Time O(n), space O(min(n, alphabet)).",
        "reference": "def longest_unique_substring(s):\n    last = {}\n    start = 0\n    best = 0\n    for i, c in enumerate(s):\n        if c in last and last[c] >= start:\n            start = last[c] + 1\n        last[c] = i\n        best = max(best, i - start + 1)\n    return best",
        "signature": "def longest_unique_substring(s):",
        "starter": "def longest_unique_substring(s):\n    pass",
        "prompt": "Write longest_unique_substring(s) in O(n) with a single pass.",
        "prelude": "",
        "examples": [{"title": "Basic", "code": "longest_unique_substring('abcabcbb')  # -> 3"}],
        "tests": [
            {"name": "repeats", "run": "longest_unique_substring('abcabcbb')", "expected": 3},
            {"name": "all same", "run": "longest_unique_substring('bbbbb')", "expected": 1},
            {"name": "empty", "run": "longest_unique_substring('')", "expected": 0},
            {"name": "tricky jump", "run": "longest_unique_substring('pwwkew')", "expected": 3},
        ],
        "mistakes": ["Shrinking the window one character at a time instead of jumping start directly.", "Using a stale last[c] that's before the current window start to trigger a shrink.", "Recomputing a substring set each iteration (O(n^2))."],
    },
    {
        "slug": "sliding-window-k-distinct",
        "name": "Longest substring with at most K distinct characters",
        "category": "Sliding window",
        "description": "Grow the window freely, shrink from the left whenever distinct-count exceeds k.",
        "recognition": "'At most/exactly k distinct' constraint on a substring/subarray — window + frequency map.",
        "contract": "Implement longest_k_distinct(s, k) -> int: length of the longest substring with at most k distinct characters.",
        "invariant": "count maps char -> frequency in the current window. While len(count) > k, remove s[start] and advance start, deleting the key once its count hits 0.",
        "complexity": "Time O(n), space O(k).",
        "reference": "def longest_k_distinct(s, k):\n    if k == 0:\n        return 0\n    count = {}\n    start = 0\n    best = 0\n    for i, c in enumerate(s):\n        count[c] = count.get(c, 0) + 1\n        while len(count) > k:\n            left = s[start]\n            count[left] -= 1\n            if count[left] == 0:\n                del count[left]\n            start += 1\n        best = max(best, i - start + 1)\n    return best",
        "signature": "def longest_k_distinct(s, k):",
        "starter": "def longest_k_distinct(s, k):\n    pass",
        "prompt": "Write longest_k_distinct(s, k). k == 0 returns 0.",
        "prelude": "",
        "examples": [{"title": "Basic", "code": "longest_k_distinct('eceba', 2)  # -> 3"}],
        "tests": [
            {"name": "basic", "run": "longest_k_distinct('eceba', 2)", "expected": 3},
            {"name": "k=1 all same", "run": "longest_k_distinct('aa', 1)", "expected": 2},
            {"name": "k=0", "run": "longest_k_distinct('a', 0)", "expected": 0},
        ],
        "mistakes": ["Deleting the key from count before checking if it hit zero (KeyError later, or wrong len(count)).", "Forgetting the k == 0 edge case (infinite shrink loop otherwise).", "Using a set instead of a frequency map — can't tell when a char truly leaves the window."],
    },
    {
        "slug": "three-sum",
        "name": "3Sum",
        "category": "Two pointers",
        "description": "All unique triplets summing to zero, using sort + two pointers per anchor.",
        "recognition": "Fixed-size-k sum problems on an array — sort, fix the outer elements, two-pointer the rest.",
        "contract": "Implement three_sum(nums) -> list: unique [a, b, c] triplets (a <= b <= c) summing to 0.",
        "invariant": "Sort first. For each anchor i (skipping duplicates), two-pointer the remainder for sum == 0, skipping duplicate lo/hi values after a hit.",
        "complexity": "Time O(n^2), space O(1) extra (excluding output).",
        "reference": "def three_sum(nums):\n    nums = sorted(nums)\n    res = []\n    n = len(nums)\n    for i in range(n):\n        if i > 0 and nums[i] == nums[i - 1]:\n            continue\n        lo, hi = i + 1, n - 1\n        while lo < hi:\n            s = nums[i] + nums[lo] + nums[hi]\n            if s == 0:\n                res.append([nums[i], nums[lo], nums[hi]])\n                lo += 1\n                hi -= 1\n                while lo < hi and nums[lo] == nums[lo - 1]:\n                    lo += 1\n                while lo < hi and nums[hi] == nums[hi + 1]:\n                    hi -= 1\n            elif s < 0:\n                lo += 1\n            else:\n                hi -= 1\n    return res",
        "signature": "def three_sum(nums):",
        "starter": "def three_sum(nums):\n    pass",
        "prompt": "Write three_sum(nums). No duplicate triplets in the output.",
        "prelude": "",
        "examples": [{"title": "Basic", "code": "three_sum([-1,0,1,2,-1,-4])  # -> [[-1,-1,2],[-1,0,1]]"}],
        "tests": [
            {"name": "classic", "run": "three_sum([-1, 0, 1, 2, -1, -4])", "expected": [[-1, -1, 2], [-1, 0, 1]]},
            {"name": "no triplet", "run": "three_sum([0, 1, 1])", "expected": []},
            {"name": "all zero", "run": "three_sum([0, 0, 0])", "expected": [[0, 0, 0]]},
        ],
        "mistakes": ["Not skipping duplicate anchors, producing repeated triplets.", "Skipping duplicates on lo/hi before recording the hit instead of after.", "O(n^3) brute force instead of sort + two pointers."],
    },

    # ---------- Monotonic structures ----------
    {
        "slug": "monotonic-stack",
        "name": "Next greater element (monotonic stack)",
        "category": "Monotonic structures",
        "description": "For each index, the next element to its right that's strictly greater, or -1.",
        "recognition": "'Next greater/smaller element' or 'days until warmer' — a decreasing (or increasing) stack of indices resolves each element in amortized O(1).",
        "contract": "Implement next_greater(nums) -> list: same length as nums, res[i] = next strictly greater value to the right, or -1.",
        "invariant": "Stack holds indices with not-yet-resolved values, kept in decreasing order of nums[]. Each new value pops and resolves everything smaller than it.",
        "complexity": "Time O(n) amortized, space O(n).",
        "reference": "def next_greater(nums):\n    n = len(nums)\n    res = [-1] * n\n    stack = []\n    for i in range(n):\n        while stack and nums[stack[-1]] < nums[i]:\n            res[stack.pop()] = nums[i]\n        stack.append(i)\n    return res",
        "signature": "def next_greater(nums):",
        "starter": "def next_greater(nums):\n    pass",
        "prompt": "Write next_greater(nums) in O(n) using a monotonic stack of indices.",
        "prelude": "",
        "examples": [{"title": "Basic", "code": "next_greater([2,1,2,4,3])  # -> [4,2,4,-1,-1]"}],
        "tests": [
            {"name": "basic", "run": "next_greater([2, 1, 2, 4, 3])", "expected": [4, 2, 4, -1, -1]},
            {"name": "increasing", "run": "next_greater([1, 2, 3])", "expected": [2, 3, -1]},
            {"name": "empty", "run": "next_greater([])", "expected": []},
        ],
        "mistakes": ["Using <= in the pop condition (drops equal values incorrectly for strict 'greater').", "Storing values instead of indices, losing the ability to write into res.", "Brute-force O(n^2) nested loop instead of the stack."],
    },
    {
        "slug": "monotonic-queue",
        "name": "Sliding window maximum (monotonic deque)",
        "category": "Monotonic structures",
        "description": "Max of every fixed-size window over an array, in one linear pass.",
        "recognition": "'Max/min of every window of size k' — a monotonic deque of indices avoids re-scanning each window.",
        "contract": "Implement sliding_window_max(nums, k) -> list: max of each contiguous window of size k, in order.",
        "invariant": "Deque holds indices with decreasing nums[] values, front is always the current window's max. Pop from back while the new value beats the back; pop from front when it falls outside the window.",
        "complexity": "Time O(n), space O(k).",
        "reference": "from collections import deque\ndef sliding_window_max(nums, k):\n    if not nums or k <= 0:\n        return []\n    dq = deque()\n    res = []\n    for i, x in enumerate(nums):\n        while dq and nums[dq[-1]] <= x:\n            dq.pop()\n        dq.append(i)\n        if dq[0] <= i - k:\n            dq.popleft()\n        if i >= k - 1:\n            res.append(nums[dq[0]])\n    return res",
        "signature": "def sliding_window_max(nums, k):",
        "starter": "from collections import deque\ndef sliding_window_max(nums, k):\n    pass",
        "prompt": "Write sliding_window_max(nums, k) in O(n) using a monotonic deque of indices.",
        "prelude": "",
        "examples": [{"title": "Basic", "code": "sliding_window_max([1,3,-1,-3,5,3,6,7], 3)  # -> [3,3,5,5,6,7]"}],
        "tests": [
            {"name": "basic", "run": "sliding_window_max([1, 3, -1, -3, 5, 3, 6, 7], 3)", "expected": [3, 3, 5, 5, 6, 7]},
            {"name": "k equals length", "run": "sliding_window_max([1], 1)", "expected": [1]},
            {"name": "empty", "run": "sliding_window_max([], 3)", "expected": []},
        ],
        "mistakes": ["Storing values instead of indices, so you can't tell when the max has left the window.", "Using <= vs < wrong in the eviction check, letting stale ties survive.", "Checking dq[0] < i - k + 1 instead of <= i - k (off-by-one on window expiry)."],
    },

    # ---------- Tries / Segment / Fenwick ----------
    {
        "slug": "trie",
        "name": "Trie (prefix tree)",
        "category": "Tries",
        "description": "Insert words and answer exact-match and prefix-match queries.",
        "recognition": "Repeated prefix lookups over a word set: autocomplete, word search, dictionary validation.",
        "contract": "Implement class Trie with insert(word), search(word) -> bool (exact match), starts_with(prefix) -> bool.",
        "invariant": "Each node is itself a Trie with a children dict and is_end flag. Walking a string follows one child per character; is_end distinguishes a stored word from a mere prefix.",
        "complexity": "insert/search/starts_with O(len(word)); space O(total characters).",
        "reference": "class Trie:\n    def __init__(self):\n        self.children = {}\n        self.is_end = False\n    def insert(self, word):\n        node = self\n        for ch in word:\n            if ch not in node.children:\n                node.children[ch] = Trie()\n            node = node.children[ch]\n        node.is_end = True\n    def _find(self, s):\n        node = self\n        for ch in s:\n            if ch not in node.children:\n                return None\n            node = node.children[ch]\n        return node\n    def search(self, word):\n        node = self._find(word)\n        return node is not None and node.is_end\n    def starts_with(self, prefix):\n        return self._find(prefix) is not None",
        "signature": "class Trie:",
        "starter": "class Trie:\n    def __init__(self):\n        self.children = {}\n        self.is_end = False\n    def insert(self, word):\n        pass\n    def search(self, word):\n        pass\n    def starts_with(self, prefix):\n        pass",
        "prompt": "Write class Trie with insert/search/starts_with.",
        "prelude": "",
        "examples": [{"title": "Basic", "code": "t = Trie(); t.insert('apple'); t.search('apple')  # -> True"}],
        "tests": [
            {"name": "prefix not word", "run": "t=Trie(); t.insert('apple'); [t.search('apple'), t.search('app'), t.starts_with('app')]", "expected": [True, False, True]},
            {"name": "both stored", "run": "t=Trie(); t.insert('app'); t.insert('apple'); [t.search('app'), t.search('appl')]", "expected": [True, False]},
            {"name": "empty trie", "run": "Trie().search('a')", "expected": False},
        ],
        "mistakes": ["Marking is_end on the root instead of the final node.", "Confusing search (needs is_end) with starts_with (doesn't).", "Rebuilding a child dict lookup with a list scan instead of O(1) dict access."],
    },
    {
        "slug": "segment-tree",
        "name": "Segment tree (range sum, point update)",
        "category": "Trees",
        "description": "Range-sum queries and point updates in O(log n), built over a fixed-size array.",
        "recognition": "Repeated range queries interleaved with updates — precompute-once prefix sums don't work once updates enter the picture.",
        "contract": "Implement class SegmentTree(nums) with update(i, val) (set index i to val) and query(l, r) (inclusive sum).",
        "invariant": "Each node covers [lo, hi] and stores the sum of that range; a leaf is a single index. Internal node's value = left child + right child, maintained on every update.",
        "complexity": "Build O(n); update/query O(log n); space O(n).",
        "reference": "class SegmentTree:\n    def __init__(self, nums):\n        self.n = len(nums)\n        self.tree = [0] * (4 * self.n) if self.n else []\n        if self.n:\n            self._build(nums, 0, 0, self.n - 1)\n    def _build(self, nums, node, lo, hi):\n        if lo == hi:\n            self.tree[node] = nums[lo]\n            return\n        mid = (lo + hi) // 2\n        self._build(nums, 2 * node + 1, lo, mid)\n        self._build(nums, 2 * node + 2, mid + 1, hi)\n        self.tree[node] = self.tree[2 * node + 1] + self.tree[2 * node + 2]\n    def update(self, i, val):\n        self._update(0, 0, self.n - 1, i, val)\n    def _update(self, node, lo, hi, i, val):\n        if lo == hi:\n            self.tree[node] = val\n            return\n        mid = (lo + hi) // 2\n        if i <= mid:\n            self._update(2 * node + 1, lo, mid, i, val)\n        else:\n            self._update(2 * node + 2, mid + 1, hi, i, val)\n        self.tree[node] = self.tree[2 * node + 1] + self.tree[2 * node + 2]\n    def query(self, l, r):\n        return self._query(0, 0, self.n - 1, l, r)\n    def _query(self, node, lo, hi, l, r):\n        if r < lo or hi < l:\n            return 0\n        if l <= lo and hi <= r:\n            return self.tree[node]\n        mid = (lo + hi) // 2\n        return self._query(2 * node + 1, lo, mid, l, r) + self._query(2 * node + 2, mid + 1, hi, l, r)",
        "signature": "class SegmentTree:",
        "starter": "class SegmentTree:\n    def __init__(self, nums):\n        self.n = len(nums)\n        self.tree = [0] * (4 * self.n) if self.n else []\n        if self.n:\n            self._build(nums, 0, 0, self.n - 1)\n    def _build(self, nums, node, lo, hi):\n        pass\n    def update(self, i, val):\n        pass\n    def query(self, l, r):\n        pass",
        "prompt": "Write class SegmentTree over a fixed array: update(i, val), query(l, r) inclusive range sum, both O(log n).",
        "prelude": "",
        "examples": [{"title": "Basic", "code": "st = SegmentTree([1,3,5,7,9,11]); st.query(1, 3)  # -> 15"}],
        "tests": [
            {"name": "initial query", "run": "st=SegmentTree([1, 3, 5, 7, 9, 11]); st.query(1, 3)", "expected": 15},
            {"name": "after update", "run": "st=SegmentTree([1, 3, 5, 7, 9, 11]); st.update(1, 10); st.query(1, 3)", "expected": 22},
            {"name": "full range", "run": "st=SegmentTree([1, 3, 5, 7, 9, 11]); st.update(1, 10); st.query(0, 5)", "expected": 43},
        ],
        "mistakes": ["Sizing tree as 2n instead of 4n (index out of range on unbalanced splits).", "Forgetting to propagate the updated sum back up through parent nodes.", "Off-by-one on the query overlap check (< vs <= at range boundaries)."],
    },
    {
        "slug": "fenwick-tree",
        "name": "Fenwick tree / Binary Indexed Tree",
        "category": "Trees",
        "description": "A lighter-weight alternative to a segment tree for prefix sums and point updates.",
        "recognition": "Same use case as segment tree (range sum + point update) but you want less code and a smaller constant factor.",
        "contract": "Implement class Fenwick(n) with update(i, delta) (add delta at 0-indexed i), query(i) (prefix sum [0..i]), range_query(l, r).",
        "invariant": "tree[i] (1-indexed internally) covers a range determined by the lowest set bit of i. update climbs via i += i & -i; query descends via i -= i & -i.",
        "complexity": "update/query O(log n); space O(n).",
        "reference": "class Fenwick:\n    def __init__(self, n):\n        self.n = n\n        self.tree = [0] * (n + 1)\n    def update(self, i, delta):\n        i += 1\n        while i <= self.n:\n            self.tree[i] += delta\n            i += i & (-i)\n    def query(self, i):\n        i += 1\n        s = 0\n        while i > 0:\n            s += self.tree[i]\n            i -= i & (-i)\n        return s\n    def range_query(self, l, r):\n        if l == 0:\n            return self.query(r)\n        return self.query(r) - self.query(l - 1)",
        "signature": "class Fenwick:",
        "starter": "class Fenwick:\n    def __init__(self, n):\n        self.n = n\n        self.tree = [0] * (n + 1)\n    def update(self, i, delta):\n        pass\n    def query(self, i):\n        pass\n    def range_query(self, l, r):\n        pass",
        "prompt": "Write class Fenwick(n): update(i, delta) adds delta at index i; query(i) is prefix sum [0..i]; range_query(l, r) inclusive.",
        "prelude": "",
        "examples": [{"title": "Basic", "code": "f = Fenwick(5)\nfor i, v in enumerate([1,2,3,4,5]): f.update(i, v)\nf.query(4)  # -> 15"}],
        "tests": [
            {"name": "prefix sum", "run": "f=Fenwick(5)\nfor i, v in enumerate([1, 2, 3, 4, 5]):\n    f.update(i, v)\nf.query(4)", "expected": 15},
            {"name": "range sum", "run": "f=Fenwick(5)\nfor i, v in enumerate([1, 2, 3, 4, 5]):\n    f.update(i, v)\nf.range_query(1, 3)", "expected": 9},
            {"name": "additional update", "run": "f=Fenwick(5)\nfor i, v in enumerate([1, 2, 3, 4, 5]):\n    f.update(i, v)\nf.update(0, 10)\nf.query(0)", "expected": 11},
        ],
        "mistakes": ["Forgetting Fenwick is 1-indexed internally and off-by-one on every call.", "Using i -= i & -i with a plain '&' instead of the two's-complement negation trick.", "Treating update(i, val) as 'set' instead of 'add delta' (this file's version adds)."],
    },
    {
        "slug": "bst-validate",
        "name": "Validate binary search tree",
        "category": "Trees",
        "description": "Check the BST property holds for every node, not just parent-child.",
        "recognition": "Classic trap: checking only node.left.val < node.val < node.right.val misses violations from a deeper ancestor.",
        "contract": "Implement is_valid_bst(root) -> bool. build_tree(level_list) (None marks a missing child) is available.",
        "invariant": "Carry a (lo, hi) open bound down the recursion: a node must lie strictly inside it, then tighten the bound for each subtree.",
        "complexity": "Time O(n), space O(h).",
        "reference": "def is_valid_bst(root):\n    def dfs(node, lo, hi):\n        if not node:\n            return True\n        if not (lo < node.val < hi):\n            return False\n        return dfs(node.left, lo, node.val) and dfs(node.right, node.val, hi)\n    return dfs(root, float('-inf'), float('inf'))",
        "signature": "def is_valid_bst(root):",
        "starter": "def is_valid_bst(root):\n    pass",
        "prompt": "Write is_valid_bst(root), checking the full ancestor bound, not just the immediate parent.",
        "prelude": TREE_NODE_PRELUDE,
        "examples": [{"title": "Valid", "code": "is_valid_bst(build_tree([2,1,3]))  # -> True"}],
        "tests": [
            {"name": "valid small", "run": "is_valid_bst(build_tree([2, 1, 3]))", "expected": True},
            {"name": "violates ancestor bound", "run": "is_valid_bst(build_tree([5, 1, 4, None, None, 3, 6]))", "expected": False},
            {"name": "deep ancestor bound", "run": "is_valid_bst(build_tree([5, 4, 6, None, None, 3, 7]))", "expected": False},
            {"name": "duplicate is invalid", "run": "is_valid_bst(build_tree([2, 2, 2]))", "expected": False},
            {"name": "empty tree", "run": "is_valid_bst(None)", "expected": True},
        ],
        "mistakes": ["Comparing only node.val to its direct children instead of carrying a global bound.", "Using <= instead of < (BSTs here disallow duplicate values).", "Forgetting float('-inf')/float('inf') as initial bounds, breaking on extreme values."],
    },

    # ---------- Heaps ----------
    {
        "slug": "heap-from-scratch",
        "name": "Min-heap from scratch",
        "category": "Heaps",
        "description": "Binary heap implemented over a plain list, without heapq — sift-up/sift-down by hand.",
        "recognition": "Interviewers sometimes explicitly forbid heapq to check you understand the structure, not just the API.",
        "contract": "Implement class MinHeap with push(x), pop() (raise IndexError when empty), peek() (raise IndexError when empty), __len__.",
        "invariant": "Array-backed complete binary tree: children of i are 2i+1, 2i+2; parent is (i-1)//2. push sifts the new leaf up; pop swaps root with the last element, then sifts that down.",
        "complexity": "push/pop O(log n), peek O(1); space O(n).",
        "reference": "class MinHeap:\n    def __init__(self):\n        self.data = []\n    def push(self, x):\n        self.data.append(x)\n        self._sift_up(len(self.data) - 1)\n    def pop(self):\n        if not self.data:\n            raise IndexError('pop from empty heap')\n        top = self.data[0]\n        last = self.data.pop()\n        if self.data:\n            self.data[0] = last\n            self._sift_down(0)\n        return top\n    def peek(self):\n        if not self.data:\n            raise IndexError('peek from empty heap')\n        return self.data[0]\n    def __len__(self):\n        return len(self.data)\n    def _sift_up(self, i):\n        while i > 0:\n            parent = (i - 1) // 2\n            if self.data[parent] <= self.data[i]:\n                break\n            self.data[parent], self.data[i] = self.data[i], self.data[parent]\n            i = parent\n    def _sift_down(self, i):\n        n = len(self.data)\n        while True:\n            l, r = 2 * i + 1, 2 * i + 2\n            smallest = i\n            if l < n and self.data[l] < self.data[smallest]:\n                smallest = l\n            if r < n and self.data[r] < self.data[smallest]:\n                smallest = r\n            if smallest == i:\n                break\n            self.data[i], self.data[smallest] = self.data[smallest], self.data[i]\n            i = smallest",
        "signature": "class MinHeap:",
        "starter": "class MinHeap:\n    def __init__(self):\n        self.data = []\n    def push(self, x):\n        pass\n    def pop(self):\n        pass\n    def peek(self):\n        pass\n    def __len__(self):\n        return len(self.data)",
        "prompt": "Write class MinHeap without using heapq. pop/peek on empty raise IndexError.",
        "prelude": "",
        "examples": [{"title": "Basic", "code": "h = MinHeap(); h.push(5); h.push(1); h.peek()  # -> 1"}],
        "tests": [
            {"name": "peek is min", "run": "h=MinHeap(); h.push(5); h.push(1); h.push(3); h.peek()", "expected": 1},
            {"name": "pop order", "run": "h=MinHeap(); h.push(5); h.push(1); h.push(3); [h.pop(), h.pop(), h.pop()]", "expected": [1, 3, 5]},
            {"name": "pop empty raises", "run": "MinHeap().pop()", "expect_error": "IndexError"},
        ],
        "mistakes": ["Moving the last element to the root before checking the heap isn't now empty.", "Sift-down comparing only the left child, ignoring the right.", "Off-by-one on child indices (2i+1/2i+2 vs 2i/2i+1 — pick one and be consistent)."],
    },
    {
        "slug": "kth-largest-quickselect",
        "name": "Kth largest element (quickselect)",
        "category": "Heaps",
        "description": "Find the kth largest element in expected O(n) using Lomuto partitioning, no full sort.",
        "recognition": "'Kth largest/smallest' without needing the full sorted order — quickselect beats sort-then-index.",
        "contract": "Implement find_kth_largest(nums, k) -> int: the kth largest value (k=1 is the largest).",
        "invariant": "Partition around a pivot; the pivot's final index tells you whether the answer is left, right, or found — recurse into only one side.",
        "complexity": "Time O(n) expected, O(n^2) worst case; space O(1) extra (in-place on a copy).",
        "reference": "def find_kth_largest(nums, k):\n    nums = list(nums)\n    target = len(nums) - k\n    def partition(lo, hi):\n        pivot = nums[hi]\n        i = lo\n        for j in range(lo, hi):\n            if nums[j] <= pivot:\n                nums[i], nums[j] = nums[j], nums[i]\n                i += 1\n        nums[i], nums[hi] = nums[hi], nums[i]\n        return i\n    lo, hi = 0, len(nums) - 1\n    while True:\n        p = partition(lo, hi)\n        if p == target:\n            return nums[p]\n        elif p < target:\n            lo = p + 1\n        else:\n            hi = p - 1",
        "signature": "def find_kth_largest(nums, k):",
        "starter": "def find_kth_largest(nums, k):\n    pass",
        "prompt": "Write find_kth_largest(nums, k) with quickselect, expected O(n).",
        "prelude": "",
        "examples": [{"title": "Basic", "code": "find_kth_largest([3,2,1,5,6,4], 2)  # -> 5"}],
        "tests": [
            {"name": "basic", "run": "find_kth_largest([3, 2, 1, 5, 6, 4], 2)", "expected": 5},
            {"name": "duplicates", "run": "find_kth_largest([3, 2, 3, 1, 2, 4, 5, 5, 6], 4)", "expected": 4},
            {"name": "single element", "run": "find_kth_largest([1], 1)", "expected": 1},
        ],
        "mistakes": ["Confusing 'kth largest' (target = n-k) with 'kth smallest' (target = k-1).", "Not copying nums before mutating it in place.", "Recursing into both partitions instead of just the one containing target (loses the O(n) expected bound)."],
    },
    {
        "slug": "merge-k-sorted-lists",
        "name": "Merge k sorted linked lists",
        "category": "Heaps",
        "description": "Merge k sorted linked lists into one, using a heap to always pick the smallest head.",
        "recognition": "'Merge k sorted X' — a heap keyed on the current front of each list generalizes the 2-list merge.",
        "contract": "Implement merge_k_lists(lists) -> ListNode|None. lists is a list of ListNode heads (possibly containing None).",
        "invariant": "Heap holds (value, list_index, node) for each list's current front. Pop the min, attach it, push its successor. list_index breaks ties so nodes never get compared.",
        "complexity": "Time O(N log k) for N total nodes across k lists; space O(k).",
        "reference": "import heapq\ndef merge_k_lists(lists):\n    heap = []\n    for i, node in enumerate(lists):\n        if node:\n            heapq.heappush(heap, (node.val, i, node))\n    dummy = ListNode()\n    cur = dummy\n    while heap:\n        val, i, node = heapq.heappop(heap)\n        cur.next = node\n        cur = cur.next\n        if node.next:\n            heapq.heappush(heap, (node.next.val, i, node.next))\n    return dummy.next",
        "signature": "def merge_k_lists(lists):",
        "starter": "import heapq\ndef merge_k_lists(lists):\n    pass",
        "prompt": "Write merge_k_lists(lists) using a heap. build_list/to_list are available.",
        "prelude": LIST_NODE_PRELUDE,
        "examples": [{"title": "Basic", "code": "to_list(merge_k_lists([build_list([1,4,5]), build_list([1,3,4]), build_list([2,6])]))  # -> [1,1,2,3,4,4,5,6]"}],
        "tests": [
            {"name": "three lists", "run": "to_list(merge_k_lists([build_list([1, 4, 5]), build_list([1, 3, 4]), build_list([2, 6])]))", "expected": [1, 1, 2, 3, 4, 4, 5, 6]},
            {"name": "empty input", "run": "to_list(merge_k_lists([]))", "expected": []},
            {"name": "list with None", "run": "to_list(merge_k_lists([None, build_list([1])]))", "expected": [1]},
        ],
        "mistakes": ["Pushing (val, node) tuples without a tiebreaker index — comparing ListNodes on a value tie crashes.", "Forgetting to push a list's next node after consuming its head.", "Skipping None entries in the initial lists (crashes on node.val)."],
    },

    # ---------- Graphs ----------
    {
        "slug": "topological-sort-kahn",
        "name": "Topological sort (Kahn's algorithm)",
        "category": "Graphs",
        "description": "Order nodes of a DAG so every edge points forward; detect cycles as a side effect.",
        "recognition": "'Order tasks given prerequisites', 'course schedule' — dependency ordering on a directed graph.",
        "contract": "Implement topo_sort(graph, n) -> list: a valid order of nodes 0..n-1, or [] if a cycle makes no order possible.",
        "invariant": "indeg[v] counts incoming edges. Repeatedly pull an indeg-0 node, emit it, decrement its neighbors' indeg. If fewer than n nodes get emitted, a cycle blocked the rest.",
        "complexity": "Time O(V + E), space O(V).",
        "reference": "from collections import deque\ndef topo_sort(graph, n):\n    indeg = [0] * n\n    for u in graph:\n        for v in graph[u]:\n            indeg[v] += 1\n    q = deque([u for u in range(n) if indeg[u] == 0])\n    order = []\n    while q:\n        u = q.popleft()\n        order.append(u)\n        for v in graph.get(u, []):\n            indeg[v] -= 1\n            if indeg[v] == 0:\n                q.append(v)\n    return order if len(order) == n else []",
        "signature": "def topo_sort(graph, n):",
        "starter": "from collections import deque\ndef topo_sort(graph, n):\n    pass",
        "prompt": "Write topo_sort(graph, n) with Kahn's algorithm. Return [] on a cycle.",
        "prelude": "",
        "examples": [{"title": "Chain", "code": "topo_sort({0: [1], 1: [2], 2: []}, 3)  # -> [0, 1, 2]"}],
        "tests": [
            {"name": "chain", "run": "topo_sort({0: [1], 1: [2], 2: []}, 3)", "expected": [0, 1, 2]},
            {"name": "cycle", "run": "topo_sort({0: [1], 1: [0]}, 2)", "expected": []},
            {"name": "no edges", "run": "topo_sort({}, 3)", "expected": [0, 1, 2]},
        ],
        "mistakes": ["Checking len(order) == n only implicitly by letting the queue run dry silently (masks cycles).", "Building indeg only from graph.keys() and missing nodes that only appear as targets.", "Using DFS-based topo sort but forgetting to reverse the finish-time order."],
    },
    {
        "slug": "dijkstra",
        "name": "Dijkstra's shortest path",
        "category": "Graphs",
        "description": "Single-source shortest distances on a non-negative weighted graph.",
        "recognition": "Weighted shortest path, all weights >= 0 — Dijkstra with a heap beats Bellman-Ford's O(VE).",
        "contract": "Implement dijkstra(graph, start, n) -> list: dist[i] = shortest distance from start to i, float('inf') if unreachable. graph: {u: [(v, w), ...]}.",
        "invariant": "Heap pops the currently-closest unsettled node first. A popped (d, u) with d > dist[u] is a stale heap entry — skip it rather than reprocess.",
        "complexity": "Time O((V + E) log V), space O(V).",
        "reference": "import heapq\ndef dijkstra(graph, start, n):\n    dist = [float('inf')] * n\n    dist[start] = 0\n    heap = [(0, start)]\n    while heap:\n        d, u = heapq.heappop(heap)\n        if d > dist[u]:\n            continue\n        for v, w in graph.get(u, []):\n            nd = d + w\n            if nd < dist[v]:\n                dist[v] = nd\n                heapq.heappush(heap, (nd, v))\n    return dist",
        "signature": "def dijkstra(graph, start, n):",
        "starter": "import heapq\ndef dijkstra(graph, start, n):\n    pass",
        "prompt": "Write dijkstra(graph, start, n) with a min-heap. Skip stale heap entries.",
        "prelude": "",
        "examples": [{"title": "Basic", "code": "dijkstra({0: [(1,4),(2,1)], 1: [(3,1)], 2: [(1,2),(3,5)], 3: []}, 0, 4)  # -> [0,3,1,4]"}],
        "tests": [
            {"name": "basic", "run": "dijkstra({0: [(1, 4), (2, 1)], 1: [(3, 1)], 2: [(1, 2), (3, 5)], 3: []}, 0, 4)", "expected": [0, 3, 1, 4]},
            {"name": "isolated node", "run": "dijkstra({0: []}, 0, 1)", "expected": [0]},
            {"name": "single edge", "run": "dijkstra({0: [(1, 5)]}, 0, 2)", "expected": [0, 5]},
        ],
        "mistakes": ["Skipping the 'stale entry' check, causing wrong or exponential re-relaxation.", "Using a plain queue (BFS-style) instead of a heap — breaks with non-uniform weights.", "Trying to use Dijkstra when negative edges are present (needs Bellman-Ford instead)."],
    },
    {
        "slug": "cycle-detection-directed",
        "name": "Cycle detection in a directed graph",
        "category": "Graphs",
        "description": "DFS with a three-color scheme (white/gray/black) to catch back edges.",
        "recognition": "'Can this task graph deadlock', 'does this dependency graph have a cycle' — directed cycle check.",
        "contract": "Implement has_cycle_directed(graph, n) -> bool: True if the directed graph on nodes 0..n-1 contains a cycle.",
        "invariant": "GRAY marks a node currently on the recursion stack; hitting a GRAY neighbor means a back edge (cycle). BLACK marks a fully explored, safe node.",
        "complexity": "Time O(V + E), space O(V).",
        "reference": "def has_cycle_directed(graph, n):\n    WHITE, GRAY, BLACK = 0, 1, 2\n    color = [WHITE] * n\n    def dfs(u):\n        color[u] = GRAY\n        for v in graph.get(u, []):\n            if color[v] == GRAY:\n                return True\n            if color[v] == WHITE and dfs(v):\n                return True\n        color[u] = BLACK\n        return False\n    return any(color[u] == WHITE and dfs(u) for u in range(n))",
        "signature": "def has_cycle_directed(graph, n):",
        "starter": "def has_cycle_directed(graph, n):\n    pass",
        "prompt": "Write has_cycle_directed(graph, n) with three-color DFS.",
        "prelude": "",
        "examples": [{"title": "Cycle", "code": "has_cycle_directed({0: [1], 1: [2], 2: [0]}, 3)  # -> True"}],
        "tests": [
            {"name": "cycle", "run": "has_cycle_directed({0: [1], 1: [2], 2: [0]}, 3)", "expected": True},
            {"name": "dag", "run": "has_cycle_directed({0: [1], 1: [2], 2: []}, 3)", "expected": False},
            {"name": "no edges", "run": "has_cycle_directed({}, 2)", "expected": False},
        ],
        "mistakes": ["Using a plain visited set (two colors) instead of three — misses back edges vs cross edges.", "Forgetting to mark BLACK after fully exploring a node.", "Only starting DFS from node 0, missing cycles in disconnected components."],
    },
    {
        "slug": "bipartite-check",
        "name": "Bipartite graph check",
        "category": "Graphs",
        "description": "2-color the graph via BFS; a coloring conflict means it's not bipartite.",
        "recognition": "'Can nodes be split into two groups with no same-group edge' — equivalent to 'no odd-length cycle'.",
        "contract": "Implement is_bipartite(graph, n) -> bool for an undirected graph on nodes 0..n-1.",
        "invariant": "color[v] = -1 means unvisited. BFS from every uncolored node, alternating 0/1 across edges; a neighbor already colored the same as u means conflict.",
        "complexity": "Time O(V + E), space O(V).",
        "reference": "from collections import deque\ndef is_bipartite(graph, n):\n    color = [-1] * n\n    for start in range(n):\n        if color[start] != -1:\n            continue\n        color[start] = 0\n        q = deque([start])\n        while q:\n            u = q.popleft()\n            for v in graph.get(u, []):\n                if color[v] == -1:\n                    color[v] = 1 - color[u]\n                    q.append(v)\n                elif color[v] == color[u]:\n                    return False\n    return True",
        "signature": "def is_bipartite(graph, n):",
        "starter": "from collections import deque\ndef is_bipartite(graph, n):\n    pass",
        "prompt": "Write is_bipartite(graph, n) with BFS 2-coloring, handling disconnected graphs.",
        "prelude": "",
        "examples": [{"title": "Even cycle", "code": "is_bipartite({0: [1,3], 1: [0,2], 2: [1,3], 3: [0,2]}, 4)  # -> True"}],
        "tests": [
            {"name": "even cycle", "run": "is_bipartite({0: [1, 3], 1: [0, 2], 2: [1, 3], 3: [0, 2]}, 4)", "expected": True},
            {"name": "odd cycle (triangle)", "run": "is_bipartite({0: [1, 2], 1: [0, 2], 2: [0, 1]}, 3)", "expected": False},
            {"name": "disconnected, second part odd", "run": "is_bipartite({0: [1], 1: [0], 2: [3, 4], 3: [2, 4], 4: [2, 3]}, 5)", "expected": False},
            {"name": "isolated nodes", "run": "is_bipartite({0: [], 1: [], 2: []}, 3)", "expected": True},
        ],
        "mistakes": ["Only starting BFS from node 0, missing conflicts in a disconnected component.", "Coloring a neighbor without checking if it's already colored — overwrites and hides conflicts.", "Using a visited set instead of a two-value color, unable to detect same-color conflicts."],
    },
    {
        "slug": "kruskal-mst",
        "name": "Minimum spanning tree (Kruskal's, union-find)",
        "category": "Graphs",
        "description": "Cheapest set of edges connecting all nodes, built by greedily adding edges that don't form a cycle.",
        "recognition": "'Minimum cost to connect all nodes/cities' — MST via sort-edges-by-weight + union-find.",
        "contract": "Implement kruskal_mst(n, edges) -> int: total MST weight, or -1 if the graph can't be fully connected. edges: [(u, v, w), ...].",
        "invariant": "Process edges in increasing weight order; add an edge only if its endpoints are in different union-find components. MST is complete once count == n - 1 unions.",
        "complexity": "Time O(E log E) for the sort; space O(V).",
        "reference": "def kruskal_mst(n, edges):\n    parent = list(range(n))\n    def find(x):\n        while parent[x] != x:\n            parent[x] = parent[parent[x]]\n            x = parent[x]\n        return x\n    total = 0\n    count = 0\n    for u, v, w in sorted(edges, key=lambda e: e[2]):\n        ru, rv = find(u), find(v)\n        if ru != rv:\n            parent[ru] = rv\n            total += w\n            count += 1\n    return total if count == n - 1 else -1",
        "signature": "def kruskal_mst(n, edges):",
        "starter": "def kruskal_mst(n, edges):\n    pass",
        "prompt": "Write kruskal_mst(n, edges). Return -1 if the graph isn't connectable into one tree.",
        "prelude": "",
        "examples": [{"title": "Basic", "code": "kruskal_mst(4, [(0,1,1),(1,2,2),(2,3,3),(0,3,4)])  # -> 6"}],
        "tests": [
            {"name": "basic", "run": "kruskal_mst(4, [(0, 1, 1), (1, 2, 2), (2, 3, 3), (0, 3, 4)])", "expected": 6},
            {"name": "two nodes", "run": "kruskal_mst(2, [(0, 1, 5)])", "expected": 5},
            {"name": "disconnected", "run": "kruskal_mst(3, [(0, 1, 1)])", "expected": -1},
        ],
        "mistakes": ["Comparing parent[u] == parent[v] directly instead of find(u) == find(v) (misses path-compressed chains).", "Forgetting to sort edges by weight first.", "Not checking count == n - 1 at the end, silently returning a partial forest's weight."],
    },
    {
        "slug": "num-islands",
        "name": "Number of islands",
        "category": "Graphs",
        "description": "Count connected components of '1' cells in a grid, 4-directionally.",
        "recognition": "Grid + connectivity ('count regions', 'flood fill count') — DFS/BFS from each unvisited land cell.",
        "contract": "Implement num_islands(grid) -> int: grid is a list of lists of '0'/'1' chars.",
        "invariant": "DFS from an unvisited '1' sinks the whole connected region to '0' so it's never counted twice; one DFS launch per island.",
        "complexity": "Time O(rows * cols), space O(rows * cols) worst-case recursion.",
        "reference": "def num_islands(grid):\n    if not grid:\n        return 0\n    rows, cols = len(grid), len(grid[0])\n    grid = [row[:] for row in grid]\n    def dfs(r, c):\n        if r < 0 or r >= rows or c < 0 or c >= cols or grid[r][c] != '1':\n            return\n        grid[r][c] = '0'\n        dfs(r + 1, c); dfs(r - 1, c); dfs(r, c + 1); dfs(r, c - 1)\n    count = 0\n    for r in range(rows):\n        for c in range(cols):\n            if grid[r][c] == '1':\n                count += 1\n                dfs(r, c)\n    return count",
        "signature": "def num_islands(grid):",
        "starter": "def num_islands(grid):\n    pass",
        "prompt": "Write num_islands(grid) without mutating the caller's grid.",
        "prelude": "",
        "examples": [{"title": "Basic", "code": "num_islands([['1','1','0'],['0','1','0'],['0','0','1']])  # -> 2"}],
        "tests": [
            {"name": "two islands", "run": "num_islands([['1', '1', '0'], ['0', '1', '0'], ['0', '0', '1']])", "expected": 2},
            {"name": "empty grid", "run": "num_islands([])", "expected": 0},
            {"name": "all water", "run": "num_islands([['0']])", "expected": 0},
        ],
        "mistakes": ["Mutating the caller's grid in place instead of copying it first.", "Checking only 4 of the neighbors inconsistently or including diagonals by mistake.", "Not marking a cell visited immediately, causing infinite recursion on cycles."],
    },

    # ---------- Dynamic programming ----------
    {
        "slug": "knapsack-01",
        "name": "0/1 Knapsack",
        "category": "Dynamic programming",
        "description": "Max value fitting in a weight capacity, each item usable at most once.",
        "recognition": "'Each item once', 'weight budget', 'maximize value' — classic bounded knapsack.",
        "contract": "Implement knapsack(weights, values, capacity) -> int: max achievable value within capacity.",
        "invariant": "dp[cap] = best value achievable with that much capacity so far. Iterate items outer, capacity inner in reverse (high to low) so each item is used at most once.",
        "complexity": "Time O(n * capacity), space O(capacity).",
        "reference": "def knapsack(weights, values, capacity):\n    n = len(weights)\n    dp = [0] * (capacity + 1)\n    for i in range(n):\n        w, v = weights[i], values[i]\n        for cap in range(capacity, w - 1, -1):\n            dp[cap] = max(dp[cap], dp[cap - w] + v)\n    return dp[capacity]",
        "signature": "def knapsack(weights, values, capacity):",
        "starter": "def knapsack(weights, values, capacity):\n    pass",
        "prompt": "Write knapsack(weights, values, capacity) with O(capacity) space, iterating capacity in reverse per item.",
        "prelude": "",
        "examples": [{"title": "Basic", "code": "knapsack([1,3,4,5], [1,4,5,7], 7)  # -> 9"}],
        "tests": [
            {"name": "basic", "run": "knapsack([1, 3, 4, 5], [1, 4, 5, 7], 7)", "expected": 9},
            {"name": "tight fit", "run": "knapsack([2, 3, 4], [3, 4, 5], 5)", "expected": 7},
            {"name": "no items", "run": "knapsack([], [], 10)", "expected": 0},
        ],
        "mistakes": ["Iterating capacity forward instead of backward, which lets an item be reused (that's unbounded knapsack).", "Off-by-one on the reverse range's stop value (w - 1 vs w).", "Using a full 2D dp table when 1D rolling suffices."],
    },
    {
        "slug": "lis-nlogn",
        "name": "Longest increasing subsequence (O(n log n))",
        "category": "Dynamic programming",
        "description": "Length of the longest strictly increasing subsequence, via patience-sorting + binary search.",
        "recognition": "'Longest increasing subsequence' when O(n^2) DP is too slow — tails array + binary search gets O(n log n).",
        "contract": "Implement length_of_lis(nums) -> int: length of the longest strictly increasing subsequence.",
        "invariant": "tails[i] = smallest possible tail value of an increasing subsequence of length i+1. Each new value either extends tails or replaces the first tail >= it (bisect_left).",
        "complexity": "Time O(n log n), space O(n).",
        "reference": "import bisect\ndef length_of_lis(nums):\n    tails = []\n    for x in nums:\n        i = bisect.bisect_left(tails, x)\n        if i == len(tails):\n            tails.append(x)\n        else:\n            tails[i] = x\n    return len(tails)",
        "signature": "def length_of_lis(nums):",
        "starter": "import bisect\ndef length_of_lis(nums):\n    pass",
        "prompt": "Write length_of_lis(nums) in O(n log n) using the tails-array technique.",
        "prelude": "",
        "examples": [{"title": "Basic", "code": "length_of_lis([10,9,2,5,3,7,101,18])  # -> 4"}],
        "tests": [
            {"name": "basic", "run": "length_of_lis([10, 9, 2, 5, 3, 7, 101, 18])", "expected": 4},
            {"name": "empty", "run": "length_of_lis([])", "expected": 0},
            {"name": "all equal (strict)", "run": "length_of_lis([7, 7, 7, 7])", "expected": 1},
        ],
        "mistakes": ["Using bisect_right instead of bisect_left, which wrongly allows equal values into a strictly-increasing sequence.", "Treating tails as the actual LIS (it isn't — only its length is meaningful directly).", "Falling back to O(n^2) DP when a length-only answer doesn't need it."],
    },
    {
        "slug": "edit-distance",
        "name": "Edit distance (Levenshtein)",
        "category": "Dynamic programming",
        "description": "Minimum insert/delete/replace operations to turn one string into another.",
        "recognition": "'Minimum operations to transform string A into string B' — 2D grid DP over the two strings' prefixes.",
        "contract": "Implement edit_distance(word1, word2) -> int: min single-character edits to convert word1 to word2.",
        "invariant": "dp[i][j] = edit distance between word1[:i] and word2[:j]. Matching chars carry the diagonal for free; mismatches cost 1 plus the best of insert/delete/replace.",
        "complexity": "Time O(m*n), space O(m*n) (can be reduced to O(min(m,n))).",
        "reference": "def edit_distance(word1, word2):\n    m, n = len(word1), len(word2)\n    dp = [[0] * (n + 1) for _ in range(m + 1)]\n    for i in range(m + 1):\n        dp[i][0] = i\n    for j in range(n + 1):\n        dp[0][j] = j\n    for i in range(1, m + 1):\n        for j in range(1, n + 1):\n            if word1[i - 1] == word2[j - 1]:\n                dp[i][j] = dp[i - 1][j - 1]\n            else:\n                dp[i][j] = 1 + min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1])\n    return dp[m][n]",
        "signature": "def edit_distance(word1, word2):",
        "starter": "def edit_distance(word1, word2):\n    pass",
        "prompt": "Write edit_distance(word1, word2) with a full 2D DP table.",
        "prelude": "",
        "examples": [{"title": "Basic", "code": "edit_distance('horse', 'ros')  # -> 3"}],
        "tests": [
            {"name": "basic", "run": "edit_distance('horse', 'ros')", "expected": 3},
            {"name": "longer", "run": "edit_distance('intention', 'execution')", "expected": 5},
            {"name": "from empty", "run": "edit_distance('', 'abc')", "expected": 3},
        ],
        "mistakes": ["Forgetting the base row/column (distance from/to an empty string is just the length).", "Mixing up which of dp[i-1][j] / dp[i][j-1] is insert vs delete (doesn't affect the count, but confuses reasoning).", "Off-by-one indexing word1[i-1] vs word1[i] when dp is 1-indexed but the string is 0-indexed."],
    },
    {
        "slug": "unique-paths-grid",
        "name": "Unique paths with obstacles",
        "category": "Dynamic programming",
        "description": "Count paths from top-left to bottom-right moving only right/down, avoiding obstacle cells.",
        "recognition": "Grid path-counting DP — each cell's count is the sum of the ways to reach the cells that feed into it.",
        "contract": "Implement unique_paths_with_obstacles(grid) -> int: grid cells are 0 (free) or 1 (obstacle).",
        "invariant": "dp[c] rolled across rows: dp[c] = dp[c] + dp[c-1] (from above + from left), reset to 0 on an obstacle, first column seeded with a single 1.",
        "complexity": "Time O(rows * cols), space O(cols).",
        "reference": "def unique_paths_with_obstacles(grid):\n    if not grid or grid[0][0] == 1:\n        return 0\n    rows, cols = len(grid), len(grid[0])\n    dp = [0] * cols\n    dp[0] = 1\n    for r in range(rows):\n        for c in range(cols):\n            if grid[r][c] == 1:\n                dp[c] = 0\n            elif c > 0:\n                dp[c] += dp[c - 1]\n    return dp[-1]",
        "signature": "def unique_paths_with_obstacles(grid):",
        "starter": "def unique_paths_with_obstacles(grid):\n    pass",
        "prompt": "Write unique_paths_with_obstacles(grid) with O(cols) space.",
        "prelude": "",
        "examples": [{"title": "Basic", "code": "unique_paths_with_obstacles([[0,0,0],[0,1,0],[0,0,0]])  # -> 2"}],
        "tests": [
            {"name": "center obstacle", "run": "unique_paths_with_obstacles([[0, 0, 0], [0, 1, 0], [0, 0, 0]])", "expected": 2},
            {"name": "start blocked", "run": "unique_paths_with_obstacles([[1]])", "expected": 0},
            {"name": "no obstacles", "run": "unique_paths_with_obstacles([[0, 0], [0, 0]])", "expected": 2},
        ],
        "mistakes": ["Not resetting dp[c] to 0 on an obstacle cell, letting paths flow through it.", "Forgetting to check grid[0][0] itself for an obstacle upfront.", "Seeding dp with all 1s instead of just dp[0] = 1."],
    },
    {
        "slug": "coin-change",
        "name": "Coin change (fewest coins)",
        "category": "Dynamic programming",
        "description": "Minimum number of coins from an unlimited supply to make a target amount.",
        "recognition": "'Fewest coins/pieces to make amount X', unlimited supply of each denomination — unbounded knapsack shape.",
        "contract": "Implement coin_change(coins, amount) -> int: fewest coins summing to amount, or -1 if impossible.",
        "invariant": "dp[a] = fewest coins to make amount a. For each amount, try every coin <= a and take the best dp[a-c] + 1.",
        "complexity": "Time O(amount * len(coins)), space O(amount).",
        "reference": "def coin_change(coins, amount):\n    dp = [0] + [float('inf')] * amount\n    for a in range(1, amount + 1):\n        for c in coins:\n            if c <= a and dp[a - c] + 1 < dp[a]:\n                dp[a] = dp[a - c] + 1\n    return dp[amount] if dp[amount] != float('inf') else -1",
        "signature": "def coin_change(coins, amount):",
        "starter": "def coin_change(coins, amount):\n    pass",
        "prompt": "Write coin_change(coins, amount). Return -1 when the amount can't be made.",
        "prelude": "",
        "examples": [{"title": "Basic", "code": "coin_change([1,2,5], 11)  # -> 3"}],
        "tests": [
            {"name": "basic", "run": "coin_change([1, 2, 5], 11)", "expected": 3},
            {"name": "impossible", "run": "coin_change([2], 3)", "expected": -1},
            {"name": "zero amount", "run": "coin_change([1], 0)", "expected": 0},
        ],
        "mistakes": ["Iterating coins outer / amount inner in the wrong order for this formulation (fine either way here since coins are reusable, but be deliberate).", "Forgetting to convert the float('inf') sentinel back to -1 at the end.", "Greedy coin selection instead of DP — fails on non-canonical coin systems."],
    },
    {
        "slug": "kadane",
        "name": "Maximum subarray sum (Kadane's algorithm)",
        "category": "Dynamic programming",
        "description": "Largest sum of any contiguous, non-empty subarray.",
        "recognition": "'Max sum contiguous subarray' — O(n) single pass, the DP state collapses to two variables.",
        "contract": "Implement max_subarray(nums) -> int: max sum of a contiguous, non-empty subarray. nums is non-empty.",
        "invariant": "cur = best sum of a subarray ending exactly at the current index: either extend the previous run or restart here, whichever is larger.",
        "complexity": "Time O(n), space O(1).",
        "reference": "def max_subarray(nums):\n    best = cur = nums[0]\n    for x in nums[1:]:\n        cur = max(x, cur + x)\n        best = max(best, cur)\n    return best",
        "signature": "def max_subarray(nums):",
        "starter": "def max_subarray(nums):\n    pass",
        "prompt": "Write max_subarray(nums) in O(n) with O(1) space.",
        "prelude": "",
        "examples": [{"title": "Basic", "code": "max_subarray([-2,1,-3,4,-1,2,1,-5,4])  # -> 6"}],
        "tests": [
            {"name": "basic", "run": "max_subarray([-2, 1, -3, 4, -1, 2, 1, -5, 4])", "expected": 6},
            {"name": "single element", "run": "max_subarray([1])", "expected": 1},
            {"name": "all negative", "run": "max_subarray([-1, -2, -3])", "expected": -1},
        ],
        "mistakes": ["Clamping cur at 0 instead of comparing to x directly — wrong when every value is negative.", "Forgetting the subarray must be non-empty (returning 0 for all-negative input).", "O(n^2) brute force instead of the rolling max."],
    },

    # ---------- Backtracking ----------
    {
        "slug": "subsets",
        "name": "Subsets (power set)",
        "category": "Backtracking",
        "description": "All subsets of a set of distinct integers, via include/exclude recursion.",
        "recognition": "'All subsets/combinations' with no duplicate elements — classic include-or-skip backtracking.",
        "contract": "Implement subsets(nums) -> list: every subset of nums as a list, in the order produced by index-forward backtracking.",
        "invariant": "At each call, record the current path, then for every index from the cursor forward, add that element and recurse deeper before removing it (backtrack).",
        "complexity": "Time O(n * 2^n), space O(n) recursion depth.",
        "reference": "def subsets(nums):\n    res = []\n    path = []\n    def bt(i):\n        res.append(path[:])\n        for j in range(i, len(nums)):\n            path.append(nums[j])\n            bt(j + 1)\n            path.pop()\n    bt(0)\n    return res",
        "signature": "def subsets(nums):",
        "starter": "def subsets(nums):\n    pass",
        "prompt": "Write subsets(nums) with backtracking. Match the standard index-forward recursion order.",
        "prelude": "",
        "examples": [{"title": "Basic", "code": "subsets([1,2,3])  # -> [[],[1],[1,2],[1,2,3],[1,3],[2],[2,3],[3]]"}],
        "tests": [
            {"name": "three elements", "run": "subsets([1, 2, 3])", "expected": [[], [1], [1, 2], [1, 2, 3], [1, 3], [2], [2, 3], [3]]},
            {"name": "empty input", "run": "subsets([])", "expected": [[]]},
            {"name": "single element", "run": "subsets([5])", "expected": [[], [5]]},
        ],
        "mistakes": ["Appending path (a reference) instead of path[:] (a copy) — every recorded subset ends up empty after backtracking mutates it.", "Forgetting to pop after recursing, corrupting later subsets.", "Starting the inner loop at 0 instead of i, producing duplicate subsets."],
    },
    {
        "slug": "permutations",
        "name": "Permutations",
        "category": "Backtracking",
        "description": "All orderings of a list of distinct integers.",
        "recognition": "'All permutations/arrangements' — backtrack by choosing one remaining element at a time.",
        "contract": "Implement permutations(nums) -> list: every permutation of nums as a list.",
        "invariant": "At each step, try every element still in 'remaining' as the next pick, recursing with it removed; a complete path (empty remaining) is a full permutation.",
        "complexity": "Time O(n * n!), space O(n) recursion depth.",
        "reference": "def permutations(nums):\n    res = []\n    def bt(path, remaining):\n        if not remaining:\n            res.append(path)\n            return\n        for i in range(len(remaining)):\n            bt(path + [remaining[i]], remaining[:i] + remaining[i + 1:])\n    bt([], nums)\n    return res",
        "signature": "def permutations(nums):",
        "starter": "def permutations(nums):\n    pass",
        "prompt": "Write permutations(nums) with backtracking.",
        "prelude": "",
        "examples": [{"title": "Basic", "code": "permutations([1,2,3])  # -> [[1,2,3],[1,3,2],[2,1,3],[2,3,1],[3,1,2],[3,2,1]]"}],
        "tests": [
            {"name": "three elements", "run": "permutations([1, 2, 3])", "expected": [[1, 2, 3], [1, 3, 2], [2, 1, 3], [2, 3, 1], [3, 1, 2], [3, 2, 1]]},
            {"name": "empty input", "run": "permutations([])", "expected": [[]]},
            {"name": "single element", "run": "permutations([1])", "expected": [[1]]},
        ],
        "mistakes": ["Using a visited-boolean array over indices but swapping in place without restoring order (produces correct sets but wrong, hard-to-predict order).", "Mutating a shared path list without copying, corrupting earlier recorded permutations.", "Off-by-one slicing remaining[:i] + remaining[i+1:] as remaining[:i] + remaining[i:] (drops nothing, infinite loop)."],
    },
    {
        "slug": "n-queens",
        "name": "N-Queens (count solutions)",
        "category": "Backtracking",
        "description": "Count ways to place n non-attacking queens on an n×n board.",
        "recognition": "Constraint-satisfaction placement with row/column/diagonal exclusion — one queen per row, prune via three seen-sets.",
        "contract": "Implement total_n_queens(n) -> int: number of distinct solutions.",
        "invariant": "Place one queen per row. A column c is unsafe if c, r-c (diagonal), or r+c (anti-diagonal) has already been used by an earlier queen.",
        "complexity": "Time O(n!) worst case with pruning, space O(n).",
        "reference": "def total_n_queens(n):\n    cols, diag1, diag2 = set(), set(), set()\n    count = 0\n    def bt(r):\n        nonlocal count\n        if r == n:\n            count += 1\n            return\n        for c in range(n):\n            if c in cols or (r - c) in diag1 or (r + c) in diag2:\n                continue\n            cols.add(c); diag1.add(r - c); diag2.add(r + c)\n            bt(r + 1)\n            cols.discard(c); diag1.discard(r - c); diag2.discard(r + c)\n    bt(0)\n    return count",
        "signature": "def total_n_queens(n):",
        "starter": "def total_n_queens(n):\n    pass",
        "prompt": "Write total_n_queens(n) using row-by-row backtracking with column/diagonal sets.",
        "prelude": "",
        "examples": [{"title": "n=4", "code": "total_n_queens(4)  # -> 2"}],
        "tests": [
            {"name": "n=4", "run": "total_n_queens(4)", "expected": 2},
            {"name": "n=1", "run": "total_n_queens(1)", "expected": 1},
            {"name": "n=2 unsolvable", "run": "total_n_queens(2)", "expected": 0},
        ],
        "mistakes": ["Tracking only columns, forgetting the two diagonal sets entirely.", "Using r - c and r + c inconsistently between adding and removing (leaves stale entries in the sets).", "Placing more than one queen per row instead of exactly one."],
    },

    # ---------- Design ----------
    {
        "slug": "lru-cache",
        "name": "LRU cache",
        "category": "Design",
        "description": "Fixed-capacity cache with O(1) get/put, evicting the least recently used entry.",
        "recognition": "'O(1) get and put with eviction' — dict for O(1) lookup + doubly linked list for O(1) reordering; OrderedDict is the cheat version, DLL is what's actually being tested.",
        "contract": "Implement class LRUCache(capacity) with get(key) -> value or -1, put(key, value).",
        "invariant": "Doubly linked list ordered most-recent (head side) to least-recent (tail side). Every get/put on an existing key unlinks and re-inserts it at the front; put beyond capacity evicts the node just before the tail sentinel.",
        "complexity": "get/put O(1); space O(capacity).",
        "reference": "class _Node:\n    __slots__ = ('key', 'val', 'prev', 'next')\n    def __init__(self, key=0, val=0):\n        self.key = key\n        self.val = val\n        self.prev = None\n        self.next = None\n\nclass LRUCache:\n    def __init__(self, capacity):\n        self.cap = capacity\n        self.map = {}\n        self.head = _Node()\n        self.tail = _Node()\n        self.head.next = self.tail\n        self.tail.prev = self.head\n    def _remove(self, node):\n        node.prev.next = node.next\n        node.next.prev = node.prev\n    def _add_front(self, node):\n        node.next = self.head.next\n        node.prev = self.head\n        self.head.next.prev = node\n        self.head.next = node\n    def get(self, key):\n        if key not in self.map:\n            return -1\n        node = self.map[key]\n        self._remove(node)\n        self._add_front(node)\n        return node.val\n    def put(self, key, value):\n        if key in self.map:\n            self._remove(self.map[key])\n        node = _Node(key, value)\n        self.map[key] = node\n        self._add_front(node)\n        if len(self.map) > self.cap:\n            lru = self.tail.prev\n            self._remove(lru)\n            del self.map[lru.key]",
        "signature": "class LRUCache:",
        "starter": "class _Node:\n    __slots__ = ('key', 'val', 'prev', 'next')\n    def __init__(self, key=0, val=0):\n        self.key = key\n        self.val = val\n        self.prev = None\n        self.next = None\n\nclass LRUCache:\n    def __init__(self, capacity):\n        self.cap = capacity\n        self.map = {}\n        self.head = _Node()\n        self.tail = _Node()\n        self.head.next = self.tail\n        self.tail.prev = self.head\n    def get(self, key):\n        pass\n    def put(self, key, value):\n        pass",
        "prompt": "Write class LRUCache with a hashmap + doubly linked list (not OrderedDict).",
        "prelude": "",
        "examples": [{"title": "Basic", "code": "c = LRUCache(2); c.put(1,1); c.put(2,2); c.get(1)  # -> 1"}],
        "tests": [
            {"name": "eviction", "run": "c=LRUCache(2)\nc.put(1, 1)\nc.put(2, 2)\nc.get(1)\nc.put(3, 3)\n[c.get(1), c.get(2), c.get(3)]", "expected": [1, -1, 3]},
            {"name": "capacity 1", "run": "c=LRUCache(1)\nc.put(1, 1)\nc.put(2, 2)\n[c.get(1), c.get(2)]", "expected": [-1, 2]},
            {"name": "miss on empty", "run": "LRUCache(2).get(1)", "expected": -1},
        ],
        "mistakes": ["Forgetting sentinel head/tail nodes and special-casing empty-list inserts everywhere instead.", "Evicting tail.next instead of tail.prev (wrong end of the list).", "Not moving a key to the front on get(), so 'recently used' never actually updates."],
    },

    # ---------- Bit manipulation ----------
    {
        "slug": "single-number",
        "name": "Single number (XOR trick)",
        "category": "Bit manipulation",
        "description": "Find the one element that appears once when every other element appears exactly twice.",
        "recognition": "'Every element twice except one' — XOR cancels pairs, no hashmap needed.",
        "contract": "Implement single_number(nums) -> int: the element that appears exactly once.",
        "invariant": "x ^ x == 0 and x ^ 0 == x, and XOR is commutative/associative, so XOR-ing the whole array cancels every paired value and leaves only the singleton.",
        "complexity": "Time O(n), space O(1).",
        "reference": "def single_number(nums):\n    result = 0\n    for x in nums:\n        result ^= x\n    return result",
        "signature": "def single_number(nums):",
        "starter": "def single_number(nums):\n    pass",
        "prompt": "Write single_number(nums) in O(n) time, O(1) space, no hashmap.",
        "prelude": "",
        "examples": [{"title": "Basic", "code": "single_number([2,2,1])  # -> 1"}],
        "tests": [
            {"name": "basic", "run": "single_number([2, 2, 1])", "expected": 1},
            {"name": "singleton first", "run": "single_number([4, 1, 2, 1, 2])", "expected": 4},
            {"name": "one element", "run": "single_number([1])", "expected": 1},
        ],
        "mistakes": ["Reaching for a hashmap/Counter when the constraint 'exactly twice except one' is a strong hint for XOR.", "Assuming the singleton must be first/last instead of trusting the fold works regardless of order.", "Confusing this with the 'appears three times except one' variant, which needs bit-counting, not plain XOR."],
    },

    # ---------- Strings ----------
    {
        "slug": "kmp-search",
        "name": "KMP string matching",
        "category": "Strings",
        "description": "Find all occurrences of a pattern in a text in linear time, using a failure-function to avoid re-scanning.",
        "recognition": "'Find all matches of a pattern in a text' where naive O(n*m) is too slow — KMP's failure function skips redundant comparisons.",
        "contract": "Implement kmp_search(text, pattern) -> list: all start indices where pattern occurs in text (overlaps allowed).",
        "invariant": "lps[i] = length of the longest proper prefix of pattern[:i+1] that's also a suffix. On a mismatch during the text scan, fall back k = lps[k-1] instead of restarting from k = 0.",
        "complexity": "Time O(n + m), space O(m).",
        "reference": "def kmp_search(text, pattern):\n    if not pattern:\n        return []\n    lps = [0] * len(pattern)\n    k = 0\n    for i in range(1, len(pattern)):\n        while k > 0 and pattern[i] != pattern[k]:\n            k = lps[k - 1]\n        if pattern[i] == pattern[k]:\n            k += 1\n        lps[i] = k\n    res = []\n    k = 0\n    for i in range(len(text)):\n        while k > 0 and text[i] != pattern[k]:\n            k = lps[k - 1]\n        if text[i] == pattern[k]:\n            k += 1\n        if k == len(pattern):\n            res.append(i - k + 1)\n            k = lps[k - 1]\n    return res",
        "signature": "def kmp_search(text, pattern):",
        "starter": "def kmp_search(text, pattern):\n    pass",
        "prompt": "Write kmp_search(text, pattern) in O(n + m) using the LPS failure function.",
        "prelude": "",
        "examples": [{"title": "Overlapping", "code": "kmp_search('aaaaa', 'aa')  # -> [0,1,2,3]"}],
        "tests": [
            {"name": "overlapping matches", "run": "kmp_search('aaaaa', 'aa')", "expected": [0, 1, 2, 3]},
            {"name": "non-overlapping", "run": "kmp_search('abcabcabc', 'abc')", "expected": [0, 3, 6]},
            {"name": "no match", "run": "kmp_search('abc', 'xyz')", "expected": []},
        ],
        "mistakes": ["Building the LPS table wrong — forgetting to fall back with k = lps[k-1] on a mismatch during table construction itself.", "Restarting the text scan from scratch on a mismatch instead of using the failure function (degrades to naive O(n*m)).", "Forgetting to fall back k = lps[k-1] after recording a full match, which misses overlapping occurrences."],
    },
]


def get_topic(slug: str):
    for t in TOPICS:
        if t["slug"] == slug:
            return t
    return None


def topic_summary(t: dict) -> dict:
    return {"slug": t["slug"], "name": t["name"], "category": t["category"], "description": t["description"]}


def topic_detail(t: dict, include_reference: bool = True) -> dict:
    d = {k: t[k] for k in ("slug", "name", "category", "description", "recognition", "contract", "invariant", "complexity", "signature", "starter", "prompt", "examples", "tests", "mistakes")}
    d["prelude"] = t.get("prelude", "")
    if include_reference:
        d["reference"] = t["reference"]
    return d


def compute_status(attempts: list) -> dict:
    """Minimal review status. attempts: list of dicts with passed/confidence/created_at, newest first.

    - New: no attempts
    - Needs review: most recent attempt failed
    - Reliable: most recent passed and confidence >= 4
    - Practiced: everything else
    due_for_review: True when New, Needs review, or last attempt older than 14 days.
    """
    from datetime import datetime, timezone, timedelta

    if not attempts:
        return {"status": "New", "last_practiced_at": None, "due_for_review": True}
    latest = attempts[0]
    last_at = latest.get("created_at")
    status = "Practiced"
    if not latest.get("passed"):
        status = "Needs review"
    elif (latest.get("confidence") or 0) >= 4:
        status = "Reliable"
    due = status in ("New", "Needs review")
    if last_at and not due:
        try:
            dt = last_at if isinstance(last_at, datetime) else datetime.fromisoformat(str(last_at).replace("Z", "+00:00"))
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            if datetime.now(timezone.utc) - dt > timedelta(days=14):
                due = True
        except Exception:
            pass
    if not last_at:
        due = True
    return {"status": status, "last_practiced_at": last_at, "due_for_review": due}


CATEGORIES = sorted({t["category"] for t in TOPICS})
