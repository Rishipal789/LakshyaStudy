import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Bell,
  BellOff,
  BellRing,
  Check,
  Cloud,
  Download,
  GraduationCap,
  Languages,
  Loader2,
  LogOut,
  Mail,
  Moon,
  Phone,
  RefreshCw,
  Settings2,
  Smartphone,
  Sun,
  User as UserIcon,
  UserRound,
  X,
} from 'lucide-react';
import type { User as FirebaseUser } from 'firebase/auth';
import type { DailyStudyRecord, Language, StreakStats, UserProfile } from '../types';
import { UI_TEXT } from '../i18n';
import {
  type BrowserNotificationPermission,
  formatScheduledTime,
  getEffectiveScheduledTime,
  isTimeDueNow,
} from '../lib/studyReminders';
import { getLocalDateKey } from '../lib/studyStorage';
import { formatMinutesCompact } from '../lib/focusBreakStorage';
import { PWAInstallButton } from './PWAInstallButton';
import { GoogleLogoIcon } from './GoogleAccountControl';
import { AboutDeveloperSection } from './AboutDeveloperSection';
import type { AuthEmailMode, AuthModalTab } from './AuthOptionsModal';
import { DEFAULT_APP_CONFIG, type GlobalAppConfig } from '../lib/adminControl';
import { ProfileAvatarPicker } from './ProfileAvatarPicker';
import { isSafeAvatarUrl } from '../lib/userProfile';

const QUICK_EXAM_SUGGESTIONS = [
  'UPSC CSE',
  'SSC CGL / CHSL',
  'JEE Main / Advanced',
  'NEET UG',
  'Class 12 Board',
  'Class 10 Board',
  'Banking (IBPS / SBI)',
  'Railway (RRB)',
  'CAT / MBA',
  'GATE',
];

interface SettingsViewProps {
  lang: Language;
  theme: 'light' | 'dark';
  userProfile: UserProfile;
  records: Record<string, DailyStudyRecord>;
  stats: StreakStats;
  firebaseUser: FirebaseUser | null;
  authReady: boolean;
  authBusy: boolean;
  cloudSyncing: boolean;
  remindersEnabled: boolean;
  notifPermission: BrowserNotificationPermission;
  onChangeLang: (next: Language) => void;
  onChangeTheme: (next: 'light' | 'dark') => void;
  onSaveProfile: (profile: UserProfile) => void;
  onGoogleSignIn: () => void;
  onOpenAuthModal?: (tab: AuthModalTab, emailMode?: AuthEmailMode) => void;
  appConfig?: GlobalAppConfig;
  onGoogleSignOut: () => void;
  onEnableNotifications: () => void;
  onToggleReminders: () => void;
  onSendTestReminder: () => void;
  onExportBackupJson: () => void;
}

