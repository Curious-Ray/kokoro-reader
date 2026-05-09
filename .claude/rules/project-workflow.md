# Project — Workflow

## Default posture

Active source-code development. Default to writing code, but verify with `npm run compile` and `npm run build` before claiming a phase is done.

## Hard rules

- **Never edit `_locales/` or `_metadata/` from the sibling CastReader directory** (`D:\Code Project\Extensions\CastReader — Free Read Aloud for Kindle, PDF & Articles  Natural AI Voice\`). That's a different project. We *read* CastReader's bundled code as reference (especially the Kindle/Google-Docs hook patterns in Phases 3-4) but never write to it.
- **Never bundle the Kokoro model** (`onnx-community/Kokoro-82M-v1.0-ONNX`, ~80 MB) into the extension package. Decision is logged: download once, cache in IndexedDB. Re-opening this question is fine; quietly bundling it in a "small" PR is not.
- **Never commit `.output/`, `.wxt/`, `node_modules/`, or `package-lock.json` changes from a clean rebuild as the only diff.** They're regenerated artifacts; commits should be source-only. (`.gitignore` already covers the first three; the fourth is a habit.)
- **Don't self-review code Claude wrote.** Per `memory-preferences.md`, route to Codex via `git diff | codex exec --skip-git-repo-check "Review this..."`. Same architecture = same blind spots.
- **Don't add dependencies casually.** Each new npm package is bundle-size and supply-chain surface area. Justify before adding.

## Build & dev commands

| Command | Purpose |
| --- | --- |
| `npm install` | Install deps; postinstall runs `wxt prepare` (generates `.wxt/types/`) |
| `npm run dev` | Launches a fresh Chrome with the extension loaded; watches for changes |
| `npm run build` | Production build to `.output/chrome-mv3/` |
| `npm run compile` | TypeScript + Vue typecheck via `vue-tsc --noEmit` |
| `npm run zip` | Production zip for distribution |

**To load the built extension manually:** `chrome://extensions` → Developer mode on → Load unpacked → point at `.output/chrome-mv3/`.

## How to explore

- **CastReader's bundled code** (sibling directory) is the reference for Kindle / Google Docs hooks. Use the `extension-reverse-engineer` or `extension-to-source` skill before attempting Phases 3-4. Don't grep-and-copy ad-hoc.
- **`utils/messages.ts`** is the single source of truth for runtime message shapes. When a new message type is needed, add it there *first*, then update senders and receivers. Drift between contexts is the #1 source of "why is nothing happening" bugs.
- **`kokoro-js` API** is documented at <https://www.npmjs.com/package/kokoro-js>. Key entry points: `KokoroTTS.from_pretrained(modelId, {device, dtype})`, `tts.generate(text, {voice, speed})`, `tts.stream()` + `TextSplitterStream` (Phase 2).
- **WebGPU / WASM debugging:** the offscreen doc has its own DevTools — right-click extension icon → **Inspect views: offscreen.html**. The popup has its own — right-click popup → Inspect. The service worker has its own — `chrome://extensions` → service worker → Inspect.

## Common task → first move

| Intent | First move |
| --- | --- |
| "Add a feature to the popup" | Edit `entrypoints/popup/App.vue`. Follow Vue 3 SFC pattern. New runtime messages → `utils/messages.ts` first. |
| "Speed up generation" | Empirical first — open offscreen DevTools, check whether `device=webgpu`. If not, debug WebGPU detection before optimizing anything else. |
| "Add a new voice" | Update `Voice` union in `utils/messages.ts` and the `VOICES` array in `App.vue`. Kokoro voice IDs documented in the kokoro-js README. |
| "Move to streaming for long input" | Phase 2 work. `tts.stream()` returns `for await ({audio, text, phonemes})`. Audio chunks need queueing in popup; sequencer logic is non-trivial. Plan first. |
| "Reverse-engineer Kindle from CastReader" | Phase 3. Invoke `extension-reverse-engineer` against the sibling CastReader directory. Don't ad-hoc grep. |
| "Add a build optimization" | First check whether it's earning its keep. Phase 1 bundle is 23.93 MB and most of that is unavoidable WASM. Tree-shaking @huggingface/transformers further is a real project, not a one-line change. |
| "Test it works" | Empirical only at Phase 1: `npm run dev`, click Speak, watch the offscreen console for `device=…` and the popup for `Generated in N.NNs`. |

## When you're stuck

- **WASM 404s on first generate:** verify `public/ort/ort-wasm-simd-threaded.jsep.wasm` exists. If you reinstalled deps, the file may have been deleted; copy from `node_modules/@huggingface/transformers/dist/`.
- **`createDocument` throws "Only a single offscreen document":** the single-flight in `background.ts` should prevent this. If it happens, it's a regression — check `creatingOffscreen` is being awaited correctly.
- **Audio plays empty/garbled:** check whether `RawAudio.toBlob()` is still in `kokoro-js`. Phase 1 throws explicitly if it's missing rather than silently encoding empty WAV.
- **Popup "freezes" on Speak:** generation is synchronous-feeling but async; check the message channel. Background must `return true` from `onMessage` to keep `sendResponse` async-valid. Same for offscreen.

## What NOT to do

- **Don't add `web_accessible_resources` for Phase 1.** ChromeURL access via `chrome.runtime.getURL()` works for in-extension consumers regardless. Adding `<all_urls>` to WAR widens the attack surface for no current benefit.
- **Don't add unused permissions ahead of time.** Each permission is a string in the install-time consent dialog; adding `activeTab` "for later" makes the install scarier than it needs to be. Add them when the phase needs them.
- **Don't optimize the bundle without profiling first.** Most of the 23.93 MB is the ORT WASM, which is non-negotiable. JS chunks are 2.3 MB total; further compression buys little.
