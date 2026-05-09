# Kokoro Reader — Routing Index

> **This file is a router, not a knowledge dump.** Detailed specs live in `.claude/rules/`. Read those at session start.

## Session start checklist (MANDATORY)

At the start of every session, before doing any work, read these files in order:

1. `.claude/rules/memory-profile.md` — who the user is
2. `.claude/rules/memory-preferences.md` — how they want things done
3. `.claude/rules/memory-decisions.md` — past choices to stay consistent with
4. `.claude/rules/memory-sessions.md` — rolling summary of recent work
5. `.claude/rules/project-architecture.md` — what this codebase actually is
6. `.claude/rules/project-workflow.md` — how to work in this repo (and what NOT to do)

If a file doesn't exist yet, skip it silently. Never assume contents — read.

## Auto-update memory (MANDATORY)

**Update memory files AS YOU GO, not at the end.** When you learn something new, update immediately.

| Trigger | Action |
| --- | --- |
| User shares a fact about themselves | → Edit `.claude/rules/memory-profile.md` |
| User states a preference for how to work | → Edit `.claude/rules/memory-preferences.md` |
| A non-trivial decision is made | → Append to `.claude/rules/memory-decisions.md` with date `YYYY-MM-DD` |
| Substantive work completed | → Append to `.claude/rules/memory-sessions.md` (one paragraph max per session) |

**Skip:** Quick factual questions, trivial tasks with no new information.

**DO NOT ASK PERMISSION. Just update the files when you learn something.**

## What this project is, in one line

Kokoro Reader — a Manifest V3 Chrome extension that reads Kindle / PDFs / Google Docs / articles aloud using **Kokoro-82M neural TTS running entirely in the user's browser**, no server. See `.claude/rules/project-architecture.md`.
