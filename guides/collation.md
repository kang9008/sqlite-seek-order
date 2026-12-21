# Keep the same text comparison on every page

Symptom: A name disappears at the end of a page, or a previous ID appears again. Look for a collation mismatch between the sort and the next-page filter.

Scope: SQLite's built-in NOCASE over non-null ASCII text, with a unique non-null integer id. Use ORDER BY name COLLATE NOCASE ASC, id ASC. Bind :key as the original text and :id as an integer.

Counterexample: ID 1 is named 'a' and ID 2 is named 'B'. The requested sort places 'a' before 'B'. After 'a', the filter (name COLLATE BINARY, id) > (:key, :id) drops 'B' because uppercase B precedes lowercase a in binary order.

Repair: Use (name COLLATE NOCASE, id) > (:key, :id). When names compare equal, the unique ID decides their order. Verify 'A' and 'a' ties in both insertion orders. SQLite's built-in NOCASE only folds the ASCII alphabet. A Unicode-aware order requires its own matching comparison throughout.

Check: Run check.py, collation case. Compare the complete ID sequence and detect repeated boundaries. A case-insensitive index can improve speed, but it cannot repair a conflicting filter.

Reference: https://www.sqlite.org/datatype3.html#collation
