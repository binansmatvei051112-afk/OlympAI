export function BrandLogo({ size = 32 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id="brand-hex-grad"
          x1="8"
          y1="8"
          x2="56"
          y2="56"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#4f8ef7" />
          <stop offset="100%" stopColor="#4fcf8e" />
        </linearGradient>
        <linearGradient
          id="brand-prism-fill"
          x1="18"
          y1="46"
          x2="46"
          y2="18"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#4f8ef7" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#4fcf8e" stopOpacity="0.72" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="#131420" />
      <rect
        x="1.5"
        y="1.5"
        width="61"
        height="61"
        rx="14.5"
        stroke="url(#brand-hex-grad)"
        strokeOpacity="0.38"
        strokeWidth="1.5"
      />
      <path
        d="M32 11L50 21.5V42.5L32 53L14 42.5V21.5L32 11Z"
        stroke="url(#brand-hex-grad)"
        strokeWidth="2.75"
        strokeLinejoin="round"
      />
      <path
        d="M32 19.5L43 39H21L32 19.5Z"
        fill="url(#brand-prism-fill)"
        stroke="url(#brand-hex-grad)"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <circle cx="32" cy="33" r="3" fill="#f0f0f5" />
    </svg>
  );
}

export function IconMentor({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="5" r="2.25" />
      <circle cx="5.5" cy="17.5" r="2.25" />
      <circle cx="18.5" cy="17.5" r="2.25" />
      <path d="M10.8 7L6.7 15.5" />
      <path d="M13.2 7L17.3 15.5" />
      <path d="M7.75 17.5H16.25" />
      <circle cx="12" cy="13.5" r="1.5" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconSandbox({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3L20 7.5V16.5L12 21L4 16.5V7.5L12 3Z" />
      <path d="M12 12L20 7.5" />
      <path d="M12 12V21" />
      <path d="M12 12L4 7.5" />
    </svg>
  );
}

export function IconLayers({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3L3 8L12 13L21 8L12 3Z" />
      <path d="M3 12.5L12 17.5L21 12.5" />
      <path d="M3 17L12 22L21 17" />
    </svg>
  );
}

export function IconTerminal({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <path d="M7.5 9.5L10.5 12L7.5 14.5" />
      <path d="M12.5 14.5H16.5" />
    </svg>
  );
}

export function IconActivity({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 13H7L10 5L14 19L17 13H21" />
    </svg>
  );
}

export function IconTelegram({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 4L3 11.2L9.5 13.6L17.5 8.2L11.8 15L11.5 19.5L14.7 16.4L18.8 19.4L21 4Z" />
    </svg>
  );
}

export function IconArrowRight({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12H19" />
      <path d="M13 6L19 12L13 18" />
    </svg>
  );
}

export function IconAlert({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8V12.5" />
      <circle cx="12" cy="16" r="0.8" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconShieldCheck({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3L19.5 6V11.8C19.5 16.4 16.3 19.9 12 21.5C7.7 19.9 4.5 16.4 4.5 11.8V6L12 3Z" />
      <path d="M9 12.2L11 14.2L15.2 10" />
    </svg>
  );
}

export function IconClose({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M6 6L18 18" />
      <path d="M18 6L6 18" />
    </svg>
  );
}

export function IconUser({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 19.5C5.8 16.2 8.6 14.5 12 14.5C15.4 14.5 18.2 16.2 19 19.5" />
    </svg>
  );
}

export function IconLogout({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 21H5C4.2 21 3.5 20.3 3.5 19.5V4.5C3.5 3.7 4.2 3 5 3H9" />
      <path d="M16 17L21 12L16 7" />
      <path d="M21 12H9" />
    </svg>
  );
}

export function IconFlame({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12.5 3C13.5 6.8 17.5 8.5 17.5 13.5C17.5 17.1 15 20 11.8 20C8.4 20 6 17.3 6 13.8C6 11.1 7.4 9.1 9 7.8C9 10 10.2 11.2 11.2 11.2C10.5 8.4 11.2 5.4 12.5 3Z" />
    </svg>
  );
}

export function IconCheckCircle({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M8.5 12.3L10.8 14.6L15.8 9.6" />
    </svg>
  );
}

export function IconCopy({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15H4.5C3.7 15 3 14.3 3 13.5V4.5C3 3.7 3.7 3 4.5 3H13.5C14.3 3 15 3.7 15 4.5V5" />
    </svg>
  );
}

export function IconLink({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M10 13.5C11.1 14.6 12.9 14.6 14 13.5L17.5 10C18.6 8.9 18.6 7.1 17.5 6C16.4 4.9 14.6 4.9 13.5 6L12 7.5" />
      <path d="M14 10.5C12.9 9.4 11.1 9.4 10 10.5L6.5 14C5.4 15.1 5.4 16.9 6.5 18C7.6 19.1 9.4 19.1 10.5 18L12 16.5" />
    </svg>
  );
}

export function IconRefresh({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 11A8 8 0 0 0 6.3 5.3L4 7.5" />
      <path d="M4 4V7.5H7.5" />
      <path d="M4 13A8 8 0 0 0 17.7 18.7L20 16.5" />
      <path d="M20 20V16.5H16.5" />
    </svg>
  );
}

export function IconShuffle({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M16 4H20V8" />
      <path d="M4 19L20 4" />
      <path d="M20 16V20H16" />
      <path d="M14.5 14.5L20 20" />
      <path d="M4 5L9.5 10.5" />
    </svg>
  );
}

export function IconFilter({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 5H21L14 13.2V19L10 21V13.2L3 5Z" />
    </svg>
  );
}

export function IconChevronLeft({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 6L9 12L15 18" />
    </svg>
  );
}

export function IconChevronRight({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 6L15 12L9 18" />
    </svg>
  );
}

export function IconPlay({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M7 5.2L19 12L7 18.8V5.2Z" />
    </svg>
  );
}

export function IconClock({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5V12L15 13.8" />
    </svg>
  );
}

export function IconMemory({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="6" y="6" width="12" height="12" rx="2" />
      <path d="M9 3V6M15 3V6M9 18V21M15 18V21M3 9H6M3 15H6M18 9H21M18 15H21" />
    </svg>
  );
}

export function IconLoader({ size = 16 }) {
  return (
    <svg className="spin-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <path d="M12 3A9 9 0 1 0 21 12" />
    </svg>
  );
}

export function IconSearch({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20L16.2 16.2" />
    </svg>
  );
}

export function IconUpload({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 16V4" />
      <path d="M7.5 8.5L12 4L16.5 8.5" />
      <path d="M4 17.5V19C4 19.8 4.7 20.5 5.5 20.5H18.5C19.3 20.5 20 19.8 20 19V17.5" />
    </svg>
  );
}

export function IconChart({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 20H20" />
      <rect x="6" y="12" width="3" height="8" rx="1" />
      <rect x="11" y="7" width="3" height="13" rx="1" />
      <rect x="16" y="4" width="3" height="16" rx="1" />
    </svg>
  );
}
