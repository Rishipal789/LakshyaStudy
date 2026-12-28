import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Cloud,
  GraduationCap,
  Languages,
  Loader2,
  LogIn,
  LogOut,
  Mail,
  Moon,
  MoonStar,
  Phone,
  Smartphone,
  Sun,
  Sunrise,
  Sunset,
  User,
  UserPlus,
  UserRound,
  X,
} from 'lucide-react';
import type { User as FirebaseUser } from 'firebase/auth';
import type { Language, UserProfile } from '../types';
import { UI_TEXT } from '../i18n';
import {
  getTimeBasedGreeting,
  isSafeAvatarUrl,
  POPULAR_TARGET_EXAMS,
  type GreetingPeriod,
} from '../lib/userProfile';
import { GoogleLogoIcon } from './GoogleAccountControl';
import type { AuthEmailMode, AuthModalTab } from './AuthOptionsModal';
import { DEFAULT_APP_CONFIG, type GlobalAppConfig } from '../lib/adminControl';
import { ProfileAvatarPicker } from './ProfileAvatarPicker';

interface WelcomeStartPageProps {
  lang: Language;
  theme: 'light' | 'dark';
  initialProfile: UserProfile | null;
  isEditing?: boolean;
  googleUser?: FirebaseUser | null;
  authReady?: boolean;
  authBusy?: boolean;
  authError?: string | null;
  appConfig?: GlobalAppConfig;
  onGoogleSignIn?: () => void;
  onOpenAuthModal?: (tab: AuthModalTab, emailMode?: AuthEmailMode) => void;
  onGoogleSignOut?: () => void;
  onToggleLanguage: () => void;
  onToggleTheme: () => void;
  onSubmitProfile: (profile: UserProfile) => void;
  onCancelEdit?: () => void;
}

function PeriodIcon({
  period,
  className,
}: {
  period: GreetingPeriod;
  className?: string;
}) {
  switch (period) {
    case 'morning':
      return <Sunrise className={className} />;
    case 'afternoon':
      return <Sun className={className} />;
    case 'evening':
      return <Sunset className={className} />;
    case 'night':
      return <MoonStar className={className} />;
  }
}

