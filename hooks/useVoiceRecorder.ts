'use client';

import { useCallback, useRef, useState } from 'react';

const TARGET_SAMPLE_RATE = 16000;
const MAX_RECORDING_MS = 30000;
const FRAME_SAMPLES = 320; // 20ms frames for speech detection
const MIN_SPEECH_MS = 200; // Less voiced audio than this is treated as no speech
const PAD_BEFORE_MS = 250;
const PAD_AFTER_MS = 350;

export type RecordingResult = { audio: string } | { error: 'noAudio' | 'noSpeech' };

// Cuts leading and trailing silence; Gemini bills audio by duration, so silence costs tokens.
// Returns null when no speech is found.
function trimSilence(samples: Float32Array): Float32Array | null {
  const frameCount = Math.floor(samples.length / FRAME_SAMPLES);
  if (frameCount === 0) return null;

  const rms = new Float32Array(frameCount);
  for (let f = 0; f < frameCount; f++) {
    let sum = 0;
    for (let i = f * FRAME_SAMPLES; i < (f + 1) * FRAME_SAMPLES; i++) sum += samples[i] * samples[i];
    rms[f] = Math.sqrt(sum / FRAME_SAMPLES);
  }

  // Relative to the loudest frame, with an absolute floor so pure background noise doesn't count
  const peak = rms.reduce((max, v) => Math.max(max, v), 0);
  const threshold = Math.max(0.01, peak * 0.1);
  let first = -1;
  let last = -1;
  let voiced = 0;
  for (let f = 0; f < frameCount; f++) {
    if (rms[f] > threshold) {
      if (first === -1) first = f;
      last = f;
      voiced++;
    }
  }
  if (first === -1 || (voiced * FRAME_SAMPLES * 1000) / TARGET_SAMPLE_RATE < MIN_SPEECH_MS) return null;

  const start = Math.max(0, first * FRAME_SAMPLES - (PAD_BEFORE_MS * TARGET_SAMPLE_RATE) / 1000);
  const end = Math.min(samples.length, (last + 1) * FRAME_SAMPLES + (PAD_AFTER_MS * TARGET_SAMPLE_RATE) / 1000);
  return samples.subarray(start, end);
}

// Encodes mono 16-bit PCM WAV
function encodeWav(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const writeString = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
  };
  writeString(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return buffer;
}

// MediaRecorder gives webm/mp4 depending on the browser; Gemini reliably accepts WAV
async function toWavBase64(blob: Blob): Promise<string | null> {
  const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
  const decodeCtx = new AudioCtx();
  const decoded = await decodeCtx.decodeAudioData(await blob.arrayBuffer());
  decodeCtx.close();

  const length = Math.ceil(decoded.duration * TARGET_SAMPLE_RATE);
  const offline = new OfflineAudioContext(1, length, TARGET_SAMPLE_RATE);
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start();
  const rendered = await offline.startRendering();

  const speech = trimSilence(rendered.getChannelData(0));
  if (!speech) return null;

  const bytes = new Uint8Array(encodeWav(speech, TARGET_SAMPLE_RATE));
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

export function useVoiceRecorder() {
  const [recording, setRecording] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const stopResolverRef = useRef<((result: RecordingResult) => void) | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const supported =
    typeof window !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';

  // Resolves with base64 WAV once recording stops (via stop() or the time limit)
  const start = useCallback(async (): Promise<Promise<RecordingResult>> => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const recorder = new MediaRecorder(stream);
    chunksRef.current = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };

    const finished = new Promise<RecordingResult>((resolve) => {
      stopResolverRef.current = resolve;
    });

    recorder.onstop = async () => {
      stream.getTracks().forEach((track) => track.stop());
      setRecording(false);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      const resolve = stopResolverRef.current;
      stopResolverRef.current = null;
      const blob = new Blob(chunksRef.current, { type: recorder.mimeType });
      if (blob.size === 0) {
        resolve?.({ error: 'noAudio' });
        return;
      }
      try {
        const audio = await toWavBase64(blob);
        resolve?.(audio ? { audio } : { error: 'noSpeech' });
      } catch (err) {
        console.error('Error converting recording:', err);
        resolve?.({ error: 'noAudio' });
      }
    };

    recorder.start();
    recorderRef.current = recorder;
    setRecording(true);
    timeoutRef.current = setTimeout(() => recorder.state === 'recording' && recorder.stop(), MAX_RECORDING_MS);
    return finished;
  }, []);

  const stop = useCallback(() => {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
  }, []);

  return { supported, recording, start, stop };
}
