import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Cloud,
  GraduationCap,
  Languages,
  Loader2,
  LogOut,
  Moon,
  MoonStar,
  Smartphone,
  Sun,
  Sunrise,
  Sunset,
  User,
  X,
} from 'lucide-react';
import type { User as FirebaseUser } from 'firebase/auth';
import type { Language, UserProfile } from '../types';
import { UI_TEXT } from '../i18n';
import {
  getTimeBasedGreeting,
  POPULAR_TARGET_EXAMS,
  type GreetingPeriod,
} from '../lib/userProfile';
import { GoogleLogoIcon } from './GoogleAccountControl';

interface WelcomeStartPageProps {
  lang: Language;
  theme: 'light' | 'dark';
  initialProfile: UserProfile | null;
  isEditing?: boolean;
  googleUser?: FirebaseUser | null;
  authReady?: boolean;
  authBusy?: boolean;
  authError?: string | null;
  onGoogleSignIn?: () => void;
  onPhoneSignIn?: () => void;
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
  onGoogleSignIn,
  onPhoneSignIn,
  onGoogleSignOut,
  onToggleLanguage,
  onToggleTheme,
  onSubmitProfile,
  onCancelEdit,
}: WelcomeStartPageProps) {
  const t = UI_TEXT[lang];
  const [name, setName] = useState(initialProfile?.name || googleUser?.displayName || '');
  const [targetExam, setTargetExam] = useState(initialProfile?.targetExam || '');
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    if (!name.trim() && googleUser?.displayName) {
      setName(googleUser.displayName);
    }
  }, [googleUser?.displayName, name]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const greeting = getTimeBasedGreeting(lang, now);
  const trimmedName = name.trim();
  const trimmedExam = targetExam.trim();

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
        <span className="bg-gradient-to-r from-blue-700 via-indigo-700 to-violet-700 bg-clip-text text-lg font-bold tracking-tight text-transparent whitespace-nowrap shrink-0">
          {t.brand}
        </span>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleLanguage}
            aria-label={t.languageLabel}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Languages className="h-3.5 w-3.5 text-indigo-600" />
            <span>{lang === 'hi' ? 'English' : 'हिन्दी'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? t.switchToLight : t.switchToDark}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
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
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </header>

      {/* Main Centered 2-Column Welcome Stage */}
      <main className="mx-auto flex w-full max-w-5xl flex-1 items-center px-4 py-8 sm:px-6 lg:px-10 lg:py-12">
        <div className="grid w-full grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left Editorial Welcome & Greeting Column */}
          <div className="space-y-6 lg:col-span-6">
            <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700">
              <PeriodIcon period={greeting.period} className={`h-4 w-4 shrink-0 ${iconToneClass}`} />
              <span>{greeting.salutation}!</span>
            </div>

            <div className="space-y-3">
              <h1
                className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl"
                style={{ textWrap: 'balance' }}
              >
                {t.welcomeHeroTitle}
              </h1>
              <p className="max-w-lg text-base leading-relaxed text-slate-600">
                {t.welcomeHeroSub}
              </p>
            </div>

            <div className="divide-y divide-slate-200/80 border-t border-slate-200/80 pt-2">
              <div className="py-3.5">
                <p className="text-sm font-semibold text-slate-900">
                  01. {t.welcomeFeature1Title}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-600 sm:text-sm">
                  {t.welcomeFeature1Desc}
                </p>
              </div>
              <div className="py-3.5">
                <p className="text-sm font-semibold text-slate-900">
                  02. {t.welcomeFeature2Title}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-600 sm:text-sm">
                  {t.welcomeFeature2Desc}
                </p>
              </div>
              <div className="py-3.5">
                <p className="text-sm font-semibold text-slate-900">
                  03. {t.welcomeFeature3Title}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-600 sm:text-sm">
                  {t.welcomeFeature3Desc}
                </p>
              </div>
            </div>
          </div>

          {/* Right Frosted Glass Profile Setup Form */}
          <div className="lg:col-span-6">
            <form
              onSubmit={handleSubmit}
              className="glass-tile space-y-5 rounded-2xl border border-blue-200/80 bg-white p-6 sm:p-8"
            >
              <div>
                <h2 className="text-xl font-bold tracking-tight text-slate-900">
                  {isEditing ? t.welcomeFormEditTitle : t.welcomeFormTitle}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm">
                  {t.welcomeFormSub}
                </p>
              </div>

              {/* Account Multi-Device Cloud Sync & Recovery (Google or Mobile OTP) */}
              {(onGoogleSignIn || onPhoneSignIn) && (
                <div className="space-y-3 border-b border-slate-200/80 pb-4">
                  {googleUser ? (
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200/90 bg-emerald-50/60 px-3.5 py-2.5 dark:border-emerald-800/60 dark:bg-emerald-950/40">
                      <div className="flex min-w-0 items-center gap-2.5">
                        {googleUser.photoURL ? (
                          <img
                            src={googleUser.photoURL}
                            alt={googleUser.displayName || 'Account avatar'}
                            referrerPolicy="no-referrer"
                            className="h-8 w-8 shrink-0 rounded-full border border-emerald-200 object-cover"
                          />
                        ) : (
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-700 text-xs font-bold text-white">
                            {!googleUser.email && googleUser.phoneNumber && !googleUser.displayName ? (
                              <Smartphone className="h-4 w-4" />
                            ) : (
                              (googleUser.displayName || googleUser.email || googleUser.phoneNumber || 'U')
                                .charAt(0)
                                .toUpperCase()
                            )}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                            <Cloud className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                            <span className="truncate">
                              {!googleUser.email && googleUser.phoneNumber
                                ? t.phoneSignedInAsLabel
                                : t.googleSignedInAsLabel}
                            </span>
                          </p>
                          <p className="truncate text-[11px] text-emerald-800/85 dark:text-emerald-300/90">
                            {googleUser.email || googleUser.phoneNumber}
                          </p>
                        </div>
                      </div>
                      {onGoogleSignOut && (
                        <button
                          type="button"
                          disabled={authBusy}
                          onClick={onGoogleSignOut}
                          className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          <LogOut className="h-3.5 w-3.5" />
                          {t.googleSignOutBtn}
                        </button>
                      )}
                    </div>
                  ) : (
                    <>
                      <div className="space-y-2.5">
                        {onGoogleSignIn && (
                          <button
                            type="button"
                            disabled={!authReady || authBusy}
                            onClick={onGoogleSignIn}
                            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-2xs transition-colors hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                          >
                            {authBusy ? (
                              <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                            ) : (
                              <GoogleLogoIcon className="h-4 w-4 shrink-0" />
                            )}
                            <span>{t.googleContinueBtn}</span>
                          </button>
                        )}
                        {onPhoneSignIn && (
                          <button
                            type="button"
                            disabled={!authReady || authBusy}
                            onClick={onPhoneSignIn}
                            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-xl border border-blue-200 bg-blue-50/80 px-4 py-2.5 text-sm font-semibold text-blue-800 shadow-2xs transition-colors hover:bg-blue-100/80 disabled:opacity-60 whitespace-nowrap dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-200 dark:hover:bg-blue-900/60"
                          >
                            <Smartphone className="h-4 w-4 shrink-0" />
                            <span>{t.phoneContinueBtn}</span>
                          </button>
                        )}
                      </div>
                      <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                        {t.googleWelcomeCardHint}
                      </p>
                      {!isEditing && (
                        <div className="flex items-center gap-3 pt-1">
                          <div className="h-px flex-1 bg-slate-200/80" />
                          <span className="text-[11px] font-medium text-slate-400">
                            {t.googleWelcomeDivider}
                          </span>
                          <div className="h-px flex-1 bg-slate-200/80" />
                        </div>
                      )}
                    </>
                  )}

                  {authError && (
                    <p
                      role="alert"
                      className="select-text whitespace-pre-line break-words rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
                    >
                      {authError}
                    </p>
                  )}
                </div>
              )}

              {/* Name Field */}
              <div className="space-y-1.5">
                <label
                  htmlFor="welcome-user-name"
                  className="block text-xs font-semibold text-slate-800 sm:text-sm"
                >
                  {t.welcomeNameLabel}
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="welcome-user-name"
                    type="text"
                    autoFocus
                    maxLength={48}
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder={t.welcomeNamePlaceholder}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
              </div>

              {/* Target Exam Field */}
              <div className="space-y-2">
                <label
                  htmlFor="welcome-target-exam"
                  className="block text-xs font-semibold text-slate-800 sm:text-sm"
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
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>

                {/* Quick-Pick Exam Selector Buttons */}
                <div className="pt-1">
                  <p className="mb-2 text-xs font-medium text-slate-500">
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
                              ? 'border-blue-700 bg-blue-700 text-white'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800'
                          }`}
                        >
                          {exam}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Live Personalized Greeting Preview */}
              {(trimmedName || trimmedExam) && (
                <div className="border-t border-slate-200/80 pt-3.5 text-xs leading-relaxed text-slate-600 sm:text-sm">
                  <p className="font-semibold text-slate-900">
                    {greeting.salutation}
                    {trimmedName ? `, ${trimmedName}` : ''}!
                  </p>
                  {trimmedExam && (
                    <p className="mt-0.5 text-slate-600">
                      {t.welcomePreviewPrefix}:{' '}
                      <span className="font-semibold text-blue-700">{trimmedExam}</span>
                    </p>
                  )}
                </div>
              )}

              {error && (
                <p role="alert" className="text-xs font-medium text-rose-600">
                  {error}
                </p>
              )}

              {/* Primary CTA Row */}
              <div className="flex items-center gap-2.5 pt-1">
                {isEditing && onCancelEdit && (
                  <button
                    type="button"
                    onClick={onCancelEdit}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                  >
                    {t.cancelBtn}
                  </button>
                )}
                <button
                  type="submit"
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap"
                >
                  <span>{isEditing ? t.welcomeSaveProfileBtn : t.welcomeStartBtn}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
