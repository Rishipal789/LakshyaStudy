/**
 * Browser-side PCM audio encoder (16kHz Int16) & gapless PCM audio playback engine (24kHz Int16)
 * plus image/video media frame extraction utilities for the Gemini Live AI Doubt Tutor.
 */

export interface LiveMediaFrame {
  data: string; // data URL or base64 JPEG
  mimeType: string;
}

/** Resample Float32 mono audio to 16kHz if the browser opened AudioContext at a different sample rate. */
function resampleTo16kHz(samples: Float32Array, sourceRate: number): Float32Array {
  const targetRate = 16000;
  if (Math.abs(sourceRate - targetRate) < 10) {
    return samples;
  }
  const ratio = sourceRate / targetRate;
  const outputLength = Math.max(1, Math.floor(samples.length / ratio));
  const result = new Float32Array(outputLength);
  for (let i = 0; i < outputLength; i++) {
    const srcIndex = i * ratio;
    const low = Math.floor(srcIndex);
    const high = Math.min(samples.length - 1, low + 1);
    const frac = srcIndex - low;
    result[i] = samples[low] * (1 - frac) + samples[high] * frac;
  }
  return result;
}

/** Convert Float32 PCM samples (-1..1) at any sample rate to base64-encoded 16kHz signed Int16 little-endian PCM. */
export function encodeFloat32ToPcm16Base64(
  samples: Float32Array,
  sourceSampleRate: number
): string {
  const pcm16k = resampleTo16kHz(samples, sourceSampleRate);
  const buffer = new ArrayBuffer(pcm16k.length * 2);
  const view = new DataView(buffer);

  for (let i = 0; i < pcm16k.length; i++) {
    const clamped = Math.max(-1, Math.min(1, pcm16k[i]));
    const int16 = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
    view.setInt16(i * 2, int16, true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/** Decode base64-encoded 24kHz signed Int16 little-endian PCM into Float32 samples for AudioBuffer playback. */
export function decodePcm16Base64ToFloat32(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64);
  const byteLength = binary.length;
  const bytes = new Uint8Array(byteLength);
  for (let i = 0; i < byteLength; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const sampleCount = Math.floor(byteLength / 2);
  const view = new DataView(bytes.buffer, bytes.byteOffset, sampleCount * 2);
  const float32 = new Float32Array(new ArrayBuffer(sampleCount * 4));
  for (let i = 0; i < sampleCount; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}

/** Compute normalized RMS energy (0..1) for smooth voice-level metering. */
export function computeRmsLevel(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sumSq = 0;
  for (let i = 0; i < samples.length; i++) {
    sumSq += samples[i] * samples[i];
  }
  const rms = Math.sqrt(sumSq / samples.length);
  return Math.min(1, rms * 3.8);
}

/** Gapless 24kHz PCM audio output scheduler with instant barge-in interruption support. */
export class LivePcmPlayer {
  private ctx: AudioContext | null = null;
  private nextStartTime = 0;
  private activeSources = new Set<AudioBufferSourceNode>();
  private onSpeakingChange?: (speaking: boolean) => void;
  private onLevel?: (level: number) => void;
  private speaking = false;

  constructor(callbacks?: {
    onSpeakingChange?: (speaking: boolean) => void;
    onLevel?: (level: number) => void;
  }) {
    this.onSpeakingChange = callbacks?.onSpeakingChange;
    this.onLevel = callbacks?.onLevel;
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx({ sampleRate: 24000 });
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public enqueuePcmBase64(base64: string): void {
    const ctx = this.ensureContext();
    const float32 = decodePcm16Base64ToFloat32(base64);
    if (float32.length === 0) return;

    this.onLevel?.(computeRmsLevel(float32));

    const audioBuffer = ctx.createBuffer(1, float32.length, 24000);
    audioBuffer.copyToChannel(float32, 0);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    const startAt = Math.max(now + 0.015, this.nextStartTime);
    this.nextStartTime = startAt + audioBuffer.duration;

    this.activeSources.add(source);
    if (!this.speaking) {
      this.speaking = true;
      this.onSpeakingChange?.(true);
    }

    source.onended = () => {
      this.activeSources.delete(source);
      if (this.activeSources.size === 0) {
        this.speaking = false;
        this.onSpeakingChange?.(false);
        this.onLevel?.(0);
      }
    };

    source.start(startAt);
  }

  public interrupt(): void {
    for (const source of this.activeSources) {
      try {
        source.stop();
      } catch {
        // already stopped
      }
    }
    this.activeSources.clear();
    this.nextStartTime = 0;
    if (this.speaking) {
      this.speaking = false;
      this.onSpeakingChange?.(false);
    }
    this.onLevel?.(0);
  }

  public dispose(): void {
    this.interrupt();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

/** Extract up to 3 clear JPEG keyframes from an uploaded video file (for AI Talk media analysis). */
export async function extractKeyframesFromVideoFile(file: File): Promise<{
  frames: LiveMediaFrame[];
  previewDataUrl: string;
}> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;
    video.src = objectUrl;

    const cleanup = () => {
      URL.revokeObjectURL(objectUrl);
    };

    video.onerror = () => {
      cleanup();
      reject(new Error('Could not read video file'));
    };

    video.onloadedmetadata = async () => {
      try {
        const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
        const timestamps =
          duration > 3
            ? [Math.min(0.4, duration * 0.1), duration * 0.5, Math.max(0.2, duration * 0.85)]
            : [Math.min(0.25, duration * 0.5)];

        const maxDim = 960;
        let width = video.videoWidth || 640;
        let height = video.videoHeight || 360;
        if (width > maxDim || height > maxDim) {
          const scale = maxDim / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          cleanup();
          reject(new Error('Canvas unavailable'));
          return;
        }

        const frames: LiveMediaFrame[] = [];
        for (const time of timestamps) {
          await new Promise<void>((res) => {
            const onSeeked = () => {
              video.removeEventListener('seeked', onSeeked);
              res();
            };
            video.addEventListener('seeked', onSeeked);
            video.currentTime = Math.min(duration, Math.max(0, time));
          });
          ctx.drawImage(video, 0, 0, width, height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
          frames.push({ data: dataUrl, mimeType: 'image/jpeg' });
        }

        cleanup();
        resolve({
          frames,
          previewDataUrl: frames[0]?.data || '',
        });
      } catch (err) {
        cleanup();
        reject(err);
      }
    };
  });
}

/** Compress an uploaded image file to a clean JPEG frame for Gemini Live API. */
export async function compressImageForLive(file: File | Blob): Promise<LiveMediaFrame> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const maxDim = 1024;
        let width = img.naturalWidth;
        let height = img.naturalHeight;
        if (width > maxDim || height > maxDim) {
          const scale = maxDim / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ data: String(reader.result), mimeType: file.type || 'image/jpeg' });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve({
          data: canvas.toDataURL('image/jpeg', 0.84),
          mimeType: 'image/jpeg',
        });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
