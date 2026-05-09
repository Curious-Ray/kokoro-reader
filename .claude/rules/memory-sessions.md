# Memory — Sessions

> **What goes here:** rolling, dated summary of what happened in each work session. One short paragraph per session — what was touched, what was decided, where it stopped.
>
> **Why this exists:** future sessions need a cold-start brief. "Where were we?" should be answerable in 30 seconds.
>
> **Format:** newest entries at the top. Date as `YYYY-MM-DD`. Keep each entry under 5 lines. If the file grows past ~100 lines, archive the oldest half to `memory-sessions-archive.md`.
>
> **Auto-update rule:** Append a new entry at the END of any substantive session (not mid-session, not for trivial Q&A). Don't summarize routine reads — only work that changed something or learned something non-obvious.

---

## 2026-05-09

Bootstrapped Kokoro Reader from scratch and shipped Phase 1 (engine + plumbing). Stack: WXT + Vue 3 + kokoro-js + offscreen document hosting Kokoro-82M via @huggingface/transformers (WebGPU/WASM auto-detect). Codex did an independent code review and caught 11 issues; all fixed in the same session — most notably ONNX WASM bundling (real runtime blocker) and a createDocument race. Build is green, typecheck clean, package 23.93 MB (21.6 MB ORT WASM + 2.2 MB JS). Untested empirically — needs `npm run dev` and a real Speak click to confirm WebGPU detection and generation latency. Renamed from "local-cast" to "Kokoro Reader" mid-session. Phase 2 next: content scripts for articles + PDFs, streaming via TextSplitterStream, paragraph-synced highlighting.
