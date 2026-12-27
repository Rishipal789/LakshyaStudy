import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BellOff,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudRain,
  Coffee,
  Disc3,
  Droplets,
  ExternalLink,
  Link2,
  Maximize2,
  Music,
  Pause,
  Play,
  Plus,
  Radio,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Square,
  Trash2,
  Trees,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { Language, StudyTarget, SubjectId } from '../types';
import { getSubjectLabel, UI_TEXT } from '../i18n';
import { fireBrowserNotification } from '../lib/studyReminders';
import {
  type AmbientTrackId,
  FocusAudioEngine,
  loadSavedAmbientTrack,
  loadSavedAmbientVolume,
  saveAmbientTrack,
  saveAmbientVolume,
} from '../lib/focusAudioEngine';
import {
  playTimerCompleteSound,
  playTimerLeaveOrSwitchSound,
  playTimerStartSound,
  stopAllTimerSounds,
} from '../lib/timerSoundEffects';
import {
  buildYouTubeMusicEmbedUrl,
  CURATED_YT_MUSIC_PRESETS,
  type FocusMusicMode,
  loadFocusMusicMode,
  loadSavedYtMusicPresets,
  parseYouTubeMusicUrl,
  saveFocusMusicMode,
  saveSavedYtMusicPresets,
  type YouTubeMusicPreset,
} from '../lib/youtube';

interface FocusTimerDrawerProps {
  isOpen: boolean;
  target: StudyTarget | null;
  lang: Language;
  initialMinutes?: number;
  customSessionTitle?: string;
  customSubject?: SubjectId;
  onClose: () => void;
  onMarkComplete: (targetId: string) => void;
  onPomodoroComplete: (session: {
    title: string;
    subject?: SubjectId;
    durationMinutes: number;
    strictMode: boolean;
  }) => void;
  onStartQuickBreak?: (minutes: number) => void;
}

const POMODORO_PRESETS = [15, 25, 50, 60, 90];
const SWITCH_PENALTY_MS = 5000;
const BREAK_INTERVAL_SECONDS = 50 * 60;
const BREAK_REMINDER_STORAGE_KEY = 'lakshyastudy_break_reminder_v1';
const BREAK_CYCLE_SESSION_KEY = 'lakshyastudy_break_cycle_sec_v1';

