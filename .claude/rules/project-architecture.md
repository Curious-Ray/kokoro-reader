# Project — Architecture

## What this is

A **Manifest V3 Chrome extension** that reads text aloud using **Kokoro-82M neural TTS running entirely in the user's browser**. No server, no API key, no account. The only network call is the one-time model download from Hugging Face on first use; everything else is local.

- **Name:** Kokoro Reader (package id: `kokoro-reader`)
- **Version:** `0.0.1`
- **Stack:** WXT 0.20 + Vue 3 + TypeScript + `kokoro-js@^1.2.1` (which depends on `@huggingface/transformers@^3.3.1` for ONNX Runtime Web)

## Repo state

This **is** a source repo (unlike CastReader, which is the built dist). Active development.

- `package.json` is real, build runs (`npm run build` produces `.output/chrome-mv3/`)
- TypeScript strict, vue-tsc passes clean
- Not a git repo yet (`.gitignore` is in place but no `.git/`)
- Build output (`.output/`), `.wxt/` types, `node_modules/` are all gitignored
- Currently at end of **Phase 1**: engine + plumbing only, no content scripts, no Kindle/PDF/Google-Docs integration yet

## Phase plan

| Phase | Scope | Status |
| --- | --- | --- |
| 1 | Extension shell, offscreen document, Kokoro-82M loaded, paste-text popup proof-of-concept | ✅ done (untested empirically) |
| 2 | Generic web articles + PDFs (content scripts, Readability.js, PDF.js), paragraph highlighting, streaming via `TextSplitterStream` | pending |
| 3 | Kindle Cloud Reader (hook + intercept pattern, Tesseract OCR fallback) | pending |
| 4 | Google Docs (canvas-DOM hooks) | pending |
| 5 | WeRead / iReader / polish | pending |

## Component map

```text
kokoro-reader/
├── entrypoints/
│   ├── background.ts            ← MV3 service worker. Spawns offscreen doc (single-flight),
│   │                              routes SYNTHESIZE messages popup ↔ offscreen.
│   ├── offscreen/
│   │   ├── index.html           ← hidden page hosting Kokoro
│   │   └── main.ts              ← KokoroTTS.from_pretrained (singleton),
│   │                              env.wasmPaths set to chrome.runtime.getURL('ort/'),
│   │                              navigator.gpu detection → 'webgpu'+'fp32' or 'wasm'+'q8'
│   └── popup/
│       ├── index.html
│       ├── main.ts              ← createApp(App).mount('#app')
│       └── App.vue              ← paste-text + voice picker + speed slider
├── public/
│   └── ort/                     ← ort-wasm-simd-threaded.jsep.{wasm,mjs}, copied from
│                                  node_modules/@huggingface/transformers/dist/
├── utils/
│   └── messages.ts              ← single source of truth for runtime message shapes
├── package.json
├── tsconfig.json
└── wxt.config.ts                ← manifest, permissions ['offscreen' only], CSP
```

## The hot path

```text
popup (App.vue:play)
  → chrome.runtime.sendMessage({type:'SYNTHESIZE', text, voice, speed})
    → background.ts onMessage
      → ensureOffscreenDocument() [single-flight via creatingOffscreen]
      → forwards as {...req, _to:'offscreen'}
        → offscreen/main.ts onMessage [filters by _to==='offscreen']
          → getTTS() [singleton, cleared on rejection]
            → KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', {device, dtype})
              ↳ first call: ~80 MB model download from HuggingFace, cached in IndexedDB
          → tts.generate(text, {voice})
          → audio.toBlob() → arrayBuffer → base64
        ← {type:'SYNTHESIZE_OK', audioBase64, mimeType, device, generationMs}
      ← forwards back
    ← popup receives result
  ← decodes base64 → Blob → URL.createObjectURL
  ← <audio>.play()
```

## Permissions (from `wxt.config.ts`)

Phase 1 requests **only `offscreen`** — nothing else. `host_permissions` is empty. CSP is `script-src 'self' 'wasm-unsafe-eval'; object-src 'self'`. No `web_accessible_resources`.

Future phases will add (in order):

- `storage` (Phase 2 — settings: voice, speed, last-used)
- `activeTab` + `scripting` (Phase 2 — inject content script into the active tab)
- `contextMenus` (Phase 2 — right-click "Read selection aloud")
- Host permissions for Kindle (24 Amazon storefronts) and Google Docs (Phases 3-4)

## Why an offscreen document, not the service worker

MV3 service workers have ~30 MB memory caps and can be killed at any time. Kokoro's working memory is 200–400 MB. The offscreen document is a hidden HTML page whose lifetime the SW manages — perfect for hosting WASM/WebGPU compute that needs persistent state. Same pattern CastReader uses for Tesseract OCR.

## Why ONNX WASM is bundled but the model isn't

- **ORT WASM** (~21.6 MB): bundled at `public/ort/`. CSP forbids loading WASM from a CDN, and we don't want a network dependency for the runtime itself.
- **Kokoro model** (~80 MB): not bundled. Streamed from Hugging Face on first run via `KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX')`. Transformers.js caches it in IndexedDB; subsequent runs are local-only.

## What's NOT in this repo (don't go looking)

- A `tests/` directory — Phase 1 is empirical-test only (load extension, click Speak, observe).
- Any reference to CastReader's bundled code yet — we'll read CastReader's `content-scripts/` as reference material in Phases 3-4, but won't copy it.
- A git history — repo isn't `git init`-ed yet.
- Continuous integration, lint config beyond TS strict, prettier config, husky hooks. None of that has earned its keep at this scope.
