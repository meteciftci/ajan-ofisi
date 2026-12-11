// Elle çizilmiş satır içi ikonlar: 16'lık ızgara, 1.5 çizgi, currentColor.
import type { ReactNode, SVGProps } from 'react';

const PATHS = {
  office: (
    <>
      <path d="M2.5 13.5h11" />
      <path d="M3.5 13.5V6.2L8 3l4.5 3.2v7.3" />
      <path d="M6.5 13.5v-3h3v3" />
    </>
  ),
  terminal: (
    <>
      <rect x="1.75" y="2.75" width="12.5" height="10.5" rx="2" />
      <path d="m4.5 6.5 2 1.5-2 1.5M8 10h3.5" />
    </>
  ),
  folder: <path d="M1.75 4.25c0-.83.67-1.5 1.5-1.5h3l1.5 1.5h5c.83 0 1.5.67 1.5 1.5v6c0 .83-.67 1.5-1.5 1.5h-9.5c-.83 0-1.5-.67-1.5-1.5z" />,
  plus: <path d="M8 3.25v9.5M3.25 8h9.5" />,
  close: <path d="m4.25 4.25 7.5 7.5m0-7.5-7.5 7.5" />,
  gear: (
    <>
      <circle cx="8" cy="8" r="2" />
      <path d="M8 1.75v1.5m0 9.5v1.5M1.75 8h1.5m9.5 0h1.5M3.6 3.6l1.05 1.05m6.7 6.7 1.05 1.05m0-8.8-1.05 1.05m-6.7 6.7L3.6 12.4" />
      <circle cx="8" cy="8" r="4.25" />
    </>
  ),
  layout1: <rect x="2" y="2.75" width="12" height="10.5" rx="1.75" />,
  layout2: (
    <>
      <rect x="2" y="2.75" width="12" height="10.5" rx="1.75" />
      <path d="M8 2.75v10.5" />
    </>
  ),
  layout4: (
    <>
      <rect x="2" y="2.75" width="12" height="10.5" rx="1.75" />
      <path d="M8 2.75v10.5M2 8h12" />
    </>
  ),
  check: <path d="m3.5 8.5 3 3 6-7" />,
  alert: (
    <>
      <path d="M8 2.25 14.25 13H1.75z" strokeLinejoin="round" />
      <path d="M8 6.5v3M8 11.2v.05" />
    </>
  ),
  shield: (
    <>
      <path d="M8 1.75 13 3.5v4c0 3-2.2 5.2-5 6.75C5.2 12.7 3 10.5 3 7.5v-4z" />
      <path d="M8 5.5v3M8 10.5v.05" />
    </>
  ),
  zoomIn: (
    <>
      <circle cx="7" cy="7" r="4.25" />
      <path d="m10.25 10.25 3.5 3.5M5.25 7h3.5M7 5.25v3.5" />
    </>
  ),
  zoomOut: (
    <>
      <circle cx="7" cy="7" r="4.25" />
      <path d="m10.25 10.25 3.5 3.5M5.25 7h3.5" />
    </>
  ),
  home: (
    <>
      <path d="M2.75 8a5.25 5.25 0 1 0 1.6-3.8" />
      <path d="M2.5 2.5v2.5H5" />
    </>
  ),
  sound: (
    <>
      <path d="M2.5 6v4h2.25L8 12.75V3.25L4.75 6z" />
      <path d="M10.5 5.75a3 3 0 0 1 0 4.5M12.25 4a5.5 5.5 0 0 1 0 8" />
    </>
  ),
  mute: (
    <>
      <path d="M2.5 6v4h2.25L8 12.75V3.25L4.75 6z" />
      <path d="m10.5 6.25 3.5 3.5m0-3.5-3.5 3.5" />
    </>
  ),
  list: <path d="M6 4.25h7.5M6 8h7.5M6 11.75h7.5M2.75 4.25h.5M2.75 8h.5M2.75 11.75h.5" />,
  tasks: (
    <>
      <rect x="2.25" y="2.25" width="11.5" height="11.5" rx="2" />
      <path d="m4.75 6 1.25 1.25L8 5.25M4.75 10.25 6 11.5l2-2M9.75 6.25h1.75M9.75 10.5h1.75" />
    </>
  ),
  branch: (
    <>
      <circle cx="4.5" cy="3.75" r="1.5" />
      <circle cx="4.5" cy="12.25" r="1.5" />
      <circle cx="11.5" cy="5.5" r="1.5" />
      <path d="M4.5 5.25v5.5M11.5 7c0 2.5-2 3-7 3.75" />
    </>
  ),
  refresh: (
    <>
      <path d="M13.25 8A5.25 5.25 0 1 1 11.6 4.2" />
      <path d="M13.5 2.5V5H11" />
    </>
  ),
  bell: (
    <>
      <path d="M4 11.25V7a4 4 0 0 1 8 0v4.25l1.25 1.25H2.75z" />
      <path d="M6.5 14h3" />
    </>
  ),
  palette: (
    <>
      <path d="M8 1.75a6.25 6.25 0 0 0 0 12.5c1 0 1.4-.7 1.1-1.5-.4-1 .2-1.85 1.25-1.85h1.4c1.4 0 2.5-1.1 2.5-2.5C14.25 4.6 11.45 1.75 8 1.75z" />
      <circle cx="5" cy="7.25" r=".6" />
      <circle cx="7.5" cy="4.75" r=".6" />
      <circle cx="10.5" cy="5.5" r=".6" />
    </>
  ),
  bot: (
    <>
      <rect x="2.5" y="5" width="11" height="8.25" rx="2.25" />
      <path d="M8 2.25V5M6 9h.05M10 9h.05M1 8.5v2M15 8.5v2" />
    </>
  ),
  wrench: <path d="M10.4 2a3.6 3.6 0 0 0-3.3 4.9L2.4 11.6a1.3 1.3 0 0 0 1.9 1.9L9 8.8A3.6 3.6 0 0 0 13.9 5.5l-2.1 2.1-2-.5-.5-2 2.1-2.1A3.6 3.6 0 0 0 10.4 2z" strokeLinejoin="round" />,
  arrow: <path d="M3 8h10m-4-4 4 4-4 4" />,
  external: (
    <>
      <path d="M9 2.75h4.25V7M13 3 7.5 8.5" />
      <path d="M11.5 9.5v2.75c0 .55-.45 1-1 1h-6.75c-.55 0-1-.45-1-1V5.5c0-.55.45-1 1-1H6.5" />
    </>
  ),
  globe: (
    <>
      <circle cx="8" cy="8" r="6.25" />
      <path d="M1.75 8h12.5M8 1.75c1.75 1.75 2.5 3.9 2.5 6.25S9.75 12.5 8 14.25C6.25 12.5 5.5 10.35 5.5 8S6.25 3.5 8 1.75z" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 16, ...rest }: { name: IconName; size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {PATHS[name]}
    </svg>
  );
}

