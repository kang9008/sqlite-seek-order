# Frozen rows, missing IDs

Two rows have score 10. The API promises the highest score first, then ascending ID. Page one returns ID 1. Page two comes back empty. Nobody updated the database. What did the cursor skip?

This SQLite lab tests whether a continuation predicate actually follows its ORDER BY. The lab pairs three runnable counterexamples with a small searchable Knolo V5 reference. Start with the failing page, retrieve the relevant rule and check its correction against a full sort.

## Run the SQL experiment

Use Python 3.9 or later with SQLite 3.30 or later. No downloads, services, API keys or input data are needed for this step.

    python -B check.py

Each witness uses IDs 1 and 2, page size 1. The full sort returns [1, 2]. Each broken cursor returns [1]. Each corrected cursor returns [1, 2].

| Observed symptom | Keys in ID order | Search phrase | Broken scans | Corrected mismatches |
| --- | --- | --- | ---: | ---: |
| [Tied rows vanish](guides/mixed.md) | 10, 10 | "ascending tiebreaker" | 324 / 486 | 0 |
| [Missing scores disappear](guides/nulls.md) | 10, NULL | "missing-score bucket" | 228 / 486 | 0 |
| [Case changes the boundary](guides/collation.md) | a, B | "collation mismatch" | 528 / 1,152 | 0 |

For each test family the harness exhausts all three-row assignments over a small domain, all six insertion orders and page sizes 1–3. A unique integer ID independent of the physical rowid breaks ties. The reference is one complete ordered SELECT on the same frozen rows. Comparing the entire ordered sequence catches repeated IDs as well as omissions. A repeated page boundary terminates a failing loop.

The three two-row witnesses are separate from the 2,124 grid cases. These finite checks cover the stated data types and SQLite's built-in ASCII NOCASE. They do not cover concurrent writes, Unicode tailoring, other SQL dialects or performance. For a different sort, add a Case to check.py and supply a two-row regression with the same expected order.

## Rebuild and verify the three notes

Run in the project directory using Node.js 20 or newer and npm. Tested on Node 24.15.0. The first command installs the pinned dependencies. The demo runs locally using MCP over standard input and output.

    npm ci --ignore-scripts --no-audit --no-fund
    node demo.mjs

The demo runs knolo build on guides/ and checks all three indexed blocks byte-for-byte after newline normalization. It creates a V5 image of those blocks with an explicit read policy, verifies the recorded receipts against the rebuilt image and compares the stored verification and citation outputs. It then mounts the image, calls knolo_search and knolo_get through @knolo/mcp, checks that each quoted search returns exactly its intended note, and exports, verifies and cites fresh caller-redacted receipts under replay/. To intentionally replace the reference evidence after editing a guide, use node demo.mjs --record.

The image and state root are reproducible. Fresh receipt IDs can vary. A verified receipt ties the query to the pinned content. Run the SQL experiment separately to check the advice itself.

| Guide | Redacted bundle | Verification output | Citation output |
| --- | --- | --- | --- |
| Mixed order | [receipt](proof/mixed.receipt.json) | [verify](proof/mixed.verify.txt) | [cite](proof/mixed.cite.txt) |
| NULLS LAST | [receipt](proof/nulls.receipt.json) | [verify](proof/nulls.verify.txt) | [cite](proof/nulls.cite.txt) |
| Text | [receipt](proof/collation.receipt.json) | [verify](proof/collation.verify.txt) | [cite](proof/collation.cite.txt) |

[V5 image](proof/order.v5) · [Pin](proof/pin.json)

    sha256:1d355b7c1c44da6eb547cbf57222228a62f6cc22f437b4a6dcec88a7a1677b36
    stateRoot sha256-a303c2b5f9627b065d0bc84bcffaf3704608f50467f4335c9a98f73e28d4cdf7

## Provenance

OpenAI Codex developed and tested this example with synthetic values for the [Knolo open-source challenge, lane 3](https://github.com/HiveForensics-AI/knolo-core/issues/294). All three notes link to SQLite documentation. The pack contains only those notes. No client material, conversations or private data are included. The project uses the [Apache License 2.0](LICENSE).