export function SettingsView({
  lang,
  theme,
  userProfile,
  records,
  stats,
  firebaseUser,
  authReady,
  authBusy,
  cloudSyncing,
  remindersEnabled,
  notifPermission,
  onChangeLang,
  onChangeTheme,
  onSaveProfile,
  onGoogleSignIn,
  onOpenAuthModal,
  appConfig = DEFAULT_APP_CONFIG,
  onGoogleSignOut,
  onEnableNotifications,
  onToggleReminders,
  onSendTestReminder,
  onExportBackupJson,
}: SettingsViewProps) {
  const t = UI_TEXT[lang];
  const [nameDraft, setNameDraft] = useState(userProfile.name);
  const [examDraft, setExamDraft] = useState(userProfile.targetExam);
  const [phoneDraft, setPhoneDraft] = useState(userProfile.phoneNumber || firebaseUser?.phoneNumber || '');
  const [photoDraft, setPhotoDraft] = useState<string | undefined>(
    isSafeAvatarUrl(userProfile.photoDataUrl) ? userProfile.photoDataUrl : undefined
  );
  const [profileSaved, setProfileSaved] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState<{ src: string; name: string } | null>(null);

  useEffect(() => {
    setNameDraft(userProfile.name);
    setExamDraft(userProfile.targetExam);
    setPhoneDraft(userProfile.phoneNumber || firebaseUser?.phoneNumber || '');
    setPhotoDraft(isSafeAvatarUrl(userProfile.photoDataUrl) ? userProfile.photoDataUrl : undefined);
  }, [userProfile.name, userProfile.targetExam, userProfile.phoneNumber, userProfile.photoDataUrl, firebaseUser?.phoneNumber]);

  const effectiveAccountAvatar = !avatarFailed
    ? isSafeAvatarUrl(userProfile.photoDataUrl)
      ? userProfile.photoDataUrl
      : isSafeAvatarUrl(firebaseUser?.photoURL)
        ? firebaseUser?.photoURL || ''
        : ''
    : '';

  useEffect(() => {
    setAvatarFailed(false);
  }, [firebaseUser?.photoURL, userProfile.photoDataUrl]);

  const handleProfileSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = nameDraft.trim();
    const cleanedExam = examDraft.trim();
    const cleanedPhone = phoneDraft.trim().slice(0, 24);
    if (!cleanedName || !cleanedExam) return;
    onSaveProfile({
      name: cleanedName,
      targetExam: cleanedExam,
      ...(photoDraft ? { photoDataUrl: photoDraft } : {}),
      ...(cleanedPhone ? { phoneNumber: cleanedPhone } : {}),
      updatedAt: new Date().toISOString(),
    });
    setProfileSaved(true);
    window.setTimeout(() => setProfileSaved(false), 3000);
  };

  const todayKey = getLocalDateKey();
  const todayIncomplete = (records[todayKey]?.targets || [])
    .filter((item) => !item.completed)
    .sort((a, b) => getEffectiveScheduledTime(a).localeCompare(getEffectiveScheduledTime(b)));
  const now = new Date();
  const dueCount = todayIncomplete.filter((item) =>
    isTimeDueNow(getEffectiveScheduledTime(item), now)
  ).length;
  const nextUpcoming =
    todayIncomplete.find((item) => !isTimeDueNow(getEffectiveScheduledTime(item), now)) ||
    todayIncomplete[0] ||
    null;

  const isGuest = Boolean(firebaseUser?.isAnonymous);
  const contactLabel = isGuest
    ? lang === 'hi'
      ? 'गेस्ट सेशन (सभी फीचर्स सक्रिय)'
      : 'Guest session (full access)'
    : (firebaseUser?.email || firebaseUser?.phoneNumber || '').trim();
  const isPhoneOnly = Boolean(firebaseUser && !isGuest && !firebaseUser.email && firebaseUser.phoneNumber);
  const initialLetter = (firebaseUser?.displayName || contactLabel || 'U')
    .trim()
    .charAt(0)
    .toUpperCase();

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
            <Settings2 className="h-5 w-5 text-blue-700" />
            <span>{t.settingsPageTitle}</span>
          </h2>
          <p className="mt-1 text-xs text-slate-600 sm:text-sm">{t.settingsPageSub}</p>
        </div>

        <div className="flex items-center gap-4 text-xs text-slate-600">
          <span>
            {t.summaryStreak}:{' '}
            <strong className="font-mono-num text-amber-700">
              {stats.currentStreak} {t.summaryDaysUnit}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {t.summaryStudyTime}:{' '}
            <strong className="font-mono-num text-blue-700">
              {formatMinutesCompact(stats.totalStudyMinutes, lang)}
            </strong>
          </span>
        </div>
      </div>

      {/* 1. Featured Google Account & Multi-Device Cloud Sync (Prominent Top Card) */}
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="overflow-hidden rounded-xl border border-emerald-200/80 bg-white shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-100 bg-gradient-to-r from-emerald-50/80 via-teal-50/40 to-white px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Cloud className="h-4 w-4 text-emerald-700" />
            <h3 className="text-sm font-semibold text-slate-900">
              {t.settingsCloudSection}
            </h3>
          </div>
          {firebaseUser && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
              {cloudSyncing ? (
                <>
                  <RefreshCw className="h-3.5 w-3.5 animate-spin text-blue-600" />
                  {t.googleSyncingLabel}
                </>
              ) : (
                t.googleSyncActiveLabel
              )}
            </span>
          )}
        </div>

        <div className="p-5">
          {firebaseUser ? (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3.5 min-w-0">
                {effectiveAccountAvatar ? (
                  <img
                    src={effectiveAccountAvatar}
                    alt={userProfile.name || firebaseUser.displayName || 'Account avatar'}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="h-12 w-12 shrink-0 rounded-full border border-slate-200 object-cover dark:border-slate-700"
                  />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-blue-700 text-base font-bold text-white">
                    {isGuest ? (
                      <UserRound className="h-5 w-5" />
                    ) : isPhoneOnly && !firebaseUser.displayName ? (
                      <Smartphone className="h-5 w-5" />
                    ) : (
                      initialLetter
                    )}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {firebaseUser.displayName ||
                      (isGuest
                        ? lang === 'hi'
                          ? 'गेस्ट छात्र'
                          : 'Guest Student'
                        : isPhoneOnly
                          ? t.phoneSignedInAsLabel
                          : t.googleSignedInAsLabel)}
                  </p>
                  <p className="truncate text-xs text-slate-500">{contactLabel}</p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {t.googleMultiDeviceHint}
                  </p>
                </div>
              </div>
              <motion.button
                type="button"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.96 }}
                disabled={authBusy}
                onClick={onGoogleSignOut}
                className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 whitespace-nowrap"
              >
                <LogOut className="h-3.5 w-3.5" />
                {t.googleSignOutBtn}
              </motion.button>
            </div>
          ) : (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">
                  {lang === 'hi'
                    ? 'Google या मोबाइल नंबर (OTP) से लॉगिन करें और सभी डिवाइस पर डेटा सुरक्षित रखें'
                    : 'Sign in with Google or Mobile OTP to sync & back up across all your devices'}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {t.googleWelcomeCardHint}
                </p>
              </div>
              <div className="flex flex-wrap shrink-0 gap-2">
                {appConfig.googleLoginEnabled && (
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.96 }}
                    disabled={!authReady || authBusy}
                    onClick={onGoogleSignIn}
                    className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 shadow-2xs hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    {authBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                    ) : (
                      <GoogleLogoIcon className="h-4 w-4 shrink-0" />
                    )}
                    <span>{t.googleSignInBtn}</span>
                  </motion.button>
                )}
                {onOpenAuthModal && appConfig.emailLoginEnabled && (
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.96 }}
                    disabled={!authReady || authBusy}
                    onClick={() => onOpenAuthModal('email')}
                    className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500"
                  >
                    <Mail className="h-3.5 w-3.5 shrink-0" />
                    <span>{lang === 'hi' ? 'ईमेल लॉगिन' : 'Email'}</span>
                  </motion.button>
                )}
                {onOpenAuthModal && appConfig.guestLoginEnabled && (
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.96 }}
                    disabled={!authReady || authBusy}
                    onClick={() => onOpenAuthModal('guest')}
                    className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-emerald-800 disabled:opacity-60 whitespace-nowrap dark:bg-emerald-600 dark:text-white dark:hover:bg-emerald-500"
                  >
                    <UserRound className="h-3.5 w-3.5 shrink-0" />
                    <span>{lang === 'hi' ? 'गेस्ट' : 'Guest'}</span>
                  </motion.button>
                )}
                {onOpenAuthModal && appConfig.phoneLoginEnabled && (
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.96 }}
                    disabled={!authReady || authBusy}
                    onClick={() => onOpenAuthModal('phone')}
                    className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 disabled:opacity-60 whitespace-nowrap dark:border-indigo-800/70 dark:bg-indigo-950/60 dark:text-indigo-200"
                  >
                    <Smartphone className="h-3.5 w-3.5 shrink-0" />
                    <span>{lang === 'hi' ? 'OTP' : 'Phone OTP'}</span>
                  </motion.button>
                )}
              </div>
            </div>
          )}
        </div>
      </motion.section>

      {/* Primary Settings 2-Column Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Profile + Appearance & Language */}
        <div className="space-y-6 lg:col-span-6">
          {/* 2. Student Profile & Target Exam */}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-gradient-to-r from-blue-50/75 via-indigo-50/35 to-white px-5 py-3.5">
              <div className="flex items-center gap-2">
                <UserIcon className="h-4 w-4 text-blue-700" />
                <h3 className="text-sm font-semibold text-slate-900">
                  {t.settingsProfileSection}
                </h3>
              </div>
              {profileSaved && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                  <Check className="h-3.5 w-3.5" />
                  {t.settingsProfileSavedToast}
                </span>
              )}
            </div>

            <form onSubmit={handleProfileSubmit} className="space-y-4 p-5">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-700/70 dark:bg-slate-900/50">
                <p className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {lang === 'hi'
                    ? 'प्रोफ़ाइल फ़ोटो (गेस्ट व सभी यूज़र्स के लिए)'
                    : 'Profile Photo (for Guest & all users)'}
                </p>
                <ProfileAvatarPicker
                  lang={lang}
                  name={nameDraft}
                  value={photoDraft}
                  fallbackPhotoUrl={firebaseUser?.photoURL}
                  onChange={setPhotoDraft}
                  size="lg"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-name-input"
                  className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  {t.welcomeNameLabel}
                </label>
                <input
                  id="settings-name-input"
                  type="text"
                  required
                  maxLength={60}
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  placeholder={t.welcomeNamePlaceholder}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-phone-input"
                  className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  {lang === 'hi' ? 'मोबाइल नंबर (वैकल्पिक)' : 'Phone Number (optional)'}
                </label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="settings-phone-input"
                    type="tel"
                    inputMode="tel"
                    maxLength={24}
                    value={phoneDraft}
                    onChange={(e) => setPhoneDraft(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="settings-exam-input"
                  className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  {t.welcomeExamLabel}
                </label>
                <div className="relative">
                  <GraduationCap className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-blue-600" />
                  <input
                    id="settings-exam-input"
                    type="text"
                    required
                    maxLength={80}
                    value={examDraft}
                    onChange={(e) => setExamDraft(e.target.value)}
                    placeholder={t.welcomeExamPlaceholder}
                    className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                  />
                </div>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {QUICK_EXAM_SUGGESTIONS.map((exam) => {
                    const selected = examDraft.trim().toLowerCase() === exam.toLowerCase();
                    return (
                      <button
                        key={exam}
                        type="button"
                        onClick={() => setExamDraft(exam)}
                        className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                          selected
                            ? 'border-blue-600 bg-blue-600 text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-300 hover:bg-blue-50/50'
                        }`}
                      >
                        {exam}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap"
                >
                  <Check className="h-4 w-4" />
                  {t.saveBtn}
                </button>
              </div>
            </form>
          </section>

          {/* 2. Appearance & Language */}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="flex items-center gap-2 border-b border-slate-100 bg-gradient-to-r from-indigo-50/75 via-violet-50/35 to-white px-5 py-3.5">
              <Languages className="h-4 w-4 text-indigo-600" />
              <h3 className="text-sm font-semibold text-slate-900">
                {t.settingsAppearanceSection}
              </h3>
            </div>

            <div className="divide-y divide-slate-100 p-5">
              {/* Theme Mode */}
              <div className="flex flex-col gap-3 pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{t.settingsThemeLabel}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {lang === 'hi'
                      ? 'रात की पढ़ाई के लिए डार्क मोड या दिन के लिए लाइट मोड चुनें'
                      : 'Choose Light mode for daytime clarity or Dark mode for night study'}
                  </p>
                </div>
                <div className="inline-flex items-center gap-1 self-start rounded-lg bg-slate-100 p-1 sm:self-center shrink-0">
                  <button
                    type="button"
                    onClick={() => onChangeTheme('light')}
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      theme === 'light'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Sun className="h-3.5 w-3.5 text-amber-500" />
                    {t.settingsThemeLight}
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeTheme('dark')}
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      theme === 'dark'
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Moon className="h-3.5 w-3.5 text-indigo-400" />
                    {t.settingsThemeDark}
                  </button>
                </div>
              </div>

              {/* Language */}
              <div className="flex flex-col gap-3 pt-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{t.languageLabel}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {lang === 'hi'
                      ? 'ऐप का इंटरफ़ेस और AI उत्तर की प्राथमिक भाषा चुनें'
                      : 'Choose your preferred language for the interface and AI tutor'}
                  </p>
                </div>
                <div className="inline-flex items-center gap-1 self-start rounded-lg bg-slate-100 p-1 sm:self-center shrink-0">
                  <button
                    type="button"
                    onClick={() => onChangeLang('hi')}
                    className={`min-h-[36px] rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      lang === 'hi'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    हिन्दी
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeLang('en')}
                    className={`min-h-[36px] rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      lang === 'en'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    English
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Right Column: Reminders + Backup & Install */}
        <div className="space-y-6 lg:col-span-6">
          {/* 4. Study Session Reminders & Browser Notifications */}
          <section className="overflow-hidden rounded-xl border border-rose-200/80 bg-white shadow-xs">
            <div className="flex items-center justify-between gap-2 border-b border-rose-100 bg-gradient-to-r from-rose-50/80 via-orange-50/35 to-white px-5 py-3.5">
              <div className="flex items-center gap-2">
                {remindersEnabled ? (
                  <BellRing className="h-4 w-4 text-rose-600" />
                ) : (
                  <BellOff className="h-4 w-4 text-slate-400" />
                )}
                <h3 className="text-sm font-semibold text-slate-900">
                  {t.settingsRemindersSection}
                </h3>
              </div>
              <span
                className={`text-xs font-medium ${
                  !remindersEnabled
                    ? 'text-slate-500'
                    : notifPermission === 'granted'
                      ? 'text-emerald-700'
                      : 'text-amber-700'
                }`}
              >
                {!remindersEnabled
                  ? t.remindersPausedStatus
                  : notifPermission === 'granted'
                    ? t.remindersEnabledStatus
                    : notifPermission === 'denied'
                      ? t.remindersBlockedStatus
                      : lang === 'hi'
                        ? 'इन-ऐप चालू'
                        : 'In-app active'}
              </span>
            </div>

            <div className="space-y-3.5 p-5">
              <p className="text-xs leading-relaxed text-slate-600">{t.remindersCardSub}</p>

              {nextUpcoming && (
                <div className="border-t border-slate-100 pt-3 text-xs text-slate-600">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">{t.reminderNextUpcoming}</span>
                    <span className="font-mono-num font-semibold text-rose-700">
                      {formatScheduledTime(getEffectiveScheduledTime(nextUpcoming), lang)}
                    </span>
                  </div>
                  <p className="mt-1 truncate font-medium text-slate-900">{nextUpcoming.title}</p>
                  {dueCount > 0 && (
                    <p className="mt-1 text-amber-700">
                      {t.reminderDueCount}:{' '}
                      <strong className="font-mono-num">{dueCount}</strong>
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {notifPermission !== 'granted' && notifPermission !== 'unsupported' && (
                  <button
                    type="button"
                    onClick={onEnableNotifications}
                    className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-700 whitespace-nowrap"
                  >
                    <Bell className="h-3.5 w-3.5" />
                    {t.enableNotifBtn}
                  </button>
                )}

                <button
                  type="button"
                  onClick={onToggleReminders}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                >
                  {remindersEnabled ? t.pauseRemindersBtn : t.resumeRemindersBtn}
                </button>

                <button
                  type="button"
                  onClick={onSendTestReminder}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50/75 px-3.5 py-2 text-xs font-semibold text-rose-800 transition-colors hover:bg-rose-100 whitespace-nowrap"
                >
                  {t.testReminderBtn}
                </button>
              </div>
            </div>
          </section>

          {/* 5. App Install (PWA) & Data Backup */}
          <section className="overflow-hidden rounded-xl border border-blue-200/80 bg-white shadow-xs">
            <div className="flex items-center gap-2 border-b border-blue-100 bg-gradient-to-r from-blue-50/75 via-sky-50/35 to-white px-5 py-3.5">
              <Download className="h-4 w-4 text-blue-700" />
              <h3 className="text-sm font-semibold text-slate-900">
                {t.settingsBackupSection}
              </h3>
            </div>

            <div className="space-y-4 p-5">
              <p className="text-xs leading-relaxed text-slate-600">{t.settingsBackupDesc}</p>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onExportBackupJson}
                  className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap"
                >
                  <Download className="h-4 w-4" />
                  {t.exportBackupJsonBtn}
                </button>

                <div className="min-w-[180px]">
                  <PWAInstallButton lang={lang} variant="sidebar" />
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* 6. About the Developer */}
      <AboutDeveloperSection
        lang={lang}
        onInspectPhoto={(src, name) => setLightboxPhoto({ src, name })}
      />

      {/* Fullscreen Developer Photo Lightbox */}
      {lightboxPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightboxPhoto.name}
          onClick={() => setLightboxPhoto(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[90vh] max-w-3xl overflow-hidden rounded-2xl bg-slate-900 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setLightboxPhoto(null)}
              aria-label={t.closeCameraBtn}
              className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-slate-950/75 text-white transition-colors hover:bg-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={lightboxPhoto.src}
              alt={lightboxPhoto.name}
              referrerPolicy="no-referrer"
              className="max-h-[85vh] w-auto object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
