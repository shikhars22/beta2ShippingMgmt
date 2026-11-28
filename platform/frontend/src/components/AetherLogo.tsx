import React from 'react';

interface AetherLogoProps {
  size?: number;
  className?: string;
}

/**
 * Exact geometric Aether Semiconductors mark:
 * - 3 outer dots forming an equilateral triangle (adaptive charcoal in light mode, ivory in dark mode)
 * - 1 center prismatic spectrum gradient circle
 */
export const AetherLogo: React.FC<AetherLogoProps> = ({ size = 34, className = '' }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Aether Semiconductors Logo"
    >
      <defs>
        <linearGradient id="aether-prism" x1="34" y1="53" x2="66" y2="53" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4f46e5" />
          <stop offset="24%" stopColor="#0284c7" />
          <stop offset="48%" stopColor="#16a34a" />
          <stop offset="74%" stopColor="#eab308" />
          <stop offset="100%" stopColor="#dc2626" />
        </linearGradient>
      </defs>

      {/* Top Dot */}
      <circle cx="50" cy="18" r="14.5" className="fill-[#111111] dark:fill-[#fcfbf7] transition-colors duration-200" />

      {/* Bottom-Left Dot */}
      <circle cx="18" cy="79" r="14.5" className="fill-[#111111] dark:fill-[#fcfbf7] transition-colors duration-200" />

      {/* Bottom-Right Dot */}
      <circle cx="82" cy="79" r="14.5" className="fill-[#111111] dark:fill-[#fcfbf7] transition-colors duration-200" />

      {/* Center Prismatic Spectrum Dot */}
      <circle cx="50" cy="54" r="14.5" fill="url(#aether-prism)" />
    </svg>
  );
};
