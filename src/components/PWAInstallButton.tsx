import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import type { Language } from '../types';
import { UI_TEXT } from '../i18n';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  lang: Language;
  variant?: 'sidebar' | 'compact';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  lang,
  variant = 'sidebar',
}) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const t = UI_TEXT[lang];

  // Suppress install prompt when already running in standalone installed mode
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  // In compact header mode, show when native install is ready OR on mobile Android/iOS devices
  if (variant === 'compact' && !isInstallable && !isAndroid && !isIOS) {
    return null;
  }

  return (
    <>
      {variant === 'sidebar' ? (
        <button
          type="button"
          onClick={handleClick}
          className="flex min-h-[38px] w-full items-center justify-between rounded-lg border border-blue-200 bg-blue-50/80 px-3 py-1.5 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-100 whitespace-nowrap dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-200 dark:hover:bg-blue-900/60"
        >
          <span className="inline-flex items-center gap-2">
            {isInstallable ? (
              <Download className="h-3.5 w-3.5 text-blue-700 dark:text-blue-300" />
            ) : (
              <Smartphone className="h-3.5 w-3.5 text-blue-700 dark:text-blue-300" />
            )}
            {t.installAppBtn}
          </span>
          <span className="text-[11px] font-medium text-blue-700 dark:text-blue-300">
            Android
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          aria-label={t.installAppBtn}
          title={t.installAppBtn}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-100 lg:hidden whitespace-nowrap shrink-0 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-200"
        >
          <Download className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{t.installAppBtn}</span>
        </button>
      )}

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-700 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-700 text-white">
                  <Smartphone className="h-4 w-4" />
                </div>
                <h3
                  id="pwa-install-guide-title"
                  className="text-base font-semibold text-slate-900 dark:text-slate-100"
                >
                  {t.installModalTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label={t.closeCameraBtn}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm text-slate-700 dark:text-slate-300">
                <li>{t.installIosStep1}</li>
                <li>{t.installIosStep2}</li>
              </ol>
            ) : (
              <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm text-slate-700 dark:text-slate-300">
                <li>{t.installAndroidStep1}</li>
                <li>{t.installAndroidStep2}</li>
                <li>{t.installAndroidStep3}</li>
              </ol>
            )}

            <p className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300">
              {t.installGuideNote}
            </p>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-4 min-h-[40px] w-full rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800"
            >
              {t.closeCameraBtn}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
