/**
 * The Practice classification manifest (WI-147), version 1. One entry per problem of the
 * 219-problem baseline, keyed by its LeetCode slug (the identity) with its number as a second
 * check: the phase, the primary pattern (a DsaTopic name) and technique tags. The order of the
 * entries is the curriculum order inside a phase and pattern. Public problem names only;
 * nothing from the owner's bundle. A problem that is not listed here is never classified by
 * the manifest: it stays under All problems → Needs classification until the owner chooses.
 *
 * Generated from the reconciled baseline and reviewed by hand; change it only with a new
 * version, and re-run `pnpm dsa:reconcile` (a dry run unless --apply).
 */
export const MANIFEST_VERSION = 1;

export type Phase = 'ESSENTIALS' | 'VARIATIONS' | 'ADVANCED';
export const PHASES = ['ESSENTIALS', 'VARIATIONS', 'ADVANCED'] as const;
/**
 * [slug, LeetCode number, phase, pattern, techniques]. The slug is the identity. The number is
 * the one the source bundle records, kept only so a stored note can be checked against it; the
 * source repeats 746 and 778 on two problems each, which is why a number is never an identity.
 */
export type ManifestProblem = readonly [
  slug: string,
  number: number,
  phase: Phase,
  pattern: string,
  techniques: readonly string[],
];

