import React from 'react';
import { AnimatePresence, motion } from 'motion/react';

export interface ThorThemeShiftPayload {
  id: number;
  targetTheme: 'light' | 'dark';
}

interface ThorThemeShiftOverlayProps {
  shift: ThorThemeShiftPayload | null;
}

/**
 * Full-page slow, smooth Thor Stormbreaker lightning strike transition when toggling
 * between Light and Dark mode (~2.65s total). Uses layered glowing strokes and
 * local translated SVG origins (no transform-origin shift or heavy SVG blur filters)
 * so Thor and Stormbreaker stay crisp, centered, and buttery smooth at 60fps.
 */
export const ThorThemeShiftOverlay: React.FC<ThorThemeShiftOverlayProps> = ({ shift }) => {
  return (
    <AnimatePresence>
      {shift && (() => {
        const toDark = shift.targetTheme === 'dark';

        const skyBackground = toDark
          ? 'radial-gradient(circle at 50% 48%, rgba(56,189,248,0.28) 0%, rgba(30,58,138,0.52) 40%, rgba(2,6,23,0.92) 78%), linear-gradient(180deg, rgba(2,6,23,0.94) 0%, rgba(15,23,42,0.88) 55%, rgba(2,6,23,0.95) 100%)'
          : 'radial-gradient(circle at 50% 48%, rgba(254,240,138,0.55) 0%, rgba(125,211,252,0.48) 42%, rgba(15,23,42,0.68) 85%), linear-gradient(180deg, rgba(14,116,144,0.82) 0%, rgba(56,189,248,0.72) 50%, rgba(254,243,199,0.85) 100%)';

        const boltGlowOuter = toDark ? 'rgba(14,165,233,0.42)' : 'rgba(245,158,11,0.48)';
        const boltGlowMid = toDark ? '#38bdf8' : '#fbbf24';
        const boltCore = toDark ? '#f0f9ff' : '#fefce8';
        const arcAccent = toDark ? '#7dd3fc' : '#fde047';
        const shockMain = toDark ? 'rgba(125,211,252,0.88)' : 'rgba(250,204,21,0.92)';
        const shockSecondary = toDark ? 'rgba(59,130,246,0.6)' : 'rgba(56,189,248,0.68)';
        const eyeColor = toDark ? '#67e8f9' : '#fef08a';
        const flashTint = toDark
          ? 'radial-gradient(circle at 50% 50%, rgba(224,242,254,0.75) 0%, rgba(56,189,248,0.38) 45%, transparent 78%)'
          : 'radial-gradient(circle at 50% 50%, rgba(255,255,255,0.82) 0%, rgba(254,240,138,0.45) 45%, transparent 78%)';

        const secondaryBolts = [
          'M0 0 L-110 -42 L-160 -20 L-280 -75 L-370 -50 L-490 -118',
          'M0 0 L118 -54 L172 -28 L292 -88 L392 -62 L512 -130',
          'M0 0 L-95 66 L-152 54 L-268 128 L-376 112 L-504 196',
          'M0 0 L112 58 L168 42 L298 126 L402 110 L516 194',
          'M-10 -120 L-135 -186 L-198 -164 L-328 -232',
          'M18 -110 L146 -182 L212 -156 L342 -224',
        ];

        const sparks = [
          { x: -165, y: -95, d: 1.18 },
          { x: 185, y: -115, d: 1.2 },
          { x: -230, y: 38, d: 1.22 },
          { x: 240, y: 32, d: 1.21 },
          { x: -105, y: -175, d: 1.24 },
          { x: 120, y: -168, d: 1.22 },
          { x: -145, y: 126, d: 1.25 },
          { x: 158, y: 122, d: 1.23 },
          { x: -280, y: -18, d: 1.28 },
          { x: 285, y: -26, d: 1.26 },
        ];

        return (
          <motion.div
            key={shift.id}
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{
              opacity: [0, 1, 1, 1, 0],
            }}
            exit={{ opacity: 0 }}
            transition={{
              duration: 2.65,
              times: [0, 0.14, 0.56, 0.78, 1],
              ease: 'easeInOut',
            }}
            className="pointer-events-none fixed inset-0 z-[110] overflow-hidden"
          >
            {/* Full-Page Storm / Golden Dawn Atmosphere */}
            <div style={{ background: skyBackground }} className="absolute inset-0" />

            {/* Soft Centered Impact Glow Pulse (keeps Thor completely crisp & visible!) */}
            <motion.div
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{
                opacity: [0, 0, 0.62, 0.25, 0],
                scale: [0.6, 0.8, 1.35, 1.55, 1.7],
              }}
              transition={{
                duration: 2.65,
                times: [0, 0.42, 0.5, 0.68, 1],
                ease: 'easeOut',
              }}
              style={{ background: flashTint }}
              className="absolute inset-0 will-change-transform"
            />

            {/* Full-Page Centered SVG Stage with subtle impact shake */}
            <motion.svg
              viewBox="0 0 1200 700"
              preserveAspectRatio="xMidYMid slice"
              initial={{ x: 0, y: 0 }}
              animate={{
                x: [0, 0, -6, 6, -4, 3, 0, 0],
                y: [0, 0, 5, -5, 3, -2, 0, 0],
              }}
              transition={{
                duration: 2.65,
                times: [0, 0.44, 0.48, 0.52, 0.56, 0.6, 0.68, 1],
                ease: 'easeOut',
              }}
              className="absolute inset-0 h-full w-full will-change-transform"
            >
              <defs>
                <linearGradient id="thorSteelGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#f8fafc" />
                  <stop offset="48%" stopColor="#94a3b8" />
                  <stop offset="100%" stopColor="#334155" />
                </linearGradient>
                <linearGradient id="thorSuitGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#475569" />
                  <stop offset="52%" stopColor="#1e293b" />
                  <stop offset="100%" stopColor="#0f172a" />
                </linearGradient>
              </defs>

              {/* Soft Storm Cloud Silhouettes drifting slowly at top */}
              <motion.g
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: [0, 0.65, 0.55, 0], y: [-20, 0, 10, -10] }}
                transition={{ duration: 2.65, times: [0, 0.25, 0.72, 1], ease: 'easeInOut' }}
                fill={toDark ? 'rgba(15,23,42,0.75)' : 'rgba(224,242,254,0.45)'}
              >
                <ellipse cx="220" cy="40" rx="260" ry="90" />
                <ellipse cx="600" cy="24" rx="340" ry="105" />
                <ellipse cx="990" cy="46" rx="270" ry="92" />
              </motion.g>

              {/* Primary Center Sky Lightning Bolt crashing down to Stormbreaker impact (600, 390) */}
              <motion.g
                initial={{ opacity: 0 }}
                animate={{ opacity: [0, 0, 1, 0.85, 1, 0.4, 0] }}
                transition={{
                  duration: 2.65,
                  times: [0, 0.4, 0.46, 0.52, 0.58, 0.74, 0.94],
                  ease: 'easeOut',
                }}
              >
                <motion.path
                  d="M620 -20 L576 118 L636 130 L566 266 L628 282 L582 406 L622 422 L560 568 L612 582 L572 720"
                  fill="none"
                  stroke={boltGlowOuter}
                  strokeWidth="44"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: [0, 0, 1, 1] }}
                  transition={{
                    duration: 2.65,
                    times: [0, 0.39, 0.48, 1],
                    ease: [0.16, 1, 0.3, 1],
                  }}
                />
                <motion.path
                  d="M620 -20 L576 118 L636 130 L566 266 L628 282 L582 406 L622 422 L560 568 L612 582 L572 720"
                  fill="none"
                  stroke={boltGlowMid}
                  strokeWidth="16"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: [0, 0, 1, 1] }}
                  transition={{
                    duration: 2.65,
                    times: [0, 0.39, 0.48, 1],
                    ease: [0.16, 1, 0.3, 1],
                  }}
                />
                <motion.path
                  d="M620 -20 L576 118 L636 130 L566 266 L628 282 L582 406 L622 422 L560 568 L612 582 L572 720"
                  fill="none"
                  stroke={boltCore}
                  strokeWidth="6.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: [0, 0, 1, 1] }}
                  transition={{
                    duration: 2.65,
                    times: [0, 0.39, 0.48, 1],
                    ease: [0.16, 1, 0.3, 1],
                  }}
                />
              </motion.g>

              {/* Secondary Lightning Branches radiating outward from center impact point */}
              <g transform="translate(600, 402)">
                {secondaryBolts.map((d, i) => (
                  <motion.g
                    key={`bolt-${i}`}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: [0, 0, 1, 0.8, 0] }}
                    transition={{
                      duration: 2.65,
                      times: [0, 0.43 + i * 0.008, 0.49 + i * 0.008, 0.66, 0.88],
                      ease: 'easeOut',
                    }}
                  >
                    <motion.path
                      d={d}
                      fill="none"
                      stroke={boltGlowOuter}
                      strokeWidth="18"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: [0, 0, 1, 1] }}
                      transition={{
                        duration: 2.65,
                        times: [0, 0.43 + i * 0.008, 0.56, 1],
                        ease: [0.16, 1, 0.3, 1],
                      }}
                    />
                    <motion.path
                      d={d}
                      fill="none"
                      stroke={arcAccent}
                      strokeWidth="7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: [0, 0, 1, 1] }}
                      transition={{
                        duration: 2.65,
                        times: [0, 0.43 + i * 0.008, 0.56, 1],
                        ease: [0.16, 1, 0.3, 1],
                      }}
                    />
                    <motion.path
                      d={d}
                      fill="none"
                      stroke="#ffffff"
                      strokeWidth="2.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: [0, 0, 1, 1] }}
                      transition={{
                        duration: 2.65,
                        times: [0, 0.43 + i * 0.008, 0.56, 1],
                        ease: [0.16, 1, 0.3, 1],
                      }}
                    />
                  </motion.g>
                ))}

                {/* Smooth Expanding Bifrost Shockwave Rings anchored cleanly at local (0,0) */}
                <motion.ellipse
                  cx="0"
                  cy="0"
                  rx="220"
                  ry="74"
                  fill="none"
                  stroke={shockMain}
                  strokeWidth="6"
                  initial={{ scale: 0.1, opacity: 0 }}
                  animate={{ scale: [0.1, 0.1, 1.5, 2.4], opacity: [0, 0, 0.95, 0] }}
                  transition={{
                    duration: 2.65,
                    times: [0, 0.44, 0.68, 0.94],
                    ease: [0.16, 1, 0.3, 1],
                  }}
                />
                <motion.circle
                  cx="0"
                  cy="0"
                  r="180"
                  fill="none"
                  stroke={shockSecondary}
                  strokeWidth="5"
                  initial={{ scale: 0.1, opacity: 0 }}
                  animate={{ scale: [0.1, 0.1, 1.75, 2.9], opacity: [0, 0, 0.82, 0] }}
                  transition={{
                    duration: 2.65,
                    times: [0, 0.46, 0.72, 0.96],
                    ease: [0.16, 1, 0.3, 1],
                  }}
                />

                {/* Flying Thunder Sparks */}
                {sparks.map((sp, i) => (
                  <motion.circle
                    key={`spark-${i}`}
                    cx="0"
                    cy="0"
                    r="6"
                    fill={i % 2 === 0 ? '#ffffff' : arcAccent}
                    initial={{ x: 0, y: 0, scale: 0, opacity: 0 }}
                    animate={{
                      x: sp.x,
                      y: sp.y,
                      scale: [0, 1.4, 0],
                      opacity: [0, 1, 0],
                    }}
                    transition={{
                      duration: 0.92,
                      delay: sp.d,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                  />
                ))}
              </g>

              {/* === HEROIC THOR CHARACTER anchored at local origin (560, 345) === */}
              <g transform="translate(560, 345)">
                <motion.g
                  initial={{ x: -240, y: -150, scale: 0.82, opacity: 0 }}
                  animate={{
                    x: [-240, -18, 0, 0, 0],
                    y: [-150, -34, 18, 12, 26],
                    scale: [0.82, 1.05, 1.12, 1.08, 1.0],
                    opacity: [0, 1, 1, 1, 0],
                  }}
                  transition={{
                    duration: 2.65,
                    times: [0, 0.24, 0.44, 0.78, 1],
                    ease: [0.22, 1, 0.36, 1],
                  }}
                >
                  {/* Glowing Heroic Back Aura */}
                  <circle cx="0" cy="-18" r="108" fill={boltGlowOuter} />

                  {/* Flowing Crimson Cape anchored at Thor's left shoulder (-18, -68) */}
                  <g transform="translate(-18, -68)">
                    <motion.g
                      animate={{ rotate: [-6, 4, -8, 2, -5] }}
                      transition={{ duration: 1.4, repeat: 1, ease: 'easeInOut' }}
                    >
                      <path
                        d="M0 0 Q-96 14 -165 86 Q-92 108 -46 164 L24 92 Z"
                        fill="#b91c1c"
                        stroke="#450a0a"
                        strokeWidth="2.5"
                      />
                      <path
                        d="M0 8 Q-72 28 -118 86 L-56 122 L12 78 Z"
                        fill="rgba(127,29,29,0.52)"
                      />
                    </motion.g>
                  </g>

                  {/* Muscular Heroic Legs & Boots */}
                  <path
                    d="M-16 40 L-46 116 L-66 130"
                    stroke="#0f172a"
                    strokeWidth="22"
                    strokeLinecap="round"
                    fill="none"
                  />
                  <path
                    d="M20 38 L46 108 L70 118"
                    stroke="#0f172a"
                    strokeWidth="22"
                    strokeLinecap="round"
                    fill="none"
                  />
                  <path
                    d="M-46 112 L-68 130"
                    stroke="#475569"
                    strokeWidth="12"
                    strokeLinecap="round"
                  />
                  <path
                    d="M46 106 L72 118"
                    stroke="#475569"
                    strokeWidth="12"
                    strokeLinecap="round"
                  />

                  {/* Armored Asgardian Torso + Classic Six Silver Discs */}
                  <path
                    d="M-34 -64 L36 -66 L44 34 Q0 50 -40 36 Z"
                    fill="url(#thorSuitGrad)"
                    stroke="#64748b"
                    strokeWidth="2.5"
                  />
                  <path
                    d="M-36 14 Q2 26 42 14"
                    fill="none"
                    stroke="#dc2626"
                    strokeWidth="6.5"
                  />
                  {[
                    { cx: -15, cy: -42 },
                    { cx: 18, cy: -42 },
                    { cx: -18, cy: -18 },
                    { cx: 20, cy: -18 },
                    { cx: -14, cy: 2 },
                    { cx: 17, cy: 2 },
                  ].map((disc, i) => (
                    <circle
                      key={`disc-${i}`}
                      cx={disc.cx}
                      cy={disc.cy}
                      r="8.8"
                      fill="#cbd5e1"
                      stroke="#334155"
                      strokeWidth="2"
                    />
                  ))}

                  {/* Head, Golden Hair, Beard & Electric Eyes */}
                  <g transform="translate(2, -92)">
                    <path
                      d="M-24 -22 Q-38 4 -30 32 Q-6 38 18 30 Q28 0 18 -24 Z"
                      fill="#eab308"
                      stroke="#713f12"
                      strokeWidth="2"
                    />
                    <circle
                      cx="0"
                      cy="0"
                      r="23"
                      fill="#fed7aa"
                      stroke="#7c2d12"
                      strokeWidth="1.5"
                    />
                    <path
                      d="M-20 6 Q0 32 21 6 Q16 24 0 26 Q-15 24 -20 6 Z"
                      fill="#ca8a04"
                    />
                    {/* Glowing Lightning Eyes */}
                    <ellipse cx="-7" cy="-3" rx="5.5" ry="3.8" fill={boltGlowMid} />
                    <ellipse cx="9" cy="-3" rx="5.5" ry="3.8" fill={boltGlowMid} />
                    <ellipse cx="-7" cy="-3" rx="3.4" ry="2.2" fill={eyeColor} />
                    <ellipse cx="9" cy="-3" rx="3.4" ry="2.2" fill={eyeColor} />
                    <circle cx="-7" cy="-3" r="1.4" fill="#ffffff" />
                    <circle cx="9" cy="-3" r="1.4" fill="#ffffff" />
                    {/* Asgardian brow band */}
                    <path
                      d="M-22 -12 Q0 -24 22 -12"
                      fill="none"
                      stroke="#e2e8f0"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                    />
                  </g>

                  {/* Back Arm */}
                  <path
                    d="M-28 -48 L-66 -18 L-52 8"
                    stroke="#334155"
                    strokeWidth="16"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  />

                  {/* === STORMBREAKER ARM anchored cleanly at right shoulder (26, -46) === */}
                  <g transform="translate(26, -46)">
                    <motion.g
                      initial={{ rotate: -68 }}
                      animate={{
                        rotate: [-68, -78, -82, 26, 20, 18],
                      }}
                      transition={{
                        duration: 2.65,
                        times: [0, 0.2, 0.34, 0.45, 0.65, 1],
                        ease: [0.22, 1, 0.36, 1],
                      }}
                    >
                      {/* Arm & Fist */}
                      <path
                        d="M0 0 L58 -6 L78 24"
                        stroke="#334155"
                        strokeWidth="16"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        fill="none"
                      />
                      <circle cx="78" cy="24" r="10.5" fill="#fed7aa" stroke="#7c2d12" strokeWidth="1.5" />

                      {/* Groot Wood Curved Handle */}
                      <path
                        d="M54 114 Q70 42 86 -34 Q96 -80 102 -110"
                        fill="none"
                        stroke="#5c3a21"
                        strokeWidth="12.5"
                        strokeLinecap="round"
                      />
                      <path
                        d="M57 112 Q73 42 89 -34 Q99 -80 104 -108"
                        fill="none"
                        stroke="#9a6330"
                        strokeWidth="5.2"
                        strokeLinecap="round"
                      />
                      <path
                        d="M78 4 Q92 -6 84 -20 Q94 -32 98 -48"
                        fill="none"
                        stroke="#3f2614"
                        strokeWidth="3"
                        strokeLinecap="round"
                      />

                      {/* Massive Double-Headed Stormbreaker Axe + Hammer */}
                      <g transform="translate(102, -88) rotate(12)">
                        {/* Soft electric halo hugging Stormbreaker head */}
                        <circle cx="8" cy="4" r="68" fill={boltGlowOuter} />
                        {/* Curved Battle-Axe Blade */}
                        <path
                          d="M4 -32 Q52 -62 72 -18 Q82 12 72 42 Q48 62 4 32 Z"
                          fill="url(#thorSteelGrad)"
                          stroke="#ffffff"
                          strokeWidth="2.8"
                        />
                        {/* Razor Glowing Edge */}
                        <path
                          d="M66 -28 Q84 10 66 44"
                          fill="none"
                          stroke={boltCore}
                          strokeWidth="5.5"
                          strokeLinecap="round"
                        />
                        {/* Heavy Blunt Hammer Poll */}
                        <path
                          d="M-6 -22 L-48 -30 L-52 26 L-6 22 Z"
                          fill="url(#thorSteelGrad)"
                          stroke="#e2e8f0"
                          strokeWidth="2.4"
                          strokeLinejoin="round"
                        />
                        {/* Metal Collar */}
                        <rect
                          x="-12"
                          y="-26"
                          width="20"
                          height="52"
                          rx="4"
                          fill="#1e293b"
                          stroke={arcAccent}
                          strokeWidth="2.8"
                        />
                        {/* Glowing Bifrost Energy Rune */}
                        <line
                          x1="-2"
                          y1="-16"
                          x2="-2"
                          y2="16"
                          stroke={boltCore}
                          strokeWidth="3.5"
                          strokeLinecap="round"
                        />
                      </g>
                    </motion.g>
                  </g>
                </motion.g>
              </g>
            </motion.svg>

            {/* Quiet Theme Shift Label floating smoothly below Stormbreaker */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: [0, 0, 1, 1, 0], y: [18, 12, 0, 0, -10] }}
              transition={{ duration: 2.65, times: [0, 0.16, 0.34, 0.78, 1], ease: 'easeOut' }}
              className="absolute inset-x-0 bottom-[10%] flex justify-center px-6"
            >
              <span
                className={`text-lg font-extrabold tracking-wide drop-shadow-md sm:text-2xl ${
                  toDark ? 'text-sky-100' : 'text-slate-900'
                }`}
              >
                {toDark ? '⚡ Dark Mode' : '⚡ Light Mode'}
              </span>
            </motion.div>
          </motion.div>
        );
      })()}
    </AnimatePresence>
  );
};
