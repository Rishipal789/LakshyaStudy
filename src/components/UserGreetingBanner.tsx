import React, { useEffect, useState } from 'react';
import { MoonStar, Pencil, Sun, Sunrise, Sunset } from 'lucide-react';
import type { Language, UserProfile } from '../types';
import { UI_TEXT } from '../i18n';
import { getTimeBasedGreeting, isSafeAvatarUrl, type GreetingPeriod } from '../lib/userProfile';

interface UserGreetingBannerProps {
  lang: Language;
  profile: UserProfile;
  onEditProfile: () => void;
}

function GreetingIcon({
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

export function UserGreetingBanner({
  lang,
  profile,
  onEditProfile,
}: UserGreetingBannerProps) {
  const t = UI_TEXT[lang];
  const [now, setNow] = useState(() => new Date());
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    setAvatarFailed(false);
  }, [profile.photoDataUrl]);

  const greeting = getTimeBasedGreeting(lang, now);
  const avatarSrc = !avatarFailed && isSafeAvatarUrl(profile.photoDataUrl) ? profile.photoDataUrl : '';

  const surfaceAccentClass =
    greeting.period === 'morning'
      ? 'border-amber-200/90 from-amber-50 via-orange-50/50 to-white dark:border-amber-900/50 dark:from-amber-950/35 dark:via-slate-900 dark:to-slate-900'
      : greeting.period === 'afternoon'
        ? 'border-blue-200/90 from-blue-50 via-indigo-50/45 to-white dark:border-blue-900/50 dark:from-blue-950/35 dark:via-slate-900 dark:to-slate-900'
        : greeting.period === 'evening'
          ? 'border-indigo-200/90 from-indigo-50 via-violet-50/45 to-white dark:border-indigo-900/50 dark:from-indigo-950/35 dark:via-slate-900 dark:to-slate-900'
          : 'border-violet-200/90 from-violet-50 via-indigo-50/45 to-white dark:border-violet-900/50 dark:from-violet-950/35 dark:via-slate-900 dark:to-slate-900';

  const iconBoxClass =
    greeting.period === 'morning'
      ? 'bg-amber-500 text-white'
      : greeting.period === 'afternoon'
        ? 'bg-blue-700 text-white'
        : greeting.period === 'evening'
          ? 'bg-indigo-700 text-white'
          : 'bg-violet-700 text-white';

  return (
    <section
      aria-label={greeting.salutation}
      className={`mb-5 flex flex-col gap-3 rounded-xl border bg-gradient-to-r px-5 py-4 sm:flex-row sm:items-center sm:justify-between ${surfaceAccentClass}`}
    >
      <div className="flex min-w-0 items-start gap-3.5 sm:items-center">
        {avatarSrc ? (
          <img
            src={avatarSrc}
            alt={profile.name}
            referrerPolicy="no-referrer"
            onError={() => setAvatarFailed(true)}
            className="mt-0.5 h-11 w-11 shrink-0 rounded-full border-2 border-white object-cover shadow-xs sm:mt-0 dark:border-slate-700"
          />
        ) : (
          <div
            className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl sm:mt-0 ${iconBoxClass}`}
          >
            <GreetingIcon period={greeting.period} className="h-5 w-5" />
          </div>
        )}

        <div className="min-w-0">
          <h2 className="truncate text-base font-bold tracking-tight text-slate-900 sm:text-lg">
            {greeting.salutation}, {profile.name}!
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-600 sm:text-sm">
            <span className="font-semibold text-blue-800">
              {t.greetingTargetExamLabel}: {profile.targetExam}
            </span>
            <span aria-hidden="true"> · </span>
            <span>{greeting.message}</span>
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onEditProfile}
        className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 self-start rounded-lg border border-slate-200/90 bg-white/85 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-white hover:text-slate-900 sm:self-center whitespace-nowrap"
      >
        <Pencil className="h-3.5 w-3.5 text-slate-500" />
        {t.greetingEditProfileBtn}
      </button>
    </section>
  );
}
