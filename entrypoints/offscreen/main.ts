// Offscreen document — hosts the Kokoro TTS engine.
//
// Why offscreen: MV3 service workers can't run heavy WASM/WebGPU workloads
// reliably (memory caps, can be killed at any time, no full Audio API).
// The offscreen document is a hidden HTML page that lives as long as the
// background needs it. Same pattern CastReader uses for Tesseract.

import { env } from '@huggingface/transformers';
import { KokoroTTS } from 'kokoro-js';
import type { AnyMessage, Device, SynthesizeRequest, SynthesizeResult } from '../../utils/messages';
import { MAX_INPUT_CHARS } from '../../utils/messages';

const MODEL_ID = 'onnx-community/Kokoro-82M-v1.0-ONNX';

// Point ONNX Runtime at our locally-shipped WASM. Without this, Transformers.js
// tries to load WASM from a CDN, which the extension CSP forbids.
// Files are copied at build time from node_modules into public/ort/.
if (env.backends.onnx?.wasm) {
  env.backends.onnx.wasm.wasmPaths = chrome.runtime.getURL('ort/');
}

// Singleton — load once, reuse across requests. Cleared on failure so a
// retry can recover (transient WebGPU errors, network blips during model
// download, etc.).
let ttsPromise: Promise<{ tts: KokoroTTS; device: Device }> | null = null;

async function detectDevice(): Promise<Device> {
  // Feature-detect WebGPU. Falls back to WASM (slower but universal).
  // navigator.gpu isn't in lib.dom yet; cast to a minimal shape.
  const nav = navigator as Navigator & {
    gpu?: { requestAdapter(): Promise<unknown | null> };
  };
  if (nav.gpu) {
    try {
      const adapter = await nav.gpu.requestAdapter();
      if (adapter) return 'webgpu';
    } catch {
      // fall through
    }
  }
  return 'wasm';
}

async function getTTS(): Promise<{ tts: KokoroTTS; device: Device }> {
  if (ttsPromise) return ttsPromise;
  ttsPromise = (async () => {
    const device = await detectDevice();
    const dtype = device === 'webgpu' ? 'fp32' : 'q8';
    console.log(`[kokoro-reader/offscreen] loading model device=${device} dtype=${dtype}`);
    const tts = await KokoroTTS.from_pretrained(MODEL_ID, { device, dtype });
    console.log('[kokoro-reader/offscreen] model ready');
    return { tts, device };
  })().catch((err: unknown) => {
    // Don't poison the singleton — let the next request retry.
    ttsPromise = null;
    throw err;
  });
  return ttsPromise;
}

async function synthesize(req: SynthesizeRequest): Promise<{ blob: Blob; device: Device }> {
  if (!req.text.trim()) throw new Error('Empty input.');
  if (req.text.length > MAX_INPUT_CHARS) {
    throw new Error(
      `Input is ${req.text.length} characters; Phase 1 cap is ${MAX_INPUT_CHARS}. Streaming arrives in Phase 2.`,
    );
  }

  const { tts, device } = await getTTS();
  const audio = await tts.generate(req.text, {
    voice: req.voice,
    // kokoro-js accepts speed via the same options bag.
  });

  // RawAudio.toBlob() is documented in kokoro-js / Transformers.js. If a
  // future version removes it, we'd rather fail loudly than silently
  // produce empty audio.
  const a = audio as unknown as { toBlob?: () => Blob };
  if (typeof a.toBlob !== 'function') {
    throw new Error('kokoro-js RawAudio.toBlob() missing — library API changed.');
  }
  return { blob: a.toBlob(), device };
}

async function blobToBase64(blob: Blob): Promise<string> {
  const buf = await blob.arrayBuffer();
  // Chunk to avoid the call-stack ceiling on String.fromCharCode.apply.
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

chrome.runtime.onMessage.addListener((msg: AnyMessage & { _to?: string }, _sender, sendResponse) => {
  if (msg._to !== 'offscreen') return false;
  if (msg.type !== 'SYNTHESIZE') return false;

  (async () => {
    const t0 = performance.now();
    try {
      const { blob, device } = await synthesize(msg);
      const audioBase64 = await blobToBase64(blob);
      sendResponse({
        type: 'SYNTHESIZE_OK',
        audioBase64,
        mimeType: blob.type || 'audio/wav',
        device,
        generationMs: performance.now() - t0,
      } satisfies SynthesizeResult);
    } catch (err: unknown) {
      sendResponse({
        type: 'SYNTHESIZE_ERR',
        message: err instanceof Error ? err.message : String(err),
      } satisfies SynthesizeResult);
    }
  })();
  return true;
});

console.log('[kokoro-reader/offscreen] ready, waiting for SYNTHESIZE');
