const TIMER_START_AUDIO_URL = '/assets/aistudio/ball-origin-beep_6d4ed521.mp3';
const TIMER_LEAVE_AUDIO_URL = '/assets/aistudio/wrong-answer-sound-effect_d8655fbe.mp3';
const TIMER_COMPLETE_AUDIO_URL = '/assets/aistudio/happy-happy-happy-cat_4de73b4c.mp3';
const BREAK_COMPLETE_AUDIO_URL =
  '/assets/aistudio/ennismore0-goofy-ahh-car-horn-200870_c800c298.mp3';

type SoundKey = 'start' | 'leave' | 'complete' | 'breakComplete';

const ALL_SOUND_KEYS: readonly SoundKey[] = ['start', 'leave', 'complete', 'breakComplete'];

const AUDIO_URLS: Record<SoundKey, string> = {
  start: TIMER_START_AUDIO_URL,
  leave: TIMER_LEAVE_AUDIO_URL,
  complete: TIMER_COMPLETE_AUDIO_URL,
  breakComplete: BREAK_COMPLETE_AUDIO_URL,
};

const audioCache: Partial<Record<SoundKey, HTMLAudioElement>> = {};
let unlocked = false;
let lastLeavePlayedAt = 0;

function getAudioElement(key: SoundKey): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (!audioCache[key]) {
    const el = new Audio(AUDIO_URLS[key]);
    el.preload = 'auto';
    el.volume = 0.9;
    audioCache[key] = el;
  }
  return audioCache[key] || null;
}

/**
 * Unlocks non-gesture audio elements silently during the user's Start click
 * so tab-switch and timer-completion sounds play reliably on mobile & desktop browsers.
 */
function unlockBackgroundSounds(): void {
  if (unlocked) return;
  unlocked = true;

  (['leave', 'complete', 'breakComplete'] as const).forEach((key) => {
    const el = getAudioElement(key);
    if (!el) return;
    try {
      const prevMuted = el.muted;
      el.muted = true;
      const playPromise = el.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            el.pause();
            el.currentTime = 0;
            el.muted = prevMuted;
          })
          .catch(() => {
            el.muted = prevMuted;
          });
      } else {
        el.pause();
        el.currentTime = 0;
        el.muted = prevMuted;
      }
    } catch {
      // Ignore autoplay unlock errors
    }
  });
}

export function stopAllTimerSounds(): void {
  ALL_SOUND_KEYS.forEach((key) => {
    const el = audioCache[key];
    if (!el) return;
    try {
      el.pause();
      el.currentTime = 0;
    } catch {
      // ignore
    }
  });
}

function playSound(key: SoundKey): void {
  const el = getAudioElement(key);
  if (!el) return;

  // Pause other timer SFX so clips never clash awkwardly
  ALL_SOUND_KEYS.forEach((otherKey) => {
    if (otherKey === key) return;
    const other = audioCache[otherKey];
    if (other) {
      try {
        other.pause();
        other.currentTime = 0;
      } catch {
        // ignore
      }
    }
  });

  try {
    el.muted = false;
    el.volume = 0.9;
    el.currentTime = 0;
    const promise = el.play();
    if (promise && typeof promise.catch === 'function') {
      promise.catch(() => {
        // Ignore browser autoplay rejection gracefully
      });
    }
  } catch {
    // Ignore playback errors
  }
}

export function playTimerStartSound(): void {
  unlockBackgroundSounds();
  playSound('start');
}

export function playTimerLeaveOrSwitchSound(): void {
  const now = Date.now();
  // Prevent duplicate triggers when window.blur and document.visibilitychange fire together
  if (now - lastLeavePlayedAt < 650) return;
  lastLeavePlayedAt = now;
  playSound('leave');
}

export function playTimerCompleteSound(): void {
  playSound('complete');
}

export function playBreakCompleteSound(): void {
  playSound('breakComplete');
}
