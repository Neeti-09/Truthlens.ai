interface TruthLensLogoProps {
  size?: number;
  animated?: boolean;
  className?: string;
}

export function TruthLensLogo({
  size = 36,
  animated = false,
  className = '',
}: TruthLensLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="tl-neon-grad" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF762E" />
          <stop offset="55%" stopColor="#FF9A4D" />
          <stop offset="100%" stopColor="#FFD447" />
        </linearGradient>
        <linearGradient id="tl-shield-fill" x1="32" y1="6" x2="32" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#282828" />
          <stop offset="100%" stopColor="#141414" />
        </linearGradient>
      </defs>

      {/* Outer scanning calibration ring */}
      <g className={animated ? 'origin-center animate-ring-slow' : ''}>
        <circle
          cx="32"
          cy="32"
          r="28.5"
          stroke="url(#tl-neon-grad)"
          strokeWidth="1.5"
          strokeDasharray="10 6 3 6"
          strokeOpacity="0.65"
        />
      </g>

      {/* Geometric Shield body */}
      <path
        d="M32 9L50 16.5V30.8C50 42.3 42.4 51.9 32 55.5C21.6 51.9 14 42.3 14 30.8V16.5L32 9Z"
        fill="url(#tl-shield-fill)"
        stroke="url(#tl-neon-grad)"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />

      {/* Eye / Optical Lens contour inside Shield */}
      <path
        d="M19.5 31.5C22.8 25.8 27.1 23 32 23C36.9 23 41.2 25.8 44.5 31.5C41.2 37.2 36.9 40 32 40C27.1 40 22.8 37.2 19.5 31.5Z"
        stroke="#F4F0E8"
        strokeWidth="1.8"
        strokeOpacity="0.92"
        strokeLinejoin="round"
      />

      {/* Scanning Iris & Core */}
      <circle cx="32" cy="31.5" r="5.5" stroke="url(#tl-neon-grad)" strokeWidth="2" />
      <circle cx="32" cy="31.5" r="2.2" fill="#FFD447" />

      {/* Subtle optical crosshair ticks */}
      <path
        d="M32 19V21.5M32 41.5V44M17 31.5H19.5M44.5 31.5H47"
        stroke="#FF9A4D"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeOpacity="0.85"
      />
    </svg>
  );
}
