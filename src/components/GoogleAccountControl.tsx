import React, { useEffect, useRef, useState } from 'react';
import { Cloud, Loader2, LogOut, RefreshCw, Smartphone } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { Language } from '../types';
import { UI_TEXT } from '../i18n';

export function GoogleLogoIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

interface GoogleAccountControlProps {
  lang: Language;
  variant: 'sidebar' | 'header';
  user: User | null;
  authReady: boolean;
  authBusy: boolean;
  syncing: boolean;
  onSignIn: () => void;
  onPhoneSignIn?: () => void;
  onSignOut: () => void;
}

export function GoogleAccountControl({
  lang,
  variant,
  user,
  authReady,
  authBusy,
  syncing,
  onSignIn,
  onPhoneSignIn,
  onSignOut,
}: GoogleAccountControlProps) {
  const t = UI_TEXT[lang];
  const [menuOpen, setMenuOpen] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setImgFailed(false);
  }, [user?.photoURL]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (ev: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(ev.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [menuOpen]);

  const contactLabel = (user?.email || user?.phoneNumber || '').trim();
  const isPhoneOnly = Boolean(user && !user.email && user.phoneNumber);
  const initialLetter = (user?.displayName || contactLabel || 'U').trim().charAt(0).toUpperCase();

  if (variant === 'sidebar') {
    if (!user) {
      return (
        <div className="space-y-1.5">
          <button
            type="button"
            disabled={!authReady || authBusy}
            onClick={onSignIn}
            className="flex min-h-[38px] w-full items-center justify-center gap-2 rounded-lg border border-slate-300/90 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-2xs transition-colors hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
          >
            {authBusy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
            ) : (
              <GoogleLogoIcon className="h-3.5 w-3.5 shrink-0" />
            )}
            <span>{t.googleSignInBtn}</span>
          </button>
          {onPhoneSignIn && (
            <button
              type="button"
              disabled={!authReady || authBusy}
              onClick={onPhoneSignIn}
              className="flex min-h-[36px] w-full items-center justify-center gap-2 rounded-lg border border-blue-200/90 bg-blue-50/70 px-3 py-1.5 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-100/70 disabled:opacity-60 whitespace-nowrap dark:border-blue-800/60 dark:bg-blue-950/50 dark:text-blue-200 dark:hover:bg-blue-900/50"
            >
              <Smartphone className="h-3.5 w-3.5 shrink-0" />
              <span>{t.phoneSignInBtn}</span>
            </button>
          )}
          <p className="px-0.5 text-[11px] leading-snug text-slate-500">
            {t.googleSyncOfflineHint}
          </p>
        </div>
      );
    }

    return (
      <div className="rounded-lg border border-emerald-200/80 bg-white/90 p-2.5">
        <div className="flex items-center gap-2.5">
          {user.photoURL && !imgFailed ? (
            <img
              src={user.photoURL}
              alt={user.displayName || 'Google account'}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-8 w-8 shrink-0 rounded-full border border-slate-200 object-cover"
            />
          ) : (
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-700 text-xs font-bold text-white">
              {isPhoneOnly && !user.displayName ? <Smartphone className="h-4 w-4" /> : initialLetter}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-slate-900">
              {user.displayName || contactLabel}
            </p>
            <p className="truncate text-[11px] text-slate-500">{contactLabel}</p>
          </div>
          <button
            type="button"
            disabled={authBusy}
            onClick={onSignOut}
            aria-label={t.googleSignOutBtn}
            title={t.googleSignOutBtn}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-700"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="mt-2 flex items-center gap-1.5 border-t border-slate-100 pt-2 text-[11px] font-medium text-emerald-700">
          {syncing ? (
            <>
              <RefreshCw className="h-3 w-3 shrink-0 animate-spin text-blue-600" />
              <span className="truncate text-blue-700">{t.googleSyncingLabel}</span>
            </>
          ) : (
            <>
              <Cloud className="h-3 w-3 shrink-0 text-emerald-600" />
              <span className="truncate">{t.googleSyncActiveLabel}</span>
            </>
          )}
        </div>
      </div>
    );
  }

  // Header compact variant (great for mobile & quick desktop access)
  if (!user) {
    return (
      <button
        type="button"
        disabled={!authReady || authBusy}
        onClick={onSignIn}
        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
      >
        {authBusy ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
        ) : (
          <GoogleLogoIcon className="h-3.5 w-3.5 shrink-0" />
        )}
        <span className="hidden sm:inline">{t.googleSignInShortBtn}</span>
      </button>
    );
  }

  return (
    <div ref={popoverRef} className="relative">
      <button
        type="button"
        onClick={() => setMenuOpen((prev) => !prev)}
        aria-expanded={menuOpen}
        aria-label={t.googleAccountMenuLabel}
        className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-emerald-200/90 bg-white px-2 py-1 text-xs font-medium text-slate-800 transition-colors hover:bg-emerald-50/40 whitespace-nowrap shrink-0"
      >
        {user.photoURL && !imgFailed ? (
          <img
            src={user.photoURL}
            alt={user.displayName || 'Google account'}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-6 w-6 rounded-full border border-slate-200 object-cover"
          />
        ) : (
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-700 text-[11px] font-bold text-white">
            {isPhoneOnly && !user.displayName ? <Smartphone className="h-3.5 w-3.5" /> : initialLetter}
          </span>
        )}
        <Cloud
          className={`h-3.5 w-3.5 shrink-0 ${
            syncing ? 'animate-pulse text-blue-600' : 'text-emerald-600'
          }`}
        />
      </button>

      {menuOpen && (
        <div
          role="dialog"
          aria-label={t.googleAccountMenuLabel}
          className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-4 shadow-lg z-50"
        >
          <div className="flex items-center gap-3">
            {user.photoURL && !imgFailed ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'Google account'}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-10 w-10 shrink-0 rounded-full border border-slate-200 object-cover"
              />
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-700 text-sm font-bold text-white">
                {isPhoneOnly && !user.displayName ? <Smartphone className="h-5 w-5" /> : initialLetter}
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900">
                {user.displayName || (isPhoneOnly ? t.phoneSignedInAsLabel : t.googleSignedInAsLabel)}
              </p>
              <p className="truncate text-xs text-slate-500">{contactLabel}</p>
            </div>
          </div>

          <div className="mt-3 rounded-lg border border-emerald-200/80 bg-emerald-50/60 px-3 py-2 text-xs text-emerald-900">
            <p className="flex items-center gap-1.5 font-semibold">
              {syncing ? (
                <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin text-blue-600" />
              ) : (
                <Cloud className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              )}
              <span>{syncing ? t.googleSyncingLabel : t.googleSyncActiveLabel}</span>
            </p>
            <p className="mt-1 leading-relaxed text-emerald-800/90">
              {t.googleMultiDeviceHint}
            </p>
          </div>

          <button
            type="button"
            disabled={authBusy}
            onClick={() => {
              setMenuOpen(false);
              onSignOut();
            }}
            className="mt-3 flex min-h-[38px] w-full items-center justify-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>{t.googleSignOutBtn}</span>
          </button>
        </div>
      )}
    </div>
  );
}
