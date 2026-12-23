import type { SVGProps } from 'react'

const I = ({ children, ...p }: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    {children}
  </svg>
)
export const Icon = {
  sound: () => <I><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4Z" /><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" /></I>,
  mute: () => <I><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4Z" /><path d="m16 9.5 5 5m0-5-5 5" /></I>,
  full: () => <I><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></I>,
  restart: () => <I><path d="M4 12a8 8 0 1 0 2.6-5.9" /><path d="M4 4v4.5h4.5" /></I>,
  menu: () => <I><path d="M4 8h16M4 16h16" /></I>,
  close: () => <I><path d="m6 6 12 12M18 6 6 18" /></I>,
  play: () => <I><path d="M8 5.5v13l10.5-6.5L8 5.5Z" fill="currentColor" /></I>,
  pause: () => <I><path d="M8.5 5.5v13M15.5 5.5v13" strokeWidth="2.6" /></I>,
  plus: () => <I><path d="M12 5v14M5 12h14" /></I>,
  minus: () => <I><path d="M5 12h14" /></I>,
  help: () => <I><path d="M8 12.5V6.7a1.4 1.4 0 0 1 2.8 0V11" /><path d="M10.8 10.6a1.4 1.4 0 0 1 2.8 0V12a1.4 1.4 0 0 1 2.7 0v3.6A5.4 5.4 0 0 1 10.9 21c-2.5 0-3.6-1.4-4.6-3.2l-1.6-2.9a1.4 1.4 0 0 1 2.3-1.5L8 14.6" /></I>,
  skip: () => <I><path d="M12 5v13M6.5 12.5 12 18l5.5-5.5" /></I>,
  download: () => <I><path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" /></I>,
  check: () => <I><path d="m5 12.5 4.5 4.5L19 7.5" /></I>,
  gear: () => <I><circle cx="12" cy="12" r="3.2" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M5.6 18.4l2.2-2.2M16.2 7.8l2.2-2.2" /></I>,
  cw: () => <I><path d="M20 12a8 8 0 1 1-2.6-5.9" /><path d="M20 4v4.5h-4.5" /></I>,
  ccw: () => <I><path d="M4 12a8 8 0 1 0 2.6-5.9" /><path d="M4 4v4.5h4.5" /></I>,
}
