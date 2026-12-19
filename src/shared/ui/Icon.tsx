import type { ReactElement } from "react";

const PATHS = {
  back: <path d="M20 12H5M11 6l-6 6 6 6" />,
  prev: <path d="M15 5l-7 7 7 7" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  plus: <path d="M12 5v14M5 12h14" />,
  check: <path d="M5 12.5l5 4.5 9-9.5" />,
  chevron: <path d="M9 5l7 7-7 7" />,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4 4" /></>,
  locate: <path d="M4 11l16-7-7 16-2-7-7-2z" />,
  recenter: <><circle cx="12" cy="12" r="5.5" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3" /></>,
  copy: <><rect x="8" y="8" width="11" height="11" rx="3" /><path d="M16 5H8a3 3 0 0 0-3 3v8" /></>,
  share: <><path d="M12 4v11M7.5 8.5L12 4l4.5 4.5" /><path d="M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" /></>,
  key: <><circle cx="8" cy="12" r="4" /><path d="M12 12h8M17 12v3M20 12v2" /></>,
  user: <><circle cx="12" cy="8.5" r="3.5" /><path d="M5 19.5c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" /></>,
  image: <><rect x="4" y="5" width="16" height="14" rx="3" /><path d="M5 17l5-4 4 3 2.5-2 3.5 3" /></>,
  shuffle: <path d="M16 4h4v4M4 20L20 4M20 16v4h-4M15 15l5 5M4 4l5 5" />,
  alert: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.8v5M12 16.2v.1" /></>,
  help: <><circle cx="12" cy="12" r="8.5" /><path d="M9.6 9.6a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.4M12 16.6v.1" /></>,
  edit: <path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" />,
  pin: <path fill="currentColor" fillRule="evenodd" stroke="none" d="M12 21.5s-7-6-7-11.5a7 7 0 0 1 14 0c0 5.5-7 11.5-7 11.5zm0-9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" />,
} satisfies Record<string, ReactElement>;

export type IconName = keyof typeof PATHS;

/** 24 그리드 선 아이콘. 색은 currentColor */
export function Icon({ name, size = 24, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}>
      {PATHS[name]}
    </svg>
  );
}