export function WelcomeStartPage({
  lang,
  theme,
  initialProfile,
  isEditing = false,
  googleUser = null,
  authReady = true,
  authBusy = false,
  authError = null,
  appConfig = DEFAULT_APP_CONFIG,
  onGoogleSignIn,
  onOpenAuthModal,
  onGoogleSignOut,
  onToggleLanguage,
  onToggleTheme,
  onSubmitProfile,
  onCancelEdit,
}: WelcomeStartPageProps) {
  const t = UI_TEXT[lang];
  const isHi = lang === 'hi';
  const [name, setName] = useState(initialProfile?.name || googleUser?.displayName || '');
  const [targetExam, setTargetExam] = useState(initialProfile?.targetExam || '');
  const [phoneNumber, setPhoneNumber] = useState(
    initialProfile?.phoneNumber || googleUser?.phoneNumber || ''
  );
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(
    isSafeAvatarUrl(initialProfile?.photoDataUrl) ? initialProfile?.photoDataUrl : undefined
  );
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    if (!name.trim() && googleUser?.displayName) {
      setName(googleUser.displayName);
    }
  }, [googleUser?.displayName, name]);

  useEffect(() => {
    if (!phoneNumber.trim() && googleUser?.phoneNumber) {
      setPhoneNumber(googleUser.phoneNumber);
    }
  }, [googleUser?.phoneNumber, phoneNumber]);

  useEffect(() => {
    if (isSafeAvatarUrl(initialProfile?.photoDataUrl)) {
      setPhotoDataUrl(initialProfile?.photoDataUrl);
    }
  }, [initialProfile?.photoDataUrl]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const greeting = getTimeBasedGreeting(lang, now);
  const trimmedName = name.trim();
  const trimmedExam = targetExam.trim();
  const trimmedPhone = phoneNumber.trim().slice(0, 24);
  const previewAvatar = isSafeAvatarUrl(photoDataUrl)
    ? photoDataUrl
    : isSafeAvatarUrl(googleUser?.photoURL)
      ? googleUser?.photoURL || ''
      : '';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmedName || !trimmedExam) {
      setError(t.welcomeValidationError);
      return;
    }
    setError(null);
    onSubmitProfile({
      name: trimmedName,
      targetExam: trimmedExam,
      ...(photoDataUrl ? { photoDataUrl } : {}),
      ...(trimmedPhone ? { phoneNumber: trimmedPhone } : {}),
      updatedAt: new Date().toISOString(),
    });
  };

  const iconToneClass =
    greeting.period === 'morning'
      ? 'text-amber-600 dark:text-amber-400'
      : greeting.period === 'afternoon'
        ? 'text-blue-600 dark:text-blue-400'
        : greeting.period === 'evening'
          ? 'text-indigo-600 dark:text-indigo-400'
          : 'text-violet-600 dark:text-violet-400';

  return (
    <div className="relative z-10 flex min-h-screen min-h-dvh flex-col">
      {/* Clean Minimal Top Bar */}
      <header className="glass-chrome-header sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b px-4 sm:px-6 lg:px-10">
        <span className="bg-gradient-to-r from-blue-700 via-indigo-700 to-violet-700 bg-clip-text text-lg font-bold tracking-tight text-transparent whitespace-nowrap shrink-0 dark:from-blue-400 dark:via-indigo-400 dark:to-violet-400">
          {t.brand}
        </span>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleLanguage}
            aria-label={t.languageLabel}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Languages className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>{isHi ? 'English' : 'हिन्दी'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? t.switchToLight : t.switchToDark}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon className="h-4 w-4 text-slate-700" />
            )}
            <span className="hidden sm:inline">
              {theme === 'dark' ? t.switchToLight : t.switchToDark}
            </span>
          </button>

          {isEditing && onCancelEdit && (
            <button
              type="button"
              onClick={onCancelEdit}
              aria-label={t.cancelBtn}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </header>

      {/* Main Centered 2-Column Full Sign-Up & Profile Setup Stage */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
        <div className="grid w-full grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-12">
          {/* Left Editorial Welcome & Sign-Up Options Overview */}
          <div className="space-y-6 lg:col-span-5 lg:pt-4">
            <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
              <PeriodIcon period={greeting.period} className={`h-4 w-4 shrink-0 ${iconToneClass}`} />
              <span>{greeting.salutation}!</span>
            </div>

            <div className="space-y-3">
              <h1
                className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-white"
                style={{ textWrap: 'balance' }}
              >
                {isHi ? 'अपना स्टडी अकाउंट बनाएं और लक्ष्य पाएं' : 'Create Your Account & Ace Your Exam'}
              </h1>
              <p className="max-w-lg text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-300">
                {t.welcomeHeroSub}
              </p>
            </div>

            {/* Distinct Multi-Option Sign-Up Feature List */}
            <div className="divide-y divide-slate-200/80 border-t border-slate-200/80 pt-2 dark:divide-slate-800 dark:border-slate-800">
              <div className="py-3.5">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  01. {isHi ? 'Google / ईमेल / गेस्ट — आपकी पसंद' : 'Google, Email, OTP or Guest'}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-600 sm:text-sm dark:text-slate-400">
                  {isHi
                    ? 'कोई भी तरीका चुनें — गेस्ट सहित सभी यूज़र्स को नाम, प्रोफ़ाइल फ़ोटो और पूरे स्टडी फीचर्स मिलते हैं।'
                    : 'Pick whichever login works for you — every option including Guest supports name, photo & full features.'}
                </p>
              </div>
              <div className="py-3.5">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  02. {t.welcomeFeature2Title}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-600 sm:text-sm dark:text-slate-400">
                  {t.welcomeFeature2Desc}
                </p>
              </div>
              <div className="py-3.5">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  03. {t.welcomeFeature3Title}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-600 sm:text-sm dark:text-slate-400">
                  {t.welcomeFeature3Desc}
                </p>
              </div>
            </div>
          </div>

          {/* Right Full Sign-Up Options + Profile Photo & Details Card */}
          <div className="lg:col-span-7">
            <div className="glass-tile space-y-5 rounded-2xl border border-blue-200/80 bg-white p-6 shadow-sm sm:p-7 dark:border-slate-700/80 dark:bg-slate-900">
              {/* Header */}
              <div>
                <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {isEditing
                    ? t.welcomeFormEditTitle
                    : googleUser
                      ? isHi
                        ? 'अपनी प्रोफ़ाइल पूरी करें'
                        : 'Complete Your Profile'
                      : isHi
                        ? 'साइन अप / लॉगिन विकल्प'
                        : 'Sign Up & Sign In Options'}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm dark:text-slate-400">
                  {googleUser
                    ? isHi
                      ? 'अपना नाम, प्रोफ़ाइल फ़ोटो, मोबाइल नंबर और लक्ष्य परीक्षा चुनकर शुरू करें।'
                      : 'Add your name, profile photo, optional phone number, and target exam to begin.'
                    : isHi
                      ? 'नया खाता बनाएं, लॉगिन करें, या बिना खाते के गेस्ट के रूप में सीधे शुरू करें।'
                      : 'Create a new account, sign in to an existing one, or jump straight in as a Guest.'}
                </p>
              </div>

              {/* Account Status OR Multi-Option Sign-Up Cards */}
              {(onGoogleSignIn || onOpenAuthModal) && (
                <div className="space-y-3 border-b border-slate-200/80 pb-5 dark:border-slate-800">
                  {googleUser ? (
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200/90 bg-emerald-50/60 px-3.5 py-2.5 dark:border-emerald-800/60 dark:bg-emerald-950/40">
                      <div className="flex min-w-0 items-center gap-2.5">
                        {previewAvatar ? (
                          <img
                            src={previewAvatar}
                            alt={googleUser.displayName || 'Account avatar'}
                            referrerPolicy="no-referrer"
                            className="h-9 w-9 shrink-0 rounded-full border border-emerald-200 object-cover dark:border-emerald-700"
                          />
                        ) : (
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-700 text-xs font-bold text-white">
                            {googleUser.isAnonymous ? (
                              <UserRound className="h-4 w-4" />
                            ) : !googleUser.email && googleUser.phoneNumber && !googleUser.displayName ? (
                              <Smartphone className="h-4 w-4" />
                            ) : (
                              (trimmedName || googleUser.displayName || googleUser.email || googleUser.phoneNumber || 'U')
                                .charAt(0)
                                .toUpperCase()
                            )}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                            <Cloud className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                            <span className="truncate">
                              {googleUser.isAnonymous
                                ? isHi
                                  ? 'गेस्ट सेशन सक्रिय'
                                  : 'Signed in as Guest'
                                : !googleUser.email && googleUser.phoneNumber
                                  ? t.phoneSignedInAsLabel
                                  : t.googleSignedInAsLabel}
                            </span>
                          </p>
                          <p className="truncate text-[11px] text-emerald-800/85 dark:text-emerald-300/90">
                            {googleUser.isAnonymous
                              ? isHi
                                ? 'नाम और फ़ोटो नीचे जोड़ सकते हैं'
                                : 'Customize your name & photo below'
                              : googleUser.email || googleUser.phoneNumber}
                          </p>
                        </div>
                      </div>
                      {onGoogleSignOut && (
                        <button
                          type="button"
                          disabled={authBusy}
                          onClick={onGoogleSignOut}
                          className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                          <LogOut className="h-3.5 w-3.5" />
                          {t.googleSignOutBtn}
                        </button>
                      )}
                    </div>
                  ) : (
                    <>
                      {/* Primary Sign-Up / Sign-In Buttons Grid */}
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {onGoogleSignIn && appConfig.googleLoginEnabled && (
                          <button
                            type="button"
                            disabled={!authReady || authBusy}
                            onClick={onGoogleSignIn}
                            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-2xs transition-colors hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap sm:col-span-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                          >
                            {authBusy ? (
                              <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                            ) : (
                              <GoogleLogoIcon className="h-4 w-4 shrink-0" />
                            )}
                            <span>{t.googleContinueBtn}</span>
                          </button>
                        )}

                        {onOpenAuthModal && appConfig.emailLoginEnabled && (
                          <>
                            <button
                              type="button"
                              disabled={!authReady || authBusy}
                              onClick={() => onOpenAuthModal('email', 'signup')}
                              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap sm:text-sm dark:bg-blue-600 dark:hover:bg-blue-500"
                            >
                              <UserPlus className="h-4 w-4 shrink-0" />
                              <span>{isHi ? 'नया खाता बनाएं (ईमेल)' : 'Sign Up with Email'}</span>
                            </button>

                            <button
                              type="button"
                              disabled={!authReady || authBusy}
                              onClick={() => onOpenAuthModal('email', 'signin')}
                              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50/90 px-4 py-2.5 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-100 disabled:opacity-60 whitespace-nowrap sm:text-sm dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-200 dark:hover:bg-blue-900/60"
                            >
                              <LogIn className="h-4 w-4 shrink-0" />
                              <span>{isHi ? 'ईमेल से लॉगिन' : 'Sign In (Email)'}</span>
                            </button>
                          </>
                        )}

                        {onOpenAuthModal && appConfig.phoneLoginEnabled && (
                          <button
                            type="button"
                            disabled={!authReady || authBusy}
                            onClick={() => onOpenAuthModal('phone')}
                            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/90 px-4 py-2 text-xs font-semibold text-indigo-800 transition-colors hover:bg-indigo-100 disabled:opacity-60 whitespace-nowrap dark:border-indigo-800/70 dark:bg-indigo-950/60 dark:text-indigo-200 dark:hover:bg-indigo-900/60"
                          >
                            <Smartphone className="h-4 w-4 shrink-0" />
                            <span>{isHi ? 'मोबाइल OTP लॉगिन' : 'Mobile OTP Sign In'}</span>
                          </button>
                        )}

                        {onOpenAuthModal && appConfig.guestLoginEnabled && (
                          <button
                            type="button"
                            disabled={!authReady || authBusy}
                            onClick={() => onOpenAuthModal('guest')}
                            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/90 px-4 py-2 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 disabled:opacity-60 whitespace-nowrap dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-200 dark:hover:bg-emerald-900/60"
                          >
                            <UserRound className="h-4 w-4 shrink-0" />
                            <span>{isHi ? 'गेस्ट (बिना पासवर्ड)' : 'Continue as Guest'}</span>
                          </button>
                        )}
                      </div>

                      {!isEditing && (
                        <div className="flex items-center gap-3 pt-1">
                          <div className="h-px flex-1 bg-slate-200/80 dark:bg-slate-800" />
                          <span className="text-[11px] font-medium text-slate-400">
                            {isHi ? 'या सीधे नीचे प्रोफ़ाइल बनाकर शुरू करें' : 'or set up your profile below'}
                          </span>
                          <div className="h-px flex-1 bg-slate-200/80 dark:bg-slate-800" />
                        </div>
                      )}
                    </>
                  )}

                  {authError && (
                    <p
                      role="alert"
                      className="select-text whitespace-pre-line break-words rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-200"
                    >
                      {authError}
                    </p>
                  )}
                </div>
              )}

              {/* Profile Photo, Name, Optional Phone & Target Exam Form */}
              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Profile Photo Picker (works for Guest, Email, OTP & Google users) */}
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
                  <p className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {isHi ? 'प्रोफ़ाइल फ़ोटो (वैकल्पिक — सभी यूज़र्स के लिए)' : 'Profile Photo (optional — for Guest & all users)'}
                  </p>
                  <ProfileAvatarPicker
                    lang={lang}
                    name={trimmedName}
                    value={photoDataUrl}
                    fallbackPhotoUrl={googleUser?.photoURL}
                    onChange={setPhotoDataUrl}
                    size="lg"
                  />
                </div>

                {/* Name + Optional Mobile Row */}
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="welcome-user-name"
                      className="block text-xs font-semibold text-slate-800 sm:text-sm dark:text-slate-200"
                    >
                      {t.welcomeNameLabel}
                    </label>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="welcome-user-name"
                        type="text"
                        maxLength={48}
                        value={name}
                        onChange={(e) => {
                          setName(e.target.value);
                          if (error) setError(null);
                        }}
                        placeholder={t.welcomeNamePlaceholder}
                        className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="welcome-user-phone"
                      className="block text-xs font-semibold text-slate-800 sm:text-sm dark:text-slate-200"
                    >
                      {isHi ? 'मोबाइल नंबर (वैकल्पिक)' : 'Phone Number (optional)'}
                    </label>
                    <div className="relative">
                      <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="welcome-user-phone"
                        type="tel"
                        inputMode="tel"
                        maxLength={24}
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value)}
                        placeholder="+91 98765 43210"
                        className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>
                  </div>
                </div>

                {/* Target Exam Field */}
                <div className="space-y-2">
                  <label
                    htmlFor="welcome-target-exam"
                    className="block text-xs font-semibold text-slate-800 sm:text-sm dark:text-slate-200"
                  >
                    {t.welcomeExamLabel}
                  </label>
                  <div className="relative">
                    <GraduationCap className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="welcome-target-exam"
                      type="text"
                      maxLength={64}
                      value={targetExam}
                      onChange={(e) => {
                        setTargetExam(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder={t.welcomeExamPlaceholder}
                      className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>

                  {/* Quick-Pick Exam Selector Buttons */}
                  <div className="pt-1">
                    <p className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                      {t.welcomeQuickExamsLabel}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {POPULAR_TARGET_EXAMS.map((exam) => {
                        const isSelected =
                          trimmedExam.toLowerCase() === exam.toLowerCase();
                        return (
                          <button
                            key={exam}
                            type="button"
                            onClick={() => {
                              setTargetExam(exam);
                              if (error) setError(null);
                            }}
                            className={`min-h-[34px] rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                              isSelected
                                ? 'border-blue-700 bg-blue-700 text-white dark:border-blue-500 dark:bg-blue-600'
                                : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-blue-500 dark:hover:bg-slate-700'
                            }`}
                          >
                            {exam}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Quick Email Reminder Tip */}
                {!googleUser && appConfig.emailLoginEnabled && onOpenAuthModal && (
                  <p className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    <Mail className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                    <span>
                      {isHi ? 'क्या आपका पहले से खाता है?' : 'Already have an account?'}{' '}
                      <button
                        type="button"
                        onClick={() => onOpenAuthModal('email', 'signin')}
                        className="font-semibold text-blue-700 hover:underline dark:text-blue-400"
                      >
                        {isHi ? 'यहाँ लॉगिन करें' : 'Sign in here'}
                      </button>
                    </span>
                  </p>
                )}

                {error && (
                  <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                    {error}
                  </p>
                )}

                {/* Primary CTA Row */}
                <div className="flex items-center gap-2.5 pt-1">
                  {isEditing && onCancelEdit && (
                    <button
                      type="button"
                      onClick={onCancelEdit}
                      className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      {t.cancelBtn}
                    </button>
                  )}
                  <button
                    type="submit"
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap dark:bg-blue-600 dark:hover:bg-blue-500"
                  >
                    <span>{isEditing ? t.welcomeSaveProfileBtn : t.welcomeStartBtn}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
