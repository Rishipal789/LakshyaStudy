import React, { useState } from 'react';
import { ArrowUpRight, Instagram } from 'lucide-react';
import type { Language } from '../types';
import { UI_TEXT } from '../i18n';

const DEVELOPER_PHOTO_URL =
  '/assets/aistudio/IMG_20260202_204410918_HDR_PORTRAIT_9c672af1.jpg';

const DEVELOPER_INSTAGRAM_HANDLE = '@the_lost_spartan_06';
const DEVELOPER_INSTAGRAM_URL =
  'https://www.instagram.com/the_lost_spartan_06?lqvp=ejZ0ZnV0dW5rYXh1';

const DEVELOPER_BIO_TEXT =
  "Hi everyone, I'm Rishi. As someone who spends hours every day preparing for competitive exams, I realized that the hardest part of studying isn't a lack of resources—it's maintaining real focus. Most study apps felt too complicated or distracting, so I decided to build the exact tool I wished I had: clean, fast, and built strictly for deep focus. Whether you're preparing for a big exam or just trying to finish your daily syllabus, I built this to keep you on track. Let's get to work!";

interface AboutDeveloperSectionProps {
  lang: Language;
  onInspectPhoto?: (src: string, name: string) => void;
}

export function AboutDeveloperSection({
  lang,
  onInspectPhoto,
}: AboutDeveloperSectionProps) {
  const t = UI_TEXT[lang];
  const [photoFailed, setPhotoFailed] = useState(false);

  return (
    <section
      aria-label={t.aboutDevSectionTitle}
      className="overflow-hidden rounded-xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/75 via-blue-50/35 to-white shadow-xs"
    >
      <div className="grid grid-cols-1 items-stretch md:grid-cols-12">
        {/* Developer Portrait Photo */}
        <div className="relative min-h-[260px] overflow-hidden bg-slate-900 md:col-span-5 md:min-h-[300px]">
          {!photoFailed ? (
            <button
              type="button"
              onClick={() => onInspectPhoto?.(DEVELOPER_PHOTO_URL, 'Rishi — Developer of LakshyaStudy')}
              aria-label={t.aboutDevViewPhotoLabel}
              className="group relative block h-full w-full cursor-zoom-in text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500"
            >
              <img
                src={DEVELOPER_PHOTO_URL}
                alt="Rishi, creator and developer of LakshyaStudy"
                referrerPolicy="no-referrer"
                onError={() => setPhotoFailed(true)}
                className="h-full w-full object-cover object-[62%_22%] transition-transform duration-300 ease-out group-hover:scale-[1.03]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-slate-950/65 via-slate-950/20 to-transparent"
              />
            </button>
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-indigo-700 via-blue-800 to-slate-900 p-6 text-center text-white">
              <div>
                <p className="text-3xl font-bold tracking-tight">Rishi</p>
                <p className="mt-1 text-xs text-indigo-200">{t.aboutDevRoleLine}</p>
              </div>
            </div>
          )}
        </div>

        {/* About Me Story */}
        <div className="flex flex-col justify-between p-6 sm:p-8 md:col-span-7">
          <div>
            <p className="text-xs font-semibold tracking-wide text-indigo-700">
              {t.aboutDevSectionTitle}
            </p>
            <h2 className="mt-1.5 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Rishi
            </h2>
            <p className="mt-1 text-xs text-slate-500 sm:text-sm">
              {t.aboutDevRoleLine}
            </p>

            {/* Developer Instagram Link */}
            <div className="mt-3">
              <a
                href={DEVELOPER_INSTAGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="group inline-flex min-h-[36px] items-center gap-2 rounded-lg border border-rose-200 bg-rose-50/75 px-3 py-1.5 text-xs font-semibold text-rose-800 transition-colors hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 whitespace-nowrap"
              >
                <Instagram className="h-3.5 w-3.5 shrink-0 text-rose-600" />
                <span>Instagram</span>
                <span aria-hidden="true" className="opacity-50">
                  ·
                </span>
                <span className="font-mono-num">{DEVELOPER_INSTAGRAM_HANDLE}</span>
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0 opacity-75 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </a>
            </div>

            <p className="mt-5 max-w-2xl text-sm leading-relaxed text-slate-700 sm:text-[15px] sm:leading-7">
              {DEVELOPER_BIO_TEXT}
            </p>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t border-slate-200/80 pt-4 text-xs text-slate-500">
            <span className="font-semibold text-slate-800">{t.brand}</span>
            <span aria-hidden="true">·</span>
            <span>{t.aboutDevFooterTag}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