// prettier-ignore
export const PROBLEMS: readonly ManifestProblem[] = [
  // Essentials · Arrays & Hashing
  ['contains-duplicate', 217, 'ESSENTIALS', 'Arrays & Hashing', ['Hash Set']],
  ['two-sum', 1, 'ESSENTIALS', 'Arrays & Hashing', ['Hash Map']],
  ['valid-anagram', 242, 'ESSENTIALS', 'Arrays & Hashing', ['Counting']],
  ['encode-and-decode-strings', 271, 'ESSENTIALS', 'Arrays & Hashing', []],
  ['group-anagrams', 49, 'ESSENTIALS', 'Arrays & Hashing', ['Hash Map']],
  ['longest-consecutive-sequence', 128, 'ESSENTIALS', 'Arrays & Hashing', ['Hash Set']],
  ['product-of-array-except-self', 238, 'ESSENTIALS', 'Arrays & Hashing', ['Prefix Product']],
  ['top-k-frequent-elements', 347, 'ESSENTIALS', 'Arrays & Hashing', ['Bucket Sort', 'Heap']],
  ['valid-sudoku', 36, 'ESSENTIALS', 'Arrays & Hashing', ['Matrix Traversal', 'Hash Set']],
  ['find-all-numbers-disappeared-in-an-array', 448, 'ESSENTIALS', 'Arrays & Hashing', ['Cyclic Sort']],
  ['rotate-image', 48, 'ESSENTIALS', 'Arrays & Hashing', ['Matrix Traversal']],
  ['set-matrix-zeroes', 73, 'ESSENTIALS', 'Arrays & Hashing', ['Matrix Traversal']],
  ['spiral-matrix', 54, 'ESSENTIALS', 'Arrays & Hashing', ['Matrix Traversal']],
  ['move-zeroes', 283, 'ESSENTIALS', 'Arrays & Hashing', ['Two Pointers']],
  ['sort-colors', 75, 'ESSENTIALS', 'Arrays & Hashing', ['Dutch National Flag']],
  ['majority-element', 169, 'ESSENTIALS', 'Arrays & Hashing', ['Boyer-Moore Voting']],
  ['missing-number', 268, 'ESSENTIALS', 'Arrays & Hashing', ['Math', 'Bit Manipulation']],
  // Essentials · Two Pointers
  ['valid-palindrome', 125, 'ESSENTIALS', 'Two Pointers', []],
  ['3sum', 15, 'ESSENTIALS', 'Two Pointers', ['Sorting']],
  ['container-with-most-water', 11, 'ESSENTIALS', 'Two Pointers', []],
  ['two-sum-ii-input-array-is-sorted', 167, 'ESSENTIALS', 'Two Pointers', []],
  ['trapping-rain-water', 42, 'ESSENTIALS', 'Two Pointers', ['Monotonic Stack']],
  ['is-subsequence', 392, 'ESSENTIALS', 'Two Pointers', []],
  // Essentials · Sliding Window & Prefix Sum
  ['best-time-to-buy-and-sell-stock', 121, 'ESSENTIALS', 'Sliding Window & Prefix Sum', ['Kadane\'s Algorithm']],
  ['longest-repeating-character-replacement', 424, 'ESSENTIALS', 'Sliding Window & Prefix Sum', ['Variable Sliding Window']],
  ['longest-substring-without-repeating-characters', 3, 'ESSENTIALS', 'Sliding Window & Prefix Sum', ['Variable Sliding Window']],
  ['subarray-sum-equals-k', 560, 'ESSENTIALS', 'Sliding Window & Prefix Sum', ['Prefix Sum', 'Hash Map']],
  ['minimum-window-substring', 76, 'ESSENTIALS', 'Sliding Window & Prefix Sum', ['Variable Sliding Window']],
  ['sliding-window-maximum', 239, 'ESSENTIALS', 'Sliding Window & Prefix Sum', ['Monotonic Deque', 'Fixed Sliding Window']],
  ['maximum-average-subarray-i', 643, 'ESSENTIALS', 'Sliding Window & Prefix Sum', ['Fixed Sliding Window']],
  ['range-sum-query-immutable', 303, 'ESSENTIALS', 'Sliding Window & Prefix Sum', ['Prefix Sum']],
  ['permutation-in-string', 567, 'ESSENTIALS', 'Sliding Window & Prefix Sum', ['Fixed Sliding Window']],
  // Essentials · Stack & Monotonic Stack
  ['valid-parentheses', 20, 'ESSENTIALS', 'Stack & Monotonic Stack', []],
  ['car-fleet', 853, 'ESSENTIALS', 'Stack & Monotonic Stack', ['Monotonic Stack', 'Sorting']],
  ['daily-temperatures', 739, 'ESSENTIALS', 'Stack & Monotonic Stack', ['Monotonic Stack']],
  ['evaluate-reverse-polish-notation', 150, 'ESSENTIALS', 'Stack & Monotonic Stack', []],
  ['min-stack', 155, 'ESSENTIALS', 'Stack & Monotonic Stack', ['Design']],
  ['largest-rectangle-in-histogram', 84, 'ESSENTIALS', 'Stack & Monotonic Stack', ['Monotonic Stack']],
  // Essentials · Binary Search
  ['binary-search', 704, 'ESSENTIALS', 'Binary Search', []],
  ['find-minimum-in-rotated-sorted-array', 153, 'ESSENTIALS', 'Binary Search', []],
  ['koko-eating-bananas', 875, 'ESSENTIALS', 'Binary Search', ['Binary Search on Answer']],
  ['search-a-2d-matrix', 74, 'ESSENTIALS', 'Binary Search', ['Matrix Traversal']],
  ['search-in-rotated-sorted-array', 33, 'ESSENTIALS', 'Binary Search', []],
  ['time-based-key-value-store', 981, 'ESSENTIALS', 'Binary Search', ['Design']],
  // Essentials · Linked List
  ['merge-two-sorted-lists', 21, 'ESSENTIALS', 'Linked List', []],
  ['reverse-linked-list', 206, 'ESSENTIALS', 'Linked List', ['In-place Reversal']],
  ['add-two-numbers', 2, 'ESSENTIALS', 'Linked List', []],
  ['copy-list-with-random-pointer', 138, 'ESSENTIALS', 'Linked List', ['Hash Map']],
  ['lru-cache', 146, 'ESSENTIALS', 'Linked List', ['Design', 'Hash Map']],
  ['merge-k-sorted-lists', 23, 'ESSENTIALS', 'Linked List', ['Heap', 'K-way Merge']],
  ['reverse-linked-list-ii', 92, 'ESSENTIALS', 'Linked List', ['In-place Reversal']],
  ['linked-list-cycle', 141, 'ESSENTIALS', 'Linked List', ['Fast/Slow Pointers']],
  ['middle-of-the-linked-list', 908, 'ESSENTIALS', 'Linked List', ['Fast/Slow Pointers']],
  ['remove-nth-node-from-end-of-list', 19, 'ESSENTIALS', 'Linked List', ['Two Pointers']],
  ['reorder-list', 143, 'ESSENTIALS', 'Linked List', ['Fast/Slow Pointers', 'In-place Reversal']],
  // Essentials · Trees
  ['balanced-binary-tree', 110, 'ESSENTIALS', 'Trees', ['DFS']],
  ['diameter-of-binary-tree', 543, 'ESSENTIALS', 'Trees', ['DFS']],
  ['invert-binary-tree', 226, 'ESSENTIALS', 'Trees', ['DFS']],
  ['maximum-depth-of-binary-tree', 104, 'ESSENTIALS', 'Trees', ['DFS']],
  ['same-tree', 100, 'ESSENTIALS', 'Trees', ['DFS']],
  ['subtree-of-another-tree', 572, 'ESSENTIALS', 'Trees', ['DFS']],
  ['binary-tree-level-order-traversal', 102, 'ESSENTIALS', 'Trees', ['BFS']],
  ['binary-tree-right-side-view', 199, 'ESSENTIALS', 'Trees', ['BFS']],
  ['construct-binary-tree-from-preorder-and-inorder-traversal', 105, 'ESSENTIALS', 'Trees', ['DFS', 'Hash Map']],
  ['count-good-nodes-in-binary-tree', 1448, 'ESSENTIALS', 'Trees', ['DFS']],
  ['kth-smallest-element-in-a-bst', 230, 'ESSENTIALS', 'Trees', ['BST', 'DFS']],
  ['lowest-common-ancestor-of-a-binary-search-tree', 235, 'ESSENTIALS', 'Trees', ['BST']],
  ['validate-binary-search-tree', 98, 'ESSENTIALS', 'Trees', ['BST', 'DFS']],
  ['binary-tree-maximum-path-sum', 124, 'ESSENTIALS', 'Trees', ['DFS']],
  ['serialize-and-deserialize-binary-tree', 297, 'ESSENTIALS', 'Trees', ['BFS', 'DFS']],
  ['lowest-common-ancestor-of-a-binary-tree', 236, 'ESSENTIALS', 'Trees', ['DFS']],
  ['path-sum', 112, 'ESSENTIALS', 'Trees', ['DFS']],
  // Essentials · Tries
  ['design-add-and-search-words-data-structure', 211, 'ESSENTIALS', 'Tries', ['DFS']],
  ['implement-trie-prefix-tree', 208, 'ESSENTIALS', 'Tries', []],
  // Essentials · Heap / Priority Queue
  ['kth-largest-element-in-a-stream', 703, 'ESSENTIALS', 'Heap / Priority Queue', []],
  ['last-stone-weight', 1046, 'ESSENTIALS', 'Heap / Priority Queue', []],
  ['k-closest-points-to-origin', 973, 'ESSENTIALS', 'Heap / Priority Queue', []],
  ['kth-largest-element-in-an-array', 215, 'ESSENTIALS', 'Heap / Priority Queue', ['Quickselect']],
  ['task-scheduler', 621, 'ESSENTIALS', 'Heap / Priority Queue', ['Greedy']],
  ['find-median-from-data-stream', 295, 'ESSENTIALS', 'Heap / Priority Queue', ['Two Heaps']],
  // Essentials · Backtracking
  ['combination-sum', 39, 'ESSENTIALS', 'Backtracking', []],
  ['combination-sum-ii', 40, 'ESSENTIALS', 'Backtracking', []],
  ['letter-combinations-of-a-phone-number', 17, 'ESSENTIALS', 'Backtracking', []],
  ['palindrome-partitioning', 131, 'ESSENTIALS', 'Backtracking', []],
  ['permutations', 46, 'ESSENTIALS', 'Backtracking', []],
  ['subsets', 78, 'ESSENTIALS', 'Backtracking', []],
  ['subsets-ii', 90, 'ESSENTIALS', 'Backtracking', []],
  ['word-search', 79, 'ESSENTIALS', 'Backtracking', ['DFS', 'Matrix Traversal']],
  ['permutations-ii', 47, 'ESSENTIALS', 'Backtracking', []],
  ['generate-parentheses', 22, 'ESSENTIALS', 'Backtracking', []],
  // Essentials · Graphs
  ['clone-graph', 133, 'ESSENTIALS', 'Graphs', ['DFS', 'BFS']],
  ['course-schedule', 207, 'ESSENTIALS', 'Graphs', ['Topological Sort']],
  ['course-schedule-ii', 210, 'ESSENTIALS', 'Graphs', ['Topological Sort']],
  ['graph-valid-tree', 261, 'ESSENTIALS', 'Graphs', ['Union Find']],
  ['max-area-of-island', 695, 'ESSENTIALS', 'Graphs', ['DFS', 'Matrix Traversal']],
  ['network-delay-time', 743, 'ESSENTIALS', 'Graphs', ['Dijkstra\'s Algorithm']],
  ['number-of-connected-components-in-an-undirected-graph', 323, 'ESSENTIALS', 'Graphs', ['Union Find']],
  ['number-of-islands', 200, 'ESSENTIALS', 'Graphs', ['DFS', 'BFS', 'Matrix Traversal']],
  ['pacific-atlantic-water-flow', 417, 'ESSENTIALS', 'Graphs', ['DFS', 'Matrix Traversal']],
  ['redundant-connection', 684, 'ESSENTIALS', 'Graphs', ['Union Find']],
  ['rotting-oranges', 994, 'ESSENTIALS', 'Graphs', ['BFS', 'Matrix Traversal']],
  ['surrounded-regions', 130, 'ESSENTIALS', 'Graphs', ['DFS', 'Matrix Traversal']],
  ['walls-and-gates', 286, 'ESSENTIALS', 'Graphs', ['BFS', 'Matrix Traversal']],
  // Essentials · 1-D Dynamic Programming
  ['climbing-stairs', 70, 'ESSENTIALS', '1-D Dynamic Programming', ['Tabulation']],
  ['min-cost-climbing-stairs', 746, 'ESSENTIALS', '1-D Dynamic Programming', ['Tabulation']],
  ['decode-ways', 91, 'ESSENTIALS', '1-D Dynamic Programming', ['Memoization', 'Tabulation']],
  ['house-robber', 198, 'ESSENTIALS', '1-D Dynamic Programming', ['Tabulation']],
  ['house-robber-ii', 213, 'ESSENTIALS', '1-D Dynamic Programming', ['Tabulation']],
  ['maximum-product-subarray', 152, 'ESSENTIALS', '1-D Dynamic Programming', ['Kadane\'s Algorithm']],
  ['partition-equal-subset-sum', 416, 'ESSENTIALS', '1-D Dynamic Programming', ['Knapsack']],
  ['coin-change', 322, 'ESSENTIALS', '1-D Dynamic Programming', ['Knapsack', 'Tabulation']],
  ['longest-increasing-subsequence', 300, 'ESSENTIALS', '1-D Dynamic Programming', ['Tabulation', 'Binary Search']],
  ['word-break', 139, 'ESSENTIALS', '1-D Dynamic Programming', ['Memoization', 'Trie']],
  // Essentials · 2-D Dynamic Programming
  ['coin-change-ii', 518, 'ESSENTIALS', '2-D Dynamic Programming', ['Knapsack']],
  ['edit-distance', 72, 'ESSENTIALS', '2-D Dynamic Programming', ['Tabulation']],
  ['longest-common-subsequence', 1250, 'ESSENTIALS', '2-D Dynamic Programming', ['Tabulation']],
  ['unique-paths', 62, 'ESSENTIALS', '2-D Dynamic Programming', ['Grid DP']],
  // Essentials · Greedy & Intervals
  ['gas-station', 134, 'ESSENTIALS', 'Greedy & Intervals', []],
  ['jump-game-ii', 45, 'ESSENTIALS', 'Greedy & Intervals', []],
  ['partition-labels', 763, 'ESSENTIALS', 'Greedy & Intervals', []],
  ['jump-game', 55, 'ESSENTIALS', 'Greedy & Intervals', []],
  // Essentials · Intervals
  ['non-overlapping-intervals', 435, 'ESSENTIALS', 'Intervals', ['Interval Scheduling']],
  ['merge-intervals', 56, 'ESSENTIALS', 'Intervals', ['Sorting']],
  ['insert-interval', 57, 'ESSENTIALS', 'Intervals', ['Sorting']],
  ['meeting-rooms', 252, 'ESSENTIALS', 'Intervals', ['Sorting']],
  ['meeting-rooms-ii', 253, 'ESSENTIALS', 'Intervals', ['Heap', 'Sweep Line']],
  // Essentials · Greedy & Intervals
  ['maximum-subarray', 53, 'ESSENTIALS', 'Greedy & Intervals', ['Kadane\'s Algorithm']],
  // Essentials · Bit Manipulation & Math
  ['single-number', 136, 'ESSENTIALS', 'Bit Manipulation & Math', ['XOR']],
  ['counting-bits', 338, 'ESSENTIALS', 'Bit Manipulation & Math', []],
  ['number-of-1-bits', 191, 'ESSENTIALS', 'Bit Manipulation & Math', []],
  ['reverse-bits', 190, 'ESSENTIALS', 'Bit Manipulation & Math', []],
  // Essentials · Design a class
  ['implement-queue-using-stacks', 232, 'ESSENTIALS', 'Design a class', ['Stack']],
  // Essentials · Expand Around Center
  ['longest-palindromic-substring', 5, 'ESSENTIALS', 'Expand Around Center', ['Two Pointers']],
  // Variations · Arrays & Hashing
  ['find-all-duplicates-in-an-array', 442, 'VARIATIONS', 'Arrays & Hashing', ['Cyclic Sort']],
  ['rotate-array', 189, 'VARIATIONS', 'Arrays & Hashing', ['In-place Reversal']],
  // Variations · Two Pointers
  ['backspace-string-compare', 874, 'VARIATIONS', 'Two Pointers', ['Stack']],
  ['squares-of-a-sorted-array', 1019, 'VARIATIONS', 'Two Pointers', []],
  ['3sum-closest', 16, 'VARIATIONS', 'Two Pointers', ['Sorting']],
  // Variations · Sliding Window & Prefix Sum
  ['fruit-into-baskets', 940, 'VARIATIONS', 'Sliding Window & Prefix Sum', ['Variable Sliding Window']],
  ['minimum-size-subarray-sum', 209, 'VARIATIONS', 'Sliding Window & Prefix Sum', ['Variable Sliding Window']],
  ['subarray-product-less-than-k', 713, 'VARIATIONS', 'Sliding Window & Prefix Sum', ['Variable Sliding Window']],
  // Variations · Trees
  ['maximum-binary-tree', 654, 'VARIATIONS', 'Trees', ['Monotonic Stack']],
  ['all-nodes-distance-k-in-binary-tree', 893, 'VARIATIONS', 'Trees', ['BFS']],
  ['binary-tree-zigzag-level-order-traversal', 103, 'VARIATIONS', 'Trees', ['BFS']],
  ['path-sum-iii', 437, 'VARIATIONS', 'Trees', ['DFS', 'Prefix Sum']],
  // Variations · Binary Search
  ['find-peak-element', 162, 'VARIATIONS', 'Binary Search', []],
  ['search-a-2d-matrix-ii', 240, 'VARIATIONS', 'Binary Search', ['Matrix Traversal']],
  ['search-in-rotated-sorted-array-ii', 81, 'VARIATIONS', 'Binary Search', []],
  ['find-k-closest-elements', 658, 'VARIATIONS', 'Binary Search', ['Two Pointers']],
  ['median-of-two-sorted-arrays', 4, 'VARIATIONS', 'Binary Search', ['Binary Search on Answer']],
  // Variations · Linked List
  ['palindrome-linked-list', 234, 'VARIATIONS', 'Linked List', ['Fast/Slow Pointers', 'In-place Reversal']],
  ['find-the-duplicate-number', 287, 'VARIATIONS', 'Linked List', ['Fast/Slow Pointers']],
  ['linked-list-cycle-ii', 142, 'VARIATIONS', 'Linked List', ['Fast/Slow Pointers']],
  ['swap-nodes-in-pairs', 24, 'VARIATIONS', 'Linked List', []],
  ['rotate-list', 61, 'VARIATIONS', 'Linked List', ['Two Pointers']],
  ['sort-list', 148, 'VARIATIONS', 'Linked List', ['Merge Sort', 'Fast/Slow Pointers']],
  // Variations · Tries
  ['word-search-ii', 212, 'VARIATIONS', 'Tries', ['Backtracking']],
  ['longest-word-in-dictionary', 720, 'VARIATIONS', 'Tries', []],
  // Variations · Heap / Priority Queue
  ['design-twitter', 355, 'VARIATIONS', 'Heap / Priority Queue', ['Design', 'K-way Merge']],
  ['reorganize-string', 778, 'VARIATIONS', 'Heap / Priority Queue', ['Greedy']],
  ['find-k-pairs-with-smallest-sums', 373, 'VARIATIONS', 'Heap / Priority Queue', ['K-way Merge']],
  // Variations · Backtracking
  ['n-queens', 51, 'VARIATIONS', 'Backtracking', ['Backtracking']],
  ['combinations', 77, 'VARIATIONS', 'Backtracking', []],
  ['combination-sum-iii', 216, 'VARIATIONS', 'Backtracking', []],
  // Variations · Graphs
  ['word-ladder', 127, 'VARIATIONS', 'Graphs', ['BFS']],
  ['alien-dictionary', 269, 'VARIATIONS', 'Graphs', ['Topological Sort']],
  ['minimum-height-trees', 310, 'VARIATIONS', 'Graphs', ['Topological Sort', 'BFS']],
  // Variations · 1-D Dynamic Programming
  ['best-time-to-buy-and-sell-stock-with-cooldown', 309, 'VARIATIONS', '1-D Dynamic Programming', ['State Machine']],
  ['combination-sum-iv', 377, 'VARIATIONS', '1-D Dynamic Programming', ['Knapsack']],
  ['target-sum', 494, 'VARIATIONS', '1-D Dynamic Programming', ['Knapsack', 'Memoization']],
  // Variations · 2-D Dynamic Programming
  ['interleaving-string', 97, 'VARIATIONS', '2-D Dynamic Programming', ['Tabulation']],
  // Variations · Greedy & Intervals
  ['hand-of-straights', 846, 'VARIATIONS', 'Greedy & Intervals', ['Sorting', 'Hash Map']],
  // Variations · Intervals
  ['interval-list-intersections', 1028, 'VARIATIONS', 'Intervals', ['Two Pointers']],
  ['minimum-number-of-arrows-to-burst-balloons', 452, 'VARIATIONS', 'Intervals', ['Interval Scheduling']],
  // Variations · Bit Manipulation & Math
  ['sum-of-two-integers', 371, 'VARIATIONS', 'Bit Manipulation & Math', ['Bit Manipulation']],
  // Variations · Design a class
  ['my-calendar-i', 729, 'VARIATIONS', 'Design a class', ['Intervals']],
  // Variations · Expand Around Center
  ['palindromic-substrings', 647, 'VARIATIONS', 'Expand Around Center', ['Two Pointers']],
  // Advanced · Arrays & Hashing
  ['first-missing-positive', 41, 'ADVANCED', 'Arrays & Hashing', ['Cyclic Sort']],
  ['convert-1d-array-into-2d-array', 2132, 'ADVANCED', 'Arrays & Hashing', ['Matrix Traversal']],
  // Advanced · Sliding Window & Prefix Sum
  ['substring-with-concatenation-of-all-words', 30, 'ADVANCED', 'Sliding Window & Prefix Sum', ['Fixed Sliding Window', 'Hash Map']],
  // Advanced · Heap / Priority Queue
  ['sliding-window-median', 480, 'ADVANCED', 'Heap / Priority Queue', ['Two Heaps', 'Fixed Sliding Window']],
  ['smallest-range-covering-elements-from-k-lists', 632, 'ADVANCED', 'Heap / Priority Queue', ['K-way Merge']],
  // Advanced · Stack & Monotonic Stack
  ['maximum-frequency-stack', 931, 'ADVANCED', 'Stack & Monotonic Stack', ['Design', 'Hash Map']],
  // Advanced · Sliding Window & Prefix Sum
  ['count-of-range-sum', 327, 'ADVANCED', 'Sliding Window & Prefix Sum', ['Prefix Sum', 'Merge Sort']],
  // Advanced · Binary Search
  ['kth-smallest-element-in-a-sorted-matrix', 378, 'ADVANCED', 'Binary Search', ['Binary Search on Answer', 'Heap']],
  ['find-smallest-letter-greater-than-target', 745, 'ADVANCED', 'Binary Search', []],
  ['peak-index-in-a-mountain-array', 882, 'ADVANCED', 'Binary Search', []],
  // Advanced · Linked List
  ['reverse-nodes-in-k-group', 25, 'ADVANCED', 'Linked List', ['In-place Reversal']],
  ['remove-duplicates-from-sorted-list', 83, 'ADVANCED', 'Linked List', []],
  ['remove-linked-list-elements', 203, 'ADVANCED', 'Linked List', []],
  ['odd-even-linked-list', 328, 'ADVANCED', 'Linked List', []],
  // Advanced · Trees
  ['binary-tree-vertical-order-traversal', 314, 'ADVANCED', 'Trees', ['BFS']],
  ['binary-tree-level-order-traversal-ii', 107, 'ADVANCED', 'Trees', ['BFS']],
  ['minimum-depth-of-binary-tree', 111, 'ADVANCED', 'Trees', ['BFS']],
  ['merge-two-binary-trees', 617, 'ADVANCED', 'Trees', ['DFS']],
  ['average-of-levels-in-binary-tree', 637, 'ADVANCED', 'Trees', ['BFS']],
  ['maximum-width-of-binary-tree', 662, 'ADVANCED', 'Trees', ['BFS']],
  ['path-sum-ii', 113, 'ADVANCED', 'Trees', ['DFS', 'Backtracking']],
  ['binary-tree-paths', 257, 'ADVANCED', 'Trees', ['DFS', 'Backtracking']],
  // Advanced · Tries
  ['concatenated-words', 472, 'ADVANCED', 'Tries', ['DFS', 'Memoization']],
  ['prefix-and-suffix-search', 746, 'ADVANCED', 'Tries', []],
  ['index-pairs-of-a-string', 1075, 'ADVANCED', 'Tries', []],
  ['design-search-autocomplete-system', 642, 'ADVANCED', 'Tries', ['Design', 'Heap']],
  // Advanced · Heap / Priority Queue
  ['rearrange-string-k-distance-apart', 358, 'ADVANCED', 'Heap / Priority Queue', ['Greedy']],
  ['sort-characters-by-frequency', 451, 'ADVANCED', 'Heap / Priority Queue', ['Bucket Sort']],
  // Advanced · Intervals
  ['employee-free-time', 761, 'ADVANCED', 'Intervals', ['Heap', 'Sweep Line']],
  ['minimum-interval-to-include-each-query', 1851, 'ADVANCED', 'Intervals', ['Heap', 'Sweep Line']],
  // Advanced · Backtracking
  ['sudoku-solver', 37, 'ADVANCED', 'Backtracking', []],
  ['factor-combinations', 254, 'ADVANCED', 'Backtracking', []],
  ['generalized-abbreviation', 320, 'ADVANCED', 'Backtracking', []],
  ['word-squares', 425, 'ADVANCED', 'Backtracking', ['Trie']],
  ['partition-to-k-equal-sum-subsets', 698, 'ADVANCED', 'Backtracking', ['Bitmask', 'Memoization']],
  ['letter-case-permutation', 800, 'ADVANCED', 'Backtracking', []],
  // Advanced · Graphs
  ['reconstruct-itinerary', 332, 'ADVANCED', 'Graphs', ['DFS', 'Eulerian Path']],
  ['swim-in-rising-water', 778, 'ADVANCED', 'Graphs', ['Dijkstra\'s Algorithm', 'Binary Search on Answer']],
  // Advanced · 1-D Dynamic Programming
  ['number-of-longest-increasing-subsequence', 673, 'ADVANCED', '1-D Dynamic Programming', ['Tabulation']],
  ['count-unique-characters-of-all-substrings-of-a-given-string', 855, 'ADVANCED', '1-D Dynamic Programming', []],
  // Advanced · 2-D Dynamic Programming
  ['longest-increasing-path-in-a-matrix', 329, 'ADVANCED', '2-D Dynamic Programming', ['DFS', 'Memoization', 'Grid DP']],
  ['burst-balloons', 312, 'ADVANCED', '2-D Dynamic Programming', ['Interval DP']],
];

