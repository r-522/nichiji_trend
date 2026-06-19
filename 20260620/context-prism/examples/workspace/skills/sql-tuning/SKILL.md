---
name: SQL Tuning
description: Diagnose and speed up slow Postgres queries using EXPLAIN ANALYZE and indexing.
keywords: [sql, postgres, query, slow, index, explain, performance, optimize]
resources:
  - CHECKLIST.md
---

# SQL Tuning

Use this skill when a Postgres query is slow or a report is timing out.

## Procedure
1. Capture the query and run `EXPLAIN (ANALYZE, BUFFERS)`.
2. Look for sequential scans on large tables and high `rows removed by filter`.
3. Propose an index (covering where possible); estimate write-path cost.
4. Re-run EXPLAIN to confirm the plan flipped to an index scan.
5. Never add an index in production without a migration review (see AGENTS.md).

The full triage order is in `CHECKLIST.md`.
