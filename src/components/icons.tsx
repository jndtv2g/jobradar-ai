const PATHS = {
  radar: 'M12 12 18 6M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5M12 12h.01',
  jobs: 'M4 8h16v11H4zM9 8V5h6v3M4 13h16',
  sources: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  scans: 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM16 16l4 4',
  open: 'M7 17 17 7M8 7h9v9',
  back: 'M15 5l-7 7 7 7'
};
export type IconName = keyof typeof PATHS;
export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>;
}
