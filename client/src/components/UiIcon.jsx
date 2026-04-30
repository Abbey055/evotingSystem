import React from 'react';

const iconProps = {
  fill: 'none',
  stroke: 'currentColor',
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  strokeWidth: '1.8',
  viewBox: '0 0 24 24',
};

const pathsByName = {
  email: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="3" />
      <path d="M4.5 7.5 12 13l7.5-5.5" />
    </>
  ),
  reg: (
    <>
      <path d="M8 4h8" />
      <path d="M6 8h12" />
      <rect x="5" y="3" width="14" height="18" rx="2.5" />
      <path d="M9 12h6" />
      <path d="M9 16h4" />
    </>
  ),
  send: (
    <>
      <path d="M21 3 10 14" />
      <path d="m21 3-7 18-4-7-7-4 18-7Z" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10" width="14" height="10" rx="2.5" />
      <path d="M8 10V7.8a4 4 0 0 1 8 0V10" />
      <path d="M12 14.5v1.8" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3 5 6v5c0 4.3 2.8 8.3 7 10 4.2-1.7 7-5.7 7-10V6l-7-3Z" />
      <path d="m9.5 12 1.8 1.8L15 10.1" />
    </>
  ),
  ballot: (
    <>
      <rect x="4" y="3.5" width="16" height="18" rx="2.5" />
      <path d="M8.5 8h7" />
      <path d="M8.5 12h7" />
      <path d="M8.5 16h4.5" />
      <path d="m6.8 11.6 1 1 1.8-2" />
    </>
  ),
  office: (
    <>
      <path d="M4 20h16" />
      <path d="M6.5 20V9.5h11V20" />
      <path d="M9 9.5V6h6v3.5" />
      <path d="M10 13h4" />
    </>
  ),
  step: (
    <>
      <circle cx="7" cy="12" r="2.2" />
      <circle cx="12" cy="12" r="2.2" />
      <circle cx="17" cy="12" r="2.2" />
      <path d="M9.2 12h.6" />
      <path d="M14.2 12h.6" />
    </>
  ),
  summary: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="M8 9h8" />
      <path d="M8 13h8" />
      <path d="M8 17h5" />
    </>
  ),
  photo: (
    <>
      <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
      <circle cx="9" cy="10" r="1.8" />
      <path d="m6 17 4.2-4.2L13 15.6l2.2-2.2L18 17" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="3" />
      <path d="M5.5 19a6.5 6.5 0 0 1 13 0" />
    </>
  ),
  bio: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="M8 8h8" />
      <path d="M8 12h8" />
      <path d="M8 16h5" />
    </>
  ),
  select: (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  prev: (
    <>
      <path d="m14.5 6.5-5.5 5.5 5.5 5.5" />
      <path d="M9 12h10" />
    </>
  ),
  next: (
    <>
      <path d="m9.5 6.5 5.5 5.5-5.5 5.5" />
      <path d="M5 12h10" />
    </>
  ),
  check: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="m8.8 12.1 2.2 2.2 4.2-4.5" />
    </>
  ),
  copy: (
    <>
      <rect x="9" y="9" width="10" height="10" rx="2.2" />
      <path d="M7 15H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v1" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 11a8 8 0 1 0 1.2 4.3" />
      <path d="M20 4v7h-7" />
    </>
  ),
  view: (
    <>
      <path d="M2.5 12s3.3-5.5 9.5-5.5S21.5 12 21.5 12 18.2 17.5 12 17.5 2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="2.8" />
    </>
  ),
  viewOff: (
    <>
      <path d="M4 4 20 20" />
      <path d="M10.6 6.7A11.4 11.4 0 0 1 12 6.5C18.2 6.5 21.5 12 21.5 12a18 18 0 0 1-4 4.3" />
      <path d="M14.1 14.2A2.9 2.9 0 0 1 9.8 9.9" />
      <path d="M6.9 17A18 18 0 0 1 2.5 12S4.1 9.4 7 7.7" />
    </>
  ),
};

const UiIcon = ({ name, className = '' }) => (
  <svg
    aria-hidden="true"
    className={`ui-icon ${className}`.trim()}
    {...iconProps}
  >
    {pathsByName[name] || pathsByName.ballot}
  </svg>
);

export default UiIcon;
