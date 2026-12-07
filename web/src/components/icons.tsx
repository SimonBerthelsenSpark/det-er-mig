import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number };
const base = (size = 24, p: P) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  ...p,
});

export const IconSend = ({ size, ...p }: P) => (
  <svg {...base(size, p)}><path d="M4 12l16-8-6 16-3-7-7-1z" /></svg>
);
export const IconInbox = ({ size, ...p }: P) => (
  <svg {...base(size, p)}><path d="M4 13l2.5-7h11L20 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" /><path d="M4 13h4l1.5 2.5h5L16 13h4" /></svg>
);
export const IconList = ({ size, ...p }: P) => (
  <svg {...base(size, p)}><path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r="1" /><circle cx="4.5" cy="12" r="1" /><circle cx="4.5" cy="18" r="1" /></svg>
);
export const IconHome = ({ size, ...p }: P) => (
  <svg {...base(size, p)}><path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z" /></svg>
);
export const IconClock = ({ size, ...p }: P) => (
  <svg {...base(size, p)}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>
);
export const IconUser = ({ size, ...p }: P) => (
  <svg {...base(size, p)}><circle cx="12" cy="8" r="4" /><path d="M4.5 20c1.2-4 4.2-6 7.5-6s6.3 2 7.5 6" /></svg>
);
export const IconShield = ({ size, ...p }: P) => (
  <svg {...base(size, p)}><path d="M12 3l7.5 3v5.5c0 4.6-3.2 8.3-7.5 9.5-4.3-1.2-7.5-4.9-7.5-9.5V6z" /><path d="M8.5 12.2l2.4 2.4 4.6-4.8" /></svg>
);
export const IconLock = ({ size, ...p }: P) => (
  <svg {...base(size, p)}><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></svg>
);
export const IconEye = ({ size, ...p }: P) => (
  <svg {...base(size, p)}><path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.8" /></svg>
);
export const IconHand = ({ size, ...p }: P) => (
  <svg {...base(size, p)}><path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11m0-5.5V4a1.5 1.5 0 0 1 3 0v7m0-5a1.5 1.5 0 0 1 3 0v8.5c0 3.6-2.6 6.5-6 6.5-2.3 0-3.6-.9-5-2.6L3.6 14.6a1.6 1.6 0 0 1 2.4-2l2 2" /></svg>
);
export const IconAlert = ({ size, ...p }: P) => (
  <svg {...base(size, p)}><path d="M12 4l9 16H3z" /><path d="M12 10v4M12 17.2v.1" /></svg>
);
export const IconInfo = ({ size, ...p }: P) => (
  <svg {...base(size, p)}><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 7.8v.1" /></svg>
);
export const IconCheck = ({ size, ...p }: P) => (
  <svg {...base(size, p)}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
);
export const IconX = ({ size, ...p }: P) => (
  <svg {...base(size, p)}><path d="M6 6l12 12M18 6L6 18" /></svg>
);
export const IconFlag = ({ size, ...p }: P) => (
  <svg {...base(size, p)}><path d="M5 21V4m0 0h11l-2 4 2 4H5" /></svg>
);
export const IconBack = ({ size, ...p }: P) => (
  <svg {...base(size, p)}><path d="M15 5l-7 7 7 7" /></svg>
);
export const IconChevron = ({ size, ...p }: P) => (
  <svg {...base(size, p)}><path d="M9 5l7 7-7 7" /></svg>
);
export const IconPhone = ({ size, ...p }: P) => (
  <svg {...base(size, p)}><rect x="6.5" y="2.5" width="11" height="19" rx="2.5" /><path d="M11 18.5h2" /></svg>
);
export const IconHeartChat = ({ size, ...p }: P) => (
  <svg {...base(size, p)}><path d="M4 5h16v11H9l-5 4z" /><path d="M12 13.3s-3-1.8-3-3.6a1.6 1.6 0 0 1 3-.8 1.6 1.6 0 0 1 3 .8c0 1.8-3 3.6-3 3.6z" /></svg>
);
export const IconSofa = ({ size, ...p }: P) => (
  <svg {...base(size, p)}><path d="M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3" /><path d="M3 13a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v4H3z" /><path d="M5 17v2M19 17v2" /></svg>
);
export const IconFamily = ({ size, ...p }: P) => (
  <svg {...base(size, p)}><circle cx="8" cy="7" r="2.5" /><circle cx="16" cy="7" r="2.5" /><circle cx="12" cy="13" r="2" /><path d="M3.5 19c.5-3 2.3-5 4.5-5M20.5 19c-.5-3-2.3-5-4.5-5M8.5 21c.4-2 1.8-3.5 3.5-3.5s3.1 1.5 3.5 3.5" /></svg>
);
export const IconMessage = ({ size, ...p }: P) => (
  <svg {...base(size, p)}><path d="M4 5h16v11H9l-5 4z" /><path d="M12 8.5v3M12 13.6v.1" /></svg>
);
export const IconPlus = ({ size, ...p }: P) => (
  <svg {...base(size, p)}><path d="M12 5v14M5 12h14" /></svg>
);
