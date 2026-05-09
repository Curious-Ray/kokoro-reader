// Message protocol shared by popup, background service worker, and offscreen document.
//
// Why a single file: in MV3, runtime.sendMessage is the only RPC. Drift between
// senders and receivers is the #1 source of "why is nothing happening" bugs.
// Keep all message shapes here; everywhere else just imports the types.

export type Voice =
  | 'af_heart'
  | 'af_bella'
  | 'af_nicole'
  | 'af_sarah'
  | 'am_adam'
  | 'am_michael'
  | 'bf_emma'
  | 'bm_george';

export type Device = 'wasm' | 'webgpu';

// Popup → background → offscreen
export type SynthesizeRequest = {
  type: 'SYNTHESIZE';
  text: string;
  voice: Voice;
  speed: number; // 0.5 - 2.0
};

// Offscreen → background → popup.
//
// We send the audio as a base64-encoded WAV (or whatever blob.type the
// runtime returns). chrome.runtime.sendMessage uses structured-clone but
// strips Blob/File in some Chromium versions; base64 is the boring,
// portable choice. The popup decodes back into a Blob and owns the
// resulting object URL, so revocation is unambiguous.
export type SynthesizeResult =
  | {
      type: 'SYNTHESIZE_OK';
      audioBase64: string;
      mimeType: string;
      device: Device;
      generationMs: number;
    }
  | { type: 'SYNTHESIZE_ERR'; message: string };

// Optional: for Phase 1 we keep this minimal — popup doesn't subscribe yet.
export type StatusUpdate =
  | { type: 'STATUS_LOADING_MODEL' }
  | { type: 'STATUS_MODEL_READY'; device: Device }
  | { type: 'STATUS_GENERATING' }
  | { type: 'STATUS_IDLE' };

export const MAX_INPUT_CHARS = 1500; // Phase 1 cap; switching to streaming in Phase 2

export type AnyMessage = SynthesizeRequest | SynthesizeResult | StatusUpdate;
