import type { ReactNode } from 'react'

const shapes: Record<string, ReactNode> = {
  logo: <><path d="m3 5 9-2 9 2v5c0 5-2.8 8.8-9 11-6.2-2.2-9-6-9-11z"/><path d="m8 9-2 2 2 2m8-4 2 2-2 2m-3-5-2 6"/></>,
  lab: <><rect x="3" y="4" width="18" height="16" rx="2"/><path d="m7 9 3 3-3 3m6 0h4"/></>,
  book: <><path d="M12 7v14M3 4h4a5 5 0 0 1 5 5 5 5 0 0 1 5-5h4v14h-4a5 5 0 0 0-5 3 5 5 0 0 0-5-3H3z"/></>,
  users: <><circle cx="9" cy="8" r="3"/><path d="M3 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2m1-15a3 3 0 0 1 0 6m2 3a4 4 0 0 1 3 4v2"/></>,
  user: <><circle cx="12" cy="8" r="3"/><path d="M5 20v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2"/></>,
  chevron: <path d="m9 6 6 6-6 6"/>,
  arrow: <path d="M4 12h15m-6-6 6 6-6 6"/>,
  down: <path d="m6 9 6 6 6-6"/>,
  file: <><path d="M6 3h8l4 4v14H6zm8 0v5h4M9 12h6m-6 4h6"/></>,
  locate: <><circle cx="12" cy="12" r="5"/><path d="M12 2v5m0 10v5M2 12h5m10 0h5"/></>,
  evidence: <><path d="M5 4h14v16H5zM9 8h6m-6 4h6m-6 4h4"/></>,
  concept: <><path d="m12 3 9 5-9 5-9-5 9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/></>,
  hint: <><path d="M9 18h6m-5 3h4m-6-7a5 5 0 1 1 8 0l-1 2H9z"/></>,
  reset: <><path d="M3 11a9 9 0 1 1 2 7M3 5v6h6"/></>,
  play: <path d="m8 5 12 7-12 7z" fill="currentColor" strokeLinejoin="round"/>,
  lock: <><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></>,
  check: <path d="m5 12 4 4L19 6"/>,
  info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v.1"/></>,
  pencil: <><path d="m5 15 10-10 4 4-10 10-5 1zm8-8 4 4"/></>,
}

export function Icon({ name, size = 18 }: { name: keyof typeof shapes; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{shapes[name]}</svg>
}
