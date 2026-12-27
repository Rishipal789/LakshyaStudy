import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import type { Language } from '../types';
import { UI_TEXT } from '../i18n';

interface DailyCompletionCelebrationProps {
  visible: boolean;
  triggerKey: number;
  completedCount: number;
  lang: Language;
  onDismiss: () => void;
}

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  height: number;
  rotation: number;
  vRot: number;
  color: string;
  alpha: number;
  shape: 'rect' | 'circle';
}

const CONFETTI_COLORS = ['#10B981', '#2563EB', '#F59E0B', '#6366F1', '#14B8A6', '#8B5CF6'];

export const DailyCompletionCelebration: React.FC<DailyCompletionCelebrationProps> = ({
  visible,
  triggerKey,
  completedCount,
  lang,
  onDismiss,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const t = UI_TEXT[lang];

  // Auto-dismiss celebration toast gently after 3.8s
  useEffect(() => {
    if (!visible) return;
    const timer = window.setTimeout(() => {
      onDismiss();
    }, 3800);
    return () => window.clearTimeout(timer);
  }, [visible, triggerKey, onDismiss]);

  // Subtle lightweight canvas confetti burst (respects prefers-reduced-motion)
  useEffect(() => {
    if (!visible || triggerKey === 0) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Spawn 44 tasteful confetti particles fanning upward from upper-center
    const originX = width * 0.5;
    const originY = Math.min(height * 0.28, 220);
    const pieces: ConfettiPiece[] = Array.from({ length: 44 }, (_, i) => {
      const spreadAngle = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
      const speed = 3.2 + Math.random() * 5.2;
      return {
        x: originX + (Math.random() - 0.5) * Math.min(width * 0.3, 180),
        y: originY + (Math.random() - 0.5) * 24,
        vx: Math.cos(spreadAngle) * speed,
        vy: Math.sin(spreadAngle) * speed - 1.2,
        size: 5 + Math.random() * 4.5,
        height: 4 + Math.random() * 6,
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.16,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        alpha: 0.92,
        shape: i % 4 === 0 ? 'circle' : 'rect',
      };
    });

    const startTime = performance.now();
    const durationMs = 2400;
    let rafId = 0;

    const renderFrame = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / durationMs, 1);

      ctx.clearRect(0, 0, width, height);

      for (const p of pieces) {
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.985;
        p.vy += 0.16; // gentle gravity
        p.rotation += p.vRot;

        const fade = progress > 0.6 ? Math.max(0, 1 - (progress - 0.6) / 0.4) : 1;
        ctx.save();
        ctx.globalAlpha = p.alpha * fade;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;

        if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.size / 2, -p.height / 2, p.size, p.height);
        }
        ctx.restore();
      }

      if (progress < 1) {
        rafId = window.requestAnimationFrame(renderFrame);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      ctx.clearRect(0, 0, width, height);
    };
  }, [visible, triggerKey]);

  return (
    <>
      {/* Non-blocking subtle confetti layer */}
      {visible && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-50"
        />
      )}

      {/* Animated Checkmark Reinforcement Card */}
      <AnimatePresence>
        {visible && (
          <motion.div
            key={triggerKey}
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: -16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.97 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="fixed left-1/2 top-20 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2"
          >
            <div className="flex items-center gap-3.5 rounded-xl border border-emerald-200 bg-white px-4 py-3.5 shadow-lg dark:border-emerald-800/80 dark:bg-slate-900">
              {/* Animated Checkmark Circle */}
              <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-50 dark:bg-emerald-950/70">
                <motion.span
                  initial={{ scale: 0.6, opacity: 0.6 }}
                  animate={{ scale: 1.45, opacity: 0 }}
                  transition={{ duration: 0.75, ease: 'easeOut' }}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full border-2 border-emerald-500"
                />
                <svg
                  className="h-7 w-7 text-emerald-600 dark:text-emerald-400"
                  viewBox="0 0 28 28"
                  fill="none"
                  aria-hidden="true"
                >
                  <motion.circle
                    cx="14"
                    cy="14"
                    r="12"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.38, ease: 'easeOut' }}
                  />
                  <motion.path
                    d="M9 14.5L12.5 18L19.5 10.5"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ delay: 0.2, duration: 0.32, ease: 'easeOut' }}
                  />
                </svg>
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-300">
                  {t.allDoneCelebrateTitle}
                </p>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                  <span className="font-mono-num font-semibold text-emerald-700 dark:text-emerald-400">
                    {completedCount}/{completedCount}
                  </span>{' '}
                  · {t.allDoneCelebrateSub}
                </p>
              </div>

              <button
                type="button"
                onClick={onDismiss}
                aria-label={t.closeCameraBtn}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
