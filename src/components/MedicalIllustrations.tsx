import React from 'react';

/**
 * Subtle topographic wave background for the gold and forest hero metric cards.
 */
export const TopographicWaveBg: React.FC<{ stroke?: string }> = ({
  stroke = 'rgba(255,255,255,0.16)',
}) => (
  <svg
    viewBox="0 0 320 120"
    fill="none"
    preserveAspectRatio="none"
    className="absolute inset-0 w-full h-full pointer-events-none"
    aria-hidden="true"
  >
    <path
      d="M-10 38C45 12 95 66 155 34C215 2 260 44 330 22"
      stroke={stroke}
      strokeWidth="1.2"
    />
    <path
      d="M-10 66C55 36 112 92 178 58C234 28 274 72 330 50"
      stroke={stroke}
      strokeWidth="1.1"
    />
    <path
      d="M-10 96C62 70 126 112 192 84C244 62 282 96 330 78"
      stroke={stroke}
      strokeWidth="1"
    />
  </svg>
);

/**
 * Custom medical & hospital isometric illustration: Executive Policy & Critical Alkes Monitor
 * Replaces the airplane visual on Hero Card 1 (Warm Ochre Gold).
 */
export const MedicalMonitorIllustration: React.FC = () => (
  <svg
    viewBox="0 0 112 80"
    fill="none"
    className="w-24 h-[70px] shrink-0 drop-shadow-sm"
    aria-hidden="true"
  >
    {/* Soft base pedestal shadow */}
    <ellipse cx="58" cy="70" rx="34" ry="6" fill="rgba(45,66,63,0.22)" />
    {/* Monitor body */}
    <rect x="20" y="14" width="68" height="44" rx="10" fill="#FFFFFF" />
    <rect x="26" y="20" width="44" height="32" rx="6" fill="#2F4441" />
    {/* ECG heartbeat pulse line in bright warm gold & clinical mint */}
    <path
      d="M29 38H37L41 28L46 46L51 33L55 38H67"
      stroke="#F4C74E"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Control dial & status bars */}
    <circle cx="79" cy="29" r="4.5" fill="#CA9A24" />
    <rect x="74" y="38" width="10" height="3" rx="1.5" fill="#DCE7E6" />
    <rect x="74" y="44" width="10" height="3" rx="1.5" fill="#DCE7E6" />
    {/* Stand */}
    <path d="M48 58H60L64 66H44L48 58Z" fill="#E8EFEE" />
    {/* Floating Red-Gold Hospital Cross Seal */}
    <circle cx="88" cy="18" r="11" fill="#3D5552" stroke="#FFFFFF" strokeWidth="2.2" />
    <path d="M88 13V23M83 18H93" stroke="#F4C74E" strokeWidth="2.6" strokeLinecap="round" />
  </svg>
);

/**
 * Custom hospital building & RBA clinical equipment illustration
 * Replaces the airplane visual on Hero Card 2 (Deep Forest Green).
 */
export const HospitalFacilityIllustration: React.FC = () => (
  <svg
    viewBox="0 0 112 80"
    fill="none"
    className="w-24 h-[70px] shrink-0 drop-shadow-sm"
    aria-hidden="true"
  >
    <ellipse cx="56" cy="70" rx="36" ry="6" fill="rgba(18,28,27,0.28)" />
    {/* Left & right hospital wings */}
    <rect x="16" y="34" width="22" height="32" rx="5" fill="#DCE7E6" />
    <rect x="74" y="34" width="22" height="32" rx="5" fill="#DCE7E6" />
    {/* Center clinical tower */}
    <rect x="34" y="16" width="44" height="50" rx="7" fill="#FFFFFF" />
    {/* Gold roof accent */}
    <rect x="44" y="10" width="24" height="10" rx="4" fill="#CA9A24" />
    <path d="M56 12.5V17.5M53.5 15H58.5" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
    {/* Windows grid */}
    <rect x="41" y="25" width="7" height="7" rx="1.5" fill="#506B68" />
    <rect x="52.5" y="25" width="7" height="7" rx="1.5" fill="#506B68" />
    <rect x="64" y="25" width="7" height="7" rx="1.5" fill="#506B68" />
    <rect x="41" y="36" width="7" height="7" rx="1.5" fill="#506B68" />
    <rect x="52.5" y="36" width="7" height="7" rx="1.5" fill="#CA9A24" />
    <rect x="64" y="36" width="7" height="7" rx="1.5" fill="#506B68" />
    {/* Wing windows */}
    <rect x="22" y="42" width="10" height="4" rx="1.5" fill="#7D9693" />
    <rect x="22" y="50" width="10" height="4" rx="1.5" fill="#7D9693" />
    <rect x="80" y="42" width="10" height="4" rx="1.5" fill="#7D9693" />
    <rect x="80" y="50" width="10" height="4" rx="1.5" fill="#7D9693" />
    {/* Entrance */}
    <path d="M49 66V52C49 50.3431 50.3431 49 52 49H60C61.6569 49 63 50.3431 63 52V66H49Z" fill="#3D5552" />
  </svg>
);

/**
 * Dotted hospital inter-unit network graphic with golden arcs and unit nodes
 * Mirrors the dotted world-route graphic on Hero Card 3 and Sidebar footer, themed for RSUD units.
 */
export const HospitalNetworkDottedGraphic: React.FC<{ className?: string }> = ({
  className = 'w-full h-24',
}) => {
  const dots: { x: number; y: number; o: number }[] = [];
  for (let row = 0; row < 7; row++) {
    for (let col = 0; col < 18; col++) {
      const distCenter = Math.hypot(col - 8.5, (row - 3) * 1.9);
      if (distCenter < 7.8 && (row + col) % 2 === 0) {
        dots.push({
          x: 12 + col * 11,
          y: 12 + row * 11,
          o: distCenter < 4.5 ? 0.34 : 0.18,
        });
      }
    }
  }

  return (
    <svg viewBox="0 0 210 92" fill="none" className={className} aria-hidden="true">
      {dots.map((d, i) => (
        <circle key={i} cx={d.x} cy={d.y} r="1.7" fill="#DCE7E6" fillOpacity={d.o} />
      ))}
      {/* Golden coordination routes linking RSUD units to Director Hub */}
      <path
        d="M34 34 Q72 10 108 42"
        stroke="#CA9A24"
        strokeWidth="1.4"
        strokeDasharray="3 2.5"
      />
      <path
        d="M52 68 Q82 40 108 42"
        stroke="#CA9A24"
        strokeWidth="1.4"
      />
      <path
        d="M108 42 Q144 14 176 32"
        stroke="#CA9A24"
        strokeWidth="1.4"
      />
      <path
        d="M108 42 Q142 62 172 68"
        stroke="#CA9A24"
        strokeWidth="1.4"
        strokeDasharray="3 2.5"
      />
      {/* Unit nodes */}
      <circle cx="34" cy="34" r="3" fill="#E6B83C" />
      <circle cx="52" cy="68" r="2.8" fill="#E6B83C" />
      <circle cx="176" cy="32" r="3" fill="#E6B83C" />
      <circle cx="172" cy="68" r="2.8" fill="#E6B83C" />
      {/* Central Director Secretariat Hub */}
      <circle cx="108" cy="42" r="7" fill="#CA9A24" fillOpacity="0.25" />
      <circle cx="108" cy="42" r="4" fill="#F2C94C" stroke="#FFFFFF" strokeWidth="1.2" />
    </svg>
  );
};
