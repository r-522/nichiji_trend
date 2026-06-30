---
name: csv-data-profile
description: Profile a CSV dataset — column types, null counts, distinct values, and basic numeric statistics — to summarize unfamiliar data.
version: 0.9.0
license: MIT
keywords:
  - csv
  - data
  - profile
  - statistics
  - exploratory
  - analysis
scripts:
  profile: scripts/profile.js
---

# Profiling a CSV dataset

Use this skill when the user hands you an unfamiliar CSV and wants a quick
understanding of what is inside before any deeper analysis.

## Steps

1. Take the path to a `.csv` file (comma-delimited, first row is the header).
2. Run `scripts/profile.js <path>` to compute, per column:
   - inferred type (`integer`, `float`, `boolean`, `date`, or `string`)
   - number of null / empty cells
   - number of distinct values
   - for numeric columns: min, max, and mean
3. Present the profile as a compact table and call out anything notable:
   high-null columns, constant columns, or likely identifier columns.

## Bundled helper

`scripts/profile.js` is a zero-dependency profiler. Prefer running it over
hand-rolling CSV parsing, which is error-prone around quoting and commas.