function loadBreakReminderEnabled(): boolean {
  try {
    return localStorage.getItem(BREAK_REMINDER_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function loadBreakCycleSeconds(): number {
  try {
    const raw = Number(sessionStorage.getItem(BREAK_CYCLE_SESSION_KEY));
    if (Number.isFinite(raw) && raw >= 0 && raw < BREAK_INTERVAL_SECONDS) {
      return Math.floor(raw);
    }
  } catch {
    // ignore
  }
  return 0;
}

function playSoftBreakChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99]; // Gentle C5 -> E5 -> G5 soft triad
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = ctx.currentTime + idx * 0.16;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.045, start + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.48);
    });
  } catch {
    // Ignore audio errors if blocked
  }
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function FocusTimerDrawer({
  isOpen,
  target,
  lang,
  initialMinutes,
  customSessionTitle,
  customSubject,
  onClose,
  onMarkComplete,
  onPomodoroComplete,
  onStartQuickBreak,
}: FocusTimerDrawerProps) {
  const t = UI_TEXT[lang];
  const defaultMinutes = initialMinutes || target?.durationMinutes || 25;

  const [selectedMinutes, setSelectedMinutes] = useState<number>(defaultMinutes);
  const [customMinDraft, setCustomMinDraft] = useState<string>(String(defaultMinutes));
  const [secondsLeft, setSecondsLeft] = useState<number>(defaultMinutes * 60);
  const [running, setRunning] = useState<boolean>(false);
  const [strictMode, setStrictMode] = useState<boolean>(true);
  const [sessionCompleted, setSessionCompleted] = useState<boolean>(false);
  const loggedCompletionRef = useRef<boolean>(false);

  // Optional 50-minute stretch & hydrate Break Reminder state
  const [breakReminderEnabled, setBreakReminderEnabled] = useState<boolean>(loadBreakReminderEnabled);
  const [focusedCycleSeconds, setFocusedCycleSeconds] = useState<number>(loadBreakCycleSeconds);
  const [breakNotice, setBreakNotice] = useState<{ totalMinutes: number; key: number } | null>(null);
  const breakCountRef = useRef<number>(0);

  // Focus Music mode (Ambient Sounds vs. YouTube Music)
  const [musicMode, setMusicMode] = useState<FocusMusicMode>(loadFocusMusicMode);

  // Ambient Focus Music state
  const [ambientTrack, setAmbientTrack] = useState<AmbientTrackId>(loadSavedAmbientTrack);
  const [ambientPlaying, setAmbientPlaying] = useState<boolean>(false);
  const [ambientVolume, setAmbientVolume] = useState<number>(loadSavedAmbientVolume);
  const [ambientMuted, setAmbientMuted] = useState<boolean>(false);
  const audioEngineRef = useRef<FocusAudioEngine | null>(null);

  // YouTube Music Focus Player state
  const [savedYtPresets, setSavedYtPresets] = useState<YouTubeMusicPreset[]>(
    loadSavedYtMusicPresets
  );
  const [activeYtPreset, setActiveYtPreset] = useState<YouTubeMusicPreset>(
    () => CURATED_YT_MUSIC_PRESETS[0]
  );
  const [ytPlaying, setYtPlaying] = useState<boolean>(false);
  const [ytMiniPlayer, setYtMiniPlayer] = useState<boolean>(false);
  const [ytUrlInput, setYtUrlInput] = useState<string>('');
  const [ytLabelInput, setYtLabelInput] = useState<string>('');
  const [ytUrlError, setYtUrlError] = useState<string | null>(null);
  const ytIframeRef = useRef<HTMLIFrameElement | null>(null);

  // Strict penalty state
  const [resetNotice, setResetNotice] = useState<{ wipedSeconds: number } | null>(null);
  const [closeCallSeconds, setCloseCallSeconds] = useState<number | null>(null);
  const [confirmExitOpen, setConfirmExitOpen] = useState<boolean>(false);

  const leftAtRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);
  const penaltyTimeoutRef = useRef<number | null>(null);
  const originalTitleRef = useRef<string>(document.title);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  const totalSeconds = Math.max(60, selectedMinutes * 60);
  const elapsedSeconds = Math.max(0, totalSeconds - secondsLeft);
  const elapsedRef = useRef<number>(elapsedSeconds);
  elapsedRef.current = elapsedSeconds;

  useEffect(() => {
    try {
      localStorage.setItem(BREAK_REMINDER_STORAGE_KEY, String(breakReminderEnabled));
    } catch {
      // ignore storage errors
    }
  }, [breakReminderEnabled]);

  useEffect(() => {
    try {
      sessionStorage.setItem(BREAK_CYCLE_SESSION_KEY, String(focusedCycleSeconds));
    } catch {
      // ignore storage errors
    }
  }, [focusedCycleSeconds]);

  const triggerBreakNotification = useCallback(
    (milestoneMinutes = 50) => {
      playSoftBreakChime();
      fireBrowserNotification(
        t.breakReminderBannerTitle,
        t.breakReminderBannerBody,
        `study-break-reminder-${Date.now()}`
      );
      setBreakNotice({ totalMinutes: milestoneMinutes, key: Date.now() });
    },
    [t.breakReminderBannerTitle, t.breakReminderBannerBody]
  );

  // Auto-dismiss soft break banner gently after 20s
  useEffect(() => {
    if (!breakNotice) return;
    const timer = window.setTimeout(() => setBreakNotice(null), 20000);
    return () => window.clearTimeout(timer);
  }, [breakNotice]);

  // Persist Focus Music preferences & sync live volume
  useEffect(() => {
    saveAmbientTrack(ambientTrack);
  }, [ambientTrack]);

  useEffect(() => {
    saveAmbientVolume(ambientVolume);
    if (audioEngineRef.current && ambientPlaying) {
      audioEngineRef.current.setVolume(ambientMuted ? 0 : ambientVolume);
    }
  }, [ambientVolume, ambientMuted, ambientPlaying]);

  const stopAmbientAudio = useCallback(() => {
    if (audioEngineRef.current) {
      audioEngineRef.current.stop();
    }
    setAmbientPlaying(false);
  }, []);

  const handleSwitchMusicMode = (nextMode: FocusMusicMode) => {
    setMusicMode(nextMode);
    saveFocusMusicMode(nextMode);
    setYtUrlError(null);
    if (nextMode === 'youtube') {
      stopAmbientAudio();
    } else {
      setYtPlaying(false);
    }
  };

  const handleToggleAmbientPlay = () => {
    if (!audioEngineRef.current) {
      audioEngineRef.current = new FocusAudioEngine();
    }
    if (ambientPlaying) {
      audioEngineRef.current.stop();
      setAmbientPlaying(false);
    } else {
      setYtPlaying(false);
      audioEngineRef.current.start(ambientTrack, ambientMuted ? 0 : ambientVolume);
      setAmbientPlaying(true);
    }
  };

  const handleSelectAmbientTrack = (nextTrack: AmbientTrackId) => {
    setAmbientTrack(nextTrack);
    setYtPlaying(false);
    if (!audioEngineRef.current) {
      audioEngineRef.current = new FocusAudioEngine();
    }
    // Switching tracks while playing transitions smoothly; tapping when paused starts playback
    audioEngineRef.current.start(nextTrack, ambientMuted ? 0 : ambientVolume);
    setAmbientPlaying(true);
  };

  const handleSelectYtPreset = (preset: YouTubeMusicPreset) => {
    stopAmbientAudio();
    setActiveYtPreset(preset);
    setYtPlaying(true);
    setYtUrlError(null);
  };

  const handleToggleYtPlay = () => {
    if (ytPlaying) {
      setYtPlaying(false);
    } else {
      stopAmbientAudio();
      setYtPlaying(true);
    }
  };

  const handleSubmitYtUrl = (shouldSave: boolean) => {
    const parsed = parseYouTubeMusicUrl(ytUrlInput);
    if (!parsed) {
      setYtUrlError(t.ytMusicInvalidUrl);
      return;
    }

    const fallbackTitleHi =
      parsed.playlistId && !parsed.videoId
        ? UI_TEXT.hi.ytMusicPlaylistFallback
        : UI_TEXT.hi.ytMusicCustomTrackFallback;
    const fallbackTitleEn =
      parsed.playlistId && !parsed.videoId
        ? UI_TEXT.en.ytMusicPlaylistFallback
        : UI_TEXT.en.ytMusicCustomTrackFallback;
    const customLabel = ytLabelInput.trim();

    const nextPreset: YouTubeMusicPreset = {
      id: `yt-custom-${Date.now()}`,
      titleHi: customLabel || fallbackTitleHi,
      titleEn: customLabel || fallbackTitleEn,
      videoId: parsed.videoId,
      playlistId: parsed.playlistId,
      isCustom: true,
      rawUrl: ytUrlInput.trim(),
    };

    if (shouldSave) {
      setSavedYtPresets((prev) => {
        const filtered = prev.filter(
          (item) =>
            !(
              (item.videoId || null) === (parsed.videoId || null) &&
              (item.playlistId || null) === (parsed.playlistId || null)
            )
        );
        const updated = [nextPreset, ...filtered].slice(0, 12);
        saveSavedYtMusicPresets(updated);
        return updated;
      });
    }

    stopAmbientAudio();
    setActiveYtPreset(nextPreset);
    setYtPlaying(true);
    setYtMiniPlayer(false);
    setYtUrlInput('');
    setYtLabelInput('');
    setYtUrlError(null);
  };

  const handleDeleteSavedYtPreset = (presetId: string) => {
    setSavedYtPresets((prev) => {
      const updated = prev.filter((item) => item.id !== presetId);
      saveSavedYtMusicPresets(updated);
      return updated;
    });
    if (activeYtPreset.id === presetId) {
      setYtPlaying(false);
      setActiveYtPreset(CURATED_YT_MUSIC_PRESETS[0]);
    }
  };

  // Dispose audio engine cleanly on unmount
  useEffect(() => {
    return () => {
      if (audioEngineRef.current) {
        audioEngineRef.current.dispose();
        audioEngineRef.current = null;
      }
    };
  }, []);

  // Reset state whenever drawer opens or target/custom duration changes
  useEffect(() => {
    if (!isOpen) return;
    const mins = Math.max(1, Math.min(180, Math.round(initialMinutes || target?.durationMinutes || 25)));
    setSelectedMinutes(mins);
    setCustomMinDraft(String(mins));
    setSecondsLeft(mins * 60);
    setRunning(false);
    setStrictMode(true);
    setSessionCompleted(false);
    loggedCompletionRef.current = false;
    setResetNotice(null);
    setCloseCallSeconds(null);
    setConfirmExitOpen(false);
    leftAtRef.current = null;
    originalTitleRef.current = document.title;
  }, [isOpen, target, initialMinutes]);

  // Automatically log Focus Time once whenever a Pomodoro completes
  useEffect(() => {
    if (!sessionCompleted || loggedCompletionRef.current) return;
    loggedCompletionRef.current = true;
    const resolvedTitle =
      target?.title || customSessionTitle?.trim() || t.standaloneSessionName;
    const resolvedSubject = target?.subject || customSubject;
    onPomodoroComplete({
      title: resolvedTitle,
      subject: resolvedSubject,
      durationMinutes: selectedMinutes,
      strictMode,
    });
  }, [
    sessionCompleted,
    target,
    customSessionTitle,
    customSubject,
    selectedMinutes,
    strictMode,
    t.standaloneSessionName,
    onPomodoroComplete,
  ]);

  const clearPenaltyTimeout = useCallback(() => {
    if (penaltyTimeoutRef.current !== null) {
      window.clearTimeout(penaltyTimeoutRef.current);
      penaltyTimeoutRef.current = null;
    }
  }, []);

  const releaseSystemLocks = useCallback(() => {
    document.title = originalTitleRef.current;
    if (wakeLockRef.current) {
      wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
    }
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
  }, []);

  const triggerPenaltyReset = useCallback(() => {
    clearPenaltyTimeout();
    leftAtRef.current = null;
    const wiped = elapsedRef.current;
    setRunning(false);
    setSecondsLeft(selectedMinutes * 60);
    setSessionCompleted(false);
    setCloseCallSeconds(null);
    setResetNotice({ wipedSeconds: wiped });
    document.title = originalTitleRef.current;
    playTimerLeaveOrSwitchSound();
  }, [clearPenaltyTimeout, selectedMinutes]);

  const requestFullscreenAndWakeLock = useCallback(async () => {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Fullscreen may be restricted by iframe policy; fall back smoothly to full-viewport overlay
    }
    try {
      const nav = navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
      };
      if (nav.wakeLock) {
        wakeLockRef.current = await nav.wakeLock.request('screen');
      }
    } catch {
      // WakeLock unsupported or denied
    }
  }, []);

  // Countdown tick + optional 50-minute focused study Break Reminder accumulation
  useEffect(() => {
    if (!isOpen || !running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          setSessionCompleted(true);
          playTimerCompleteSound();
          releaseSystemLocks();
          return 0;
        }
        return prev - 1;
      });

      if (breakReminderEnabled) {
        setFocusedCycleSeconds((prev) => prev + 1);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [isOpen, running, breakReminderEnabled, releaseSystemLocks]);

  // Fire soft stretch & hydrate reminder whenever cumulative focused study hits 50 minutes
  useEffect(() => {
    if (!breakReminderEnabled) return;
    if (focusedCycleSeconds >= BREAK_INTERVAL_SECONDS) {
      breakCountRef.current += 1;
      setFocusedCycleSeconds(0);
      triggerBreakNotification(breakCountRef.current * 50);
    }
  }, [focusedCycleSeconds, breakReminderEnabled, triggerBreakNotification]);

  // Detect tab switch, app switch, or window blur while timer is running (always plays wrong-answer SFX; applies 5s reset in Strict Mode)
  useEffect(() => {
    if (!isOpen || !running) {
      clearPenaltyTimeout();
      leftAtRef.current = null;
      return;
    }

    const handleLeave = (fromBlur = false) => {
      // Ignore momentary blur fired while entering fullscreen right after pressing Start
      if (fromBlur && Date.now() - startedAtRef.current < 500) return;

      playTimerLeaveOrSwitchSound();

      if (!strictMode) return;
      if (leftAtRef.current !== null) return;
      leftAtRef.current = Date.now();
      document.title =
        lang === 'hi'
          ? '⚠️ 5s में वापस आएं — टाइमर ज़ीरो हो जाएगा!'
          : '⚠️ Return within 5s — Timer will reset!';

      clearPenaltyTimeout();
      penaltyTimeoutRef.current = window.setTimeout(() => {
        if (leftAtRef.current !== null && Date.now() - leftAtRef.current >= SWITCH_PENALTY_MS - 100) {
          triggerPenaltyReset();
        }
      }, SWITCH_PENALTY_MS);
    };

    const handleReturn = () => {
      if (!strictMode || leftAtRef.current === null) return;
      const awayMs = Date.now() - leftAtRef.current;
      leftAtRef.current = null;
      clearPenaltyTimeout();
      document.title = originalTitleRef.current;

      if (awayMs >= SWITCH_PENALTY_MS) {
        triggerPenaltyReset();
      } else if (awayMs >= 400) {
        setCloseCallSeconds(Number((awayMs / 1000).toFixed(1)));
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        handleLeave(false);
      } else {
        handleReturn();
      }
    };

    const onWindowBlur = () => {
      // Defer 1 tick so document.activeElement updates when user clicks inside the YouTube Music iframe
      window.setTimeout(() => {
        if (document.hidden) return;
        const activeEl = document.activeElement;
        if (
          activeEl &&
          (activeEl === ytIframeRef.current || activeEl.tagName === 'IFRAME')
        ) {
          return;
        }
        handleLeave(true);
      }, 0);
    };

    const onWindowFocus = () => {
      if (!document.hidden) {
        handleReturn();
      }
    };

    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!strictMode) return;
      e.preventDefault();
      e.returnValue = '';
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('focus', onWindowFocus);
    window.addEventListener('beforeunload', onBeforeUnload);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('focus', onWindowFocus);
      window.removeEventListener('beforeunload', onBeforeUnload);
      clearPenaltyTimeout();
      document.title = originalTitleRef.current;
    };
  }, [isOpen, running, strictMode, lang, clearPenaltyTimeout, triggerPenaltyReset]);

  // Cleanup on unmount/close
  useEffect(() => {
    if (!isOpen) {
      clearPenaltyTimeout();
      releaseSystemLocks();
      stopAmbientAudio();
      setYtPlaying(false);
    }
  }, [isOpen, clearPenaltyTimeout, releaseSystemLocks, stopAmbientAudio]);

  if (!isOpen) return null;

  const progressPct = Math.round((elapsedSeconds / totalSeconds) * 100);
  const isStrictLockedScreen = strictMode && running;
  const minutesUntilNextBreak = Math.max(
    1,
    Math.ceil((BREAK_INTERVAL_SECONDS - focusedCycleSeconds) / 60)
  );

  const handleStartOrToggle = () => {
    if (running) {
      if (strictMode) {
        setConfirmExitOpen(true);
        return;
      }
      setRunning(false);
      return;
    }
    setResetNotice(null);
    setCloseCallSeconds(null);
    setSessionCompleted(false);
    loggedCompletionRef.current = false;
    if (secondsLeft === 0) {
      setSecondsLeft(totalSeconds);
    }
    startedAtRef.current = Date.now();
    playTimerStartSound();
    setRunning(true);
    if (strictMode) {
      requestFullscreenAndWakeLock();
    }
  };

  const handleRequestClose = () => {
    if (running && strictMode) {
      setConfirmExitOpen(true);
      return;
    }
    if (running) {
      playTimerLeaveOrSwitchSound();
    } else if (sessionCompleted) {
      stopAllTimerSounds();
    }
    setRunning(false);
    releaseSystemLocks();
    onClose();
  };

  const handleConfirmAbandon = () => {
    setConfirmExitOpen(false);
    setRunning(false);
    setSecondsLeft(totalSeconds);
    setResetNotice(elapsedSeconds > 0 ? { wipedSeconds: elapsedSeconds } : null);
    playTimerLeaveOrSwitchSound();
    releaseSystemLocks();
  };

  const handlePresetSelect = (mins: number) => {
    if (running) return;
    const clamped = Math.max(1, Math.min(180, Math.round(mins)));
    setSelectedMinutes(clamped);
    setCustomMinDraft(String(clamped));
    setSecondsLeft(clamped * 60);
    setSessionCompleted(false);
    loggedCompletionRef.current = false;
    setResetNotice(null);
  };

  const handleApplyCustomMinutes = (e: React.FormEvent) => {
    e.preventDefault();
    if (running) return;
    const parsed = Number(customMinDraft);
    if (!Number.isFinite(parsed) || parsed < 1) return;
    handlePresetSelect(parsed);
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 transition-colors ${
        isStrictLockedScreen
          ? 'bg-slate-950 text-slate-50'
          : 'bg-slate-900/55 backdrop-blur-[2px]'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label={t.strictFocusTitle}
    >
      <div
        className={`max-h-[92dvh] w-full overflow-y-auto rounded-xl border shadow-2xl ${
          isStrictLockedScreen
            ? 'max-w-xl border-slate-800 bg-slate-900 text-slate-50'
            : 'max-w-lg border-slate-200 bg-white text-slate-900'
        }`}
      >
        {/* Top Bar */}
        <div
          className={`flex items-center justify-between border-b px-6 py-4 ${
            isStrictLockedScreen ? 'border-slate-800' : 'border-slate-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {strictMode ? (
              <ShieldCheck
                className={`h-4 w-4 ${isStrictLockedScreen ? 'text-emerald-400' : 'text-blue-700'}`}
              />
            ) : (
              <ShieldAlert className="h-4 w-4 text-slate-400" />
            )}
            <span className="text-sm font-semibold">
              {strictMode ? t.strictFocusTitle : t.focusTimerTitle}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {isStrictLockedScreen && (
              <button
                type="button"
                onClick={requestFullscreenAndWakeLock}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                {t.strictFullscreenBtn}
              </button>
            )}
            <button
              type="button"
              onClick={handleRequestClose}
              aria-label={t.closeCameraBtn}
              className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors ${
                isStrictLockedScreen
                  ? 'text-slate-400 hover:bg-slate-800 hover:text-white'
                  : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="space-y-5 p-6">
          {/* Target Name & Metadata */}
          <div className="text-center">
            <div
              className={`text-xs ${
                isStrictLockedScreen ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              {target
                ? `${getSubjectLabel(target.subject, lang, true)} · ${selectedMinutes} ${t.summaryMinUnit}`
                : customSubject
                  ? `${getSubjectLabel(customSubject, lang, true)} · ${selectedMinutes} ${t.summaryMinUnit}`
                  : `${selectedMinutes} ${t.summaryMinUnit}`}
              {isStrictLockedScreen && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span className="font-medium text-emerald-400">{t.strictFocusActiveBadge}</span>
                </>
              )}
            </div>
            <h3 className="mt-1 text-base font-semibold">
              {target ? target.title : customSessionTitle?.trim() || t.standaloneSessionName}
            </h3>
          </div>

          {/* 5-Second Penalty Reset Alert */}
          {resetNotice && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-3.5 text-left text-xs text-red-900"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <div>
                <p className="font-semibold text-red-900">{t.strictFocusResetAlertTitle}</p>
                <p className="mt-0.5 leading-relaxed text-red-800">
                  {t.strictFocusResetAlertDesc}{' '}
                  <span className="font-mono-num font-semibold">
                    ({formatClock(resetNotice.wipedSeconds)})
                  </span>{' '}
                  {t.strictFocusResetAlertSuffix}
                </p>
              </div>
            </div>
          )}

          {/* Close-Call Warning (returned within < 5 seconds) */}
          {closeCallSeconds !== null && !resetNotice && (
            <div
              role="status"
              className={`flex items-start gap-2.5 rounded-lg border p-3 text-left text-xs ${
                isStrictLockedScreen
                  ? 'border-amber-700/60 bg-amber-950/60 text-amber-200'
                  : 'border-amber-200 bg-amber-50 text-amber-900'
              }`}
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
              <span>
                {t.strictFocusWarningReturned}{' '}
                <span className="font-mono-num font-semibold">({closeCallSeconds}s)</span>
              </span>
            </div>
          )}

          {/* Soft 50-Minute Stretch & Hydrate Break Reminder Banner */}
          {breakNotice && (
            <div
              role="status"
              aria-live="polite"
              className={`flex items-start gap-3 rounded-lg border p-3.5 text-left text-xs ${
                isStrictLockedScreen
                  ? 'border-teal-700/60 bg-teal-950/70 text-teal-100'
                  : 'border-teal-200 bg-teal-50/90 text-teal-950 dark:border-teal-800/70 dark:bg-teal-950/60 dark:text-teal-100'
              }`}
            >
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-teal-600 text-white">
                <Droplets className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{t.breakReminderBannerTitle}</p>
                <p
                  className={`mt-0.5 leading-relaxed ${
                    isStrictLockedScreen
                      ? 'text-teal-200/90'
                      : 'text-teal-900/80 dark:text-teal-200/90'
                  }`}
                >
                  {t.breakReminderBannerBody}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBreakNotice(null)}
                className={`shrink-0 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  isStrictLockedScreen
                    ? 'bg-teal-900/80 text-teal-100 hover:bg-teal-800'
                    : 'bg-teal-100 text-teal-900 hover:bg-teal-200 dark:bg-teal-900/70 dark:text-teal-100'
                }`}
              >
                {t.breakReminderDismissBtn}
              </button>
            </div>
          )}

          {/* Session Completed Banner + Auto-Logged Focus Time + Quick Break Launch */}
          {sessionCompleted && (
            <div className="space-y-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-center">
              <div className="flex items-center justify-center gap-2 text-sm font-semibold text-emerald-900">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>{t.strictFocusSessionDone}</span>
              </div>
              <p className="text-xs font-medium text-emerald-800">
                <strong className="font-mono-num">
                  +{selectedMinutes} {t.summaryMinUnit}
                </strong>{' '}
                {t.pomodoroAutoLoggedToast}
              </p>
              {onStartQuickBreak && (
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <span className="text-xs text-emerald-800">{t.quickTakeBreakLabel}</span>
                  {[5, 10, 15].map((breakMins) => (
                    <button
                      key={breakMins}
                      type="button"
                      onClick={() => {
                        releaseSystemLocks();
                        onClose();
                        onStartQuickBreak(breakMins);
                      }}
                      className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-teal-300 bg-white px-2.5 py-1 text-xs font-semibold text-teal-800 transition-colors hover:bg-teal-50 whitespace-nowrap"
                    >
                      <Coffee className="h-3 w-3" />
                      <span className="font-mono-num">{breakMins}</span> {t.summaryMinUnit}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Main Countdown Clock + Elapsed Progress */}
          <div className="text-center">
            <div className="font-mono-num text-6xl font-semibold tracking-tight">
              {formatClock(secondsLeft)}
            </div>
            <div
              className={`mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs ${
                isStrictLockedScreen ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              <span>
                {t.strictFocusCompletedElapsed}:{' '}
                <strong
                  className={`font-mono-num ${
                    isStrictLockedScreen ? 'text-slate-100' : 'text-slate-800'
                  }`}
                >
                  {formatClock(elapsedSeconds)}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">{progressPct}%</span>
              {breakReminderEnabled && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-teal-600 dark:text-teal-400">
                    <Droplets className="h-3 w-3" />
                    {t.breakReminderNextIn}{' '}
                    <strong className="font-mono-num">
                      {minutesUntilNextBreak}m
                    </strong>
                  </span>
                </>
              )}
            </div>

            <div
              className={`mt-4 h-2 w-full overflow-hidden rounded-full ${
                isStrictLockedScreen ? 'bg-slate-800' : 'bg-slate-100'
              }`}
            >
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  isStrictLockedScreen ? 'bg-emerald-500' : 'bg-blue-700'
                }`}
                style={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }}
              />
            </div>
          </div>

          {/* Preset Selector & Strict Toggle (only before starting) */}
          {!running && (
            <div className="space-y-3.5 border-t border-slate-200 pt-4">
              <div className="flex flex-wrap items-center justify-center gap-2">
                {POMODORO_PRESETS.map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => handlePresetSelect(mins)}
                    className={`font-mono-num min-h-[36px] rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      selectedMinutes === mins
                        ? 'border-blue-700 bg-blue-700 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {mins} {t.summaryMinUnit}
                  </button>
                ))}
              </div>

              {/* Custom Minutes Input (1 - 180 min) */}
              <form
                onSubmit={handleApplyCustomMinutes}
                className="flex items-center justify-center gap-2"
              >
                <label
                  htmlFor="pomodoro-custom-mins"
                  className="text-xs font-medium text-slate-600 whitespace-nowrap"
                >
                  {t.customMinutesLabel}:
                </label>
                <input
                  id="pomodoro-custom-mins"
                  type="number"
                  min={1}
                  max={180}
                  value={customMinDraft}
                  onChange={(e) => setCustomMinDraft(e.target.value)}
                  className="font-mono-num w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-center text-xs font-semibold text-slate-900 focus:border-blue-700 focus:outline-none"
                />
                <button
                  type="submit"
                  className="min-h-[32px] rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap"
                >
                  {t.customMinutesApplyBtn}
                </button>
              </form>

              <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-left">
                <input
                  type="checkbox"
                  checked={strictMode}
                  onChange={(e) => setStrictMode(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                />
                <div className="text-xs leading-relaxed">
                  <span className="font-semibold text-slate-900">{t.strictFocusLabel}</span>
                  <p className="mt-0.5 text-slate-600">{t.strictFocusRuleHint}</p>
                </div>
              </label>

              {/* Optional 50-Minute Break Reminder Setting */}
              <div className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-left">
                <label className="flex flex-1 cursor-pointer items-start gap-3">
                  <input
                    type="checkbox"
                    checked={breakReminderEnabled}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setBreakReminderEnabled(next);
                      if (!next) setBreakNotice(null);
                    }}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-600"
                  />
                  <div className="text-xs leading-relaxed">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                      <Droplets className="h-3.5 w-3.5 text-teal-600" />
                      {t.breakReminderLabel}
                    </span>
                    <p className="mt-0.5 text-slate-600">{t.breakReminderHint}</p>
                  </div>
                </label>
                {breakReminderEnabled && (
                  <button
                    type="button"
                    onClick={() => triggerBreakNotification(50)}
                    className="mt-0.5 shrink-0 rounded-md border border-teal-200 bg-teal-50 px-2.5 py-1 text-[11px] font-medium text-teal-800 transition-colors hover:bg-teal-100 whitespace-nowrap"
                  >
                    {t.breakReminderTestBtn}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Focus Music Player (Ambient Sounds + YouTube Music — available before & during focus sessions) */}
          <div
            className={`space-y-3 rounded-lg border p-3.5 ${
              isStrictLockedScreen
                ? 'border-slate-800 bg-slate-950/75 text-slate-200'
                : 'border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-100'
            }`}
          >
            {/* Header Row: Title + Source Switcher (Ambient vs YouTube Music) + Play/Stop */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold">
                {musicMode === 'youtube' ? (
                  <Disc3
                    className={`h-3.5 w-3.5 ${
                      ytPlaying
                        ? 'animate-spin text-rose-500'
                        : isStrictLockedScreen
                          ? 'text-rose-400'
                          : 'text-rose-600 dark:text-rose-400'
                    }`}
                    style={ytPlaying ? { animationDuration: '4s' } : undefined}
                  />
                ) : (
                  <Music
                    className={`h-3.5 w-3.5 ${
                      ambientPlaying
                        ? isStrictLockedScreen
                          ? 'text-emerald-400'
                          : 'text-indigo-600 dark:text-indigo-400'
                        : isStrictLockedScreen
                          ? 'text-slate-400'
                          : 'text-slate-500 dark:text-slate-400'
                    }`}
                  />
                )}
                <span>{t.focusMusicTitle}</span>
              </div>

              <div className="flex items-center gap-1.5">
                {/* Source Mode Segmented Switcher */}
                <div
                  role="tablist"
                  aria-label={t.focusMusicTitle}
                  className={`inline-flex rounded-md border p-0.5 text-[11px] font-medium ${
                    isStrictLockedScreen
                      ? 'border-slate-800 bg-slate-900'
                      : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800/80'
                  }`}
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={musicMode === 'ambient'}
                    onClick={() => handleSwitchMusicMode('ambient')}
                    className={`inline-flex min-h-[26px] items-center gap-1 rounded px-2 py-0.5 transition-colors whitespace-nowrap ${
                      musicMode === 'ambient'
                        ? isStrictLockedScreen
                          ? 'bg-slate-700 text-white'
                          : 'bg-indigo-600 text-white'
                        : isStrictLockedScreen
                          ? 'text-slate-400 hover:text-slate-200'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    <Music className="h-3 w-3" />
                    {t.focusMusicModeAmbient}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={musicMode === 'youtube'}
                    onClick={() => handleSwitchMusicMode('youtube')}
                    className={`inline-flex min-h-[26px] items-center gap-1 rounded px-2 py-0.5 transition-colors whitespace-nowrap ${
                      musicMode === 'youtube'
                        ? 'bg-rose-600 text-white'
                        : isStrictLockedScreen
                          ? 'text-slate-400 hover:text-slate-200'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    <Disc3 className="h-3 w-3" />
                    {t.focusMusicModeYoutube}
                  </button>
                </div>

                {/* Primary Play / Pause or Stop Button */}
                {musicMode === 'ambient' ? (
                  <button
                    type="button"
                    onClick={handleToggleAmbientPlay}
                    className={`inline-flex min-h-[30px] items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      ambientPlaying
                        ? isStrictLockedScreen
                          ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                          : 'bg-indigo-700 text-white hover:bg-indigo-800'
                        : isStrictLockedScreen
                          ? 'border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                          : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {ambientPlaying ? (
                      <>
                        <Pause className="h-3 w-3" />
                        {t.focusMusicPause}
                      </>
                    ) : (
                      <>
                        <Play className="h-3 w-3" />
                        {t.focusMusicPlay}
                      </>
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleToggleYtPlay}
                    className={`inline-flex min-h-[30px] items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      ytPlaying
                        ? 'bg-rose-600 text-white hover:bg-rose-700'
                        : isStrictLockedScreen
                          ? 'border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                          : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {ytPlaying ? (
                      <>
                        <Square className="h-3 w-3 fill-current" />
                        {t.ytMusicStop}
                      </>
                    ) : (
                      <>
                        <Play className="h-3 w-3" />
                        {t.focusMusicPlay}
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>

            {musicMode === 'ambient' ? (
              <>
                {/* Ambient Sound Track Selector */}
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {(
                    [
                      { id: 'lofi', label: t.focusMusicLofi, icon: Music },
                      { id: 'rain', label: t.focusMusicRain, icon: CloudRain },
                      { id: 'forest', label: t.focusMusicForest, icon: Trees },
                      { id: 'white', label: t.focusMusicWhite, icon: Radio },
                    ] as const
                  ).map((track) => {
                    const Icon = track.icon;
                    const isSelected = ambientTrack === track.id;
                    return (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() => handleSelectAmbientTrack(track.id)}
                        className={`flex min-h-[34px] items-center justify-center gap-1.5 rounded-md border px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          isSelected && ambientPlaying
                            ? isStrictLockedScreen
                              ? 'border-emerald-500/70 bg-emerald-950/70 text-emerald-200'
                              : 'border-indigo-600 bg-indigo-50 text-indigo-800 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-200'
                            : isSelected
                              ? isStrictLockedScreen
                                ? 'border-slate-600 bg-slate-800 text-slate-100'
                                : 'border-slate-300 bg-white text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100'
                              : isStrictLockedScreen
                                ? 'border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                                : 'border-slate-200 bg-white/70 text-slate-600 hover:bg-white hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{track.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Volume Control */}
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setAmbientMuted((prev) => !prev)}
                    aria-label={t.focusMusicVolumeLabel}
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors ${
                      isStrictLockedScreen
                        ? 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
                        : 'text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                    }`}
                  >
                    {ambientMuted || ambientVolume === 0 ? (
                      <VolumeX className="h-3.5 w-3.5" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={ambientMuted ? 0 : Math.round(ambientVolume * 100)}
                    aria-label={t.focusMusicVolumeLabel}
                    onChange={(e) => {
                      const val = Number(e.target.value) / 100;
                      setAmbientVolume(val);
                      if (val > 0 && ambientMuted) setAmbientMuted(false);
                    }}
                    className="h-1.5 flex-1 cursor-pointer accent-indigo-600"
                  />
                  <span
                    className={`font-mono-num w-8 text-right text-[11px] ${
                      isStrictLockedScreen ? 'text-slate-400' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {ambientMuted ? 0 : Math.round(ambientVolume * 100)}%
                  </span>
                </div>
              </>
            ) : (
              <div className="space-y-3">
                {/* Curated Study Stations + User-Saved YouTube Music Links */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[11px] font-medium ${
                        isStrictLockedScreen
                          ? 'text-slate-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {t.ytMusicPresetsLabel}
                    </span>
                    {!running && (
                      <a
                        href="https://music.youtube.com"
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`inline-flex items-center gap-1 text-[11px] font-medium transition-colors ${
                          isStrictLockedScreen
                            ? 'text-rose-400 hover:text-rose-300'
                            : 'text-rose-600 hover:text-rose-700 dark:text-rose-400 dark:hover:text-rose-300'
                        }`}
                      >
                        <span>{t.ytMusicBrowseLink}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {[...savedYtPresets, ...CURATED_YT_MUSIC_PRESETS].map((preset) => {
                      const isSelected = activeYtPreset.id === preset.id;
                      const isActivePlaying = isSelected && ytPlaying;
                      const presetTitle = lang === 'hi' ? preset.titleHi : preset.titleEn;
                      const presetSub = lang === 'hi' ? preset.subtitleHi : preset.subtitleEn;

                      return (
                        <div
                          key={preset.id}
                          className={`group flex items-center gap-1 rounded-md border transition-colors ${
                            isActivePlaying
                              ? isStrictLockedScreen
                                ? 'border-rose-500/70 bg-rose-950/50 text-rose-100'
                                : 'border-rose-500 bg-rose-50 text-rose-900 dark:border-rose-500/70 dark:bg-rose-950/50 dark:text-rose-100'
                              : isSelected
                                ? isStrictLockedScreen
                                  ? 'border-slate-600 bg-slate-800 text-slate-100'
                                  : 'border-slate-300 bg-white text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100'
                                : isStrictLockedScreen
                                  ? 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700 hover:text-white'
                                  : 'border-slate-200 bg-white/80 text-slate-700 hover:bg-white hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleSelectYtPreset(preset)}
                            className="flex min-h-[38px] min-w-0 flex-1 items-center gap-2 px-2.5 py-1.5 text-left"
                          >
                            <Play
                              className={`h-3 w-3 shrink-0 ${
                                isActivePlaying
                                  ? 'fill-rose-500 text-rose-500'
                                  : isStrictLockedScreen
                                    ? 'text-slate-400'
                                    : 'text-slate-400 dark:text-slate-500'
                              }`}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-xs font-medium">{presetTitle}</div>
                              {presetSub && (
                                <div
                                  className={`truncate text-[10px] ${
                                    isActivePlaying
                                      ? isStrictLockedScreen
                                        ? 'text-rose-200/80'
                                        : 'text-rose-700/80 dark:text-rose-200/80'
                                      : isStrictLockedScreen
                                        ? 'text-slate-400'
                                        : 'text-slate-500 dark:text-slate-400'
                                  }`}
                                >
                                  {presetSub}
                                </div>
                              )}
                            </div>
                          </button>

                          {preset.isCustom && (
                            <button
                              type="button"
                              onClick={() => handleDeleteSavedYtPreset(preset.id)}
                              aria-label={t.ytMusicDeleteSavedAria}
                              className={`mr-1 flex h-6 w-6 shrink-0 items-center justify-center rounded transition-colors ${
                                isStrictLockedScreen
                                  ? 'text-slate-400 hover:bg-slate-800 hover:text-rose-300'
                                  : 'text-slate-400 hover:bg-rose-100 hover:text-rose-700 dark:hover:bg-rose-950/70 dark:hover:text-rose-300'
                              }`}
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Paste Any music.youtube.com Song or Playlist Link */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSubmitYtUrl(false);
                  }}
                  className="space-y-1.5"
                >
                  <div className="flex items-center gap-1.5">
                    <div className="relative flex-1">
                      <Link2
                        className={`pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 ${
                          isStrictLockedScreen ? 'text-slate-500' : 'text-slate-400'
                        }`}
                      />
                      <input
                        type="text"
                        inputMode="url"
                        value={ytUrlInput}
                        onChange={(e) => {
                          setYtUrlInput(e.target.value);
                          if (ytUrlError) setYtUrlError(null);
                        }}
                        placeholder={t.ytMusicUrlPlaceholder}
                        className={`w-full rounded-md border py-1.5 pl-8 pr-2.5 text-xs focus:outline-none ${
                          isStrictLockedScreen
                            ? 'border-slate-700 bg-slate-900 text-slate-100 placeholder:text-slate-500 focus:border-rose-500'
                            : 'border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:border-rose-500 dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-100 dark:placeholder:text-slate-500'
                        }`}
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={!ytUrlInput.trim()}
                      className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-md bg-rose-600 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
                    >
                      <Play className="h-3 w-3" />
                      {t.ytMusicPlayUrlBtn}
                    </button>
                  </div>

                  {ytUrlInput.trim().length > 0 && (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={ytLabelInput}
                        onChange={(e) => setYtLabelInput(e.target.value)}
                        maxLength={48}
                        placeholder={t.ytMusicLabelPlaceholder}
                        className={`flex-1 rounded-md border px-2.5 py-1.5 text-xs focus:outline-none ${
                          isStrictLockedScreen
                            ? 'border-slate-700 bg-slate-900 text-slate-100 placeholder:text-slate-500 focus:border-rose-500'
                            : 'border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:border-rose-500 dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-100 dark:placeholder:text-slate-500'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => handleSubmitYtUrl(true)}
                        className={`inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                          isStrictLockedScreen
                            ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                        }`}
                      >
                        <Plus className="h-3 w-3" />
                        {t.ytMusicSaveTrackBtn}
                      </button>
                    </div>
                  )}

                  {ytUrlError && (
                    <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                      {ytUrlError}
                    </p>
                  )}
                </form>

                {/* Embedded YouTube Music Player (Stays Mounted in Mini Mode so Audio Continues Uninterrupted) */}
                {ytPlaying &&
                  (() => {
                    const embedUrl = buildYouTubeMusicEmbedUrl({
                      videoId: activeYtPreset.videoId,
                      playlistId: activeYtPreset.playlistId,
                      autoplay: true,
                    });
                    if (!embedUrl) return null;
                    const activeTitle =
                      lang === 'hi' ? activeYtPreset.titleHi : activeYtPreset.titleEn;

                    return (
                      <div
                        className={`overflow-hidden rounded-lg border ${
                          isStrictLockedScreen
                            ? 'border-slate-800 bg-slate-900/90'
                            : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-950/80'
                        }`}
                      >
                        <div
                          className={`flex items-center justify-between gap-2 px-2.5 py-1.5 text-[11px] ${
                            ytMiniPlayer
                              ? ''
                              : isStrictLockedScreen
                                ? 'border-b border-slate-800'
                                : 'border-b border-slate-100 dark:border-slate-800'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-rose-500" />
                            <span
                              className={`shrink-0 font-medium ${
                                isStrictLockedScreen
                                  ? 'text-rose-300'
                                  : 'text-rose-700 dark:text-rose-300'
                              }`}
                            >
                              {t.ytMusicNowPlaying}:
                            </span>
                            <span className="truncate font-semibold">{activeTitle}</span>
                          </div>

                          <button
                            type="button"
                            onClick={() => setYtMiniPlayer((prev) => !prev)}
                            className={`inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                              isStrictLockedScreen
                                ? 'text-slate-300 hover:bg-slate-800 hover:text-white'
                                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                            }`}
                          >
                            {ytMiniPlayer ? (
                              <>
                                <ChevronDown className="h-3 w-3" />
                                {t.ytMusicShowPlayer}
                              </>
                            ) : (
                              <>
                                <ChevronUp className="h-3 w-3" />
                                {t.ytMusicHidePlayer}
                              </>
                            )}
                          </button>
                        </div>

                        <div
                          className={
                            ytMiniPlayer
                              ? 'pointer-events-none h-0 overflow-hidden opacity-0'
                              : 'h-[176px] w-full bg-black'
                          }
                        >
                          <iframe
                            ref={ytIframeRef}
                            key={embedUrl}
                            src={embedUrl}
                            title={`YouTube Music — ${activeTitle}`}
                            className="h-[176px] w-full border-0"
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                          />
                        </div>
                      </div>
                    );
                  })()}

                {/* Strict Lock Compatibility Tip */}
                <p
                  className={`text-[11px] leading-relaxed ${
                    isStrictLockedScreen ? 'text-slate-400' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {t.ytMusicStrictSafeHint}
                </p>
              </div>
            )}
          </div>

          {/* Active Strict Mode Rules & DND Tip */}
          {isStrictLockedScreen && (
            <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-950/70 p-3.5 text-xs text-slate-300">
              <p className="leading-relaxed">{t.strictFocusRuleHint}</p>
              <p className="flex items-center gap-2 text-slate-400">
                <BellOff className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span>{t.strictFocusDndTip}</span>
              </p>
            </div>
          )}

          {/* Action Buttons */}
          {confirmExitOpen ? (
            <div className="space-y-3 rounded-lg border border-red-800/60 bg-red-950/60 p-4 text-center">
              <p className="text-xs leading-relaxed text-red-100">{t.strictFocusLeaveConfirm}</p>
              <div className="flex items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmExitOpen(false)}
                  className="min-h-[38px] rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap"
                >
                  {t.strictFocusKeepStudying}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmAbandon}
                  className="min-h-[38px] rounded-lg border border-red-400/50 bg-transparent px-4 py-2 text-xs font-medium text-red-200 hover:bg-red-900/60 whitespace-nowrap"
                >
                  {t.strictFocusAbandonBtn}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleStartOrToggle}
                className={`inline-flex min-h-[42px] items-center gap-2 rounded-lg px-5 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isStrictLockedScreen
                    ? 'border border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700'
                    : 'bg-blue-700 text-white hover:bg-blue-800'
                }`}
              >
                {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                {running ? t.timerPause : t.timerStart}
              </button>

              {!isStrictLockedScreen && (
                <button
                  type="button"
                  onClick={() => {
                    setRunning(false);
                    setSecondsLeft(totalSeconds);
                    setSessionCompleted(false);
                    setResetNotice(null);
                  }}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-4 w-4" />
                  {t.timerReset}
                </button>
              )}
            </div>
          )}

          {/* Mark Target Complete Button (if linked to an incomplete target) */}
          {target && !target.completed && !isStrictLockedScreen && (
            <div className="border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => {
                  onMarkComplete(target.id);
                  releaseSystemLocks();
                  onClose();
                }}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-800 transition-colors hover:bg-emerald-100 whitespace-nowrap"
              >
                <CheckCircle2 className="h-4 w-4" />
                {t.timerMarkDone}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