/** The DSA curriculum's stable identity (`Roadmap.key`), and the title it was imported under. */
export { DSA_ROADMAP_KEY } from '../../lib/item-href';

/**
 * The one pattern taxonomy, in learning order. `topic` is the DsaTopic name (shared rows are
 * never renamed, so three keep their old names and show a `label`); `fundamentals` names the
 * pattern whose lessons this one links back to when it has none of its own; `lessons` is the
 * phase a lesson-only group belongs to.
 */
export type PatternMeta = {
  topic: string;
  label?: string;
  about: string;
  prerequisites?: readonly string[];
  fundamentals?: string;
  lessons?: Phase;
};
export const PATTERNS: readonly PatternMeta[] = [
  {
    topic: 'Foundations',
    about:
      'Complexity, recursion, sorting and the JavaScript toolkit every pattern leans on.',
    lessons: 'ESSENTIALS',
  },
  {
    topic: 'Arrays & Hashing',
    about: 'Counting, de-duplication, O(1) lookup and grouping by a key.',
    prerequisites: ['Foundations'],
  },
  {
    topic: 'Two Pointers',
    about: 'Sorted input, pairs and triplets, in-place rewriting.',
    prerequisites: ['Arrays & Hashing'],
  },
  {
    topic: 'Sliding Window & Prefix Sum',
    about:
      'A contiguous range that grows and shrinks, or sums answered from prefixes.',
    prerequisites: ['Arrays & Hashing', 'Two Pointers'],
  },
  {
    topic: 'Stack & Monotonic Stack',
    about: 'Last in, first out; the next greater or smaller element.',
    prerequisites: ['Arrays & Hashing'],
  },
  {
    topic: 'Binary Search',
    about:
      'A monotone predicate: classic, lower bound, and search on the answer.',
    prerequisites: ['Arrays & Hashing'],
  },
  {
    topic: 'Linked List',
    about: 'Pointer rewiring, a dummy head, fast and slow pointers.',
    prerequisites: ['Two Pointers'],
  },
  {
    topic: 'Trees',
    label: 'Trees & BST',
    about: 'Recursion that returns a value, level order by BFS, BST ordering.',
    prerequisites: ['Foundations', 'Stack & Monotonic Stack'],
  },
  {
    topic: 'Tries',
    about: 'Prefix lookups over many words.',
    prerequisites: ['Trees'],
  },
  {
    topic: 'Heap / Priority Queue',
    about:
      'The k largest or smallest, a running median, merging sorted streams.',
    prerequisites: ['Trees'],
  },
  {
    topic: 'Backtracking',
    about:
      'Build a choice, explore, undo: subsets, permutations, constraint search.',
    prerequisites: ['Foundations', 'Trees'],
  },
  {
    topic: 'Graphs',
    about:
      'Grids and adjacency lists: BFS, DFS, topological order, Union-Find, Dijkstra.',
    prerequisites: ['Trees', 'Heap / Priority Queue'],
  },
  {
    topic: '1-D Dynamic Programming',
    about:
      'Overlapping subproblems over one index: ways, minimum cost, knapsack.',
    prerequisites: ['Foundations', 'Backtracking'],
  },
  {
    topic: '2-D Dynamic Programming',
    about: 'Two indices: grids, two strings, intervals.',
    prerequisites: ['1-D Dynamic Programming'],
  },
  {
    topic: 'Greedy & Intervals',
    label: 'Greedy',
    about: 'A local choice that stays optimal, and why it does.',
    prerequisites: ['Arrays & Hashing'],
  },
  {
    topic: 'Intervals',
    about: 'Sort, then sweep: merging, overlaps, rooms.',
    prerequisites: ['Greedy & Intervals'],
    fundamentals: 'Greedy & Intervals',
  },
  {
    topic: 'Bit Manipulation & Math',
    about: 'XOR, masks, shifts and counting bits.',
    prerequisites: ['Foundations'],
  },
  {
    topic: 'Expand Around Center',
    about: 'Palindromes grown outward from each centre.',
    prerequisites: ['Two Pointers'],
    fundamentals: 'Two Pointers',
  },
  {
    topic: 'Design a class',
    label: 'Design a Class',
    about: 'State, invariants, a small API and tests.',
    prerequisites: ['Arrays & Hashing', 'Linked List'],
  },
  {
    topic: 'Practical Coding',
    about:
      'The practical tasks product companies ask: parsing, rate limits, money, logs.',
    lessons: 'ADVANCED',
  },
  {
    topic: 'Code Review & Bug Squash',
    about: 'Drills for reading code, finding the bug and reviewing a change.',
    lessons: 'ADVANCED',
  },
];

