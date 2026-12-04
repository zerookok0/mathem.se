import React from 'react';

const S = ({ children, size = 24, ...rest }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...rest}>{children}</svg>
);

export const IconSearch = (p) => <S {...p}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></S>;
export const IconCart = (p) => <S {...p}><path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.8h7.7a2 2 0 0 0 2-1.6L21 8H6" /><circle cx="9.5" cy="20" r="1.4" /><circle cx="17.5" cy="20" r="1.4" /></S>;
export const IconUser = (p) => <S {...p}><circle cx="12" cy="8" r="3.6" /><path d="M4.5 20c1.2-3.6 4-5.4 7.5-5.4s6.3 1.8 7.5 5.4" /></S>;
export const IconHeart = ({ filled, ...p }) => <S {...p} fill={filled ? 'currentColor' : 'none'}><path d="M12 20s-7.5-4.4-7.5-9.2A4 4 0 0 1 12 7.4a4 4 0 0 1 7.5 3.4C19.5 15.6 12 20 12 20z" /></S>;
export const IconMenu = (p) => <S {...p}><path d="M4 7h16M4 12h16M4 17h16" /></S>;
export const IconClose = (p) => <S {...p}><path d="M6 6l12 12M18 6L6 18" /></S>;
export const IconChevronLeft = (p) => <S {...p}><path d="M15 5l-7 7 7 7" /></S>;
export const IconChevronRight = (p) => <S {...p}><path d="M9 5l7 7-7 7" /></S>;
export const IconChevronDown = (p) => <S {...p}><path d="M5 9l7 7 7-7" /></S>;
export const IconPlus = (p) => <S {...p}><path d="M12 5v14M5 12h14" /></S>;
export const IconMinus = (p) => <S {...p}><path d="M5 12h14" /></S>;
export const IconTrash = (p) => <S {...p}><path d="M4 7h16M9 7V5h6v2M7 7l1 13h8l1-13" /></S>;
export const IconCheck = (p) => <S {...p}><path d="M4 12.5l5 5L20 6.5" /></S>;
export const IconTruck = (p) => <S {...p}><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7" /><circle cx="7" cy="18" r="1.5" /><circle cx="17.5" cy="18" r="1.5" /></S>;
export const IconClock = (p) => <S {...p}><circle cx="12" cy="12" r="8" /><path d="M12 8v4.5l3 2" /></S>;
export const IconStar = ({ filled = true, size = 16, half = false }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ display: 'inline-block' }}>
    <defs>
      <linearGradient id="halfstar"><stop offset="50%" stopColor="#ffa424" /><stop offset="50%" stopColor="transparent" /></linearGradient>
    </defs>
    <path d="M12 3.5l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17.6 7.6 20.4l1-6.1-4.4-4.3 6.1-.9z"
      fill={half ? 'url(#halfstar)' : (filled ? '#ffa424' : 'transparent')} stroke="#ffa424" strokeWidth="1.6" />
  </svg>
);
export const IconInfo = (p) => <S {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 8h.01M12 11v5" /></S>;
export const IconShield = (p) => <S {...p}><path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-7-1.5-7-4.5-7-3V6z" /><path d="M9 12.5l2 2 4-4.5" /></S>;
export const IconLeaf = (p) => <S {...p}><path d="M20 4c-6 0-11 1-14 4S3 16 3 20" /><path d="M3 20c0-4 1-9 4-12s8-4 13-4" /><path d="M8 16c2.5-3.5 6-5.5 9-6.5" /></S>;
export const IconBox = (p) => <S {...p}><path d="M3.5 8L12 4l8.5 4v9L12 21l-8.5-4z" /><path d="M3.5 8L12 12l8.5-4" /><path d="M12 12v9" /></S>;
export const IconGift = (p) => <S {...p}><path d="M4 10.5h16v9.5H4z" /><path d="M3 7h18v3.5H3z" /><path d="M12 7v13" /><path d="M12 7c-1-2.5-3-4-4.2-3.2C6.8 4.6 7.6 6 9 7h3z" /><path d="M12 7c1-2.5 3-4 4.2-3.2 1 .8.2 2.2-1.2 3.2h-3z" /></S>;
export const IconMapPin = (p) => <S {...p}><path d="M12 21s6.5-6.2 6.5-11A6.5 6.5 0 0 0 5.5 10C5.5 14.8 12 21 12 21z" /><circle cx="12" cy="10" r="2.4" /></S>;
export const IconTag = (p) => <S {...p}><path d="M20 12.5l-7.5 7.5L4 11.5V4h7.5z" /><circle cx="8.5" cy="8.5" r="1.3" /></S>;
export const IconLock = (p) => <S {...p}><rect x="4.5" y="10.5" width="15" height="9.5" rx="2" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /><path d="M12 14v2.5" /></S>;
