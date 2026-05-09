// Background service worker.
//
// Role: lifecycle manager. Cannot run kokoro-js itself — MV3 service workers
// have ~30 MB memory caps and no full DOM/Audio APIs. Inference runs in the
// offscreen document, which the SW spawns and routes messages to.

import type { AnyMessage, SynthesizeRequest, SynthesizeResult } from '../utils/messages';

const OFFSCREEN_PATH = '/offscreen.html';

// Single-flight: if two SYNTHESIZE messages land before the offscreen doc is
// up, both must wait on the SAME create promise — otherwise Chrome's
// createDocument throws "Only a single offscreen document may be created."
let creatingOffscreen: Promise<void> | null = null;

async function ensureOffscreenDocument(): Promise<void> {
  const existing = await chrome.runtime.getContexts({
    contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
  });
  if (existing.length > 0) return;

  if (creatingOffscreen) return creatingOffscreen;

  creatingOffscreen = chrome.offscreen
    .createDocument({
      url: OFFSCREEN_PATH,
      // WORKERS: heavy WASM/WebGPU compute (the actual reason).
      // BLOBS: we mint object URLs from the synthesized audio in offscreen
      //        (briefly, to encode); declaring this keeps Chrome happy.
      reasons: [
        chrome.offscreen.Reason.WORKERS,
        chrome.offscreen.Reason.BLOBS,
      ],
      justification:
        'Run Kokoro-82M neural TTS (ONNX runtime / WebGPU + WASM) off the service worker.',
    })
    .finally(() => {
      creatingOffscreen = null;
    });
  return creatingOffscreen;
}

export default defineBackground(() => {
  console.log('[kokoro-reader] background ready');

  chrome.runtime.onMessage.addListener((message: AnyMessage & { _to?: string }, _sender, sendResponse) => {
    // Defensive: ignore messages routed to other contexts.
    if (message._to && message._to !== 'background') return false;
    if (message.type !== 'SYNTHESIZE') return false;

    handleSynthesize(message)
      .then(sendResponse)
      .catch((err: unknown) =>
        sendResponse({
          type: 'SYNTHESIZE_ERR',
          message: err instanceof Error ? err.message : String(err),
        } satisfies SynthesizeResult),
      );
    return true; // keep the message channel open for async response
  });
});

async function handleSynthesize(req: SynthesizeRequest): Promise<SynthesizeResult> {
  await ensureOffscreenDocument();
  // Tag for offscreen so we don't accidentally route it elsewhere later.
  return (await chrome.runtime.sendMessage({ ...req, _to: 'offscreen' })) as SynthesizeResult;
}