// Meowdesk işareti: köşeli kulaklı kedi başı ve içinde komut istemi.
export function Mark({ size = 22 }: { size?: number }) {
  return (
    <svg className="mark" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3.5 4.2 8.6 7.4h6.8l5.1-3.2v11.3a5.5 5.5 0 0 1-5.5 5.5H9a5.5 5.5 0 0 1-5.5-5.5z" fill="var(--accent)" />
      <path d="m8 12.2 2.2 1.6L8 15.4M12.4 15.6h3.4" fill="none" stroke="var(--accent-ink)" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// Boş durumlar için daha büyük, çizgisel kedi.
export function SleepyCat({ size = 72 }: { size?: number }) {
  return (
    <svg className="sleepy" width={size} height={size * 0.75} viewBox="0 0 96 72" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 58c0-14 10-24 26-24h14c14 0 24 9 24 20 0 3-2 4-5 4z" />
      <path d="M22 40 20 26l10 8M44 34l8-8 1 12" />
      <path d="M27 46c2 1.5 4 1.5 6 0M39 46c2 1.5 4 1.5 6 0" />
      <path d="M78 54c6 0 10-3 10-8s-4-7-8-5" />
      <path d="M60 18h7l-7 7h7M72 8h5l-5 5h5" strokeWidth="1.6" opacity=".6" />
    </svg>
  );
}
