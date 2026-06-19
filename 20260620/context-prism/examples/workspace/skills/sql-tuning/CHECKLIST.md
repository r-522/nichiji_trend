# SQL Tuning — Triage Checklist

1. Is the query hitting an index at all? (`EXPLAIN` plan node type)
2. Are statistics fresh? (`ANALYZE <table>`)
3. Is there an implicit type cast defeating an index? (e.g. `bigint = text`)
4. Could a partial or covering index remove a heap fetch?
5. Is `work_mem` forcing an external sort/hash to disk?
6. Are we N+1 querying from the app layer instead of joining?
7. Would a materialised view fit this read pattern?
