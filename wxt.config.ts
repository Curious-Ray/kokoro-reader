import { defineConfig } from 'wxt';

// See https://wxt.dev/api/config.html
export default defineConfig({
  modules: ['@wxt-dev/module-vue'],
  manifest: {
    name: 'Kokoro Reader',
    description:
      'Local-first read-aloud — neural TTS runs entirely in your browser, no server.',
    version: '0.0.1',
    // Phase 1 only needs offscreen. Future phases will add: activeTab,
    // scripting, contextMenus, storage (settings), and Kindle/Google Docs hosts.
    permissions: ['offscreen'],
    host_permissions: [],
    // ONNX runtime needs WASM compilation; nothing else.
    content_security_policy: {
      extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'",
    },
    // No web_accessible_resources for Phase 1 — neither offscreen.html nor
    // the ORT wasm need to be reachable from outside the extension.
    // chrome.runtime.getURL() works for in-extension consumers regardless.
  },
});
