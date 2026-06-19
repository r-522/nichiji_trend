# Acme Data Platform — Agents Guide

This is the always-on, project-wide context. It is paid for on **every** agent
turn, so it stays deliberately short. Domain-specific detail lives in skills,
which are disclosed only when relevant.

## Conventions
- Primary stack: Python services + Postgres, deployed via GitHub Actions.
- All timestamps are stored in UTC; display in JST.
- Never run destructive SQL without an explicit migration review.

## How to ask for help
Describe the task in one sentence. The context engine will surface the
matching skill(s) and disclose their detailed instructions on demand.