/** What a legacy DSA roadmap item is in Practice. */
export type Role =
  'CONCEPT' | 'EXPLANATION' | 'EXERCISE' | 'QUESTION' | 'REVISION' | 'RESOURCE';

const PATTERN_SLUGS: readonly [slug: string, topic: string][] = [
  ['pattern-arrays-hashing', 'Arrays & Hashing'],
  ['pattern-two-pointers', 'Two Pointers'],
  ['pattern-sliding-window-prefix-sum', 'Sliding Window & Prefix Sum'],
  ['pattern-stack-monotonic-stack', 'Stack & Monotonic Stack'],
  ['pattern-binary-search', 'Binary Search'],
  ['pattern-linked-list', 'Linked List'],
  ['pattern-trees', 'Trees'],
  ['pattern-tries', 'Tries'],
  ['pattern-heap-priority-queue', 'Heap / Priority Queue'],
  ['pattern-backtracking', 'Backtracking'],
  ['pattern-graphs', 'Graphs'],
  ['pattern-1-d-dynamic-programming', '1-D Dynamic Programming'],
  ['pattern-2-d-dynamic-programming', '2-D Dynamic Programming'],
  ['pattern-greedy-intervals', 'Greedy & Intervals'],
  ['pattern-bit-manipulation-math', 'Bit Manipulation & Math'],
  ['pattern-design-a-class', 'Design a class'],
];
const lesson = (role: Role, topic: string, slugs: readonly string[]) =>
  slugs.map((slug) => [slug, { role, topic }] as const);

