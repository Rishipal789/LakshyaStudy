import { useEffect, useRef } from 'react';

const INTERACTIVE_SELECTOR =
  'button, a, [role="button"], [role="tab"], label, summary, input[type="checkbox"], input[type="radio"]';

/**
 * Zero-re-render, 120Hz GPU-composited click/tap ripple.
 * Spawns transient transform/opacity elements directly on a ref container
 * so tapping buttons on phones never triggers React reconciliation.
 */
export function ClickRippleEffect() {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const target = e.target as HTMLElement | null;
      if (!target || !target.closest(INTERACTIVE_SELECTOR)) return;

      const host = containerRef.current;
      if (!host) return;

      // Cap concurrent ripple nodes for ultra-clean frame pacing on rapid taps
      if (host.childElementCount >= 5) {
        host.firstElementChild?.remove();
      }

      const ring = document.createElement('span');
      ring.className = 'click-ripple-ring';
      ring.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0) translate(-50%, -50%) scale(0.2)`;
      ring.style.left = '0';
      ring.style.top = '0';
      ring.style.setProperty('--rx', `${e.clientX}px`);
      ring.style.setProperty('--ry', `${e.clientY}px`);

      host.appendChild(ring);
      ring.addEventListener('animationend', () => ring.remove(), { once: true });
      // Safety cleanup if tab backgrounds mid-animation
      window.setTimeout(() => {
        if (ring.isConnected) ring.remove();
      }, 460);
    };

    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[90] overflow-hidden"
    />
  );
}
