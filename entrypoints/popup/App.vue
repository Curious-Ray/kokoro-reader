<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue';
import type {
  Device,
  SynthesizeRequest,
  SynthesizeResult,
  Voice,
} from '../../utils/messages';
import { MAX_INPUT_CHARS } from '../../utils/messages';

const text = ref(
  'Kokoro Reader is reading this aloud entirely in your browser. No server, no cloud. The model lives here on your machine.',
);
const voice = ref<Voice>('af_heart');
const speed = ref(1.0);

const status = ref<'idle' | 'generating' | 'ready' | 'error'>('idle');
const errorMessage = ref('');
const audioUrl = ref<string | null>(null);
const generationMs = ref<number | null>(null);
const device = ref<Device | null>(null);
const audioRef = ref<HTMLAudioElement | null>(null);

const VOICES: Array<{ id: Voice; label: string }> = [
  { id: 'af_heart', label: 'Heart (American F)' },
  { id: 'af_bella', label: 'Bella (American F)' },
  { id: 'af_nicole', label: 'Nicole (American F)' },
  { id: 'af_sarah', label: 'Sarah (American F)' },
  { id: 'am_adam', label: 'Adam (American M)' },
  { id: 'am_michael', label: 'Michael (American M)' },
  { id: 'bf_emma', label: 'Emma (British F)' },
  { id: 'bm_george', label: 'George (British M)' },
];

function revokePrior() {
  if (audioUrl.value) {
    URL.revokeObjectURL(audioUrl.value);
    audioUrl.value = null;
  }
}

onBeforeUnmount(revokePrior);

function base64ToBlob(b64: string, type: string): Blob {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type });
}

async function play() {
  const trimmed = text.value.trim();
  if (!trimmed) {
    errorMessage.value = 'Type or paste some text first.';
    status.value = 'error';
    return;
  }
  if (trimmed.length > MAX_INPUT_CHARS) {
    errorMessage.value = `Input is ${trimmed.length} characters. Phase 1 cap is ${MAX_INPUT_CHARS}.`;
    status.value = 'error';
    return;
  }

  status.value = 'generating';
  errorMessage.value = '';
  revokePrior();

  const req: SynthesizeRequest = {
    type: 'SYNTHESIZE',
    text: trimmed,
    voice: voice.value,
    speed: speed.value,
  };

  try {
    const result = (await chrome.runtime.sendMessage(req)) as SynthesizeResult;

    if (result.type === 'SYNTHESIZE_OK') {
      const blob = base64ToBlob(result.audioBase64, result.mimeType);
      audioUrl.value = URL.createObjectURL(blob);
      generationMs.value = result.generationMs;
      device.value = result.device;
      status.value = 'ready';
      // Wait for the <audio> element to bind the new src, then play.
      await new Promise(requestAnimationFrame);
      try {
        await audioRef.value?.play();
      } catch (err: unknown) {
        // Autoplay can be blocked even after user gesture if generation took long.
        // Leave the controls visible — user clicks play.
        console.warn('[kokoro-reader] autoplay rejected:', err);
      }
    } else {
      status.value = 'error';
      errorMessage.value = result.message;
    }
  } catch (err: unknown) {
    status.value = 'error';
    errorMessage.value = err instanceof Error ? err.message : String(err);
  }
}
</script>

<template>
  <main>
    <header>
      <h1>Kokoro Reader</h1>
      <p class="tagline">Neural TTS, in your browser. No server.</p>
    </header>

    <label>
      <span>Text <em>({{ text.length }} / {{ MAX_INPUT_CHARS }})</em></span>
      <textarea v-model="text" rows="6" placeholder="Paste or type text to read aloud" />
    </label>

    <div class="row">
      <label>
        <span>Voice</span>
        <select v-model="voice">
          <option v-for="v in VOICES" :key="v.id" :value="v.id">{{ v.label }}</option>
        </select>
      </label>
      <label>
        <span>Speed: {{ speed.toFixed(1) }}×</span>
        <input v-model.number="speed" type="range" min="0.5" max="2.0" step="0.1" />
      </label>
    </div>

    <button :disabled="status === 'generating'" @click="play">
      {{ status === 'generating' ? 'Generating…' : 'Speak' }}
    </button>

    <div v-if="status === 'error'" class="error">
      <strong>Error:</strong> {{ errorMessage }}
    </div>

    <div v-if="audioUrl" class="player">
      <audio ref="audioRef" :src="audioUrl" controls />
      <p v-if="generationMs !== null" class="meta">
        Generated in {{ (generationMs / 1000).toFixed(2) }}s
        <span v-if="device"> · {{ device }}</span>
      </p>
    </div>

    <footer>
      <p class="footnote">First run downloads ~80&nbsp;MB model. Cached after.</p>
    </footer>
  </main>
</template>

<style>
* {
  box-sizing: border-box;
}
body {
  margin: 0;
  font: 14px/1.45 system-ui, -apple-system, Segoe UI, sans-serif;
  color: #222;
  background: #fafafa;
}
main {
  width: 380px;
  padding: 16px;
}
header h1 {
  font-size: 18px;
  margin: 0;
}
header .tagline {
  margin: 2px 0 12px;
  color: #666;
  font-size: 12px;
}
label {
  display: block;
  margin-bottom: 12px;
}
label > span {
  display: block;
  font-size: 12px;
  color: #555;
  margin-bottom: 4px;
}
label > span em {
  color: #999;
  font-style: normal;
}
textarea,
select,
input[type='range'] {
  width: 100%;
  font: inherit;
}
textarea {
  padding: 8px;
  border: 1px solid #ccc;
  border-radius: 4px;
  resize: vertical;
}
.row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
button {
  width: 100%;
  padding: 10px;
  font-size: 14px;
  font-weight: 600;
  background: #2b6cb0;
  color: #fff;
  border: 0;
  border-radius: 4px;
  cursor: pointer;
}
button:disabled {
  background: #999;
  cursor: wait;
}
.error {
  margin-top: 12px;
  padding: 10px;
  background: #fff0f0;
  border: 1px solid #f5b5b5;
  border-radius: 4px;
  color: #a00;
  font-size: 13px;
}
.player {
  margin-top: 16px;
}
.player audio {
  width: 100%;
}
.player .meta {
  margin: 4px 0 0;
  font-size: 12px;
  color: #666;
}
.footnote {
  margin: 16px 0 0;
  font-size: 11px;
  color: #888;
  text-align: center;
}
</style>
