# Memory — Preferences

> **What goes here:** how the user wants Claude to work. Tone, verbosity, when to ask vs. proceed, formatting choices, tools they prefer or avoid.
>
> **Format:** lead with the rule, then **Why:** (the reason — often a past incident or strong taste) and **How to apply:** (when this kicks in). The *why* lets Claude judge edge cases instead of blindly following.
>
> **Auto-update rule:** When the user corrects you ("don't do X", "stop doing Y") OR confirms a non-obvious choice worked ("yes, that was the right call") — write it down immediately.

## Communication

### Push back honestly when speculation outruns evidence

**Why:** During the CastReader investigation (2026-05-09), Claude framed "free + GPU TTS + no signup" as if it strongly implied data monetization without checking the actual privacy policy. The user told Claude to "research what you're actually trying to verify." The privacy policy turned out to refute the speculation. Claude apologized and updated.

**How to apply:** When asked to evaluate something, prefer "let me check" over "here's a plausible-sounding inference." If a hypothesis fits a hole in the evidence, that's a signal to look harder, not to commit. State what's verified vs. what's not. Don't lead with a strong stance backed only by pattern-matching.

## Workflow

### Don't self-review code Claude just wrote — route to Codex

**Why:** Per the `three-brain` skill's hard rule, same architecture = same blind spots. The user invoked Codex for the Phase 1 review and Codex caught a runtime blocker (ONNX WASM not bundled / `env.wasmPaths` not set) that Claude would not have caught.

**How to apply:** When the user says "check / review / look over / audit" Claude's own work, route to Codex via Bash, not inline self-review. After Codex returns, integrate its findings — don't rationalize away its concerns.

## Tooling

_(no entries yet)_
