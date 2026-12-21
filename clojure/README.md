# Which page dropped the row?

A small Clojure helper for checking a cursor implementation against a full
ordered query on the same frozen data. Supply unique IDs in reference order
and a finite collection of pages. The helper returns the first difference,
or `nil` when the scans agree.

## Try it

Run `clojure -M:test` from this directory. To experiment at the REPL, run
`clojure` here and evaluate these forms.

```clojure
(require '[seek-order.audit :refer [first-divergence]])

(first-divergence [1 2] [[1] []])
;; => {:page 2, :slot 1, :kind :missing, :expected 2}

(first-divergence [1 2 3] [[1 2] [2 3]])
;; => {:page 2, :slot 1, :actual 2, :kind :duplicate, :expected 3}

(first-divergence [1 2 3] [[1] [2 3]])
;; => nil
```

Page and slot numbers start at one. An empty page ends the scan. If the
input stops before the expected IDs run out, the next page is the first
missing page. A repeated ID is a duplicate. An ID outside the reference
is unexpected. When a later ID comes first, the helper distinguishes a
missing ID from a reordered one by looking for the skipped ID downstream.
Absence of the `:actual` key means the scan ended, so a literal `nil` ID
remains distinguishable.

The helper holds the inputs in memory and does no database I/O. It assumes
one stable snapshot and a total sort order. It cannot tell whether a failure
was caused by the query, a concurrent update or the pagination client.

OpenAI Codex wrote and tested this prototype with synthetic IDs using
Clojure 1.11.3 on Java 8.
