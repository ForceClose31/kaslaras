import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

export function BrandMark({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      width="32"
      height="32"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="4" fill="var(--accent)" />
      <path
        d="M9 7V25M9 16L20 7M14 12.5L22 25"
        stroke="var(--accent-ink)"
        strokeWidth="2.4"
        strokeLinecap="square"
      />
      <line x1="21" y1="7" x2="25" y2="7" stroke="var(--accent-ink)" strokeWidth="2.2" />
    </svg>
  );
}

export function IconOverview(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <rect x="2.5" y="2.5" width="6.5" height="9" />
      <rect x="11" y="2.5" width="6.5" height="5" />
      <rect x="11" y="9.5" width="6.5" height="8" />
      <rect x="2.5" y="13.5" width="6.5" height="4" />
    </svg>
  );
}

export function IconLedger(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <path d="M3 4.5H17M3 9.5H17M3 14.5H11" />
      <path d="M14 13L17 16M17 13L14 16" />
    </svg>
  );
}

export function IconBudget(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <rect x="2.5" y="4" width="15" height="12" />
      <line x1="2.5" y1="8.5" x2="17.5" y2="8.5" />
      <line x1="6" y1="12.5" x2="11" y2="12.5" />
    </svg>
  );
}

export function IconAnalytics(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <path d="M3 16.5H17" />
      <path d="M5 13V9.5M9.5 13V5M14 13V7.5" />
    </svg>
  );
}

export function IconGoals(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <circle cx="10" cy="10" r="7" />
      <circle cx="10" cy="10" r="2.5" />
      <path d="M10 3V5.5M17 10H14.5" />
    </svg>
  );
}

export function IconDebts(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <path d="M4 6H16M13 3L16 6L13 9" />
      <path d="M16 14H4M7 11L4 14L7 17" />
    </svg>
  );
}

export function IconNotes(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <path d="M4 3H13.5L16.5 6V17H4V3Z" />
      <path d="M7 9H13M7 12.5H11" />
    </svg>
  );
}

export function IconAdvisor(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <path d="M3 4H17V13.5H8L4 16.5V13.5H3V4Z" />
      <path d="M7 8.5H13" />
    </svg>
  );
}

export function IconSettings(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <path d="M3 6H17M3 14H17" />
      <rect x="6" y="4" width="3" height="4" fill="var(--bg-surface)" />
      <rect x="11" y="12" width="3" height="4" fill="var(--bg-surface)" />
    </svg>
  );
}

export function IconTheme(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <circle cx="10" cy="10" r="6.5" />
      <path d="M10 3.5V16.5" />
      <path d="M10 3.5A6.5 6.5 0 0 1 10 16.5Z" fill="currentColor" />
    </svg>
  );
}

export function IconCollapse(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <rect x="3" y="3.5" width="14" height="13" />
      <line x1="8" y1="3.5" x2="8" y2="16.5" />
    </svg>
  );
}

export function IconMenu(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <line x1="3" y1="5.5" x2="17" y2="5.5" />
      <line x1="3" y1="10" x2="17" y2="10" />
      <line x1="3" y1="14.5" x2="17" y2="14.5" />
    </svg>
  );
}

export function IconClose(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <path d="M4.5 4.5L15.5 15.5M15.5 4.5L4.5 15.5" />
    </svg>
  );
}

export function IconPlus(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true" {...props}>
      <path d="M10 4V16M4 10H16" />
    </svg>
  );
}
