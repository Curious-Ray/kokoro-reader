# Kokoro Reader

Local-first read-aloud Chrome extension. Neural TTS (Kokoro-82M via [`kokoro-js`](https://github.com/hexgrad/kokoro)) runs entirely in your browser — no server, no cloud, no account.

Long-term goal: feature parity with polished read-aloud extensions (Kindle / PDF / Google Docs / articles, paragraph-synced highlighting), but with all inference local.

## Status

**Phase 1 (current): engine + plumbing.** Extension shell, offscreen document hosting `kokoro-js`, popup with paste-text-and-play. Proves the hardest technical piece — running neural TTS inside MV3 — actually works.

Roadmap:

- **Phase 2:** Generic web articles + PDFs (content scripts, Readability, PDF.js, paragraph highlighting, streaming via `TextSplitterStream`).
- **Phase 3:** Kindle Cloud Reader (hook + intercept pattern, Tesseract OCR fallback).
- **Phase 4:** Google Docs (canvas-DOM hooks).
- **Phase 5:** WeRead / iReader / polish.

## Why an offscreen document?

MV3 service workers have ~30 MB memory caps and can be killed mid-task. Kokoro-82M needs ~200–400 MB working memory and a stable DOM/Audio context to run. The Chrome offscreen API exists for exactly this — a hidden HTML page that the service worker keeps alive on demand.

## Tech

- **Framework:** [WXT](https://wxt.dev) (modern Chrome-extension build tool)
- **UI:** Vue 3 SFCs
- **TTS:** [`kokoro-js`](https://www.npmjs.com/package/kokoro-js) — Kokoro-82M ported to browser via [`@huggingface/transformers`](https://www.npmjs.com/package/@huggingface/transformers) (ONNX Runtime Web with WebGPU + WASM fallback)
- **Model:** `onnx-community/Kokoro-82M-v1.0-ONNX` (~80 MB quantized, downloaded on first run, cached in IndexedDB by Transformers.js)
- **WASM runtime:** ONNX Runtime Web's `ort-wasm-simd-threaded.jsep.{mjs,wasm}` shipped *inside* the extension (no CDN dependency, no CSP violation)

## Install / dev

Requires Node 18+ and a recent Chromium browser.

```bash
cd "D:\Code Project\Extensions\kokoro-reader"
npm install
npm run dev
```

`wxt dev` builds, launches a fresh Chrome with the unpacked extension loaded, and watches for changes. Click the Kokoro Reader icon, paste text, press **Speak**.

Build a distributable zip:

```bash
npm run build
npm run zip
```

Output lands in `.output/`.

## How to verify Phase 1 is working

1. `npm run dev` → Chrome opens with the extension installed.
2. Click the Kokoro Reader icon → popup appears.
3. **First run:** clicking **Speak** triggers a one-time ~80 MB model download from Hugging Face's CDN. Visible in DevTools → Network on the offscreen document. Takes 5–60 seconds depending on bandwidth.
4. **Subsequent runs:** model loads from IndexedDB cache (~1–2 seconds).
5. Audio auto-plays in the popup. The status line shows `device: webgpu` or `device: wasm` and the generation time.
6. Open `chrome://extensions` → service worker → **Inspect** → confirm no errors.
7. Right-click the extension → **Inspect views: offscreen.html** → console should show `device=webgpu dtype=fp32` on capable machines, or `device=wasm dtype=q8` as fallback.

## Layout

```text
kokoro-reader/
├── entrypoints/
│   ├── background.ts            ← service worker, spawns offscreen, routes messages
│   ├── offscreen/
│   │   ├── index.html           ← hidden page hosting Kokoro
│   │   └── main.ts              ← KokoroTTS.from_pretrained + synthesize
│   └── popup/
│       ├── index.html
│       ├── main.ts
│       └── App.vue              ← Phase 1 paste-text UI
├── public/
│   └── ort/                     ← ONNX runtime WASM, copied from node_modules
├── utils/
│   └── messages.ts              ← single source of truth for runtime messages
├── package.json
├── tsconfig.json
└── wxt.config.ts                ← manifest config, permissions, CSP
```

## Notes

- CSP includes `wasm-unsafe-eval` (required by ONNX runtime). No `unsafe-eval`, no remote scripts.
- Phase 1 only requests the `offscreen` permission. Future phases will add `activeTab`, `scripting`, `storage`, `contextMenus`, plus host permissions for Kindle/Google Docs.
- The model loads from Hugging Face's CDN on first run. Everything else is local; no network calls per synthesis.
- Phase 1 caps input at 1500 chars to avoid silent Kokoro tokenizer truncation. Phase 2 switches to streaming via `TextSplitterStream`.
