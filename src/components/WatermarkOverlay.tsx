import React from 'react';

export const WATERMARK_TEXT = 'made by RISHI ❤️';

/**
 * Full-viewport non-interactive repeating diagonal watermark layer so every screen,
 * modal, and screenshot carries a subtle, unmistakable creator attribution.
 */
export const WatermarkOverlay: React.FC = () => {
  const tiles = Array.from({ length: 30 }, (_, idx) => idx);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[60] select-none overflow-hidden"
    >
      <div className="grid h-[140vh] w-[140vw] -translate-x-[15vw] -translate-y-[15vh] -rotate-[22deg] grid-cols-3 place-items-center gap-x-10 gap-y-16 sm:grid-cols-4 lg:grid-cols-5">
        {tiles.map((idx) => (
          <span
            key={idx}
            className="whitespace-nowrap text-xs font-semibold tracking-wider text-slate-900/[0.055] dark:text-slate-100/[0.065] sm:text-sm"
          >
            {WATERMARK_TEXT}
          </span>
        ))}
      </div>
    </div>
  );
};