/**
 * Every non-question item of the legacy DSA roadmap (47), by its import slug, in the order
 * Practice shows a pattern's lessons: its role and the pattern it now lives under. A question
 * item needs no entry: it is a reference to its canonical problem (`RoadmapItem.dsaProblemId`).
 * An item of the DSA roadmap that is in neither list is reported, never guessed.
 */
export const LESSONS: ReadonlyMap<string, { role: Role; topic: string }> =
  new Map([
    ...lesson('RESOURCE', 'Foundations', ['dsa-how-to-use']),
    ...lesson('CONCEPT', 'Foundations', [
      'fundamentals-time-and-space-complexity',
      'fundamentals-recursion-and-the-call-stack',
      'fundamentals-sorting-algorithms',
      'toolkit-map-and-set-for-typed-keys-and-insertion-order',
      'toolkit-strings-are-immutable',
      'toolkit-sort-always-takes-a-comparator',
      'toolkit-queue-and-deque-without-shift',
      'toolkit-minheap-class-from-memory-about-40-lines',
      'toolkit-numbers-and-bits',
      'toolkit-recursion-depth',
      'toolkit-sorted-container-stand-ins',
    ]),
    ...lesson('RESOURCE', 'Foundations', [
      'book-chapter-18',
      'book-chapter-19',
    ]),
    ...PATTERN_SLUGS.map(
      ([slug, topic]) =>
        [slug, { role: 'EXPLANATION' as Role, topic }] as const,
    ),
    ...lesson('CONCEPT', '1-D Dynamic Programming', [
      'fundamentals-dp-recursion-memoization-tabulation',
    ]),
    ...lesson('EXERCISE', 'Design a class', [
      'design-task-rate-limiter-class-sliding-window-and-token-bucket',
      'design-task-in-memory-file-system',
      'design-task-in-memory-key-value-store-with-transactions',
    ]),
    ...lesson('EXERCISE', 'Practical Coding', [
      'practical-rate-limiter-sliding-window-then-token-bucket',
      'practical-csv-parse-validate-cross-column-rules-dependency-cycle',
      'practical-transaction-log-per-user-balances-flag-suspicious-users',
      'practical-currency-conversion-as-graph-traversal',
      'practical-mask-card-numbers-in-logs-mini-iam',
      'practical-http-route-matching-with-param-segments',
      'practical-retry-with-bounded-backoff-idempotency-keys-pagination',
      'practical-order-products-by-price-with-popularity-tiebreak-discount-rules',
      'practical-grid-rover-drone-controls-class',
      'practical-access-log-parsing-into-status-class-metrics',
      'practical-money-arithmetic-in-integer-cents',
    ]),
    ...lesson('REVISION', 'Code Review & Bug Squash', [
      'drill-bug-squash-run-the-failing-test-first',
      'drill-bug-families-off-by-one',
      'drill-bug-families-stale-state',
      'drill-bug-families-bad-comparator',
      'drill-bug-families-unguarded-read-modify-write',
      'drill-code-review-drill-a-pr-with-35-planted-issues',
    ]),
  ]);

