import React from 'react';
import { AnimatePresence, motion } from 'motion/react';

export interface ThorThemeShiftPayload {
  id: number;
  targetTheme: 'light' | 'dark';
}

interface ThorThemeShiftOverlayProps {
  shift: ThorThemeShiftPayload | null;
}

interface InfinityStoneSpec {
  id: string;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  core: string;
  mid: string;
  deep: string;
  halo: string;
  delay: number;
}

const INFINITY_STONES: InfinityStoneSpec[] = [
  {
    id: 'power',
    cx: 158,
    cy: 214,
    rx: 12,
    ry: 15,
    core: '#f3e8ff',
    mid: '#a855f7',
    deep: '#581c87',
    halo: 'rgba(168,85,247,0.52)',
    delay: 0.08,
  },
  {
    id: 'space',
    cx: 196,
    cy: 204,
    rx: 12.5,
    ry: 15.5,
    core: '#e0f2fe',
    mid: '#3b82f6',
    deep: '#1e3a8a',
    halo: 'rgba(59,130,246,0.52)',
    delay: 0.14,
  },
  {
    id: 'reality',
    cx: 234,
    cy: 210,
    rx: 12,
    ry: 15,
    core: '#fee2e2',
    mid: '#ef4444',
    deep: '#7f1d1d',
    halo: 'rgba(239,68,68,0.52)',
    delay: 0.2,
  },
  {
    id: 'soul',
    cx: 269,
    cy: 224,
    rx: 11,
    ry: 14,
    core: '#ffedd5',
    mid: '#f97316',
    deep: '#7c2d12',
    halo: 'rgba(249,115,22,0.52)',
    delay: 0.26,
  },
  {
    id: 'time',
    cx: 132,
    cy: 266,
    rx: 12,
    ry: 14.5,
    core: '#dcfce7',
    mid: '#22c55e',
    deep: '#14532d',
    halo: 'rgba(34,197,94,0.52)',
    delay: 0.32,
  },
  {
    id: 'mind',
    cx: 212,
    cy: 274,
    rx: 21,
    ry: 26,
    core: '#fefce8',
    mid: '#facc15',
    deep: '#a16207',
    halo: 'rgba(250,204,21,0.58)',
    delay: 0.38,
  },
];

interface DustParticle {
  id: number;
  startX: number;
  startY: number;
  dx: number;
  dy: number;
  size: number;
  rot: number;
  color: string;
  delay: number;
  shape: 'circle' | 'square' | 'diamond';
}

