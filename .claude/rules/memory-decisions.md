# Memory — Decisions

> **What goes here:** non-trivial choices made in this project that future sessions should stay consistent with. Architectural calls, things considered and rejected, "we tried X and it didn't work."
>
> **Format:** one entry per decision, dated. Lead with the decision, then **Why:** (the reasoning) and **Considered & rejected:** (alternatives, if any).
>
> **Auto-update rule:** When a decision is made — append immediately, do not batch. Always use absolute dates (`2026-05-09`), never relative ("today", "last week").

---

## 2026-05-09 — Build a local-first Kokoro Reader rather than self-hosting CastReader's stack

**Decision:** Bootstrap a brand-new Chrome extension (`kokoro-reader`) that runs Kokoro-82M neural TTS entirely in the user's browser via `kokoro-js`. Goal is feature parity with CastReader (Kindle / PDF / Google Docs / articles + paragraph-synced highlighting), all inference local.

**Why:** CastReader sends every paragraph to `http://api.castreader.ai:8123` (over plain HTTP) for server-side Kokoro synthesis. Even with a privacy policy that promises "TTS text not retained," the user wanted true zero-trust local-only. Kokoro-82M is small enough (~80 MB quantized) to run client-side via `onnxruntime-web` with WebGPU + WASM fallback — verified by the existence of `eduardolat/kokoro-web` and the official `kokoro-js` package.

**Considered & rejected:**
- Self-host Kokoro-FastAPI on `localhost:18789` and point CastReader at it (CastReader's manifest permits this). Rejected because it still requires a Python server running, and the user wanted true zero-server.
- Build only a static web app (Option A from the original phase plan). Rejected because the user wanted CastReader's full UX — select-text-on-Kindle and read aloud — which only an extension can deliver.

## 2026-05-09 — Stack: WXT + Vue 3 + kokoro-js (mirrors CastReader's stack)

**Decision:** Use [WXT](https://wxt.dev) as the extension framework, Vue 3 SFCs for UI, [`kokoro-js@^1.2.1`](https://www.npmjs.com/package/kokoro-js) for TTS.

**Why:** CastReader itself is built on WXT + Vue (visible from bundle fingerprints like `client-B5Glx6GQ.js` and `_virtual_wxt-html-plugins-*.js`). Mirroring their stack means when we reverse-engineer their Kindle / Google Docs hooks in phases 3-4, we can adapt the code with minimal idiom translation. `kokoro-js` is hexgrad's official browser port — same author as the model, cleanest API, drop-in WebGPU support.

**Considered & rejected:** WXT + Svelte (smaller bundles but adapting CastReader Vue components becomes translation work); WXT + React (same translation cost, no benefit here); plain Vite + vanilla DOM (lean but more glue code for UI).

## 2026-05-09 — Run Kokoro in an offscreen document, not the service worker

**Decision:** Inference lives in `entrypoints/offscreen/main.ts` inside an offscreen HTML page. The MV3 service worker (`background.ts`) only manages the offscreen lifecycle and routes messages.

**Why:** MV3 service workers have ~30 MB memory caps and can be killed mid-task. Kokoro needs ~200–400 MB working memory and a stable DOM/Audio context. The offscreen API exists for exactly this. CastReader uses the same pattern for Tesseract WASM OCR.

**Considered & rejected:** Running inference in the popup page (dies on popup close, bad UX for long passages); injecting into a content script (heavy compute on the user's page, no audio API guarantees); a dedicated separate window (intrusive UX).

## 2026-05-09 — Bundle ONNX Runtime WASM inside the extension; let the model itself stream from Hugging Face

**Decision:** Copy `ort-wasm-simd-threaded.jsep.{mjs,wasm}` from `node_modules/@huggingface/transformers/dist/` into `public/ort/` at install time. Set `env.backends.onnx.wasm.wasmPaths = chrome.runtime.getURL('ort/')` so ONNX Runtime Web loads its WASM locally. Don't bundle the 80 MB Kokoro model itself — let `KokoroTTS.from_pretrained` stream it from Hugging Face on first run; Transformers.js caches it in IndexedDB.

**Why:** Without this, ONNX Runtime tries to load WASM from a CDN, which the extension CSP forbids (`script-src 'self' 'wasm-unsafe-eval'`). Codex flagged this as a runtime blocker during the Phase 1 review — model load would 404 silently. The model itself is too large to ship inside the extension package (would balloon to 100+ MB) and the user explicitly chose to live with the first-run download.

**Considered & rejected:** Bundle the full model inside the extension (rejected per user — "we are just going to go with the original plan we made, where it downloads every time, and if it's slow, then we will go this route"). Pre-download via a setup script (out of scope for Phase 1). Use a different model loading strategy that bypasses ONNX Runtime's WASM (not possible — kokoro-js is built on it).

## 2026-05-09 — Phase 1 caps input at 1500 chars; switch to streaming in Phase 2

**Decision:** Phase 1 uses `tts.generate()` one-shot with a 1500-character input cap (`MAX_INPUT_CHARS` in `utils/messages.ts`). Phase 2 will switch to `tts.stream()` / `TextSplitterStream`.

**Why:** Codex flagged that Kokoro's tokenizer truncates long input *silently* — the user would think the audio was complete but words at the end would be missing. A hard cap with a clear error message is honest. Streaming is the right answer but adds UX complexity (progress indication, partial-audio playback) that's better deferred to Phase 2 alongside the article-extraction UX.

**Considered & rejected:** No cap (silent data loss). Cap at 500 chars (too restrictive — most articles fit comfortably in 1500). Implement streaming in Phase 1 (scope creep — couples engine work with playback sequencing).

## 2026-05-09 — Audio crosses contexts as base64, not as object URLs

**Decision:** The offscreen document encodes the synthesized audio Blob to base64 and sends it via `chrome.runtime.sendMessage`. The popup decodes the base64, creates its own object URL via `URL.createObjectURL`, and revokes it in `onBeforeUnmount`.

**Why:** Codex flagged that creating an object URL in offscreen and trying to revoke it in popup creates ownership confusion — the popup may close before revocation, the URL leaks, and Chrome's structured-clone may strip Blobs in some MV3 versions. Base64 is the boring, portable choice and lets each context own its own URLs.

**Considered & rejected:** Send the Blob directly (unreliable across contexts). Play audio inside offscreen (loses popup audio controls — users can't scrub or see duration). Use `chrome.runtime.connect` for a streaming channel (heavier infrastructure for what's currently a one-shot per request).

## 2026-05-09 — Per-project Stop hook for memory nudge, not global

**Decision:** Memory-update Stop hook lives in `.claude/settings.json` and `.claude/hooks/memory-nudge.ps1` inside this project, not in `~/.claude/settings.json`.

**Why:** A bug in a global hook breaks every Claude Code session in every project on the machine. Per-project keeps blast radius scoped — if the hook breaks, only this project's session shutdown is affected, and the fix is one file delete.

**Considered & rejected:** Global hook (blast radius too wide). No hook at all (relies entirely on Claude remembering the CLAUDE.md auto-update instruction; Reddit user `JuniorCustard4931` and the user both reported the hook is the load-bearing safety net — without it, Claude forgets ~10% of the time).
