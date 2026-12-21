# Moving into the missing-score bucket

Symptom: Results stop at the last known score or after the first missing value. NULLS LAST changes sort order. A SQL comparison with a null operand can still yield unknown.

Scope: SQLite 3.30+, nullable integer score, unique non-null integer id. Use ORDER BY score ASC NULLS LAST, id ASC. The cursor must preserve a null score, separately from whether a cursor exists.

Counterexample: ID 1 has score 10. ID 2 has score NULL. With page size one, (score, id) > (10, 1) does not select ID 2. A second witness has both scores NULL. The second row must still follow the first.

Repair: Use (score > :key OR (score IS NULL AND :key IS NOT NULL) OR (score IS :key AND id > :id)). Bind the actual :key value including NULL. The first branch advances among known scores, the second crosses into unknown scores, and the third uses SQLite's null-safe IS to advance within a tie.

Check: Run check.py, nulls last case. Test non-null to null and null to null transitions separately. Keep the original filters outside the parenthesized predicate. Do not replace NULL with a value that can occur in the table.

References: https://www.sqlite.org/lang_select.html#orderby and https://www.sqlite.org/lang_expr.html
