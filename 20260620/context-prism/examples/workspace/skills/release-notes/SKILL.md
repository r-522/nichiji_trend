---
name: Release Notes
description: Generate changelog and release notes from merged pull requests and git history.
keywords: [release, changelog, notes, version, tag, deploy, ship]
---

# Release Notes

Use this skill when cutting a release or assembling a changelog.

## Procedure
1. Collect merged PRs since the last tag (`git log <lastTag>..HEAD`).
2. Group by Conventional Commit type: feat, fix, perf, docs, chore.
3. Surface breaking changes at the top under a clear heading.
4. Write user-facing notes — describe behaviour, not internal refactors.
5. Tag the release and attach the notes; CI publishes via GitHub Actions.

This skill has no Level-2 resources: its body is fully self-contained.