/**
 * Lessons the legacy roadmap did not have (the fundamentals checklist's four genuine gaps).
 * Added to the DSA curriculum once, by slug; concise on purpose: the learning happens with the
 * copied prompt, and Silsila tracks it.
 */
export const SUPPLEMENTS: readonly {
  slug: string;
  title: string;
  scope: string;
  checkpoint: string;
  estimateMinutes: number;
}[] = [
  {
    slug: 'fundamentals-time-and-space-complexity',
    title: 'Time and space complexity',
    scope:
      'Big-O for loops, nested loops, halving and recursion; amortised cost (array push, hash map); the space a call stack and an auxiliary structure take; reading constraints (n ≤ 10^5 means O(n log n) or better).',
    checkpoint:
      'Can state the time and space of any solution I write, and pick a target complexity from the constraints before coding.',
    estimateMinutes: 45,
  },
  {
    slug: 'fundamentals-recursion-and-the-call-stack',
    title: 'Recursion and the call stack',
    scope:
      'Base case and recursive case; what a stack frame holds; tracing a call tree by hand; returning a value versus mutating shared state; when recursion depth forces an iterative version.',
    checkpoint:
      'Can trace a recursive function on paper and convert a simple recursion (factorial, tree depth) to a loop with an explicit stack.',
    estimateMinutes: 45,
  },
  {
    slug: 'fundamentals-sorting-algorithms',
    title: 'Sorting algorithms',
    scope:
      'Merge sort and quicksort from memory (divide, merge or partition); stability; O(n log n) and why; counting and bucket sort for small ranges; quickselect for the k-th element.',
    checkpoint:
      'Can write merge sort and quicksort without help and say when a counting sort or a heap beats a full sort.',
    estimateMinutes: 60,
  },
  {
    slug: 'fundamentals-dp-recursion-memoization-tabulation',
    title: 'Dynamic programming: recursion, memoization, tabulation',
    scope:
      'Start from the brute-force recursion; name the state and the transition; add a memo (top-down); turn it into a table filled in order (bottom-up); shrink the table when only the last rows matter.',
    checkpoint:
      'Can take one problem (Climbing Stairs, House Robber) through all three forms and explain the state in one sentence.',
    estimateMinutes: 60,
  },
];