const DUST_PARTICLES: DustParticle[] = [
  { id: 1, startX: -18, startY: -140, dx: 240, dy: -165, size: 7, rot: 140, color: '#fde047', delay: 1.24, shape: 'diamond' },
  { id: 2, startX: -4, startY: -120, dx: 310, dy: -110, size: 6, rot: -120, color: '#a855f7', delay: 1.25, shape: 'circle' },
  { id: 3, startX: 14, startY: -108, dx: 275, dy: -65, size: 8, rot: 180, color: '#fbbf24', delay: 1.26, shape: 'square' },
  { id: 4, startX: -28, startY: -96, dx: -215, dy: -145, size: 6, rot: -95, color: '#3b82f6', delay: 1.25, shape: 'circle' },
  { id: 5, startX: 28, startY: -84, dx: 345, dy: -195, size: 5, rot: 210, color: '#fef08a', delay: 1.27, shape: 'square' },
  { id: 6, startX: -40, startY: -62, dx: -260, dy: -68, size: 7, rot: 110, color: '#22c55e', delay: 1.26, shape: 'diamond' },
  { id: 7, startX: 46, startY: -50, dx: 295, dy: -22, size: 6, rot: -160, color: '#ef4444', delay: 1.27, shape: 'circle' },
  { id: 8, startX: 60, startY: -36, dx: 365, dy: -138, size: 5, rot: 175, color: '#f97316', delay: 1.28, shape: 'square' },
  { id: 9, startX: -12, startY: -40, dx: 185, dy: -235, size: 7, rot: 95, color: '#fde047', delay: 1.26, shape: 'diamond' },
  { id: 10, startX: 8, startY: -22, dx: 260, dy: 42, size: 8, rot: -145, color: '#d97706', delay: 1.28, shape: 'square' },
  { id: 11, startX: -54, startY: -18, dx: -295, dy: 34, size: 6, rot: 130, color: '#c084fc', delay: 1.27, shape: 'circle' },
  { id: 12, startX: 34, startY: 10, dx: 325, dy: 92, size: 5, rot: -200, color: '#fbbf24', delay: 1.29, shape: 'diamond' },
  { id: 13, startX: -20, startY: 18, dx: -190, dy: 128, size: 7, rot: 155, color: '#60a5fa', delay: 1.29, shape: 'square' },
  { id: 14, startX: 52, startY: 28, dx: 390, dy: -46, size: 5, rot: 220, color: '#e2e8f0', delay: 1.3, shape: 'circle' },
  { id: 15, startX: -6, startY: -158, dx: 145, dy: -255, size: 6, rot: -115, color: '#facc15', delay: 1.25, shape: 'circle' },
  { id: 16, startX: 22, startY: -134, dx: 215, dy: -210, size: 5, rot: 165, color: '#fb7185', delay: 1.27, shape: 'square' },
  { id: 17, startX: -48, startY: -118, dx: -165, dy: -215, size: 6, rot: 145, color: '#4ade80', delay: 1.26, shape: 'diamond' },
  { id: 18, startX: 68, startY: -98, dx: 335, dy: -168, size: 8, rot: -135, color: '#f59e0b', delay: 1.29, shape: 'square' },
  { id: 19, startX: -72, startY: -78, dx: -320, dy: -120, size: 5, rot: 190, color: '#fef08a', delay: 1.28, shape: 'circle' },
  { id: 20, startX: 18, startY: 54, dx: 235, dy: 145, size: 6, rot: -175, color: '#a78bfa', delay: 1.31, shape: 'diamond' },
  { id: 21, startX: -34, startY: 46, dx: -235, dy: 165, size: 5, rot: 120, color: '#fdba74', delay: 1.3, shape: 'circle' },
  { id: 22, startX: 44, startY: -64, dx: 268, dy: -96, size: 4, rot: 250, color: '#fef9c3', delay: 1.31, shape: 'square' },
  { id: 23, startX: 76, startY: -14, dx: 380, dy: -8, size: 6, rot: -90, color: '#94a3b8', delay: 1.32, shape: 'square' },
  { id: 24, startX: 88, startY: -54, dx: 410, dy: -112, size: 5, rot: 135, color: '#cbd5e1', delay: 1.33, shape: 'diamond' },
  { id: 25, startX: -62, startY: 4, dx: -250, dy: -18, size: 4, rot: -140, color: '#fde68a', delay: 1.3, shape: 'circle' },
  { id: 26, startX: 10, startY: -76, dx: 195, dy: -142, size: 9, rot: 160, color: '#facc15', delay: 1.25, shape: 'diamond' },
  { id: 27, startX: -14, startY: -90, dx: -145, dy: -115, size: 5, rot: -105, color: '#f87171', delay: 1.26, shape: 'circle' },
  { id: 28, startX: 30, startY: -116, dx: 290, dy: -178, size: 6, rot: 205, color: '#38bdf8', delay: 1.27, shape: 'square' },
];

const SNAP_RAYS = Array.from({ length: 10 }, (_, idx) => {
  const angle = (idx * 36 * Math.PI) / 180;
  const innerR = idx % 2 === 0 ? 18 : 24;
  const outerR = idx % 2 === 0 ? 112 : 76;
  return {
    id: idx,
    x1: Math.cos(angle) * innerR,
    y1: Math.sin(angle) * innerR,
    x2: Math.cos(angle) * outerR,
    y2: Math.sin(angle) * outerR,
    color: idx % 3 === 0 ? '#fef08a' : idx % 3 === 1 ? '#fbbf24' : '#f0abfc',
  };
});

/**
 * Full-page Thanos Infinity Gauntlet Snap transition when toggling between
 * Light and Dark mode (~2.65s total, theme swaps on the snap at ~48% / 1280ms).
 * Uses GPU-composited transform, opacity, and pathLength animations (no heavy
 * SVG blur filters) so it stays razor-sharp and silky at 120Hz on mobile.
 */
