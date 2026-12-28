import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  AlertCircle,
  Award,
  BellRing,
  BookOpen,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Cloud,
  Download,
  FileCheck2,
  Flame,
  Megaphone,
  Menu,
  Moon,
  PlayCircle,
  Plus,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  Target,
  Timer,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import type {
  AppView,
  BreakSessionLog,
  DailyStudyRecord,
  DoubtThread,
  FocusSessionLog,
  Language,
  LiveBreakTimerState,
  NoteAttachment,
  RecurringTemplate,
  StudyNote,
  StudyTarget,
  SubjectId,
  TargetPriority,
  TimeSlot,
  UserProfile,
} from './types';
import { UI_TEXT, getSubjectLabel } from './i18n';
import { deleteAttachmentBlobs } from './lib/noteAttachmentDb';
import {
  type BrowserNotificationPermission,
  DEFAULT_SLOT_TIMES,
  fireBrowserNotification,
  formatScheduledTime,
  getEffectiveScheduledTime,
  getNotificationPermissionState,
  hasBeenReminded,
  isTimeDueNow,
  loadRemindersEnabled,
  markTargetReminded,
  playReminderChime,
  requestBrowserNotificationPermission,
  saveRemindersEnabled,
} from './lib/studyReminders';
import {
  calculateStreakStats,
  createId,
  getLocalDateKey,
  loadInitialStudyState,
  saveDoubts,
  saveLanguage,
  saveNotes,
  saveRecords,
  saveTemplates,
} from './lib/studyStorage';
import {
  loadBreakSessions,
  loadFocusSessions,
  saveBreakSessions,
  saveFocusSessions,
} from './lib/focusBreakStorage';
import {
  playBreakCompleteSound,
  playTimerStartSound,
} from './lib/timerSoundEffects';
import { exportAppStateAsJson } from './lib/appBackup';
import { RoutineView } from './components/RoutineView';
import { SscPlan120View } from './components/SscPlan120View';
import { MockPlatformView } from './components/MockPlatformView';
import { GroupStudyView } from './components/GroupStudyView';
import { DisciplineView } from './components/DisciplineView';
import { ClassesView } from './components/ClassesView';
import { FocusBreakView } from './components/FocusBreakView';
import { StreakHistoryView } from './components/StreakHistoryView';
import { NotesView } from './components/NotesView';
import { DoubtSolverView } from './components/DoubtSolverView';
import { SettingsView } from './components/SettingsView';
import { TargetModal } from './components/TargetModal';
import { FocusTimerDrawer } from './components/FocusTimerDrawer';
import { OfflineIndicator } from './components/OfflineIndicator';
import { WATERMARK_TEXT } from './components/WatermarkOverlay';
import { WelcomeStartPage } from './components/WelcomeStartPage';
import {
  AuthOptionsModal,
  type AuthEmailMode,
  type AuthModalTab,
} from './components/AuthOptionsModal';
import { UserGreetingBanner } from './components/UserGreetingBanner';
import { ClickRippleEffect } from './components/ClickRippleEffect';
import {
  AppLaunchSplash,
  WebBrandLogo,
} from './components/ScreenTransitionEffects';
import {
  ThorThemeShiftOverlay,
  type ThorThemeShiftPayload,
} from './components/ThorThemeShiftOverlay';
import { type EvaluatedBadge, evaluateAndSyncBadges } from './lib/achievementBadges';
import { getEffectivePriority, getNextPriority } from './lib/smartSchedule';
import { loadUserProfile, saveUserProfile } from './lib/userProfile';
import {
  loadFlashcardDecks,
  saveFlashcardDecks,
  type FlashcardDeckMap,
} from './lib/flashcardsStorage';
import { loadSavedYtMusicPresets, saveSavedYtMusicPresets } from './lib/youtube';
import {
  auth,
  getAuthUserDisplayLabel,
  isNativeAndroidApp,
  isOwnerAdminUser,
  signInWithGoogleAccount,
  signOutGoogleAccount,
  syncNativeSystemBars,
} from './firebase';
import {
  DEFAULT_APP_CONFIG,
  subscribeGlobalAppConfig,
  subscribeOwnAdminControl,
  syncOwnDirectoryHeartbeat,
  type AdminUserControl,
  type GlobalAppConfig,
} from './lib/adminControl';
import {
  bootstrapUserCloudAccount,
  createCloudSyncTracker,
  readUnlockedBadgesLocal,
  subscribeUserCloudRealtime,
  syncBreakSessionsToCloud,
  syncDoubtsToCloud,
  syncFlashcardDecksToCloud,
  syncFocusSessionsToCloud,
  syncNotesToCloud,
  syncRecordsToCloud,
  syncTemplatesToCloud,
  syncUserAccountToCloud,
  writeUnlockedBadgesLocal,
  type CloudSyncTracker,
  type FullLocalAppState,
} from './lib/cloudSync';

const THEME_STORAGE_KEY = 'lakshyastudy_theme';

