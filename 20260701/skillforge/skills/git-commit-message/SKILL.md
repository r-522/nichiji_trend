---
name: git-commit-message
description: Write a clear, Conventional Commits style git commit message from a staged diff, choosing the right type and scope.
version: 1.0.0
license: MIT
keywords:
  - git
  - commit
  - conventional-commits
  - changelog
  - message
allowed-tools:
  - bash
---

# Writing a good commit message

Use this skill when the user wants help phrasing a git commit for staged
changes.

## Procedure

1. Inspect the staged diff (`git diff --cached`). Do not invent changes that are
   not in the diff.
2. Pick exactly one Conventional Commits **type**:
   `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`,
   or `chore`.
3. Derive a short, lowercase **scope** from the dominant directory or module
   touched (optional but encouraged).
4. Write a **subject** line: `type(scope): summary`
   - imperative mood ("add", not "added")
   - no trailing period
   - ≤ 72 characters
5. If the change is non-trivial, add a body explaining the *why*, wrapped at 72
   columns, separated from the subject by a blank line.
6. If there is a breaking change, add a `BREAKING CHANGE:` footer.

## Output

Return only the commit message text, ready to pass to `git commit -F -`.
