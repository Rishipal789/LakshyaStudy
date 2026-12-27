import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import type { Language } from '../types';

interface AppLaunchSplashProps {
  lang: Language;
  brand: string;
  onFinished: () => void;
}

/**
 * Full-screen Spider-Man web-throwing opening animation:
 * 1. Corner & center radial silk webs weave smoothly across the midnight backdrop.
 * 2. Two taut web strands shoot from the bottom-left and top-right corners to latch onto the app logo.
 * 3. The Lakshya logo swings down on a vertical web line, bounces into lock, and draws its target rings.
 * 4. A dual split-shutter horizon reveal pulls open the live workspace.
 */
export const AppLaunchSplash: React.FC<AppLaunchSplashProps> = ({
  lang,
  brand,
  onFinished,
}) => {
  const [phase, setPhase] = useState<'intro' | 'split'>('intro');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) {
      onFinished();
      return;
    }

    const splitTimer = window.setTimeout(() => {
      setPhase('split');
    }, 1520);

    const doneTimer = window.setTimeout(() => {
      onFinished();
    }, 2120);

    return () => {
      window.clearTimeout(splitTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onFinished]);

  const handleSkip = () => {
    if (phase === 'split') return;
    setPhase('split');
    window.setTimeout(() => {
      onFinished();
    }, 520);
  };

  return (
    <div
      role="presentation"
      onClick={handleSkip}
      className="fixed inset-0 z-[100] flex cursor-pointer items-center justify-center overflow-hidden select-none"
      aria-label={brand}
    >
      {/* Top Split Shutter Panel */}
      <motion.div
        aria-hidden="true"
        initial={{ y: '0%' }}
        animate={{ y: phase === 'split' ? '-102%' : '0%' }}
        transition={{ duration: 0.58, ease: [0.76, 0, 0.24, 1] }}
        style={{
          background:
            'radial-gradient(1000px 520px at 50% 100%, rgba(220,38,38,0.28), transparent 58%), radial-gradient(900px 460px at 20% 20%, rgba(37,99,235,0.28), transparent 62%), linear-gradient(180deg, #050814 0%, #0d1636 62%, #1d102a 100%)',
        }}
        className="absolute inset-x-0 top-0 h-[50.5%] will-change-transform"
      />

      {/* Bottom Split Shutter Panel */}
      <motion.div
        aria-hidden="true"
        initial={{ y: '0%' }}
        animate={{ y: phase === 'split' ? '102%' : '0%' }}
        transition={{ duration: 0.58, ease: [0.76, 0, 0.24, 1] }}
        style={{
          background:
            'radial-gradient(1000px 520px at 50% 0%, rgba(37,99,235,0.3), transparent 58%), radial-gradient(900px 460px at 82% 85%, rgba(220,38,38,0.24), transparent 62%), linear-gradient(0deg, #050814 0%, #0b1535 60%, #1c1028 100%)',
        }}
        className="absolute inset-x-0 bottom-0 h-[50.5%] will-change-transform"
      />

      {/* Spider-Man Corner & Center Web-Shooting SVG Overlay */}
      <motion.svg
        aria-hidden="true"
        viewBox="0 0 1200 700"
        preserveAspectRatio="xMidYMid slice"
        initial={{ opacity: 1 }}
        animate={{ opacity: phase === 'split' ? 0 : 1 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        {/* Top-Left Corner Radial Web */}
        <g stroke="rgba(255,255,255,0.18)" strokeWidth="1.3" fill="none">
          {[
            'M0 0 L280 40',
            'M0 0 L250 140',
            'M0 0 L190 230',
            'M0 0 L100 290',
            'M0 0 L20 320',
          ].map((d, i) => (
            <motion.path
              key={`tl-spoke-${i}`}
              d={d}
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.45, delay: 0.05 + i * 0.03, ease: [0.16, 1, 0.3, 1] }}
            />
          ))}
          {[
            'M85 12 Q65 40 76 42 Q60 66 56 68 Q34 86 28 84 Q12 96 6 96',
            'M158 22 Q122 72 140 80 Q112 118 106 128 Q64 152 54 162 Q24 180 12 184',
            'M230 32 Q180 100 206 116 Q162 172 156 188 Q96 226 82 238 Q36 266 18 270',
          ].map((d, i) => (
            <motion.path
              key={`tl-arc-${i}`}
              d={d}
              initial={{ pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 0.4, delay: 0.22 + i * 0.07, ease: [0.16, 1, 0.3, 1] }}
            />
          ))}
        </g>

        {/* Bottom-Right Corner Radial Web */}
        <g stroke="rgba(255,255,255,0.18)" strokeWidth="1.3" fill="none">
          {[
            'M1200 700 L920 660',
            'M1200 700 L950 560',
            'M1200 700 L1010 470',
            'M1200 700 L1100 410',
            'M1200 700 L1180 380',
          ].map((d, i) => (
            <motion.path
              key={`br-spoke-${i}`}
              d={d}
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.45, delay: 0.08 + i * 0.03, ease: [0.16, 1, 0.3, 1] }}
            />
          ))}
          {[
            'M1115 688 Q1135 660 1124 658 Q1140 634 1144 632 Q1166 614 1172 616 Q1188 604 1194 604',
            'M1042 678 Q1078 628 1060 620 Q1088 582 1094 572 Q1136 548 1146 538 Q1176 520 1188 516',
            'M970 668 Q1020 600 994 584 Q1038 528 1044 512 Q1104 474 1118 462 Q1164 434 1182 430',
          ].map((d, i) => (
            <motion.path
              key={`br-arc-${i}`}
              d={d}
              initial={{ pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 0.4, delay: 0.25 + i * 0.07, ease: [0.16, 1, 0.3, 1] }}
            />
          ))}
        </g>

        {/* Center Background Subtle Spider-Web Lattice expanding behind logo */}
        <g transform="translate(600,320)" stroke="rgba(226,232,240,0.16)" strokeWidth="1.2" fill="none">
          {[0, 45, 90, 135, 180, 225, 270, 315].map((angle, i) => {
            const rad = (angle * Math.PI) / 180;
            const x2 = Math.cos(rad) * 290;
            const y2 = Math.sin(rad) * 290;
            return (
              <motion.line
                key={`center-spoke-${angle}`}
                x1="0"
                y1="0"
                x2={x2}
                y2={y2}
                initial={{ pathLength: 0, opacity: 0 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{ duration: 0.45, delay: 0.42 + i * 0.02, ease: [0.16, 1, 0.3, 1] }}
              />
            );
          })}
          {[78, 135, 196].map((r, ringIdx) => (
            <motion.path
              key={`center-ring-${r}`}
              d={[0, 45, 90, 135, 180, 225, 270, 315, 360]
                .map((deg, idx) => {
                  const rad = (deg * Math.PI) / 180;
                  const x = Math.cos(rad) * r;
                  const y = Math.sin(rad) * r;
                  if (idx === 0) return `M ${x.toFixed(1)} ${y.toFixed(1)}`;
                  const prevRad = ((deg - 22.5) * Math.PI) / 180;
                  const cx = Math.cos(prevRad) * (r * 0.84);
                  const cy = Math.sin(prevRad) * (r * 0.84);
                  return `Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`;
                })
                .join(' ')}
              initial={{ pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 0.48, delay: 0.56 + ringIdx * 0.08, ease: [0.16, 1, 0.3, 1] }}
            />
          ))}
        </g>

        {/* Taut Hero Vertical Web Line dropping the App Logo from above */}
        <motion.line
          x1="600"
          y1="0"
          x2="600"
          y2="290"
          stroke="rgba(255,255,255,0.88)"
          strokeWidth="2.6"
          strokeLinecap="round"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: [0, 1, 0.9, 0.65] }}
          transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
        />

        {/* Hero Web Shot #1: Bottom-Left → Center Logo */}
        <motion.path
          d="M -20 710 Q 260 540 562 326"
          stroke="rgba(255,255,255,0.94)"
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: [0, 1, 1, 0.55] }}
          transition={{ duration: 0.32, delay: 0.38, ease: [0.16, 1, 0.3, 1] }}
        />
        <motion.path
          d="M -20 710 Q 260 540 562 326"
          stroke="rgba(96,165,250,0.45)"
          strokeWidth="8"
          strokeLinecap="round"
          fill="none"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: [0, 0.7, 0] }}
          transition={{ duration: 0.38, delay: 0.38, ease: [0.16, 1, 0.3, 1] }}
        />

        {/* Hero Web Shot #2: Top-Right → Center Logo */}
        <motion.path
          d="M 1220 -10 Q 940 160 638 314"
          stroke="rgba(255,255,255,0.94)"
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: [0, 1, 1, 0.55] }}
          transition={{ duration: 0.32, delay: 0.48, ease: [0.16, 1, 0.3, 1] }}
        />
        <motion.path
          d="M 1220 -10 Q 940 160 638 314"
          stroke="rgba(248,113,113,0.45)"
          strokeWidth="8"
          strokeLinecap="round"
          fill="none"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: [0, 0.7, 0] }}
          transition={{ duration: 0.38, delay: 0.48, ease: [0.16, 1, 0.3, 1] }}
        />

        {/* Tiny Web Splatter / Anchor Dots snapping onto the logo */}
        {[
          { cx: 562, cy: 326, delay: 0.68 },
          { cx: 638, cy: 314, delay: 0.78 },
          { cx: 600, cy: 274, delay: 0.42 },
        ].map((pt, i) => (
          <motion.circle
            key={`anchor-${i}`}
            cx={pt.cx}
            cy={pt.cy}
            r="5"
            fill="#ffffff"
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: [0, 1.8, 1], opacity: [0, 1, 0.85] }}
            transition={{ duration: 0.28, delay: pt.delay, ease: [0.16, 1, 0.3, 1] }}
            style={{ transformOrigin: `${pt.cx}px ${pt.cy}px` }}
          />
        ))}
      </motion.svg>

      {/* Crisp Horizon Silk Flash when split-shutter opens */}
      <motion.div
        aria-hidden="true"
        initial={{ scaleX: 0, opacity: 0 }}
        animate={
          phase === 'split'
            ? { scaleX: [0.2, 1.05, 1.15], opacity: [0.95, 0.8, 0] }
            : { scaleX: 0, opacity: 0 }
        }
        transition={{ duration: 0.46, ease: [0.16, 1, 0.3, 1] }}
        style={{
          background:
            'linear-gradient(90deg, transparent 0%, rgba(239,68,68,0.9) 22%, rgba(255,255,255,0.98) 50%, rgba(96,165,250,0.92) 78%, transparent 100%)',
        }}
        className="pointer-events-none absolute inset-x-0 top-1/2 h-[2.5px] -translate-y-1/2 will-change-transform"
      />

      {/* Ambient Spider-Verse Red/Blue Radial Aura behind Center Logo */}
      <motion.div
        aria-hidden="true"
        initial={{ scale: 0.4, opacity: 0 }}
        animate={{
          scale: phase === 'split' ? 1.55 : [0.45, 1.1, 1],
          opacity: phase === 'split' ? 0 : [0, 0.9, 0.72],
        }}
        transition={{ duration: phase === 'split' ? 0.42 : 0.9, ease: [0.16, 1, 0.3, 1] }}
        style={{
          background:
            'radial-gradient(circle, rgba(239,68,68,0.28) 0%, rgba(59,130,246,0.26) 42%, transparent 72%)',
        }}
        className="pointer-events-none absolute h-[480px] w-[480px] rounded-full will-change-transform"
      />

      {/* Center Swinging Emblem & Wordmark */}
      <motion.div
        initial={{ opacity: 1, scale: 1 }}
        animate={
          phase === 'split'
            ? { opacity: 0, scale: 1.12, y: -16 }
            : { opacity: 1, scale: 1, y: 0 }
        }
        transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 flex flex-col items-center px-6 text-center will-change-transform"
      >
        <div className="relative flex h-28 w-28 items-center justify-center sm:h-32 sm:w-32">
          {/* Web Impact Shockwave Rings */}
          <motion.span
            aria-hidden="true"
            initial={{ scale: 0.65, opacity: 0 }}
            animate={{ scale: [0.65, 1.65], opacity: [0, 0.65, 0] }}
            transition={{ duration: 0.85, delay: 0.68, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-none absolute inset-0 rounded-full border-2 border-white/80 will-change-transform"
          />
          <motion.span
            aria-hidden="true"
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: [0.7, 2.0], opacity: [0, 0.42, 0] }}
            transition={{ duration: 0.95, delay: 0.78, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-none absolute inset-0 rounded-full border border-rose-400/75 will-change-transform"
          />

          {/* Rounded App Icon swings down on the web line and bounces into lock */}
          <motion.div
            initial={{ y: -220, scale: 0.72, rotate: -18, opacity: 0 }}
            animate={{
              y: [-220, 10, -4, 0],
              scale: [0.72, 1.08, 0.98, 1],
              rotate: [-18, 6, -2, 0],
              opacity: [0, 1, 1, 1],
            }}
            transition={{
              duration: 0.78,
              times: [0, 0.56, 0.82, 1],
              ease: [0.16, 1, 0.3, 1],
            }}
            className="relative flex h-20 w-20 items-center justify-center overflow-hidden rounded-[22px] shadow-[0_22px_54px_-10px_rgba(220,38,38,0.5),0_12px_36px_-8px_rgba(37,99,235,0.65)] ring-2 ring-white/30 sm:h-24 sm:w-24 sm:rounded-[26px]"
            style={{
              background: 'linear-gradient(135deg, #1d4ed8 0%, #4338ca 52%, #be123c 100%)',
            }}
          >
            {/* Diagonal silk glint sweep across icon */}
            <motion.span
              aria-hidden="true"
              initial={{ x: '-140%' }}
              animate={{ x: '220%' }}
              transition={{ duration: 0.7, delay: 0.82, ease: [0.16, 1, 0.3, 1] }}
              style={{
                background:
                  'linear-gradient(105deg, transparent 20%, rgba(255,255,255,0.55) 50%, transparent 80%)',
              }}
              className="pointer-events-none absolute inset-y-0 w-1/2 -skew-x-12 will-change-transform"
            />

            <svg viewBox="0 0 120 120" className="relative z-10 h-14 w-14 sm:h-16 sm:w-16">
              <defs>
                <linearGradient id="splashWebGoldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#fde047" />
                  <stop offset="100%" stopColor="#f59e0b" />
                </linearGradient>
              </defs>
              {/* Crisp subtle inner web lines etched inside the badge */}
              <g stroke="rgba(255,255,255,0.22)" strokeWidth="1.2">
                <line x1="60" y1="0" x2="60" y2="120" />
                <line x1="0" y1="60" x2="120" y2="60" />
                <line x1="16" y1="16" x2="104" y2="104" />
                <line x1="104" y1="16" x2="16" y2="104" />
              </g>
              {/* Outer Target Ring */}
              <motion.circle
                cx="60"
                cy="60"
                r="44"
                fill="none"
                stroke="#ffffff"
                strokeWidth="8"
                strokeLinecap="round"
                initial={{ pathLength: 0, opacity: 0.4 }}
                animate={{ pathLength: 1, opacity: 0.96 }}
                transition={{ duration: 0.5, delay: 0.45, ease: [0.16, 1, 0.3, 1] }}
              />
              {/* Middle Target Ring */}
              <motion.circle
                cx="60"
                cy="60"
                r="27"
                fill="none"
                stroke="#bfdbfe"
                strokeWidth="6.5"
                strokeLinecap="round"
                initial={{ pathLength: 0, opacity: 0.3 }}
                animate={{ pathLength: 1, opacity: 0.95 }}
                transition={{ duration: 0.42, delay: 0.58, ease: [0.16, 1, 0.3, 1] }}
              />
              {/* Center Bullseye */}
              <motion.circle
                cx="60"
                cy="60"
                r="13"
                fill="url(#splashWebGoldGrad)"
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{
                  type: 'spring',
                  stiffness: 440,
                  damping: 16,
                  delay: 0.72,
                }}
                style={{ transformOrigin: '60px 60px' }}
              />
              {/* Checkmark inside Bullseye */}
              <motion.path
                d="M53.5 60 L58 64.5 L67.5 54.5"
                fill="none"
                stroke="#1e1b4b"
                strokeWidth="3.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={{ pathLength: 0, opacity: 0 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{ duration: 0.28, delay: 0.88, ease: [0.16, 1, 0.3, 1] }}
              />
            </svg>
          </motion.div>
        </div>

        {/* Brand Wordmark Masked Rise */}
        <div className="mt-5 overflow-hidden">
          <motion.h1
            initial={{ y: '105%', opacity: 0 }}
            animate={{ y: '0%', opacity: 1 }}
            transition={{ duration: 0.46, delay: 0.62, ease: [0.16, 1, 0.3, 1] }}
            className="bg-gradient-to-r from-white via-blue-100 to-rose-200 bg-clip-text text-3xl font-extrabold tracking-tight text-transparent sm:text-4xl"
          >
            {brand}
          </motion.h1>
        </div>

        <motion.p
          initial={{ y: 12, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.42, delay: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="mt-2 text-sm font-medium tracking-wide text-blue-100/90"
        >
          {lang === 'hi'
            ? 'लक्ष्य की ओर, हर दिन एक कदम'
            : 'Focused every day. Built for top rank.'}
        </motion.p>

        {/* Sleek Launch Progress Beam */}
        <div className="mt-7 h-[3px] w-44 overflow-hidden rounded-full bg-white/15 sm:w-52">
          <motion.div
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 1.32, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
            style={{
              transformOrigin: '0% 50%',
              background: 'linear-gradient(90deg, #60a5fa 0%, #ffffff 48%, #f43f5e 100%)',
            }}
            className="h-full w-full will-change-transform"
          />
        </div>
      </motion.div>
    </div>
  );
};

type SpidyPhase = 'idle' | 'shoot' | 'webbed' | 'wipe' | 'smile';

const PHASE_TIMINGS: Array<{ phase: SpidyPhase; durationMs: number }> = [
  { phase: 'idle', durationMs: 650 },
  { phase: 'shoot', durationMs: 1450 },
  { phase: 'webbed', durationMs: 850 },
  { phase: 'wipe', durationMs: 1850 },
  { phase: 'smile', durationMs: 1750 },
];

interface WebBrandLogoProps {
  brand: string;
  onClick: () => void;
  compact?: boolean;
}

/**
 * Interactive app logo featuring Spider-Man standing beside the Lakshya emblem in a
 * continuous loop: shoots webs until the logo is completely webbed, wipes it clean
 * with a cloth, flashes a cheerful smiley, and starts webbing again.
 */
export const WebBrandLogo: React.FC<WebBrandLogoProps> = ({
  brand,
  onClick,
  compact = false,
}) => {
  const [phase, setPhase] = useState<SpidyPhase>('idle');
  const [cycle, setCycle] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const apply = () => setReducedMotion(Boolean(mq?.matches));
    apply();
    mq?.addEventListener?.('change', apply);
    return () => mq?.removeEventListener?.('change', apply);
  }, []);

  useEffect(() => {
    if (reducedMotion) return;
    const currentIdx = PHASE_TIMINGS.findIndex((item) => item.phase === phase);
    const step = PHASE_TIMINGS[currentIdx >= 0 ? currentIdx : 0];
    const timer = window.setTimeout(() => {
      const nextIdx = (currentIdx + 1) % PHASE_TIMINGS.length;
      if (nextIdx === 0) {
        setCycle((c) => c + 1);
      }
      setPhase(PHASE_TIMINGS[nextIdx].phase);
    }, step.durationMs);
    return () => window.clearTimeout(timer);
  }, [phase, reducedMotion]);

  const handleClick = () => {
    if (!reducedMotion) {
      setCycle((c) => c + 1);
      setPhase('shoot');
    }
    onClick();
  };

  const isShooting = phase === 'shoot';
  const isWebbed = phase === 'webbed';
  const isWiping = phase === 'wipe';
  const isSmiling = phase === 'smile';
  const logoHasWeb = isShooting || isWebbed || isWiping;
  const happyEyes = isWebbed || isSmiling || reducedMotion;
  const clipId = compact ? 'spidyLogoClipCompact' : 'spidyLogoClipDesktop';
  const gradId = compact ? 'spidyLogoGradCompact' : 'spidyLogoGradDesktop';

  return (
    <button
      type="button"
      onClick={handleClick}
      className="group relative inline-flex min-w-0 items-center gap-1.5 overflow-visible rounded-lg py-0.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
      aria-label={brand}
    >
      {/* Unified SVG Stage: Spidy (left) + Flying Webs + Lakshya Logo Badge (right) */}
      <svg
        viewBox="0 0 82 44"
        className={`shrink-0 overflow-visible ${compact ? 'h-9 w-[66px]' : 'h-10 w-[76px]'}`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#1d4ed8" />
            <stop offset="52%" stopColor="#4338ca" />
            <stop offset="100%" stopColor="#be123c" />
          </linearGradient>
          <clipPath id={clipId}>
            <rect x="48" y="8" width="28" height="28" rx="7" />
          </clipPath>
        </defs>

        {/* Ground shadow beneath Spidy & Logo */}
        <ellipse cx="18" cy="40.5" rx="9" ry="1.8" fill="rgba(15,23,42,0.16)" />
        <ellipse cx="62" cy="39.5" rx="11" ry="1.8" fill="rgba(15,23,42,0.14)" />

        {/* === APP LOGO BADGE (x:48..76, y:8..36) === */}
        <motion.g
          animate={
            isShooting
              ? { scale: [1, 0.94, 1.04, 1], x: [0, 1.2, -0.5, 0] }
              : isWiping
                ? { rotate: [0, -1.8, 1.8, -1.2, 0] }
                : { scale: 1, x: 0, rotate: 0 }
          }
          transition={{ duration: isWiping ? 0.5 : 0.45, repeat: isWiping ? Infinity : 0 }}
          style={{ transformOrigin: '62px 22px' }}
        >
          {/* Logo rounded square */}
          <rect
            x="48"
            y="8"
            width="28"
            height="28"
            rx="7"
            fill={`url(#${gradId})`}
            stroke="rgba(255,255,255,0.4)"
            strokeWidth="0.8"
          />

          {/* Subtle etched crosshairs */}
          <g stroke="rgba(255,255,255,0.2)" strokeWidth="0.65">
            <line x1="62" y1="9" x2="62" y2="35" />
            <line x1="49" y1="22" x2="75" y2="22" />
          </g>

          {/* Concentric Lakshya target rings & bullseye */}
          <circle cx="62" cy="22" r="9" fill="none" stroke="#ffffff" strokeWidth="2.1" />
          <circle cx="62" cy="22" r="5" fill="none" stroke="#bfdbfe" strokeWidth="1.65" />
          <circle cx="62" cy="22" r="2.3" fill="#fde047" />
          <path
            d="M60.9 22 L61.8 22.9 L63.5 21"
            fill="none"
            stroke="#1e1b4b"
            strokeWidth="1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* === COMPLETE WEB BLANKET OVER THE LOGO === */}
          <g clipPath={`url(#${clipId})`}>
            {/* Frosty dense white silk veil so the logo looks thoroughly webbed */}
            <motion.rect
              key={`web-veil-${cycle}`}
              x="47"
              y="7"
              width="30"
              height="30"
              fill="rgba(241,245,249,0.72)"
              initial={false}
              animate={{
                opacity: isShooting ? 0.68 : isWebbed ? 0.8 : isWiping ? 0 : 0,
              }}
              transition={{
                duration: isShooting ? 0.9 : isWiping ? 1.55 : 0.25,
                delay: isShooting ? 0.3 : 0,
                ease: [0.16, 1, 0.3, 1],
              }}
            />

            {/* Crisp heavy spider-web spokes + concentric sticky arcs covering the whole badge */}
            <motion.g
              key={`web-net-${cycle}`}
              fill="none"
              strokeLinecap="round"
              initial={false}
              animate={{
                opacity: isShooting ? 1 : isWebbed ? 1 : isWiping ? 0 : 0,
              }}
              transition={{
                duration: isWiping ? 1.45 : isShooting ? 0.15 : 0.2,
                ease: 'easeInOut',
              }}
            >
              {/* Dark shadow underlay so white webs pop clearly */}
              <g stroke="rgba(15,23,42,0.34)" strokeWidth="2">
                <path d="M47 10 L77 34 M47 34 L77 10 M62 7 L62 37 M47 22 L77 22" />
                <path d="M51 11 L73 33 M73 11 L51 33" />
              </g>
              {/* Thick radial silk spokes */}
              {[
                'M47 10 L77 34',
                'M47 34 L77 10',
                'M62 7 L62 37',
                'M47 22 L77 22',
                'M50 8 L74 36',
                'M74 8 L50 36',
              ].map((d, i) => (
                <motion.path
                  key={`spoke-${i}`}
                  d={d}
                  stroke="#ffffff"
                  strokeWidth="1.45"
                  initial={false}
                  animate={{
                    pathLength: logoHasWeb ? 1 : 0,
                  }}
                  transition={{
                    duration: isShooting ? 0.28 : 0.15,
                    delay: isShooting ? 0.16 + i * 0.1 : 0,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                />
              ))}
              {/* Sticky concentric web rings coating every corner */}
              {[
                'M62 16 Q66 17 67 22 Q66 27 62 28 Q58 27 57 22 Q58 17 62 16 Z',
                'M62 11 Q69 13 73 22 Q69 31 62 33 Q55 31 51 22 Q55 13 62 11 Z',
                'M48 15 Q56 19 62 13 Q68 19 76 15',
                'M48 29 Q56 25 62 31 Q68 25 76 29',
                'M48 9 Q55 14 55 22 Q55 30 48 35',
                'M76 9 Q69 14 69 22 Q69 30 76 35',
              ].map((d, i) => (
                <motion.path
                  key={`ring-${i}`}
                  d={d}
                  stroke="#ffffff"
                  strokeWidth="1.35"
                  initial={false}
                  animate={{
                    pathLength: logoHasWeb ? 1 : 0,
                  }}
                  transition={{
                    duration: isShooting ? 0.32 : 0.15,
                    delay: isShooting ? 0.38 + i * 0.12 : 0,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                />
              ))}
            </motion.g>

            {/* Diagonal Sparkle Glint right after wiping the logo clean */}
            {isSmiling && (
              <motion.rect
                key={`clean-glint-${cycle}`}
                x="44"
                y="6"
                width="8"
                height="34"
                fill="rgba(255,255,255,0.65)"
                initial={{ x: -8, opacity: 0 }}
                animate={{ x: 38, opacity: [0, 0.9, 0] }}
                transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                style={{ transform: 'skewX(-20deg)' }}
              />
            )}
          </g>

          {/* Sparkles floating around the freshly wiped logo during smile */}
          {isSmiling && (
            <g>
              {[
                { x: 50, y: 7, d: 0.08, s: 1 },
                { x: 76, y: 10, d: 0.22, s: 0.85 },
                { x: 74, y: 34, d: 0.34, s: 0.75 },
              ].map((sp, i) => (
                <motion.path
                  key={`spark-${cycle}-${i}`}
                  d={`M${sp.x} ${sp.y - 3} L${sp.x + 0.9} ${sp.y - 0.9} L${sp.x + 3} ${sp.y} L${sp.x + 0.9} ${sp.y + 0.9} L${sp.x} ${sp.y + 3} L${sp.x - 0.9} ${sp.y + 0.9} L${sp.x - 3} ${sp.y} L${sp.x - 0.9} ${sp.y - 0.9} Z`}
                  fill="#facc15"
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: [0, sp.s, 0], opacity: [0, 1, 0] }}
                  transition={{ duration: 0.75, delay: sp.d, repeat: 1 }}
                  style={{ transformOrigin: `${sp.x}px ${sp.y}px` }}
                />
              ))}
            </g>
          )}
        </motion.g>

        {/* === LIVE FLYING WEB STRANDS from Spidy's wrist (31,22) to Logo (48..70) === */}
        {isShooting && (
          <g key={`shots-${cycle}`} fill="none" strokeLinecap="round">
            {[
              { d: 'M 30 22 Q 40 16 54 14', delay: 0 },
              { d: 'M 30 22 Q 41 21 63 22', delay: 0.24 },
              { d: 'M 30 22 Q 42 29 58 31', delay: 0.5 },
              { d: 'M 30 22 Q 45 14 70 15', delay: 0.74 },
            ].map((shot, i) => (
              <g key={i}>
                <motion.path
                  d={shot.d}
                  stroke="rgba(15,23,42,0.34)"
                  strokeWidth="3.2"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: [0, 1, 1], opacity: [0, 0.8, 0] }}
                  transition={{ duration: 0.42, delay: shot.delay, ease: [0.16, 1, 0.3, 1] }}
                />
                <motion.path
                  d={shot.d}
                  stroke="#ffffff"
                  strokeWidth="1.9"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: [0, 1, 1], opacity: [0, 1, 0] }}
                  transition={{ duration: 0.42, delay: shot.delay, ease: [0.16, 1, 0.3, 1] }}
                />
              </g>
            ))}
            {/* Tiny thwip pop rings right at Spidy's wrist */}
            <motion.circle
              cx="30"
              cy="22"
              r="3.2"
              fill="none"
              stroke="#60a5fa"
              strokeWidth="1.2"
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: [0.4, 1.8], opacity: [0.95, 0] }}
              transition={{ duration: 0.36, repeat: 2, repeatDelay: 0.14 }}
              style={{ transformOrigin: '30px 22px' }}
            />
          </g>
        )}

        {/* Sticky connecting thread dangling between Spidy & Logo while fully webbed */}
        {isWebbed && (
          <g fill="none" strokeLinecap="round">
            <path d="M 27 25 Q 38 30 49 26" stroke="rgba(15,23,42,0.28)" strokeWidth="2.1" />
            <path d="M 27 25 Q 38 30 49 26" stroke="#ffffff" strokeWidth="1.15" />
          </g>
        )}

        {/* === CHIBI SPIDER-MAN STANDING BESIDE THE LOGO === */}
        <motion.g
          animate={
            isShooting
              ? { x: -1.5, y: [0, -1, 0.5, 0], rotate: -4 }
              : isWebbed
                ? { x: 0, y: [0, -3, 0, -2, 0], rotate: 0 }
                : isWiping
                  ? { x: 14, y: [0, -1, 0], rotate: 6 }
                  : isSmiling
                    ? { x: 0, y: [0, -2.5, 0], rotate: 0 }
                    : { x: 0, y: [0, -1, 0], rotate: 0 }
          }
          transition={{
            duration: isWiping ? 0.45 : isWebbed ? 0.75 : isSmiling ? 0.85 : 0.6,
            repeat: isWiping || isIdleOrSmile(phase) ? Infinity : 0,
            ease: 'easeInOut',
          }}
          style={{ transformOrigin: '18px 38px' }}
        >
          {/* Legs & Red Boots */}
          <path
            d="M15 29 L13 36 L11.5 39.5"
            stroke="#1d4ed8"
            strokeWidth="3.8"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M21 29 L22.5 36 L24.5 39.5"
            stroke="#1d4ed8"
            strokeWidth="3.8"
            strokeLinecap="round"
            fill="none"
          />
          {/* Boots */}
          <path
            d="M13 36 L11.2 39.6 L14.5 39.6"
            stroke="#dc2626"
            strokeWidth="3.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <path
            d="M22.5 36 L24.5 39.6 L21.4 39.6"
            stroke="#dc2626"
            strokeWidth="3.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />

          {/* Left Arm */}
          <motion.path
            d={
              isSmiling
                ? 'M12.5 22 L7.5 16.5'
                : isWebbed
                  ? 'M12.5 22 L8 15'
                  : 'M12.5 22 L9.5 27.5'
            }
            stroke="#dc2626"
            strokeWidth="3.4"
            strokeLinecap="round"
            fill="none"
          />
          <motion.circle
            cx={isSmiling ? 7.3 : isWebbed ? 7.8 : 9.3}
            cy={isSmiling ? 16 : isWebbed ? 14.5 : 27.8}
            r="2.1"
            fill="#dc2626"
            stroke="#0f172a"
            strokeWidth="0.6"
          />

          {/* Torso (Blue sides + Red classic chest & tiny spider emblem) */}
          <rect
            x="11.5"
            y="19"
            width="13"
            height="12"
            rx="4.2"
            fill="#1d4ed8"
            stroke="#0f172a"
            strokeWidth="0.7"
          />
          <path
            d="M14.2 19 H21.8 L20.5 28.5 Q18 30 15.5 28.5 Z"
            fill="#dc2626"
          />
          {/* Tiny chest spider */}
          <circle cx="18" cy="23.8" r="1.2" fill="#0f172a" />
          <path
            d="M16 23 L17.2 23.8 L16 24.7 M20 23 L18.8 23.8 L20 24.7"
            stroke="#0f172a"
            strokeWidth="0.65"
            fill="none"
          />

          {/* Right Arm (Shooting Webs / Holding Yellow Cleaning Cloth / Waving) */}
          {!isWiping && (
            <g>
              <path
                d={
                  isShooting
                    ? 'M23.5 22 L30 22'
                    : isWebbed
                      ? 'M23.5 21 L28.5 14'
                      : isSmiling
                        ? 'M23.5 21.5 L29.5 15.5'
                        : 'M23.5 22 L26.5 27.5'
                }
                stroke="#dc2626"
                strokeWidth="3.4"
                strokeLinecap="round"
                fill="none"
              />
              <circle
                cx={isShooting ? 30.2 : isWebbed ? 28.8 : isSmiling ? 29.8 : 26.8}
                cy={isShooting ? 22 : isWebbed ? 13.6 : isSmiling ? 15 : 27.8}
                r="2.2"
                fill="#dc2626"
                stroke="#0f172a"
                strokeWidth="0.6"
              />
            </g>
          )}

          {/* Right Arm Scrubbing the Logo with a Yellow Cleaning Cloth! */}
          {isWiping && (
            <motion.g
              animate={{
                x: [0, 8, -2, 10, 1, 8],
                y: [-4, 4, 2, -5, 5, -2],
              }}
              transition={{ duration: 1.5, ease: 'easeInOut' }}
            >
              <path
                d="M23 22 L42 21"
                stroke="#dc2626"
                strokeWidth="3.4"
                strokeLinecap="round"
                fill="none"
              />
              {/* Soft Yellow Cleaning Cloth held against the logo */}
              <motion.g
                animate={{ rotate: [-12, 14, -10, 12] }}
                transition={{ duration: 0.45, repeat: Infinity }}
                style={{ transformOrigin: '45px 21px' }}
              >
                <rect
                  x="39"
                  y="14"
                  width="12"
                  height="13"
                  rx="3.2"
                  fill="#fde047"
                  stroke="#b45309"
                  strokeWidth="1"
                />
                <path
                  d="M41.5 17.5 H48.5 M41.5 21 H47.5 M41.5 24 H48"
                  stroke="#ca8a04"
                  strokeWidth="0.85"
                  strokeLinecap="round"
                />
              </motion.g>
              {/* Hand gripping the cloth */}
              <circle
                cx="42.5"
                cy="20.5"
                r="2.3"
                fill="#dc2626"
                stroke="#0f172a"
                strokeWidth="0.65"
              />
            </motion.g>
          )}

          {/* Iconic Chibi Spider-Man Head & Web Pattern */}
          <g>
            <circle
              cx="18"
              cy="12"
              r="7.8"
              fill="#dc2626"
              stroke="#0f172a"
              strokeWidth="0.8"
            />
            {/* Delicate mask web lines */}
            <g stroke="rgba(15,23,42,0.34)" strokeWidth="0.55" fill="none">
              <line x1="18" y1="4.4" x2="18" y2="19.5" />
              <line x1="11.2" y1="7.5" x2="24.8" y2="16.5" />
              <line x1="24.8" y1="7.5" x2="11.2" y2="16.5" />
              <ellipse cx="18" cy="12" rx="4.8" ry="6.2" />
            </g>

            {/* Expressive White Mask Eyes: Normal heroic OR Happy Smiling `^ ^` */}
            {happyEyes ? (
              <g fill="none" strokeLinecap="round">
                <path
                  d="M12.4 12.6 Q14.6 9.5 16.5 12.4"
                  stroke="#0f172a"
                  strokeWidth="2.8"
                />
                <path
                  d="M12.6 12.4 Q14.6 9.9 16.3 12.2"
                  stroke="#ffffff"
                  strokeWidth="1.5"
                />
                <path
                  d="M19.5 12.4 Q21.4 9.5 23.6 12.6"
                  stroke="#0f172a"
                  strokeWidth="2.8"
                />
                <path
                  d="M19.7 12.2 Q21.4 9.9 23.4 12.4"
                  stroke="#ffffff"
                  strokeWidth="1.5"
                />
              </g>
            ) : (
              <g>
                <path
                  d="M12.1 10.6 Q14.8 11.2 16.8 13.6 Q13.6 14.8 11.8 12.5 Z"
                  fill="#ffffff"
                  stroke="#0f172a"
                  strokeWidth="1.15"
                  strokeLinejoin="round"
                />
                <path
                  d="M23.9 10.6 Q21.2 11.2 19.2 13.6 Q22.4 14.8 24.2 12.5 Z"
                  fill="#ffffff"
                  stroke="#0f172a"
                  strokeWidth="1.15"
                  strokeLinejoin="round"
                />
              </g>
            )}
          </g>
        </motion.g>

        {/* === FLOATING COMIC SMILEY BUBBLE giving a smile to the user! === */}
        {isSmiling && (
          <motion.g
            key={`smiley-bubble-${cycle}`}
            initial={{ scale: 0, opacity: 0, y: 4 }}
            animate={{ scale: [0, 1.15, 1], opacity: 1, y: [4, -2, -1] }}
            transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
            style={{ transformOrigin: '36px 5px' }}
          >
            <rect
              x="25.5"
              y="-5.5"
              width="20"
              height="16.5"
              rx="8"
              fill="#ffffff"
              stroke="#0f172a"
              strokeWidth="0.9"
            />
            <path d="M29 10 L26.5 13.2 L32.5 10.8" fill="#ffffff" stroke="#0f172a" strokeWidth="0.85" />
            <circle cx="35.5" cy="2.8" r="5.6" fill="#facc15" stroke="#ca8a04" strokeWidth="0.7" />
            <circle cx="33.6" cy="1.5" r="0.85" fill="#1e293b" />
            <circle cx="37.4" cy="1.5" r="0.85" fill="#1e293b" />
            <path
              d="M32.9 3.8 Q35.5 6.8 38.1 3.8"
              fill="none"
              stroke="#1e293b"
              strokeWidth="1.15"
              strokeLinecap="round"
            />
          </motion.g>
        )}
      </svg>

      {/* Brand Wordmark */}
      <span
        className={`bg-gradient-to-r from-blue-700 via-indigo-700 to-rose-600 bg-clip-text font-extrabold tracking-tight text-transparent whitespace-nowrap ${
          compact ? 'text-[15px]' : 'text-[15px] lg:text-[17px]'
        }`}
      >
        {brand}
      </span>
    </button>
  );
};

function isIdleOrSmile(phase: SpidyPhase): boolean {
  return phase === 'idle' || phase === 'smile';
}