function loadInitialTheme(): 'light' | 'dark' {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function loadInitialView(): AppView {
  try {
    const view = new URLSearchParams(window.location.search).get('view');
    if (
      view === 'today' ||
      view === 'plan120' ||
      view === 'mock' ||
      view === 'groups' ||
      view === 'discipline' ||
      view === 'classes' ||
      view === 'focus' ||
      view === 'streak' ||
      view === 'notes' ||
      view === 'doubt' ||
      view === 'settings'
    ) {
      return view;
    }
  } catch {
    // ignore
  }
  return 'today';
}

export default function App() {
  const [initialState] = useState(() => loadInitialStudyState());
  const [userProfile, setUserProfile] = useState<UserProfile | null>(loadUserProfile);
  const [editingProfile, setEditingProfile] = useState(false);
  const [lang, setLang] = useState<Language>(initialState.language);
  const [theme, setTheme] = useState<'light' | 'dark'>(loadInitialTheme);
  const [activeView, setActiveView] = useState<AppView>(loadInitialView);
  const [mockExamFullscreen, setMockExamFullscreen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string>(() => getLocalDateKey());
  const [showLaunchSplash, setShowLaunchSplash] = useState(true);
  const [thorShift, setThorShift] = useState<ThorThemeShiftPayload | null>(null);
  const themeRef = useRef<'light' | 'dark'>(theme);
  const thorSwapTimerRef = useRef<number | null>(null);
  const thorEndTimerRef = useRef<number | null>(null);

  themeRef.current = theme;

  useEffect(() => {
    return () => {
      if (thorSwapTimerRef.current !== null) window.clearTimeout(thorSwapTimerRef.current);
      if (thorEndTimerRef.current !== null) window.clearTimeout(thorEndTimerRef.current);
    };
  }, []);

  const handleRequestTheme = useCallback((nextTheme: 'light' | 'dark') => {
    if (nextTheme === themeRef.current) return;

    if (thorSwapTimerRef.current !== null) {
      window.clearTimeout(thorSwapTimerRef.current);
      thorSwapTimerRef.current = null;
    }
    if (thorEndTimerRef.current !== null) {
      window.clearTimeout(thorEndTimerRef.current);
      thorEndTimerRef.current = null;
    }

    const payload: ThorThemeShiftPayload = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      targetTheme: nextTheme,
    };

    setThorShift(payload);

    // Flip the actual Light/Dark theme right on the Thanos Infinity Gauntlet snap (~48% of 2.65s)
    thorSwapTimerRef.current = window.setTimeout(() => {
      setTheme(nextTheme);
      thorSwapTimerRef.current = null;
    }, 1280);

    thorEndTimerRef.current = window.setTimeout(() => {
      setThorShift((current) =>
        current && current.id === payload.id ? null : current
      );
      thorEndTimerRef.current = null;
    }, 2720);
  }, []);

  const handleToggleTheme = useCallback(() => {
    handleRequestTheme(themeRef.current === 'dark' ? 'light' : 'dark');
  }, [handleRequestTheme]);

  const handleLaunchSplashDone = useCallback(() => {
    setShowLaunchSplash(false);
  }, []);

  const handleSwitchView = useCallback((nextView: AppView) => {
    setActiveView(nextView);
    if (nextView !== 'mock') setMockExamFullscreen(false);
    setMobileSidebarOpen(false);
    if (typeof window !== 'undefined' && window.scrollY > 120) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const [records, setRecords] = useState<Record<string, DailyStudyRecord>>(initialState.records);
  const [focusSessions, setFocusSessions] = useState<FocusSessionLog[]>(loadFocusSessions);
  const [breakSessions, setBreakSessions] = useState<BreakSessionLog[]>(loadBreakSessions);
  const [customPomodoroConfig, setCustomPomodoroConfig] = useState<{
    minutes: number;
    title: string;
    subject?: SubjectId;
  } | null>(null);
  const [breakTimer, setBreakTimer] = useState<LiveBreakTimerState>({
    plannedMinutes: 5,
    secondsLeft: 5 * 60,
    running: false,
    label: '',
    completedJustNow: false,
  });
  const [templates, setTemplates] = useState<RecurringTemplate[]>(initialState.templates);
  const [doubts, setDoubts] = useState<DoubtThread[]>(initialState.doubts);
  const [notes, setNotes] = useState<StudyNote[]>(initialState.notes);
  const [flashcardDecks, setFlashcardDecks] = useState<FlashcardDeckMap>(() =>
    loadFlashcardDecks()
  );

  // Firebase Auth + Google Multi-Device Cloud Sync State
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [cloudReady, setCloudReady] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [cloudToast, setCloudToast] = useState<{
    restored: boolean;
    email: string;
  } | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalInitialTab, setAuthModalInitialTab] = useState<AuthModalTab>('email');
  const [authModalInitialEmailMode, setAuthModalInitialEmailMode] =
    useState<AuthEmailMode>('signup');
  const [appConfig, setAppConfig] = useState<GlobalAppConfig>(DEFAULT_APP_CONFIG);
  const [ownControl, setOwnControl] = useState<AdminUserControl | null>(null);
  const [dismissedAnnouncementKey, setDismissedAnnouncementKey] = useState<string>('');
  const [fatalFirestoreError, setFatalFirestoreError] = useState<Error | null>(null);
  const cloudTrackerRef = useRef<CloudSyncTracker>(createCloudSyncTracker());
  const userInitiatedSignInRef = useRef(false);
  const lastDirectorySyncKeyRef = useRef('');

  const [targetModalOpen, setTargetModalOpen] = useState(false);
  const [noteCreateModalOpen, setNoteCreateModalOpen] = useState(false);
  const [editingTarget, setEditingTarget] = useState<StudyTarget | null>(null);
  const [timerOpen, setTimerOpen] = useState(false);
  const [timerTarget, setTimerTarget] = useState<StudyTarget | null>(null);
  const [remindersEnabled, setRemindersEnabled] = useState<boolean>(() => loadRemindersEnabled());
  const [notifPermission, setNotifPermission] = useState<BrowserNotificationPermission>(() =>
    getNotificationPermissionState()
  );
  const [activeReminder, setActiveReminder] = useState<{
    target: StudyTarget | null;
    title: string;
    body: string;
    scheduledTime: string;
  } | null>(null);
  const [doubtPrefill, setDoubtPrefill] = useState<{
    subject: SubjectId;
    question: string;
    autoOpenCamera?: boolean;
    key: number;
  } | null>(null);
  const [unlockedBadgeToast, setUnlockedBadgeToast] = useState<EvaluatedBadge | null>(null);
  const [youtubeNotesRequestKey, setYoutubeNotesRequestKey] = useState(0);
  const [youtubeNotesPrefillUrl, setYoutubeNotesPrefillUrl] = useState('');
  const [backupToast, setBackupToast] = useState<{
    filename: string;
    targets: number;
    notes: number;
  } | null>(null);
  const ambientPointerRef = React.useRef<HTMLDivElement | null>(null);

  // Keep latest local state accessible during async Google Auth cloud bootstrap without re-subscribing
  const latestLocalStateRef = useRef<FullLocalAppState>({
    profile: userProfile,
    language: lang,
    theme,
    remindersEnabled,
    unlockedBadges: readUnlockedBadgesLocal(),
    savedYtMusicPresets: loadSavedYtMusicPresets(),
    records,
    templates,
    notes,
    flashcardDecks,
    doubts,
    focusSessions,
    breakSessions,
  });
  latestLocalStateRef.current = {
    profile: userProfile,
    language: lang,
    theme,
    remindersEnabled,
    unlockedBadges: readUnlockedBadgesLocal(),
    savedYtMusicPresets: loadSavedYtMusicPresets(),
    records,
    templates,
    notes,
    flashcardDecks,
    doubts,
    focusSessions,
    breakSessions,
  };

  // Smooth, zero-re-render ambient pointer aura gliding behind frosted glass tiles on desktop
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const hasFinePointer = window.matchMedia?.('(pointer: fine)').matches;
    if (prefersReducedMotion || !hasFinePointer) return;

    let rafId = 0;
    let targetX = window.innerWidth * 0.5;
    let targetY = window.innerHeight * 0.35;
    let currentX = targetX;
    let currentY = targetY;
    let visible = false;

    const tick = () => {
      currentX += (targetX - currentX) * 0.1;
      currentY += (targetY - currentY) * 0.1;
      const el = ambientPointerRef.current;
      if (el) {
        el.style.transform = `translate3d(${currentX}px, ${currentY}px, 0)`;
        el.style.opacity = visible ? '1' : '0';
      }
      if (Math.abs(targetX - currentX) > 0.5 || Math.abs(targetY - currentY) > 0.5) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };

    const handleMove = (e: PointerEvent) => {
      targetX = e.clientX;
      targetY = e.clientY;
      visible = true;
      if (!rafId) rafId = window.requestAnimationFrame(tick);
    };

    const handleLeave = () => {
      visible = false;
      if (ambientPointerRef.current) {
        ambientPointerRef.current.style.opacity = '0';
      }
    };

    window.addEventListener('pointermove', handleMove, { passive: true });
    window.addEventListener('pointerleave', handleLeave);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerleave', handleLeave);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const t = UI_TEXT[lang];

  useEffect(() => {
    saveRecords(records);
  }, [records]);

  useEffect(() => {
    saveTemplates(templates);
  }, [templates]);

  useEffect(() => {
    saveDoubts(doubts);
  }, [doubts]);

  useEffect(() => {
    saveNotes(notes);
  }, [notes]);

  useEffect(() => {
    saveFlashcardDecks(flashcardDecks);
  }, [flashcardDecks]);

  useEffect(() => {
    saveLanguage(lang);
    document.documentElement.lang = lang;
  }, [lang]);

  // 1. Firebase Auth state listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // 2. Cloud recovery bootstrap + real-time multi-device Firestore listeners
  const activeCloudUid = firebaseUser?.uid || null;
  const activeCloudName = firebaseUser?.displayName || null;
  const activeCloudEmail = getAuthUserDisplayLabel(firebaseUser);

  // Subscribe to global admin app config (sign-in toggles, feature switches, banners)
  useEffect(() => {
    const unsub = subscribeGlobalAppConfig((nextCfg) => {
      setAppConfig(nextCfg);
    });
    return () => unsub();
  }, []);

  // Subscribe to own admin moderation status (restricted / active)
  useEffect(() => {
    if (!authReady || !activeCloudUid) {
      setOwnControl(null);
      return;
    }
    const unsub = subscribeOwnAdminControl(activeCloudUid, (nextCtrl) => {
      setOwnControl(nextCtrl);
    });
    return () => unsub();
  }, [authReady, activeCloudUid]);

  useEffect(() => {
    if (!authReady || !activeCloudUid) {
      setCloudReady(false);
      setCloudSyncing(false);
      return;
    }

    let cancelled = false;
    let unsubscribeRealtime: (() => void) | null = null;
    const tracker = createCloudSyncTracker();
    cloudTrackerRef.current = tracker;
    setCloudReady(false);
    setCloudSyncing(true);

    (async () => {
      try {
        const result = await bootstrapUserCloudAccount(
          activeCloudUid,
          activeCloudName,
          latestLocalStateRef.current,
          tracker
        );
        if (cancelled) return;

        // Apply recovered/merged state across all modules
        const s = result.state;
        if (s.profile) {
          saveUserProfile(s.profile);
          setUserProfile(s.profile);
          setEditingProfile(false);
        } else if (userProfile && !s.profile) {
          // Different account signed in without profile yet -> let user pick exam
          setUserProfile(null);
        }
        setLang(s.language);
        setTheme(s.theme);
        setRemindersEnabled(s.remindersEnabled);
        writeUnlockedBadgesLocal(s.unlockedBadges);
        saveSavedYtMusicPresets(s.savedYtMusicPresets);
        setRecords(s.records);
        setTemplates(s.templates);
        setNotes(s.notes);
        setFlashcardDecks(s.flashcardDecks);
        setDoubts(s.doubts);
        setFocusSessions(s.focusSessions);
        setBreakSessions(s.breakSessions);

        if (userInitiatedSignInRef.current) {
          userInitiatedSignInRef.current = false;
          setCloudToast({ restored: result.restored, email: activeCloudEmail });
        }

        // Attach real-time multi-device listeners
        unsubscribeRealtime = subscribeUserCloudRealtime(
          activeCloudUid,
          activeCloudName,
          tracker,
          {
            onAccountUpdate: (account) => {
              if (account.profile) {
                saveUserProfile(account.profile);
                setUserProfile(account.profile);
              }
              setLang(account.language);
              setTheme(account.theme);
              setRemindersEnabled(account.remindersEnabled);
              writeUnlockedBadgesLocal(account.unlockedBadges);
              saveSavedYtMusicPresets(account.savedYtMusicPresets);
            },
            onRecordsUpdate: (nextRecords) => setRecords(nextRecords),
            onTemplatesUpdate: (nextTemplates) => setTemplates(nextTemplates),
            onNotesUpdate: (nextNotes) => setNotes(nextNotes),
            onDecksUpdate: (nextDecks) => setFlashcardDecks(nextDecks),
            onDoubtsUpdate: (nextDoubts) => setDoubts(nextDoubts),
            onFocusUpdate: (nextFocus) => setFocusSessions(nextFocus),
            onBreakUpdate: (nextBreaks) => setBreakSessions(nextBreaks),
            onSyncActivity: () => {
              setCloudSyncing(false);
            },
          }
        );

        setCloudReady(true);
        setCloudSyncing(false);
      } catch (err) {
        if (cancelled) return;
        setCloudSyncing(false);
        setFatalFirestoreError(err instanceof Error ? err : new Error(String(err)));
      }
    })();

    return () => {
      cancelled = true;
      if (unsubscribeRealtime) {
        unsubscribeRealtime();
      }
      setCloudReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, activeCloudUid]);

  // 3. Debounced (1s) diff-based outbound sync to Google Cloud Firestore (zero no-op writes)
  useEffect(() => {
    if (!cloudReady || !activeCloudUid) return;
    const timer = window.setTimeout(async () => {
      const tracker = cloudTrackerRef.current;
      if (!tracker.userDocExists) return;
      setCloudSyncing(true);
      try {
        await Promise.all([
          syncUserAccountToCloud(
            activeCloudUid,
            {
              profile: userProfile,
              language: lang,
              theme,
              remindersEnabled,
              unlockedBadges: readUnlockedBadgesLocal(),
              savedYtMusicPresets: loadSavedYtMusicPresets(),
            },
            tracker,
            activeCloudName
          ),
          syncRecordsToCloud(activeCloudUid, records, tracker),
          syncTemplatesToCloud(activeCloudUid, templates, tracker),
          syncNotesToCloud(activeCloudUid, notes, tracker),
          syncFlashcardDecksToCloud(activeCloudUid, flashcardDecks, tracker),
          syncDoubtsToCloud(activeCloudUid, doubts, tracker),
          syncFocusSessionsToCloud(activeCloudUid, focusSessions, tracker),
          syncBreakSessionsToCloud(activeCloudUid, breakSessions, tracker),
        ]);
      } catch (err) {
        setFatalFirestoreError(err instanceof Error ? err : new Error(String(err)));
      } finally {
        setCloudSyncing(false);
      }
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [
    cloudReady,
    activeCloudUid,
    activeCloudName,
    userProfile,
    lang,
    theme,
    remindersEnabled,
    records,
    templates,
    notes,
    flashcardDecks,
    doubts,
    focusSessions,
    breakSessions,
  ]);

  useEffect(() => {
    if (!cloudToast) return;
    const timer = window.setTimeout(() => setCloudToast(null), 6000);
    return () => window.clearTimeout(timer);
  }, [cloudToast]);

  const handleGoogleSignIn = useCallback(async () => {
    setAuthError(null);
    setAuthBusy(true);
    userInitiatedSignInRef.current = true;
    try {
      await signInWithGoogleAccount();
    } catch (err: unknown) {
      userInitiatedSignInRef.current = false;
      const coded = err as { code?: string; message?: string; statusCode?: number; sha1?: string };
      const code = coded?.code || '';
      const detail = coded?.message || '';
      const sha1Suffix = coded?.sha1 ? `\nPackage: com.lakshyastudy.app\nSHA-1: ${coded.sha1}` : '';

      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError(UI_TEXT[lang].googleAuthPopupClosed);
      } else if (code === 'auth/network-request-failed') {
        setAuthError(
          lang === 'hi'
            ? 'इंटरनेट कनेक्शन की समस्या आई। कृपया नेटवर्क जाँचकर फिर से प्रयास करें।'
            : 'Network error during Google sign-in. Please check your connection and try again.'
        );
      } else if (code === 'native/sha1-missing') {
        const codeTag = typeof coded?.statusCode === 'number' ? ` (code ${coded.statusCode})` : '';
        setAuthError(`${UI_TEXT[lang].googleAuthApkSha1Error}${codeTag}${sha1Suffix}`);
      } else if (code === 'native/no-token') {
        setAuthError(
          `${detail || 'Google did not return an ID token.'}${sha1Suffix}`
        );
      } else if (code === 'native/play-services-unavailable' || code === 'native/in-progress') {
        setAuthError(detail || UI_TEXT[lang].googleAuthApkGenericError);
      } else if (isNativeAndroidApp()) {
        const codeTag = code ? ` [${code}]` : '';
        setAuthError(
          `${detail || UI_TEXT[lang].googleAuthApkGenericError}${codeTag}${sha1Suffix}`
        );
      } else {
        setAuthError(UI_TEXT[lang].googleAuthGenericError);
      }
    } finally {
      setAuthBusy(false);
    }
  }, [lang]);

  const handleGoogleSignOut = useCallback(async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      await signOutGoogleAccount();
      setCloudReady(false);
      setCloudSyncing(false);
    } catch {
      setAuthError(UI_TEXT[lang].googleAuthGenericError);
    } finally {
      setAuthBusy(false);
    }
  }, [lang]);

  const handleOpenAuthModal = useCallback(
    (initialTab: AuthModalTab = 'email', emailMode: AuthEmailMode = 'signup') => {
      setAuthError(null);
      setAuthModalInitialTab(initialTab);
      setAuthModalInitialEmailMode(emailMode);
      setAuthModalOpen(true);
    },
    []
  );

  const handleSaveProfilePartial = useCallback(
    (partial: { name?: string; photoDataUrl?: string; phoneNumber?: string }) => {
      setUserProfile((prev) => {
        const next: UserProfile = {
          name: partial.name?.trim() || prev?.name || '',
          targetExam: prev?.targetExam || '',
          ...(partial.photoDataUrl !== undefined
            ? partial.photoDataUrl
              ? { photoDataUrl: partial.photoDataUrl }
              : {}
            : prev?.photoDataUrl
              ? { photoDataUrl: prev.photoDataUrl }
              : {}),
          ...(partial.phoneNumber !== undefined
            ? partial.phoneNumber
              ? { phoneNumber: partial.phoneNumber }
              : {}
            : prev?.phoneNumber
              ? { phoneNumber: prev.phoneNumber }
              : {}),
          updatedAt: new Date().toISOString(),
        };
        if (next.name && next.targetExam) {
          saveUserProfile(next);
        } else {
          setEditingProfile(true);
        }
        return next;
      });
    },
    []
  );

  const handleAuthModalSignedIn = useCallback(() => {
    setAuthError(null);
    userInitiatedSignInRef.current = true;
  }, []);

  useEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', isDark ? '#060B16' : '#EEF3FB');
    }
    syncNativeSystemBars(isDark);
  }, [theme]);

  useEffect(() => {
    saveRemindersEnabled(remindersEnabled);
  }, [remindersEnabled]);

  // Scheduled Study Session Reminder Scheduler (runs every 15s for today's incomplete targets)
  useEffect(() => {
    if (!remindersEnabled) return;

    const checkDueTargets = () => {
      const todayKey = getLocalDateKey();
      const todayTargets = records[todayKey]?.targets || [];
      const now = new Date();

      for (const item of todayTargets) {
        if (item.completed) continue;
        const sched = getEffectiveScheduledTime(item);
        if (!isTimeDueNow(sched, now)) continue;
        if (hasBeenReminded(todayKey, item.id, sched)) continue;

        markTargetReminded(todayKey, item.id, sched);
        const subj = getSubjectLabel(item.subject, lang, true);
        const readableTime = formatScheduledTime(sched, lang);
        const notifTitle =
          lang === 'hi'
            ? `स्टडी रिमाइंडर (${readableTime})`
            : `Study Reminder (${readableTime})`;
        const notifBody =
          lang === 'hi'
            ? `${subj}: ${item.title} (${item.durationMinutes} मिनट) — अभी पूरा नहीं हुआ है।`
            : `${subj}: ${item.title} (${item.durationMinutes} min) — still incomplete.`;

        fireBrowserNotification(notifTitle, notifBody, `study-reminder-${todayKey}-${item.id}`);
        playReminderChime();
        setActiveReminder({
          target: item,
          title: notifTitle,
          body: notifBody,
          scheduledTime: sched,
        });
        break;
      }
    };

    checkDueTargets();
    const intervalId = window.setInterval(checkDueTargets, 15000);
    return () => window.clearInterval(intervalId);
  }, [records, remindersEnabled, lang]);

  const stats = useMemo(
    () => calculateStreakStats(records, focusSessions),
    [records, focusSessions]
  );

  // Sync admin directory entry (profile photo, contact email/phone, provider, platform, study totals)
  useEffect(() => {
    if (!authReady || !firebaseUser) {
      lastDirectorySyncKeyRef.current = '';
      return;
    }
    const displayName = (userProfile?.name || firebaseUser.displayName || (firebaseUser.isAnonymous ? 'Guest Student' : 'Student')).trim();
    const targetExam = (userProfile?.targetExam || '').trim();
    const profilePhoneNumber = (userProfile?.phoneNumber || '').trim();
    const photoDataUrl = userProfile?.photoDataUrl || '';
    const photoSig = photoDataUrl ? `${photoDataUrl.length}:${photoDataUrl.slice(-16)}` : '';
    const syncKey = `${firebaseUser.uid}|${displayName}|${targetExam}|${profilePhoneNumber}|${photoSig}|${lang}|${stats.totalStudyMinutes}|${stats.currentStreak}`;
    if (syncKey === lastDirectorySyncKeyRef.current) return;

    const timer = window.setTimeout(() => {
      lastDirectorySyncKeyRef.current = syncKey;
      syncOwnDirectoryHeartbeat({
        user: firebaseUser,
        displayName,
        targetExam,
        language: lang,
        totalStudyMinutes: stats.totalStudyMinutes,
        currentStreak: stats.currentStreak,
        profilePhoneNumber,
        photoDataUrl,
      }).catch(() => {
        // Non-blocking telemetry sync
      });
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [
    authReady,
    firebaseUser,
    userProfile?.name,
    userProfile?.targetExam,
    userProfile?.phoneNumber,
    userProfile?.photoDataUrl,
    lang,
    stats.totalStudyMinutes,
    stats.currentStreak,
  ]);

  // Evaluate milestone badges and celebrate newly unlocked achievements
  useEffect(() => {
    const { newlyUnlocked } = evaluateAndSyncBadges(records, stats);
    if (newlyUnlocked.length > 0) {
      setUnlockedBadgeToast(newlyUnlocked[0]);
    }
  }, [records, stats]);

  useEffect(() => {
    if (!unlockedBadgeToast) return;
    const timer = window.setTimeout(() => setUnlockedBadgeToast(null), 6000);
    return () => window.clearTimeout(timer);
  }, [unlockedBadgeToast]);

  useEffect(() => {
    if (!backupToast) return;
    const timer = window.setTimeout(() => setBackupToast(null), 5500);
    return () => window.clearTimeout(timer);
  }, [backupToast]);

  const handleSaveUserProfile = useCallback((nextProfile: UserProfile) => {
    saveUserProfile(nextProfile);
    setUserProfile(nextProfile);
    setEditingProfile(false);
  }, []);

  const handleExportFullBackupJson = useCallback(() => {
    const { filename, payload } = exportAppStateAsJson({
      records,
      templates,
      notes,
      doubts,
      focusSessions,
      breakSessions,
      language: lang,
      theme,
      remindersEnabled,
      userProfile,
    });
    setBackupToast({
      filename,
      targets: payload.summary.totalTargetsCount,
      notes: payload.summary.notesCount,
    });
  }, [
    records,
    templates,
    notes,
    doubts,
    focusSessions,
    breakSessions,
    lang,
    theme,
    remindersEnabled,
    userProfile,
  ]);

  const handleToggleTarget = (dateKey: string, targetId: string) => {
    setRecords((prev) => {
      const existing = prev[dateKey] || { date: dateKey, targets: [] };
      const updatedTargets = existing.targets.map((item) =>
        item.id === targetId
          ? {
              ...item,
              completed: !item.completed,
              completedAt: !item.completed ? new Date().toISOString() : undefined,
            }
          : item
      );
      return {
        ...prev,
        [dateKey]: { ...existing, targets: updatedTargets },
      };
    });
  };

  const handleMarkCompleteById = (targetId: string) => {
    setRecords((prev) => {
      const existing = prev[selectedDate] || { date: selectedDate, targets: [] };
      const updatedTargets = existing.targets.map((item) =>
        item.id === targetId
          ? { ...item, completed: true, completedAt: new Date().toISOString() }
          : item
      );
      return {
        ...prev,
        [selectedDate]: { ...existing, targets: updatedTargets },
      };
    });
  };

  const handleDeleteTarget = (dateKey: string, targetId: string) => {
    setRecords((prev) => {
      const existing = prev[dateKey];
      if (!existing) return prev;
      return {
        ...prev,
        [dateKey]: {
          ...existing,
          targets: existing.targets.filter((item) => item.id !== targetId),
        },
      };
    });
  };

  const handleMoveTargetsToDate = (fromDateKey: string, toDateKey: string, targetIds: string[]) => {
    if (!targetIds.length || fromDateKey === toDateKey) return;
    const idSet = new Set(targetIds);
    const nowIso = new Date().toISOString();

    setRecords((prev) => {
      const sourceRecord = prev[fromDateKey];
      if (!sourceRecord) return prev;

      const movingTargets = sourceRecord.targets.filter(
        (item) => idSet.has(item.id) && !item.completed
      );
      if (movingTargets.length === 0) return prev;

      const remainingSourceTargets = sourceRecord.targets.filter(
        (item) => !(idSet.has(item.id) && !item.completed)
      );

      const destRecord = prev[toDateKey] || { date: toDateKey, targets: [] };
      const existingTitles = new Set(
        destRecord.targets.map((item) => item.title.trim().toLowerCase())
      );

      const additions: StudyTarget[] = [];
      for (const item of movingTargets) {
        const normalized = item.title.trim().toLowerCase();
        if (!existingTitles.has(normalized)) {
          existingTitles.add(normalized);
          additions.push({
            ...item,
            id: createId('tgt'),
            completed: false,
            completedAt: undefined,
            createdAt: nowIso,
          });
        }
      }

      return {
        ...prev,
        [fromDateKey]: { ...sourceRecord, targets: remainingSourceTargets },
        [toDateKey]: { ...destRecord, targets: [...additions, ...destRecord.targets] },
      };
    });
  };

  const handleQuickAddTarget = (
    dateKey: string,
    title: string,
    subject: SubjectId,
    priority: TargetPriority = 'medium'
  ) => {
    const newTarget: StudyTarget = {
      id: createId('tgt'),
      title,
      subject,
      timeSlot: 'morning',
      scheduledTime: DEFAULT_SLOT_TIMES.morning,
      durationMinutes: 30,
      priority,
      completed: false,
      createdAt: new Date().toISOString(),
    };
    setRecords((prev) => {
      const existing = prev[dateKey] || { date: dateKey, targets: [] };
      return {
        ...prev,
        [dateKey]: {
          ...existing,
          targets: [newTarget, ...existing.targets],
        },
      };
    });
  };

  const handleApplySmartSchedule = (dateKey: string, updatedTargets: StudyTarget[]) => {
    setRecords((prev) => {
      const existing = prev[dateKey] || { date: dateKey, targets: [] };
      return {
        ...prev,
        [dateKey]: {
          ...existing,
          targets: updatedTargets,
        },
      };
    });
  };

  const handleCycleTargetPriority = (dateKey: string, targetId: string) => {
    setRecords((prev) => {
      const existing = prev[dateKey];
      if (!existing) return prev;
      return {
        ...prev,
        [dateKey]: {
          ...existing,
          targets: existing.targets.map((item) =>
            item.id === targetId
              ? { ...item, priority: getNextPriority(getEffectivePriority(item)) }
              : item
          ),
        },
      };
    });
  };

  const handleSaveTargetModal = (data: {
    title: string;
    subject: SubjectId;
    timeSlot: TimeSlot;
    scheduledTime: string;
    durationMinutes: number;
    priority: TargetPriority;
    notes: string;
    repeatDaily: boolean;
  }) => {
    const nowIso = new Date().toISOString();

    if (editingTarget) {
      setRecords((prev) => {
        const existing = prev[selectedDate] || { date: selectedDate, targets: [] };
        return {
          ...prev,
          [selectedDate]: {
            ...existing,
            targets: existing.targets.map((item) =>
              item.id === editingTarget.id
                ? {
                    ...item,
                    title: data.title,
                    subject: data.subject,
                    timeSlot: data.timeSlot,
                    scheduledTime: data.scheduledTime,
                    durationMinutes: data.durationMinutes,
                    priority: data.priority,
                    notes: data.notes || undefined,
                  }
                : item
            ),
          },
        };
      });
      setEditingTarget(null);
      return;
    }

    let recurringTemplateId: string | undefined;
    if (data.repeatDaily) {
      const newTemplate: RecurringTemplate = {
        id: createId('tpl'),
        title: data.title,
        subject: data.subject,
        timeSlot: data.timeSlot,
        scheduledTime: data.scheduledTime,
        durationMinutes: data.durationMinutes,
        priority: data.priority,
        notes: data.notes || undefined,
        active: true,
        createdAt: nowIso,
      };
      recurringTemplateId = newTemplate.id;
      setTemplates((prev) => [newTemplate, ...prev]);
    }

    const newTarget: StudyTarget = {
      id: createId('tgt'),
      title: data.title,
      subject: data.subject,
      timeSlot: data.timeSlot,
      scheduledTime: data.scheduledTime,
      durationMinutes: data.durationMinutes,
      priority: data.priority,
      notes: data.notes || undefined,
      completed: false,
      recurringTemplateId,
      createdAt: nowIso,
    };

    setRecords((prev) => {
      const existing = prev[selectedDate] || { date: selectedDate, targets: [] };
      return {
        ...prev,
        [selectedDate]: {
          ...existing,
          targets: [newTarget, ...existing.targets],
        },
      };
    });
  };

  const handleEnableBrowserNotifications = async () => {
    const result = await requestBrowserNotificationPermission();
    setNotifPermission(result);
    setRemindersEnabled(true);
  };

  const handleSendTestReminder = () => {
    const todayKey = getLocalDateKey();
    const firstPending = (records[todayKey]?.targets || []).find((item) => !item.completed) || null;
    const sched = firstPending ? getEffectiveScheduledTime(firstPending) : '18:00';
    const readableTime = formatScheduledTime(sched, lang);
    const title =
      lang === 'hi'
        ? `स्टडी रिमाइंडर (${readableTime})`
        : `Study Reminder (${readableTime})`;
    const body = firstPending
      ? lang === 'hi'
        ? `${getSubjectLabel(firstPending.subject, lang, true)}: ${firstPending.title} (${firstPending.durationMinutes} मिनट)`
        : `${getSubjectLabel(firstPending.subject, lang, true)}: ${firstPending.title} (${firstPending.durationMinutes} min)`
      : lang === 'hi'
        ? 'यह आपका टेस्ट स्टडी रिमाइंडर है — निर्धारित समय पर आपको इसी तरह अलर्ट मिलेगा।'
        : 'This is a test study reminder — you will be alerted like this at your allocated study times.';

    fireBrowserNotification(title, body, `study-test-${Date.now()}`);
    playReminderChime();
    setActiveReminder({
      target: firstPending,
      title,
      body,
      scheduledTime: sched,
    });
  };

  const handleDeleteTemplate = (templateId: string) => {
    setTemplates((prev) => prev.filter((tpl) => tpl.id !== templateId));
  };

  const handleAskAiAboutTarget = (target: StudyTarget) => {
    const prompt =
      lang === 'hi'
        ? `मुझे इस टॉपिक में मदद चाहिए: ${target.title}`
        : `I need help with this study target: ${target.title}`;
    setDoubtPrefill({
      subject: target.subject,
      question: prompt,
      autoOpenCamera: false,
      key: Date.now(),
    });
    handleSwitchView('doubt');
  };

  const handleOpenCameraDoubt = () => {
    setDoubtPrefill({
      subject: 'math',
      question: '',
      autoOpenCamera: true,
      key: Date.now(),
    });
    handleSwitchView('doubt');
  };

  const handleCreatePersonalNote = (data: {
    title: string;
    content: string;
    subject: SubjectId;
    attachments: NoteAttachment[];
  }) => {
    const nowIso = new Date().toISOString();
    const newNote: StudyNote = {
      id: createId('note'),
      title: data.title,
      content: data.content,
      subject: data.subject,
      source: 'personal',
      attachments: data.attachments.length > 0 ? data.attachments : undefined,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    setNotes((prev) => [newNote, ...prev]);
  };

  const handleSaveAiAnswerToNotes = (data: {
    title: string;
    content: string;
    subject: SubjectId;
    attachments?: NoteAttachment[];
  }): string => {
    const nowIso = new Date().toISOString();
    const id = createId('note');
    const newNote: StudyNote = {
      id,
      title: data.title,
      content: data.content,
      subject: data.subject,
      source: 'ai',
      attachments: data.attachments && data.attachments.length > 0 ? data.attachments : undefined,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    setNotes((prev) => [newNote, ...prev]);
    return id;
  };

  const handleOpenYoutubeNotes = (prefillUrl = '') => {
    setYoutubeNotesPrefillUrl(prefillUrl);
    handleSwitchView('notes');
    setYoutubeNotesRequestKey((k) => k + 1);
  };

  const handleUpdateNote = (
    id: string,
    data: {
      title: string;
      content: string;
      subject: SubjectId;
      attachments: NoteAttachment[];
    }
  ) => {
    const nowIso = new Date().toISOString();
    setNotes((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              title: data.title,
              content: data.content,
              subject: data.subject,
              attachments: data.attachments.length > 0 ? data.attachments : undefined,
              updatedAt: nowIso,
            }
          : item
      )
    );
  };

  const handleDeleteNote = (id: string) => {
    const target = notes.find((item) => item.id === id);
    if (target?.attachments?.length) {
      deleteAttachmentBlobs(target.attachments.map((a) => a.id));
    }
    setNotes((prev) => prev.filter((item) => item.id !== id));
  };

  const handleAskAiFromNote = (note: StudyNote) => {
    const snippet = (note.content || '').slice(0, 500);
    const prompt =
      lang === 'hi'
        ? `मेरे इस नोट के आधार पर इसे सरल भाषा में समझाओ और इससे जुड़े महत्वपूर्ण बिंदु बताओ:\n\nशीर्षक: ${note.title}${snippet ? `\n${snippet}` : ''}`
        : `Please explain this study note clearly and help me revise key points from it:\n\nTitle: ${note.title}${snippet ? `\n${snippet}` : ''}`;
    setDoubtPrefill({
      subject: note.subject,
      question: prompt,
      autoOpenCamera: false,
      key: Date.now(),
    });
    handleSwitchView('doubt');
  };

  useEffect(() => {
    saveFocusSessions(focusSessions);
  }, [focusSessions]);

  useEffect(() => {
    saveBreakSessions(breakSessions);
  }, [breakSessions]);

  const appendBreakSession = useCallback(
    (minutes: number, customLabel?: string) => {
      const safeMins = Math.max(1, Math.min(180, Math.round(minutes)));
      const resolvedLabel =
        (customLabel || '').trim() || (lang === 'hi' ? 'स्टडी ब्रेक' : 'Study Break');
      const newLog: BreakSessionLog = {
        id: createId('brk'),
        date: getLocalDateKey(),
        label: resolvedLabel,
        durationMinutes: safeMins,
        completedAt: new Date().toISOString(),
      };
      setBreakSessions((prev) => [newLog, ...prev]);
    },
    [lang]
  );

  // Live synchronized Break Timer tick (persists across Routine <-> Focus & Break tab switches)
  useEffect(() => {
    if (!breakTimer.running) return;
    const id = window.setInterval(() => {
      setBreakTimer((prev) => {
        if (!prev.running) return prev;
        if (prev.secondsLeft <= 1) {
          playBreakCompleteSound();
          return {
            ...prev,
            running: false,
            secondsLeft: prev.plannedMinutes * 60,
            completedJustNow: true,
          };
        }
        return { ...prev, secondsLeft: prev.secondsLeft - 1 };
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [breakTimer.running]);

  // Log completed Break Session automatically whenever countdown finishes
  const prevBreakCompletedRef = React.useRef<boolean>(false);
  useEffect(() => {
    if (breakTimer.completedJustNow && !prevBreakCompletedRef.current) {
      appendBreakSession(breakTimer.plannedMinutes, breakTimer.label);
    }
    prevBreakCompletedRef.current = breakTimer.completedJustNow;
  }, [breakTimer.completedJustNow, breakTimer.plannedMinutes, breakTimer.label, appendBreakSession]);

  const handlePomodoroComplete = useCallback(
    (session: {
      title: string;
      subject?: SubjectId;
      durationMinutes: number;
      strictMode: boolean;
    }) => {
      const newLog: FocusSessionLog = {
        id: createId('foc'),
        date: getLocalDateKey(),
        title: session.title,
        subject: session.subject,
        durationMinutes: Math.max(1, Math.round(session.durationMinutes)),
        strictMode: session.strictMode,
        completedAt: new Date().toISOString(),
      };
      setFocusSessions((prev) => [newLog, ...prev]);
    },
    []
  );

  const handleLaunchCustomPomodoro = (config: {
    minutes: number;
    title: string;
    subject?: SubjectId;
  }) => {
    setTimerTarget(null);
    setCustomPomodoroConfig(config);
    setTimerOpen(true);
  };

  const handleStartQuickBreak = (minutes: number) => {
    const safeMins = Math.max(1, Math.min(120, Math.round(minutes)));
    playTimerStartSound();
    setBreakTimer((prev) => ({
      ...prev,
      plannedMinutes: safeMins,
      secondsLeft: safeMins * 60,
      running: true,
      completedJustNow: false,
    }));
    handleSwitchView('focus');
  };

  const handleSelectBreakDuration = (minutes: number) => {
    const safeMins = Math.max(1, Math.min(120, Math.round(minutes)));
    setBreakTimer((prev) => ({
      ...prev,
      plannedMinutes: safeMins,
      secondsLeft: safeMins * 60,
      running: false,
      completedJustNow: false,
    }));
  };

  const handleChangeBreakLabel = (label: string) => {
    setBreakTimer((prev) => ({ ...prev, label }));
  };

  const handleToggleBreakRun = () => {
    if (!breakTimer.running) {
      playTimerStartSound();
    }
    setBreakTimer((prev) => ({
      ...prev,
      running: !prev.running,
      completedJustNow: false,
    }));
  };

  const handleResetBreak = () => {
    setBreakTimer((prev) => ({
      ...prev,
      running: false,
      secondsLeft: prev.plannedMinutes * 60,
      completedJustNow: false,
    }));
  };

  const handleFinishAndLogBreakNow = () => {
    const elapsedSec = Math.max(0, breakTimer.plannedMinutes * 60 - breakTimer.secondsLeft);
    const loggedMins = Math.max(1, Math.round(elapsedSec / 60));
    appendBreakSession(loggedMins, breakTimer.label);
    setBreakTimer((prev) => ({
      ...prev,
      running: false,
      secondsLeft: prev.plannedMinutes * 60,
      completedJustNow: false,
    }));
  };

  const handleLogManualBreak = (minutes: number, label: string) => {
    appendBreakSession(minutes, label);
  };

  const handleDeleteFocusLog = (id: string) => {
    setFocusSessions((prev) => prev.filter((item) => item.id !== id));
  };

  const handleDeleteBreakLog = (id: string) => {
    setBreakSessions((prev) => prev.filter((item) => item.id !== id));
  };

  const handleDismissBreakCompletedBanner = () => {
    setBreakTimer((prev) => ({ ...prev, completedJustNow: false }));
  };

  const handleLogClassWatchTime = useCallback(
    (session: { title: string; subject: SubjectId; durationMinutes: number }) => {
      const newLog: FocusSessionLog = {
        id: createId('cls'),
        date: getLocalDateKey(),
        title: session.title,
        subject: session.subject,
        durationMinutes: Math.max(1, Math.min(480, Math.round(session.durationMinutes))),
        strictMode: false,
        completedAt: new Date().toISOString(),
      };
      setFocusSessions((prev) => [newLog, ...prev]);
    },
    []
  );

  const handleBulkAddPlanTargets = useCallback(
    (batch: Record<string, StudyTarget[]>) => {
      const current = latestLocalStateRef.current.records;
      let addedTasks = 0;
      let affectedDays = 0;
      let nextRecords: Record<string, DailyStudyRecord> | null = null;

      for (const [dateKey, incomingTargets] of Object.entries(batch)) {
        if (!incomingTargets.length) continue;
        const existingRec = current[dateKey] || { date: dateKey, targets: [] };
        const existingIds = new Set(existingRec.targets.map((item) => item.id));
        const existingTitles = new Set(
          existingRec.targets.map((item) => item.title.trim().toLowerCase())
        );

        const additions: StudyTarget[] = [];
        for (const item of incomingTargets) {
          const normTitle = item.title.trim().toLowerCase();
          if (existingIds.has(item.id) || existingTitles.has(normTitle)) continue;
          existingIds.add(item.id);
          existingTitles.add(normTitle);
          additions.push(item);
        }

        if (additions.length > 0) {
          if (!nextRecords) nextRecords = { ...current };
          // Keep chronological order by scheduledTime inside each day
          const merged = [...existingRec.targets, ...additions].sort((a, b) =>
            (a.scheduledTime || '99:99').localeCompare(b.scheduledTime || '99:99')
          );
          nextRecords[dateKey] = {
            date: dateKey,
            targets: merged,
          };
          addedTasks += additions.length;
          affectedDays++;
        }
      }

      if (nextRecords) {
        setRecords(nextRecords);
      }

      return { addedTasks, affectedDays };
    },
    []
  );

  const navItems: Array<{
    id: AppView;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    activeTabClass: string;
    activeIconClass: string;
    activeBarClass: string;
  }> = [
    {
      id: 'today',
      label: t.navToday,
      shortLabel: t.navTodayShort,
      icon: CalendarCheck2,
      activeTabClass: 'text-blue-700 bg-blue-50/80',
      activeIconClass: 'text-blue-700',
      activeBarClass: 'bg-blue-700',
    },
    {
      id: 'plan120',
      label: t.navPlan120,
      shortLabel: t.navPlan120Short,
      icon: Target,
      activeTabClass: 'text-indigo-700 bg-indigo-50/80',
      activeIconClass: 'text-indigo-700',
      activeBarClass: 'bg-indigo-700',
    },
    {
      id: 'mock',
      label: t.navMock,
      shortLabel: t.navMockShort,
      icon: FileCheck2,
      activeTabClass: 'text-blue-800 bg-blue-50/90',
      activeIconClass: 'text-blue-700',
      activeBarClass: 'bg-blue-700',
    },
    {
      id: 'groups',
      label: t.navGroups,
      shortLabel: t.navGroupsShort,
      icon: Users,
      activeTabClass: 'text-cyan-800 bg-cyan-50/85',
      activeIconClass: 'text-cyan-700',
      activeBarClass: 'bg-cyan-700',
    },
    {
      id: 'discipline',
      label: t.navDiscipline,
      shortLabel: t.navDisciplineShort,
      icon: ShieldCheck,
      activeTabClass: 'text-emerald-800 bg-emerald-50/80',
      activeIconClass: 'text-emerald-700',
      activeBarClass: 'bg-emerald-700',
    },
    {
      id: 'classes',
      label: t.navClasses,
      shortLabel: t.navClassesShort,
      icon: PlayCircle,
      activeTabClass: 'text-rose-700 bg-rose-50/80',
      activeIconClass: 'text-rose-600',
      activeBarClass: 'bg-rose-600',
    },
    {
      id: 'focus',
      label: t.navFocus,
      shortLabel: t.navFocusShort,
      icon: Timer,
      activeTabClass: 'text-teal-800 bg-teal-50/80',
      activeIconClass: 'text-teal-700',
      activeBarClass: 'bg-teal-700',
    },
    {
      id: 'streak',
      label: t.navStreak,
      shortLabel: t.navStreakShort,
      icon: Flame,
      activeTabClass: 'text-amber-800 bg-amber-50/80',
      activeIconClass: 'text-amber-600',
      activeBarClass: 'bg-amber-600',
    },
    {
      id: 'notes',
      label: t.navNotes,
      shortLabel: t.navNotesShort,
      icon: BookOpen,
      activeTabClass: 'text-emerald-800 bg-emerald-50/80',
      activeIconClass: 'text-emerald-700',
      activeBarClass: 'bg-emerald-700',
    },
    {
      id: 'doubt',
      label: t.navDoubt,
      shortLabel: t.navDoubtShort,
      icon: Sparkles,
      activeTabClass: 'text-violet-800 bg-violet-50/80',
      activeIconClass: 'text-violet-700',
      activeBarClass: 'bg-violet-700',
    },
    {
      id: 'settings',
      label: t.navSettings,
      shortLabel: t.navSettingsShort,
      icon: Settings,
      activeTabClass: 'text-slate-900 bg-slate-100',
      activeIconClass: 'text-slate-800',
      activeBarClass: 'bg-slate-800',
    },
  ];

  const activeNavItem = navItems.find((item) => item.id === activeView) || navItems[0];
  const ActiveNavIcon = activeNavItem.icon;

  if (fatalFirestoreError) {
    throw fatalFirestoreError;
  }

  if (ownControl?.status === 'restricted' && !isOwnerAdminUser(firebaseUser)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4 dark:bg-slate-950">
        <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-7 text-center shadow-xl dark:border-rose-900/60 dark:bg-slate-900">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
            {lang === 'hi' ? 'आपका खाता अस्थायी रूप से सीमित है' : 'Account Temporarily Restricted'}
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            {lang === 'hi'
              ? 'एडमिन द्वारा आपके खाते की पहुँच अस्थायी रूप से रोकी गई है। कृपया अधिक जानकारी के लिए ऐप एडमिन से संपर्क करें।'
              : 'Access for this account has been temporarily restricted by the platform administrator.'}
          </p>
          <button
            type="button"
            disabled={authBusy}
            onClick={handleGoogleSignOut}
            className="mt-6 inline-flex min-h-[42px] items-center justify-center rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            {UI_TEXT[lang].googleSignOutBtn}
          </button>
        </div>
      </div>
    );
  }

  if (!userProfile || editingProfile) {
    return (
      <div className="relative min-h-screen text-[#0F172A]">
        {showLaunchSplash && (
          <AppLaunchSplash lang={lang} brand={t.brand} onFinished={handleLaunchSplashDone} />
        )}
        <ThorThemeShiftOverlay shift={thorShift} />
        <ClickRippleEffect />
        {/* Living Ambient Aurora Backdrop behind starting page */}
        <div className="ambient-backdrop" aria-hidden="true">
          <div className="ambient-orb ambient-orb-1" />
          <div className="ambient-orb ambient-orb-2" />
          <div className="ambient-orb ambient-orb-3" />
          <div ref={ambientPointerRef} className="ambient-pointer-glow" />
        </div>

        <WelcomeStartPage
          lang={lang}
          theme={theme}
          initialProfile={userProfile}
          isEditing={Boolean(userProfile && editingProfile)}
          googleUser={firebaseUser}
          authReady={authReady}
          authBusy={authBusy}
          authError={authError}
          appConfig={appConfig}
          onGoogleSignIn={handleGoogleSignIn}
          onOpenAuthModal={handleOpenAuthModal}
          onGoogleSignOut={handleGoogleSignOut}
          onToggleLanguage={() => setLang((prev) => (prev === 'hi' ? 'en' : 'hi'))}
          onToggleTheme={handleToggleTheme}
          onSubmitProfile={handleSaveUserProfile}
          onCancelEdit={userProfile ? () => setEditingProfile(false) : undefined}
        />

        <AuthOptionsModal
          isOpen={authModalOpen}
          lang={lang}
          initialTab={authModalInitialTab}
          initialEmailMode={authModalInitialEmailMode}
          appConfig={appConfig}
          googleBusy={authBusy}
          onGoogleSignIn={handleGoogleSignIn}
          onSaveProfilePartial={handleSaveProfilePartial}
          onClose={() => setAuthModalOpen(false)}
          onSignedIn={handleAuthModalSignedIn}
        />
      </div>
    );
  }

  return (
    <MotionConfig
      reducedMotion="user"
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
    >
    <div className="relative flex min-h-screen text-[#0F172A]">
      {showLaunchSplash && (
        <AppLaunchSplash lang={lang} brand={t.brand} onFinished={handleLaunchSplashDone} />
      )}
      <ThorThemeShiftOverlay shift={thorShift} />
      <ClickRippleEffect />

      {/* Living Ambient Aurora Backdrop behind all frosted glass tiles */}
      {!(activeView === 'mock' && mockExamFullscreen) && (
        <div className="ambient-backdrop" aria-hidden="true">
          <div className="ambient-orb ambient-orb-1" />
          <div className="ambient-orb ambient-orb-2" />
          <div className="ambient-orb ambient-orb-3" />
          <div ref={ambientPointerRef} className="ambient-pointer-glow" />
        </div>
      )}

      {/* Desktop & Tablet Fixed Left Sidebar with All Navigation Tabs */}
      {!(activeView === 'mock' && mockExamFullscreen) && (
      <aside className="glass-chrome-sidebar hidden md:sticky md:top-0 md:z-30 md:flex md:h-screen md:w-60 md:shrink-0 md:flex-col md:border-r lg:w-64">
        {/* Brand Header */}
        <div className="flex h-14 items-center overflow-visible border-b border-slate-200/60 px-3 lg:h-16 lg:px-4">
          <WebBrandLogo brand={t.brand} onClick={() => handleSwitchView('today')} />
        </div>

        {/* Left Navigation Tabs with Spring Active Highlight */}
        <nav
          aria-label="Primary Navigation"
          className="no-scrollbar flex-1 space-y-1 overflow-y-auto px-3 py-4"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <motion.button
                key={item.id}
                type="button"
                whileHover={{ x: 3 }}
                whileTap={{ scale: 0.97 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                onClick={() => handleSwitchView(item.id)}
                className={`relative flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold whitespace-nowrap ${
                  isActive
                    ? item.activeTabClass
                    : 'text-slate-600 hover:bg-slate-100/75 hover:text-slate-900'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="desktopLeftNavHighlight"
                    aria-hidden="true"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className={`pointer-events-none absolute inset-0 rounded-xl ${item.activeTabClass} -z-10 shadow-2xs`}
                  />
                )}
                {isActive && (
                  <motion.span
                    layoutId="desktopLeftNavIndicator"
                    aria-hidden="true"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className={`absolute left-0 top-2.5 bottom-2.5 w-1 rounded-r-full ${item.activeBarClass}`}
                  />
                )}
                <motion.span
                  animate={isActive ? { scale: [1, 1.18, 1] } : { scale: 1 }}
                  transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                  className="flex shrink-0 items-center justify-center"
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? item.activeIconClass : 'text-slate-400'
                    }`}
                  />
                </motion.span>
                <span className="truncate">{item.label}</span>
              </motion.button>
            );
          })}
        </nav>

        {/* Quiet Creator Attribution at bottom of Left Sidebar */}
        <div className="border-t border-slate-200/60 px-5 py-3.5">
          <p className="text-xs font-medium tracking-wide text-slate-500 select-none">
            {WATERMARK_TEXT}
          </p>
        </div>
      </aside>
      )}

      {/* Mobile Animated Left Drawer Sidebar (< md) */}
      <AnimatePresence>
        {mobileSidebarOpen && (
          <div className="fixed inset-0 z-50 flex md:hidden" role="dialog" aria-modal="true">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setMobileSidebarOpen(false)}
              className="fixed inset-0 bg-slate-950/45 backdrop-blur-xs"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 380, damping: 34 }}
              className="glass-chrome-sidebar relative z-10 flex h-full w-64 max-w-[82vw] flex-col border-r shadow-xl"
            >
              <div className="flex h-14 items-center justify-between overflow-visible border-b border-slate-200/60 px-3">
                <WebBrandLogo brand={t.brand} onClick={() => handleSwitchView('today')} compact />
                <button
                  type="button"
                  onClick={() => setMobileSidebarOpen(false)}
                  aria-label={t.closeCameraBtn}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <nav
                aria-label="Mobile Left Navigation"
                className="no-scrollbar flex-1 space-y-1 overflow-y-auto px-3 py-4"
              >
                {navItems.map((item, idx) => {
                  const Icon = item.icon;
                  const isActive = activeView === item.id;
                  return (
                    <motion.button
                      key={item.id}
                      type="button"
                      initial={{ opacity: 0, x: -12 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{
                        delay: idx * 0.025,
                        duration: 0.2,
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      whileTap={{ scale: 0.97 }}
                      onClick={() => handleSwitchView(item.id)}
                      className={`relative flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold whitespace-nowrap ${
                        isActive
                          ? `${item.activeTabClass} shadow-2xs`
                          : 'text-slate-600 hover:bg-slate-100/75 hover:text-slate-900'
                      }`}
                    >
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className={`absolute left-0 top-2.5 bottom-2.5 w-1 rounded-r-full ${item.activeBarClass}`}
                        />
                      )}
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          isActive ? item.activeIconClass : 'text-slate-400'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </motion.button>
                  );
                })}
              </nav>

              <div className="border-t border-slate-200/60 px-4 py-3.5">
                <p className="text-xs font-medium tracking-wide text-slate-500 select-none">
                  {WATERMARK_TEXT}
                </p>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Shell */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        {/* Clean Top Bar: Left Tab Trigger/Title — Right ONLY Theme Mode + Add Target */}
        {!(activeView === 'mock' && mockExamFullscreen) && (
        <header className="glass-chrome-header pt-safe-top sticky top-0 z-20 border-b">
          <div className="mx-auto flex h-14 max-w-[1320px] items-center justify-between gap-3 px-4 sm:px-6 lg:h-16 lg:px-8">
            {/* Left Zone: Mobile Left-Sidebar Trigger + Brand OR Desktop Active Tab Title */}
            <div className="flex min-w-0 items-center gap-2.5">
              <motion.button
                type="button"
                whileTap={{ scale: 0.92 }}
                onClick={() => setMobileSidebarOpen(true)}
                aria-label="Open Navigation Menu"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-white/80 text-slate-700 hover:bg-slate-100 hover:text-slate-900 md:hidden"
              >
                <Menu className="h-5 w-5" />
              </motion.button>

              <div className="md:hidden">
                <WebBrandLogo brand={t.brand} onClick={() => handleSwitchView('today')} compact />
              </div>

              {/* Desktop Animated Current Tab Title */}
              <div className="hidden md:flex md:items-center md:gap-2.5 min-w-0">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeView}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className="flex items-center gap-2.5 min-w-0"
                  >
                    <ActiveNavIcon className={`h-4 w-4 shrink-0 ${activeNavItem.activeIconClass}`} />
                    <h1 className="truncate text-sm font-bold tracking-tight text-slate-900 lg:text-base">
                      {activeNavItem.label}
                    </h1>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>

            {/* Right Zone: Active Streak Counter + Theme Mode Toggle + Add Target Button */}
            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              <motion.button
                type="button"
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.94 }}
                onClick={() => handleSwitchView('streak')}
                aria-label={`${t.summaryStreak}: ${stats.currentStreak} ${t.summaryDaysUnit}`}
                title={`${t.summaryStreak}: ${stats.currentStreak} ${t.summaryDaysUnit}`}
                className={`relative inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold shadow-2xs sm:min-h-[40px] sm:px-3 sm:py-2 whitespace-nowrap shrink-0 ${
                  stats.currentStreak > 0
                    ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-500/35 dark:bg-amber-950/45 dark:text-amber-300 dark:hover:bg-amber-900/50'
                    : 'border-slate-200/90 bg-white/85 text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700/70 dark:bg-slate-900/70 dark:text-slate-400'
                }`}
              >
                <span className="relative flex h-4 w-4 shrink-0 items-center justify-center">
                  {stats.currentStreak > 0 && (
                    <span
                      aria-hidden="true"
                      className="flame-halo-active pointer-events-none absolute inset-0 rounded-full bg-amber-400/35 blur-[4px]"
                    />
                  )}
                  <Flame
                    className={`relative h-4 w-4 shrink-0 ${
                      stats.currentStreak > 0
                        ? 'flame-pulse-active fill-amber-400/30 text-amber-600'
                        : 'text-slate-400'
                    }`}
                  />
                </span>
                <span className="font-mono-num leading-none">{stats.currentStreak}</span>
                <span className="hidden text-[11px] font-semibold opacity-80 lg:inline">
                  {t.summaryDaysUnit}
                </span>
              </motion.button>

              <motion.button
                type="button"
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.93 }}
                onClick={handleToggleTheme}
                aria-label={
                  theme === 'dark' ? t.settingsThemeLight : t.settingsThemeDark
                }
                title={theme === 'dark' ? t.settingsThemeLight : t.settingsThemeDark}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-slate-200/90 bg-white/85 px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0"
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={theme}
                    initial={{ rotate: -90, opacity: 0, scale: 0.7 }}
                    animate={{ rotate: 0, opacity: 1, scale: 1 }}
                    exit={{ rotate: 90, opacity: 0, scale: 0.7 }}
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    className="flex items-center justify-center"
                  >
                    {theme === 'dark' ? (
                      <Sun className="h-4 w-4 text-amber-400" />
                    ) : (
                      <Moon className="h-4 w-4 text-indigo-600" />
                    )}
                  </motion.span>
                </AnimatePresence>
                <span className="hidden sm:inline">
                  {theme === 'dark' ? t.settingsThemeLight : t.settingsThemeDark}
                </span>
              </motion.button>

              <motion.button
                type="button"
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.92 }}
                onClick={() => {
                  setEditingTarget(null);
                  setTargetModalOpen(true);
                }}
                aria-label={t.primaryNewTarget}
                title={t.primaryNewTarget}
                className="relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-700 text-white shadow-sm hover:from-blue-700 hover:to-violet-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/70"
              >
                {/* Continuous expanding halo ring */}
                <span
                  aria-hidden="true"
                  className="goal-pulse-ring pointer-events-none absolute inset-0 rounded-xl border-2 border-blue-400/70"
                />

                {/* Continuously spinning dashed aim reticle + beating golden bullseye */}
                <svg
                  viewBox="0 0 32 32"
                  className="relative h-6 w-6 overflow-visible"
                  aria-hidden="true"
                >
                  <circle
                    cx="16"
                    cy="16"
                    r="11"
                    fill="none"
                    stroke="rgba(255,255,255,0.65)"
                    strokeWidth="1.8"
                    strokeDasharray="5 4"
                    className="goal-orbit-spin"
                  />
                  <circle
                    cx="16"
                    cy="16"
                    r="6.2"
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth="1.8"
                  />
                  <circle
                    cx="16"
                    cy="16"
                    r="2.9"
                    fill="#fde047"
                    className="goal-bullseye-beat"
                  />
                </svg>

                {/* Crisp mini + indicator on top-right corner */}
                <span
                  aria-hidden="true"
                  className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-slate-950 shadow-xs ring-2 ring-white dark:ring-slate-900"
                >
                  <Plus className="h-2.5 w-2.5 stroke-[3]" />
                </span>
              </motion.button>
            </div>
          </div>
        </header>
        )}

        {/* Main Workspace Viewport */}
        <main
          className={
            activeView === 'mock' && mockExamFullscreen
              ? 'fixed inset-0 z-50 w-full h-full overflow-y-auto bg-slate-100 dark:bg-slate-950 p-2 sm:p-4 lg:p-5'
              : 'mx-auto w-full max-w-[1320px] flex-1 px-4 py-6 sm:px-6 lg:px-8'
          }
        >
          {/* Admin Maintenance Mode Banner */}
          {appConfig.maintenanceMode && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 px-5 py-3.5 text-amber-950 shadow-xs dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-100"
            >
              <Wrench className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wide">
                  {lang === 'hi' ? 'मेंटेनेंस सूचना' : 'Maintenance Notice'}
                </p>
                <p className="mt-0.5 text-sm">{appConfig.maintenanceMessage}</p>
              </div>
            </div>
          )}

          {/* Admin Live Broadcast Announcement Banner */}
          {appConfig.announcementEnabled &&
            (appConfig.announcementTitle || appConfig.announcementBody) &&
            dismissedAnnouncementKey !==
              `${appConfig.announcementTitle}|${appConfig.announcementBody}` && (
              <div
                role="status"
                className={`mb-5 flex items-start justify-between gap-3 rounded-xl border px-5 py-3.5 shadow-xs ${
                  appConfig.announcementTone === 'warning'
                    ? 'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/45 dark:text-amber-100'
                    : appConfig.announcementTone === 'success'
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-800/70 dark:bg-emerald-950/45 dark:text-emerald-100'
                      : 'border-blue-300 bg-blue-50 text-blue-950 dark:border-blue-800/70 dark:bg-blue-950/45 dark:text-blue-100'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <Megaphone className="mt-0.5 h-4.5 w-4.5 shrink-0 opacity-85" />
                  <div className="min-w-0">
                    {appConfig.announcementTitle && (
                      <p className="text-xs font-bold">{appConfig.announcementTitle}</p>
                    )}
                    {appConfig.announcementBody && (
                      <p className="mt-0.5 text-xs sm:text-sm opacity-90">
                        {appConfig.announcementBody}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setDismissedAnnouncementKey(
                      `${appConfig.announcementTitle}|${appConfig.announcementBody}`
                    )
                  }
                  aria-label="Dismiss announcement"
                  className="shrink-0 rounded-lg p-1 opacity-70 hover:opacity-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

          {/* Interactive In-App Study Reminder Banner */}
          <AnimatePresence>
            {activeReminder && (
              <motion.div
                key="active-reminder-banner"
                initial={{ opacity: 0, y: -12, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.98 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                role="alert"
                className="mb-5 flex flex-col gap-3 rounded-xl border border-rose-200 bg-gradient-to-r from-rose-50 via-amber-50/60 to-white px-5 py-4 shadow-xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-600 text-white">
                    <BellRing className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-rose-800">{activeReminder.title}</p>
                    <p className="mt-0.5 text-sm font-medium text-slate-900">{activeReminder.body}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0 pl-12 sm:pl-0">
                  {activeReminder.target && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setTimerTarget(activeReminder.target);
                          setTimerOpen(true);
                          setActiveReminder(null);
                        }}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700 whitespace-nowrap"
                      >
                        <Clock className="h-3.5 w-3.5" />
                        {t.startTimerBtn}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (activeReminder.target) {
                            handleToggleTarget(getLocalDateKey(), activeReminder.target.id);
                          }
                          setActiveReminder(null);
                        }}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 whitespace-nowrap"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {t.completedStatus}
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveReminder(null)}
                    aria-label={t.closeCameraBtn}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Milestone Badge Unlocked Toast */}
          <AnimatePresence>
            {unlockedBadgeToast && (
              <motion.div
                key="badge-toast"
                initial={{ opacity: 0, y: -12, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.97 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                role="status"
                aria-live="polite"
                className="mb-5 flex flex-col gap-3 rounded-xl border border-amber-200 bg-gradient-to-r from-amber-50 via-orange-50/50 to-white px-5 py-3.5 shadow-xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500 text-white">
                    <Award className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-amber-800">{t.badgeToastTitle}</p>
                    <p className="mt-0.5 text-sm font-semibold text-slate-900">
                      {lang === 'hi' ? unlockedBadgeToast.titleHi : unlockedBadgeToast.titleEn}
                      <span className="font-normal text-slate-600">
                        {' '}
                        · {lang === 'hi' ? unlockedBadgeToast.descHi : unlockedBadgeToast.descEn}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 pl-12 sm:pl-0">
                  {activeView !== 'streak' && (
                    <button
                      type="button"
                      onClick={() => {
                        handleSwitchView('streak');
                        setUnlockedBadgeToast(null);
                      }}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700 whitespace-nowrap"
                    >
                      {t.badgeViewAllBtn}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setUnlockedBadgeToast(null)}
                    aria-label={t.closeCameraBtn}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Google Sign-In Error Banner */}
          <AnimatePresence>
            {authError && (
              <motion.div
                key="auth-error-banner"
                initial={{ opacity: 0, y: -10, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.98 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                role="alert"
                className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-5 py-3 text-xs font-medium text-rose-800"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                  <span className="select-text whitespace-pre-line break-words">{authError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setAuthError(null)}
                  aria-label={t.closeCameraBtn}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Google Cloud Recovery / Sync Enabled Toast */}
          <AnimatePresence>
            {cloudToast && (
              <motion.div
                key="cloud-toast"
                initial={{ opacity: 0, y: -10, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.98 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                role="status"
                aria-live="polite"
                className="mb-5 flex flex-col gap-2 rounded-xl border border-emerald-200 bg-gradient-to-r from-emerald-50 via-teal-50/50 to-white px-5 py-3.5 shadow-xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-700 text-white">
                    <Cloud className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-emerald-800">
                      {cloudToast.restored ? t.googleRestoredToastTitle : t.googleSyncedToastTitle}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-slate-700 sm:text-sm">
                      {cloudToast.email && (
                        <>
                          <span className="font-semibold text-slate-900">{cloudToast.email}</span>
                          {' · '}
                        </>
                      )}
                      {t.googleRestoredSummary}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCloudToast(null)}
                  aria-label={t.closeCameraBtn}
                  className="flex h-8 w-8 shrink-0 items-center justify-center self-end rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 sm:self-center"
                >
                  <X className="h-4 w-4" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Full App JSON Backup Confirmation Toast */}
          <AnimatePresence>
            {backupToast && (
              <motion.div
                key="backup-toast"
                initial={{ opacity: 0, y: -10, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.98 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                role="status"
                aria-live="polite"
                className="mb-5 flex flex-col gap-2 rounded-xl border border-blue-200 bg-gradient-to-r from-blue-50 via-indigo-50/50 to-white px-5 py-3.5 shadow-xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-700 text-white">
                    <Download className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-blue-800">{t.backupExportedToastTitle}</p>
                    <p className="mt-0.5 truncate text-xs text-slate-700 sm:text-sm">
                      <span className="font-mono-num font-semibold text-slate-900">
                        {backupToast.filename}
                      </span>{' '}
                      ·{' '}
                      <span className="font-mono-num">{backupToast.targets}</span> {t.goalsLabel} ·{' '}
                      <span className="font-mono-num">{backupToast.notes}</span> {t.navNotes} ·{' '}
                      {t.backupExportedSummaryLabel}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setBackupToast(null)}
                  aria-label={t.closeCameraBtn}
                  className="flex h-8 w-8 shrink-0 items-center justify-center self-end rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 sm:self-center"
                >
                  <X className="h-4 w-4" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Animated Tab View Container */}
          <AnimatePresence mode="wait">
            <motion.div
              key={activeView}
              initial={{ opacity: 0, y: 12, scale: 0.992 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.994 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            >
              {activeView === 'today' && (
                <>
                  <UserGreetingBanner
                    lang={lang}
                    profile={userProfile}
                    onEditProfile={() => handleSwitchView('settings')}
                  />
                  <RoutineView
                    lang={lang}
                    selectedDate={selectedDate}
                    onSelectDate={setSelectedDate}
                    records={records}
                    templates={templates}
                    stats={stats}
                    onToggleTarget={handleToggleTarget}
                    onDeleteTarget={handleDeleteTarget}
                    onMoveTargetsToDate={handleMoveTargetsToDate}
                    onQuickAddTarget={handleQuickAddTarget}
                    onApplySmartSchedule={handleApplySmartSchedule}
                    onCyclePriority={handleCycleTargetPriority}
                    onOpenNewModal={() => {
                      setEditingTarget(null);
                      setTargetModalOpen(true);
                    }}
                    onOpenEditModal={(target) => {
                      setEditingTarget(target);
                      setTargetModalOpen(true);
                    }}
                    onStartTimer={(target) => {
                      setCustomPomodoroConfig(null);
                      setTimerTarget(target);
                      setTimerOpen(true);
                    }}
                    onOpenStandalonePomodoro={() => {
                      setCustomPomodoroConfig(null);
                      setTimerTarget(null);
                      setTimerOpen(true);
                    }}
                    onAskAiAboutTarget={handleAskAiAboutTarget}
                    onOpenCameraDoubt={handleOpenCameraDoubt}
                    onOpenYoutubeNotes={() => handleOpenYoutubeNotes('')}
                    onDeleteTemplate={handleDeleteTemplate}
                    focusSessions={focusSessions}
                    breakSessions={breakSessions}
                    breakTimer={breakTimer}
                    onOpenFocusTab={() => handleSwitchView('focus')}
                    onOpenClassesTab={() => handleSwitchView('classes')}
                    onSelectBreakDuration={handleSelectBreakDuration}
                    onChangeBreakLabel={handleChangeBreakLabel}
                    onToggleBreakRun={handleToggleBreakRun}
                    onResetBreak={handleResetBreak}
                    onFinishAndLogBreakNow={handleFinishAndLogBreakNow}
                    onLogManualBreak={handleLogManualBreak}
                    onDeleteBreakLog={handleDeleteBreakLog}
                    onDismissBreakCompletedBanner={handleDismissBreakCompletedBanner}
                  />
                </>
              )}

              {activeView === 'plan120' && (
                <SscPlan120View
                  lang={lang}
                  records={records}
                  onBulkAddPlanTargets={handleBulkAddPlanTargets}
                  onJumpToDateInRoutine={(dateKey) => {
                    setSelectedDate(dateKey);
                    handleSwitchView('today');
                  }}
                />
              )}

              {activeView === 'mock' && (
                appConfig.mockTestsEnabled || isOwnerAdminUser(firebaseUser) ? (
                  <MockPlatformView
                    lang={lang}
                    userProfile={userProfile}
                    onExamActiveChange={setMockExamFullscreen}
                  />
                ) : (
                  <section className="rounded-2xl border border-amber-200 bg-white p-8 text-center shadow-xs dark:border-amber-900/60 dark:bg-slate-900">
                    <Wrench className="mx-auto h-8 w-8 text-amber-600" />
                    <h2 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
                      {lang === 'hi'
                        ? 'मॉक टेस्ट सेक्शन अस्थायी रूप से रुका हुआ है'
                        : 'Mock Tests Temporarily Paused'}
                    </h2>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                      {lang === 'hi'
                        ? 'एडमिन अपडेट कर रहे हैं। कृपया कुछ देर बाद फिर देखें।'
                        : 'The administrator is updating this section. Please check back shortly.'}
                    </p>
                  </section>
                )
              )}

              {activeView === 'groups' && (
                appConfig.groupStudyEnabled || isOwnerAdminUser(firebaseUser) ? (
                  <GroupStudyView
                    lang={lang}
                    userProfile={userProfile}
                    firebaseUser={firebaseUser}
                    authReady={authReady}
                    authBusy={authBusy}
                    cloudReady={cloudReady}
                    records={records}
                    focusSessions={focusSessions}
                    stats={stats}
                    appConfig={appConfig}
                    onGoogleSignIn={handleGoogleSignIn}
                    onOpenAuthModal={handleOpenAuthModal}
                    onLogGroupFocusSession={({ title, subject, durationMinutes }) =>
                      handlePomodoroComplete({
                        title,
                        subject,
                        durationMinutes,
                        strictMode: false,
                      })
                    }
                  />
                ) : (
                  <section className="rounded-2xl border border-amber-200 bg-white p-8 text-center shadow-xs dark:border-amber-900/60 dark:bg-slate-900">
                    <Wrench className="mx-auto h-8 w-8 text-amber-600" />
                    <h2 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
                      {lang === 'hi'
                        ? 'ग्रुप स्टडी अस्थायी रूप से रुका हुआ है'
                        : 'Group Study Temporarily Paused'}
                    </h2>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                      {lang === 'hi'
                        ? 'एडमिन अपडेट कर रहे हैं। कृपया कुछ देर बाद फिर देखें।'
                        : 'The administrator is updating this section. Please check back shortly.'}
                    </p>
                  </section>
                )
              )}

              {activeView === 'discipline' && (
                <DisciplineView
                  lang={lang}
                  studyStats={stats}
                  userProfile={userProfile}
                />
              )}

              {activeView === 'classes' && (
                <ClassesView
                  lang={lang}
                  focusSessions={focusSessions}
                  onLogClassWatchTime={handleLogClassWatchTime}
                  onDeleteClassLog={handleDeleteFocusLog}
                  onOpenYoutubeNotesWithUrl={(url) => handleOpenYoutubeNotes(url)}
                />
              )}

              {activeView === 'focus' && (
                <FocusBreakView
                  lang={lang}
                  selectedDate={selectedDate}
                  focusSessions={focusSessions}
                  breakSessions={breakSessions}
                  breakTimer={breakTimer}
                  onLaunchCustomPomodoro={handleLaunchCustomPomodoro}
                  onDeleteFocusLog={handleDeleteFocusLog}
                  onSelectBreakDuration={handleSelectBreakDuration}
                  onChangeBreakLabel={handleChangeBreakLabel}
                  onToggleBreakRun={handleToggleBreakRun}
                  onResetBreak={handleResetBreak}
                  onFinishAndLogBreakNow={handleFinishAndLogBreakNow}
                  onLogManualBreak={handleLogManualBreak}
                  onDeleteBreakLog={handleDeleteBreakLog}
                  onDismissBreakCompletedBanner={handleDismissBreakCompletedBanner}
                />
              )}

              {activeView === 'streak' && (
                <StreakHistoryView
                  lang={lang}
                  records={records}
                  stats={stats}
                  onJumpToDateInRoutine={(dateKey) => {
                    setSelectedDate(dateKey);
                    handleSwitchView('today');
                  }}
                />
              )}

              {activeView === 'notes' && (
                <NotesView
                  lang={lang}
                  userProfile={userProfile}
                  notes={notes}
                  onCreateNote={handleCreatePersonalNote}
                  onUpdateNote={handleUpdateNote}
                  onDeleteNote={handleDeleteNote}
                  onAskAiFromNote={handleAskAiFromNote}
                  onSaveAiNote={handleSaveAiAnswerToNotes}
                  createModalOpen={noteCreateModalOpen}
                  onOpenCreateModal={() => setNoteCreateModalOpen(true)}
                  onCloseCreateModal={() => setNoteCreateModalOpen(false)}
                  openYoutubeRequestKey={youtubeNotesRequestKey}
                  openYoutubePrefillUrl={youtubeNotesPrefillUrl}
                  flashcardDecks={flashcardDecks}
                  onFlashcardDecksChange={setFlashcardDecks}
                />
              )}

              {activeView === 'doubt' && (
                <DoubtSolverView
                  lang={lang}
                  userProfile={userProfile}
                  threads={doubts}
                  onThreadsChange={setDoubts}
                  onSaveToNotes={handleSaveAiAnswerToNotes}
                  prefillRequest={doubtPrefill}
                />
              )}

              {activeView === 'settings' && (
                <SettingsView
                  lang={lang}
                  theme={theme}
                  userProfile={userProfile}
                  records={records}
                  stats={stats}
                  firebaseUser={firebaseUser}
                  authReady={authReady}
                  authBusy={authBusy}
                  cloudSyncing={cloudSyncing}
                  remindersEnabled={remindersEnabled}
                  notifPermission={notifPermission}
                  onChangeLang={setLang}
                  onChangeTheme={handleRequestTheme}
                  onSaveProfile={handleSaveUserProfile}
                  onGoogleSignIn={handleGoogleSignIn}
                  onOpenAuthModal={handleOpenAuthModal}
                  appConfig={appConfig}
                  onGoogleSignOut={handleGoogleSignOut}
                  onEnableNotifications={handleEnableBrowserNotifications}
                  onToggleReminders={() => setRemindersEnabled((prev) => !prev)}
                  onSendTestReminder={handleSendTestReminder}
                  onExportBackupJson={handleExportFullBackupJson}
                />
              )}
            </motion.div>
          </AnimatePresence>

          {/* Quiet Creator Attribution Footer */}
          {!(activeView === 'mock' && mockExamFullscreen) && (
          <footer className="mt-10 flex flex-col items-center justify-between gap-2 border-t border-slate-200/80 pt-4 pb-6 sm:flex-row">
            <p className="text-xs font-medium tracking-wide text-slate-500 select-none">
              {WATERMARK_TEXT}
            </p>
            <button
              type="button"
              onClick={() => handleSwitchView('settings')}
              className="inline-flex min-h-[34px] items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 whitespace-nowrap"
            >
              <Settings className="h-3.5 w-3.5" />
              <span>{t.navSettings}</span>
            </button>
          </footer>
          )}
        </main>
      </div>

      {/* Offline Status Toast */}
      <OfflineIndicator lang={lang} />

      {/* Modals */}
      <TargetModal
        isOpen={targetModalOpen}
        lang={lang}
        initialTarget={editingTarget}
        onClose={() => {
          setTargetModalOpen(false);
          setEditingTarget(null);
        }}
        onSave={handleSaveTargetModal}
      />

      <FocusTimerDrawer
        isOpen={timerOpen}
        target={timerTarget}
        lang={lang}
        initialMinutes={customPomodoroConfig?.minutes}
        customSessionTitle={customPomodoroConfig?.title}
        customSubject={customPomodoroConfig?.subject}
        onClose={() => {
          setTimerOpen(false);
          setTimerTarget(null);
          setCustomPomodoroConfig(null);
        }}
        onMarkComplete={handleMarkCompleteById}
        onPomodoroComplete={handlePomodoroComplete}
        onStartQuickBreak={handleStartQuickBreak}
      />

      <AuthOptionsModal
        isOpen={authModalOpen}
        lang={lang}
        initialTab={authModalInitialTab}
        initialEmailMode={authModalInitialEmailMode}
        appConfig={appConfig}
        googleBusy={authBusy}
        onGoogleSignIn={handleGoogleSignIn}
        onSaveProfilePartial={handleSaveProfilePartial}
        onClose={() => setAuthModalOpen(false)}
        onSignedIn={handleAuthModalSignedIn}
      />
    </div>
    </MotionConfig>
  );
}
