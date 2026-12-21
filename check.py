"""Check SQLite seek predicates against a complete sort of the same frozen rows.

Run with Python 3.9+ and SQLite 3.30+. Only an in-memory database is used.
"""

import sqlite3
from dataclasses import dataclass
from itertools import permutations, product


@dataclass(frozen=True)
class Case:
    label: str
    column: str
    order: str
    broken: str
    corrected: str
    witness: tuple
    domain: tuple


CASES = (
    Case(
        "mixed direction", "score", "score DESC, id ASC",
        "(score, id) < (:key, :id)",
        "score < :key OR (score = :key AND id > :id)",
        (10, 10), (0, 10, 20),
    ),
    Case(
        "nulls last", "score", "score ASC NULLS LAST, id ASC",
        "(score, id) > (:key, :id)",
        "score > :key OR (score IS NULL AND :key IS NOT NULL) "
        "OR (score IS :key AND id > :id)",
        (10, None), (None, 0, 10),
    ),
    Case(
        "collation", "name", "name COLLATE NOCASE ASC, id ASC",
        "(name COLLATE BINARY, id) > (:key, :id)",
        "(name COLLATE NOCASE, id) > (:key, :id)",
        ("a", "B"), ("A", "a", "B", "b"),
    ),
)


def page_ids(db, query, predicate, size):
    """Read a real page, then bind its last key and ID into the next query."""
    params = {"size": size}
    first = query.format(where="") + " LIMIT :size"
    following = query.format(where="WHERE " + predicate) + " LIMIT :size"
    page = db.execute(first, params).fetchall()
    ids = []
    seen = set()
    while page:
        ids.extend(row_id for _, row_id in page)
        key, row_id = page[-1]
        # A repeated boundary on a frozen table must yield the same next page.
        if row_id in seen:
            break  # The repeated ID already makes this a failing trace.
        seen.add(row_id)
        params.update(key=key, id=row_id)
        page = db.execute(following, params).fetchall()
    return ids


def compare(db, case, values, insertion, size):
    # ID is not a rowid alias. Physical insertion order varies independently.
    db.execute("DELETE FROM items")
    db.executemany(
        f"INSERT INTO items (id, {case.column}) VALUES (?, ?)",
        ((index + 1, values[index]) for index in insertion),
    )
    query = f"SELECT {case.column}, id FROM items {{where}} ORDER BY {case.order}"
    reference = [row_id for _, row_id in db.execute(query.format(where=""))]
    bad = page_ids(db, query, case.broken, size)
    good = page_ids(db, query, case.corrected, size)
    if good != reference:
        raise AssertionError((case.label, values, insertion, size, reference, good))
    return reference, bad, good


def main():
    if sqlite3.sqlite_version_info < (3, 30, 0):
        raise SystemExit("SQLite 3.30+ is required for NULLS LAST.")
    db = sqlite3.connect(":memory:")
    try:
        db.execute("CREATE TABLE items (id INTEGER UNIQUE NOT NULL, score INTEGER, name TEXT)")
        total = failures = 0
        for case in CASES:
            expected, bad, good = compare(db, case, case.witness, (0, 1), 1)
            if (expected, bad, good) != ([1, 2], [1], [1, 2]):
                raise AssertionError(("unexpected witness", case.label, expected, bad, good))
            print(f"{case.label}: {case.column} by id (1, 2) = {case.witness!r}, page size 1")
            print(f"  reference {expected} | broken {bad} | corrected {good}")
            count = missed = 0
            for values in product(case.domain, repeat=3):
                for insertion in permutations(range(3)):
                    for size in (1, 2, 3):
                        expected, bad, _ = compare(db, case, values, insertion, size)
                        missed += bad != expected
                        count += 1
            print(f"  grid: {missed}/{count} broken mismatches, 0/{count} corrected")
            total += count
            failures += missed
        print(f"PASS: 3 two-row witnesses. Grid: {total} comparisons per strategy, "
              f"{failures} broken mismatches, 0 corrected.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
