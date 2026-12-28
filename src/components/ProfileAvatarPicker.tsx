import React, { useRef, useState } from 'react';
import { Camera, Loader2, Trash2, UserRound } from 'lucide-react';
import type { Language } from '../types';
import { compressAvatarFileToDataUrl, isSafeAvatarUrl } from '../lib/userProfile';

interface ProfileAvatarPickerProps {
  lang: Language;
  name?: string;
  value?: string;
  fallbackPhotoUrl?: string | null;
  onChange: (nextPhotoDataUrl: string | undefined) => void;
  size?: 'md' | 'lg';
}

export function ProfileAvatarPicker({
  lang,
  name = '',
  value,
  fallbackPhotoUrl,
  onChange,
  size = 'md',
}: ProfileAvatarPickerProps) {
  const isHi = lang === 'hi';
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const displaySrc = isSafeAvatarUrl(value)
    ? value
    : isSafeAvatarUrl(fallbackPhotoUrl)
      ? fallbackPhotoUrl
      : '';
  const initial = name.trim().charAt(0).toUpperCase();
  const dimClass = size === 'lg' ? 'h-16 w-16' : 'h-14 w-14';

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const dataUrl = await compressAvatarFileToDataUrl(file);
      onChange(dataUrl);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isHi
            ? 'फ़ोटो अपलोड नहीं हो सकी।'
            : 'Could not upload photo.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-3.5">
        <div
          className={`relative flex ${dimClass} shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-blue-200/90 bg-gradient-to-br from-blue-700 to-indigo-600 text-lg font-bold text-white shadow-xs dark:border-blue-800`}
        >
          {displaySrc ? (
            <img
              src={displaySrc}
              alt={name || 'Profile photo'}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          ) : initial ? (
            <span>{initial}</span>
          ) : (
            <UserRound className="h-6 w-6 opacity-90" />
          )}
          {busy && (
            <div className="absolute inset-0 flex items-center justify-center bg-slate-950/50">
              <Loader2 className="h-5 w-5 animate-spin text-white" />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <Camera className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            <span>
              {displaySrc
                ? isHi
                  ? 'फ़ोटो बदलें'
                  : 'Change Photo'
                : isHi
                  ? 'प्रोफ़ाइल फ़ोटो लगाएं'
                  : 'Add Photo'}
            </span>
          </button>

          {value && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setError(null);
                onChange(undefined);
              }}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{isHi ? 'हटाएं' : 'Remove'}</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <p role="alert" className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}
    </div>
  );
}