export const ThorThemeShiftOverlay: React.FC<ThorThemeShiftOverlayProps> = ({ shift }) => {
  return (
    <AnimatePresence>
      {shift && (() => {
        const toDark = shift.targetTheme === 'dark';

        const cosmicBackdrop = toDark
          ? 'radial-gradient(circle at 50% 42%, rgba(250,204,21,0.18) 0%, rgba(126,34,206,0.34) 30%, rgba(20,10,42,0.88) 65%, rgba(3,4,14,0.96) 100%)'
          : 'radial-gradient(circle at 50% 42%, rgba(254,249,195,0.68) 0%, rgba(251,191,36,0.42) 32%, rgba(124,58,237,0.36) 64%, rgba(15,23,42,0.82) 100%)';

        const flashBackground = toDark
          ? 'radial-gradient(circle at 50% 35%, rgba(255,255,255,0.9) 0%, rgba(250,204,21,0.52) 22%, rgba(168,85,247,0.28) 46%, transparent 74%)'
          : 'radial-gradient(circle at 50% 35%, rgba(255,255,255,0.95) 0%, rgba(254,240,138,0.62) 28%, rgba(251,146,60,0.25) 54%, transparent 78%)';

        return (
          <motion.div
            key={shift.id}
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 1, 1, 1, 0] }}
            exit={{ opacity: 0 }}
            transition={{
              duration: 2.65,
              times: [0, 0.12, 0.56, 0.8, 1],
              ease: 'easeInOut',
            }}
            className="pointer-events-none fixed inset-0 z-[110] flex items-center justify-center overflow-hidden"
          >
            {/* Titan Cosmic / Solar Aura Backdrop */}
            <div style={{ background: cosmicBackdrop }} className="absolute inset-0" />

            {/* Subtle orbiting golden cosmic rim behind gauntlet */}
            <motion.div
              initial={{ opacity: 0, scale: 0.72 }}
              animate={{
                opacity: [0, 0.55, 0.9, 0.35, 0],
                scale: [0.72, 1.0, 1.15, 1.75, 2.0],
              }}
              transition={{
                duration: 2.4,
                times: [0, 0.3, 0.49, 0.75, 1],
                ease: 'easeOut',
              }}
              className="absolute h-[300px] w-[300px] rounded-full sm:h-[390px] sm:w-[390px]"
              style={{
                border: '1.5px solid rgba(250,204,21,0.35)',
                boxShadow: toDark
                  ? '0 0 80px 10px rgba(168,85,247,0.24), inset 0 0 60px rgba(250,204,21,0.12)'
                  : '0 0 90px 12px rgba(250,204,21,0.38), inset 0 0 60px rgba(254,240,138,0.22)',
              }}
            />

            {/* Multi-Color Infinity Shockwave Rings exploding right on the snap (~1.28s) */}
            {[
              { color: 'rgba(250,204,21,0.92)', delay: 1.24, maxScale: 4.8, width: 3 },
              { color: 'rgba(168,85,247,0.82)', delay: 1.28, maxScale: 4.2, width: 2.5 },
              { color: 'rgba(59,130,246,0.75)', delay: 1.32, maxScale: 3.6, width: 2 },
              { color: 'rgba(34,197,94,0.68)', delay: 1.36, maxScale: 3.0, width: 1.75 },
              { color: 'rgba(239,68,68,0.65)', delay: 1.4, maxScale: 2.5, width: 1.5 },
            ].map((ring, idx) => (
              <motion.div
                key={idx}
                initial={{ opacity: 0, scale: 0.16 }}
                animate={{ opacity: [0, 0.95, 0], scale: [0.16, ring.maxScale * 0.52, ring.maxScale] }}
                transition={{
                  duration: 0.95,
                  delay: ring.delay,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="absolute h-44 w-44 rounded-full sm:h-56 sm:w-56"
                style={{
                  border: `${ring.width}px solid ${ring.color}`,
                }}
              />
            ))}

            {/* Thanos Infinity Gauntlet Center Stage */}
            <motion.div
              initial={{ opacity: 0, scale: 0.72, y: 70, rotate: -7 }}
              animate={{
                opacity: [0, 1, 1, 1, 0],
                scale: [0.72, 0.98, 1.04, 0.97, 1.12],
                y: [70, 8, -4, 4, -22],
                rotate: [-7, -2, 0, 5, 8],
              }}
              transition={{
                duration: 2.45,
                times: [0, 0.24, 0.47, 0.56, 1],
                ease: [0.22, 1, 0.36, 1],
              }}
              className="relative flex flex-col items-center justify-center"
            >
              <svg
                viewBox="0 0 420 500"
                className="h-[340px] w-[285px] overflow-visible sm:h-[420px] sm:w-[352px]"
                fill="none"
              >
                <defs>
                  {/* Uru Gold Metallic Gradients */}
                  <linearGradient id="uruGoldMain" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#fef08a" />
                    <stop offset="28%" stopColor="#eab308" />
                    <stop offset="68%" stopColor="#b45309" />
                    <stop offset="100%" stopColor="#713f12" />
                  </linearGradient>
                  <linearGradient id="uruGoldBright" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#fef9c3" />
                    <stop offset="40%" stopColor="#facc15" />
                    <stop offset="100%" stopColor="#ca8a04" />
                  </linearGradient>
                  <linearGradient id="uruBronzeShade" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#a16207" />
                    <stop offset="55%" stopColor="#78350f" />
                    <stop offset="100%" stopColor="#451a03" />
                  </linearGradient>
                  <linearGradient id="uruSteelTrim" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#78350f" />
                    <stop offset="50%" stopColor="#fde047" />
                    <stop offset="100%" stopColor="#713f12" />
                  </linearGradient>
                  {INFINITY_STONES.map((stone) => (
                    <radialGradient key={stone.id} id={`stone-${stone.id}`} cx="38%" cy="32%" r="70%">
                      <stop offset="0%" stopColor={stone.core} />
                      <stop offset="42%" stopColor={stone.mid} />
                      <stop offset="100%" stopColor={stone.deep} />
                    </radialGradient>
                  ))}
                </defs>

                {/* Back-hand soft ambient radiance right behind the gauntlet */}
                <motion.circle
                  cx="210"
                  cy="248"
                  r="138"
                  fill="rgba(250,204,21,0.16)"
                  initial={{ opacity: 0.2, scale: 0.85 }}
                  animate={{ opacity: [0.2, 0.55, 0.95, 0.25], scale: [0.85, 1.02, 1.25, 1.45] }}
                  transition={{ duration: 2.2, times: [0, 0.35, 0.52, 1], ease: 'easeOut' }}
                  style={{ transformOrigin: '210px 248px' }}
                />

                {/* === FOREARM CUFF === */}
                <path
                  d="M150 326 L268 326 L282 478 C282 486 274 492 264 492 L152 492 C142 492 135 485 136 476 Z"
                  fill="url(#uruGoldMain)"
                  stroke="#451a03"
                  strokeWidth="3.5"
                />
                {/* Recessed armor panels on cuff */}
                <path
                  d="M162 342 L198 342 L196 474 L154 474 Z"
                  fill="url(#uruBronzeShade)"
                  opacity="0.72"
                />
                <path
                  d="M210 342 L254 342 L262 474 L212 474 Z"
                  fill="url(#uruGoldBright)"
                  opacity="0.45"
                />
                {/* Engraved golden Uru ribs & rivets */}
                <path d="M144 374 L274 374" stroke="url(#uruSteelTrim)" strokeWidth="5" strokeLinecap="round" />
                <path d="M141 424 L277 424" stroke="url(#uruSteelTrim)" strokeWidth="4.5" strokeLinecap="round" />
                <path d="M138 468 L280 468" stroke="#fef08a" strokeWidth="2.5" opacity="0.65" />
                <path d="M204 334 L204 484" stroke="#451a03" strokeWidth="3" opacity="0.6" />
                {/* Wrist bevel collar */}
                <rect
                  x="146"
                  y="314"
                  width="126"
                  height="26"
                  rx="8"
                  fill="url(#uruGoldBright)"
                  stroke="#451a03"
                  strokeWidth="3"
                />
                <path d="M156 323 L262 323" stroke="#fef9c3" strokeWidth="2" opacity="0.8" />

                {/* === CURLED RING & PINKY FINGERS (background behind palm) === */}
                {/* Ring finger curled */}
                <g>
                  <path
                    d="M220 198 C220 144 252 132 256 174 L250 218 Z"
                    fill="url(#uruBronzeShade)"
                    stroke="#451a03"
                    strokeWidth="3"
                  />
                  <path
                    d="M224 176 L250 176"
                    stroke="#fde047"
                    strokeWidth="2.2"
                    opacity="0.6"
                  />
                </g>
                {/* Pinky finger curled */}
                <g>
                  <path
                    d="M254 214 C258 166 286 164 286 198 L280 242 Z"
                    fill="url(#uruBronzeShade)"
                    stroke="#451a03"
                    strokeWidth="3"
                  />
                  <path
                    d="M258 196 L282 198"
                    stroke="#fde047"
                    strokeWidth="2"
                    opacity="0.55"
                  />
                </g>

                {/* === INDEX FINGER (standing slightly curved up) === */}
                <g>
                  <path
                    d="M144 206 L140 124 C140 106 168 106 170 124 L174 200 Z"
                    fill="url(#uruGoldMain)"
                    stroke="#451a03"
                    strokeWidth="3"
                  />
                  <path
                    d="M144 156 L170 156"
                    stroke="#451a03"
                    strokeWidth="2.6"
                  />
                  <path
                    d="M148 122 L152 192"
                    stroke="#fef9c3"
                    strokeWidth="2.4"
                    opacity="0.62"
                    strokeLinecap="round"
                  />
                </g>

                {/* === MIDDLE FINGER (animated snapping finger!) === */}
                <motion.g
                  style={{ transformOrigin: '198px 196px' }}
                  initial={{ rotate: 0, x: 0, y: 0 }}
                  animate={{
                    rotate: [0, -8, -14, 34, 46],
                    x: [0, -4, -6, 12, 16],
                    y: [0, 4, 8, 18, 22],
                  }}
                  transition={{
                    duration: 2.2,
                    times: [0, 0.28, 0.45, 0.51, 1],
                    ease: [0.34, 1.56, 0.64, 1],
                  }}
                >
                  <path
                    d="M178 198 L180 96 C180 76 214 76 215 96 L216 196 Z"
                    fill="url(#uruGoldBright)"
                    stroke="#451a03"
                    strokeWidth="3.2"
                  />
                  <path d="M181 132 L214 132" stroke="#451a03" strokeWidth="2.8" />
                  <path d="M180 166 L215 166" stroke="#451a03" strokeWidth="2.4" />
                  <path
                    d="M188 94 L189 182"
                    stroke="#fefce8"
                    strokeWidth="2.6"
                    opacity="0.72"
                    strokeLinecap="round"
                  />
                </motion.g>

                {/* === MAIN BACK-OF-HAND ARMOR CHASSIS === */}
                <path
                  d="M142 204 C150 184 266 184 278 214 L286 276 C286 298 268 318 248 320 L166 320 C142 318 122 296 122 272 L128 232 Z"
                  fill="url(#uruGoldMain)"
                  stroke="#451a03"
                  strokeWidth="3.5"
                />
                {/* Sculpted center armor plate */}
                <path
                  d="M156 226 L262 226 L268 296 L242 310 L174 310 L146 288 Z"
                  fill="url(#uruGoldBright)"
                  opacity="0.58"
                  stroke="#713f12"
                  strokeWidth="2"
                />
                {/* Geometric Uru channels connecting stones to Mind crown */}
                <path
                  d="M158 218 L198 260 M196 212 L208 250 M234 216 L218 250 M266 228 L228 262 M138 268 L192 274"
                  stroke="#fef08a"
                  strokeWidth="2.5"
                  opacity="0.75"
                  strokeLinecap="round"
                />
                {/* Knuckle armor band */}
                <path
                  d="M142 208 Q210 186 278 218 L274 236 Q210 206 144 226 Z"
                  fill="url(#uruSteelTrim)"
                  opacity="0.65"
                />

                {/* === OPPOSING THUMB (animated snap opposing finger!) === */}
                <motion.g
                  style={{ transformOrigin: '132px 268px' }}
                  initial={{ rotate: 0, x: 0, y: 0 }}
                  animate={{
                    rotate: [0, 12, 18, -28, -34],
                    x: [0, 14, 22, -16, -20],
                    y: [0, -18, -28, -14, -10],
                  }}
                  transition={{
                    duration: 2.2,
                    times: [0, 0.28, 0.45, 0.51, 1],
                    ease: [0.34, 1.56, 0.64, 1],
                  }}
                >
                  <path
                    d="M108 272 C88 232 104 176 138 164 C156 158 168 176 158 198 L142 246 L146 286 C140 296 118 292 108 272 Z"
                    fill="url(#uruGoldMain)"
                    stroke="#451a03"
                    strokeWidth="3.2"
                  />
                  <path d="M114 214 L148 220" stroke="#451a03" strokeWidth="2.6" />
                  <path
                    d="M126 176 C112 202 110 232 120 264"
                    stroke="#fef9c3"
                    strokeWidth="2.2"
                    opacity="0.68"
                    strokeLinecap="round"
                  />
                </motion.g>

                {/* === ALL 6 INFINITY STONES + SEQUENTIAL POWER-UP HALOS === */}
                {INFINITY_STONES.map((stone) => (
                  <g key={stone.id}>
                    {/* Pulsing energy halo ring */}
                    <motion.ellipse
                      cx={stone.cx}
                      cy={stone.cy}
                      rx={stone.rx + 10}
                      ry={stone.ry + 10}
                      fill={stone.halo}
                      initial={{ opacity: 0.15, scale: 0.7 }}
                      animate={{
                        opacity: [0.15, 0.9, 1, 0.45, 0],
                        scale: [0.7, 1.05, 1.45, 1.9, 2.2],
                      }}
                      transition={{
                        duration: 1.55,
                        delay: stone.delay + 0.25,
                        times: [0, 0.25, 0.5, 0.8, 1],
                        ease: 'easeOut',
                      }}
                      style={{ transformOrigin: `${stone.cx}px ${stone.cy}px` }}
                    />

                    {/* Engraved dark bronze collet bezel */}
                    <ellipse
                      cx={stone.cx}
                      cy={stone.cy}
                      rx={stone.rx + 3.5}
                      ry={stone.ry + 3.5}
                      fill="#451a03"
                      stroke="#fde047"
                      strokeWidth="1.5"
                    />

                    {/* Glowing faceted gem core */}
                    <motion.ellipse
                      cx={stone.cx}
                      cy={stone.cy}
                      rx={stone.rx}
                      ry={stone.ry}
                      fill={`url(#stone-${stone.id})`}
                      initial={{ opacity: 0.55 }}
                      animate={{ opacity: [0.55, 1, 1] }}
                      transition={{ duration: 0.45, delay: stone.delay }}
                    />

                    {/* Gem cut facets */}
                    <ellipse
                      cx={stone.cx - stone.rx * 0.25}
                      cy={stone.cy - stone.ry * 0.28}
                      rx={stone.rx * 0.36}
                      ry={stone.ry * 0.28}
                      fill="#ffffff"
                      opacity="0.72"
                    />
                    <circle
                      cx={stone.cx + stone.rx * 0.28}
                      cy={stone.cy + stone.ry * 0.32}
                      r={Math.max(1.8, stone.rx * 0.14)}
                      fill="#ffffff"
                      opacity="0.45"
                    />
                  </g>
                ))}

                {/* === SNAP CONVERGENCE & STARBURST RIGHT BETWEEN THUMB & MIDDLE FINGER === */}
                <g transform="translate(182 146)">
                  {/* Converging snap charge ring */}
                  <motion.circle
                    cx="0"
                    cy="0"
                    r="28"
                    stroke="#fef08a"
                    strokeWidth="2.5"
                    fill="none"
                    initial={{ opacity: 0, scale: 2.1 }}
                    animate={{ opacity: [0, 0.9, 0], scale: [2.1, 0.35, 0.1] }}
                    transition={{ duration: 0.48, delay: 0.78, ease: 'easeIn' }}
                  />

                  {/* Sharp starburst impact rays on snap */}
                  {SNAP_RAYS.map((ray) => (
                    <motion.line
                      key={ray.id}
                      x1={ray.x1}
                      y1={ray.y1}
                      x2={ray.x2}
                      y2={ray.y2}
                      stroke={ray.color}
                      strokeWidth={ray.id % 2 === 0 ? 4.5 : 3}
                      strokeLinecap="round"
                      initial={{ pathLength: 0, opacity: 0 }}
                      animate={{
                        pathLength: [0, 1, 1],
                        opacity: [0, 1, 0],
                      }}
                      transition={{
                        duration: 0.52,
                        delay: 1.24,
                        times: [0, 0.32, 1],
                        ease: 'easeOut',
                      }}
                    />
                  ))}

                  {/* Brilliant white-gold core spark at exact snap point */}
                  <motion.circle
                    cx="0"
                    cy="0"
                    r="16"
                    fill="#fefce8"
                    initial={{ opacity: 0, scale: 0 }}
                    animate={{ opacity: [0, 1, 0.8, 0], scale: [0, 1.55, 2.6, 3.2] }}
                    transition={{
                      duration: 0.55,
                      delay: 1.24,
                      times: [0, 0.2, 0.55, 1],
                      ease: 'easeOut',
                    }}
                  />
                </g>
              </svg>
            </motion.div>

            {/* Cosmic Dust / Ash Disintegration Particles bursting outward & drifting up-right */}
            {DUST_PARTICLES.map((p) => (
              <motion.div
                key={p.id}
                initial={{ opacity: 0, x: p.startX, y: p.startY, scale: 0.3, rotate: 0 }}
                animate={{
                  opacity: [0, 1, 0.9, 0],
                  x: [p.startX, p.startX + p.dx * 0.55, p.startX + p.dx],
                  y: [p.startY, p.startY + p.dy * 0.45, p.startY + p.dy],
                  scale: [0.3, 1.25, 0.2],
                  rotate: [0, p.rot * 0.6, p.rot],
                }}
                transition={{
                  duration: 1.15,
                  delay: p.delay,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="absolute"
                style={{
                  width: p.size,
                  height: p.size,
                  backgroundColor: p.color,
                  borderRadius: p.shape === 'circle' ? '9999px' : '2px',
                  transform: p.shape === 'diamond' ? 'rotate(45deg)' : undefined,
                  boxShadow: `0 0 8px ${p.color}`,
                }}
              />
            ))}

            {/* Full-screen Snap Flash right when Light/Dark theme swaps (~1280ms) */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: [0, 0.95, 0.42, 0] }}
              transition={{
                duration: 0.62,
                delay: 1.22,
                times: [0, 0.2, 0.5, 1],
                ease: 'easeOut',
              }}
              style={{ background: flashBackground }}
              className="absolute inset-0"
            />

            {/* Crisp Target Mode Badge */}
            <motion.div
              initial={{ opacity: 0, y: 18, scale: 0.94 }}
              animate={{
                opacity: [0, 1, 1, 0],
                y: [18, 0, 0, -10],
                scale: [0.94, 1, 1, 1.04],
              }}
              transition={{
                duration: 2.35,
                delay: 0.16,
                times: [0, 0.2, 0.78, 1],
                ease: 'easeOut',
              }}
              className="absolute bottom-[13%] flex items-center gap-2 rounded-full border border-amber-300/45 bg-slate-950/75 px-5 py-2 text-xs font-bold tracking-[0.22em] uppercase text-amber-200 shadow-lg sm:text-sm"
            >
              <span className="h-2 w-2 rounded-full bg-amber-300 shadow-[0_0_8px_#fde047]" />
              <span>{toDark ? 'Dark Mode' : 'Light Mode'}</span>
            </motion.div>
          </motion.div>
        );
      })()}
    </AnimatePresence>
  );
};
