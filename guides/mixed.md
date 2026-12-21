# A descending score with an ascending tiebreaker

Symptom: After one row with score 10 the next row at score 10 disappears. This can happen on a frozen table. Inspect the direction of each sort term.

Scope: SQLite, non-null integer score, unique non-null integer id. Use ORDER BY score DESC, id ASC for every page. Bind :key and :id as integers taken from the last returned row. Apply the original filters to every request.

Counterexample: IDs 1 and 2 both have score 10. With page size one, (score, id) < (:key, :id) looks for a smaller ID on ties. The next ID is larger. The scan stops early.

Repair: Use (score < :key OR (score = :key AND id > :id)). Lower scores follow the cursor. Within the same score, larger IDs follow it. Enclose the full expression in parentheses when combining with filters.

Check: Compare the concatenated IDs with a single fully sorted read. Run check.py, mixed direction case. A descending index alone cannot change a predicate's meaning. A passing static test says nothing about concurrent updates.

Reference: https://www.sqlite.org/rowvalue.html
