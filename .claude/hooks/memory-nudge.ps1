# Stop-hook nudge: pattern-matches the session transcript and reminds Claude
# to capture non-obvious learnings in .claude/rules/memory-*.md before the
# session ends. Belt-and-suspenders alongside the CLAUDE.md auto-update
# instruction — that handles ~90% of writes; this catches the rest.
#
# Per-project, NOT global. A typo here breaks only this project's session
# shutdown, not every Claude Code session on the machine.

$ctx = [Console]::In.ReadToEnd()
$strong = 'fixed|workaround|gotcha|turns out|realized|discovered|should have'
$weak   = 'unexpected|surprising|didn''t expect|counter-intuitive'

if ($ctx -match $strong) {
    '{"decision":"approve","systemMessage":"Session involved fixes/discoveries. Update .claude/rules/memory-*.md before stopping."}'
} elseif ($ctx -match $weak) {
    '{"decision":"approve","systemMessage":"If you learned something non-obvious, append to .claude/rules/memory-sessions.md or memory-decisions.md."}'
} else {
    '{"decision":"approve"}'
}