/** A LeetCode problem's identity from its URL, lower-cased; null for any other link. */
export function leetcodeSlug(url: string | null | undefined) {
  const m = /^https?:\/\/(?:www\.)?leetcode\.com\/problems\/([a-z0-9-]+)/i.exec(
    url ?? '',
  );
  return m ? m[1].toLowerCase() : null;
}

const BY_SLUG = new Map(PROBLEMS.map((p, i) => [p[0], { p, order: i }]));
/** The manifest's entry for a slug, with its curriculum order; undefined when not listed. */
export const manifestProblem = (slug: string | null) =>
  slug ? BY_SLUG.get(slug) : undefined;

const META = new Map(PATTERNS.map((p, i) => [p.topic, { ...p, order: i }]));
/** A pattern's taxonomy entry by DsaTopic name; undefined for an owner-made topic. */
export const patternMeta = (topic: string) => META.get(topic);
/** The name Practice shows for a topic ("Trees" reads "Trees & BST"). */
export const patternLabel = (topic: string) => META.get(topic)?.label ?? topic;

export const PHASE_LABEL: Record<Phase, string> = {
  ESSENTIALS: 'Essentials',
  VARIATIONS: 'Variations',
  ADVANCED: 'Advanced',
};
export const PHASE_PURPOSE: Record<Phase, string> = {
  ESSENTIALS:
    'Learn each pattern and solve its most important problems on your own.',
  VARIATIONS:
    'The same patterns under new constraints. Go back to a fundamental when one feels shaky.',
  ADVANCED:
    'Harder problems, mixed patterns and company-style tasks. Optional at first; nothing is locked.',
};

const LESSON_ORDER = new Map([...LESSONS.keys()].map((slug, i) => [slug, i]));
/** A lesson's place in its pattern: the manifest's order, then the roadmap's own. */
export const lessonOrder = (slug: string | null, ordering: number) =>
  (slug ? LESSON_ORDER.get(slug) : undefined) ?? 1000 + ordering;

/**
 * Whether a bundle's roadmap is the DSA curriculum: by its content (the manifest's lessons),
 * never by its title, so a renamed roadmap is still found and never copied a second time.
 */
export const isDsaCurriculum = (roadmap: {
  sections: readonly { items: readonly { slug: string }[] }[];
}) =>
  roadmap.sections.flatMap((s) => s.items).filter((i) => LESSONS.has(i.slug))
    .length >= 10;
