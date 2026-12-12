/** One icon set for the whole app: 24 px grid, 1.5 px stroke, drawn to match the wordmark's weight. */
const P: Record<string, React.ReactNode> = {
  create: <><path d="M12 3.5v4M12 16.5v4M3.5 12h4M16.5 12h4" /><path d="M12 8.2 15.8 12 12 15.8 8.2 12Z" /></>,
  game: <><path d="M7.5 8h9a4.5 4.5 0 0 1 4.4 5.4l-.5 2.4a2.6 2.6 0 0 1-4.6 1L14.5 15h-5l-1.3 1.8a2.6 2.6 0 0 1-4.6-1l-.5-2.4A4.5 4.5 0 0 1 7.5 8Z" /><path d="M8 10.6v2.8M6.6 12h2.8M15.6 11.2h.01M17.4 13h.01" /></>,
  grid: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.6" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.6" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.6" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.6" /></>,
  folder: <path d="M3.5 7.2A1.7 1.7 0 0 1 5.2 5.5h4l2 2.3h7.6a1.7 1.7 0 0 1 1.7 1.7v7.3a1.7 1.7 0 0 1-1.7 1.7H5.2a1.7 1.7 0 0 1-1.7-1.7Z" />,
  user: <><circle cx="12" cy="8.5" r="3.6" /><path d="M4.8 20a7.2 7.2 0 0 1 14.4 0" /></>,
  chat: <path d="M4 6.2A2.2 2.2 0 0 1 6.2 4h11.6A2.2 2.2 0 0 1 20 6.2v8.1a2.2 2.2 0 0 1-2.2 2.2H10l-4.3 3.4v-3.4A2.2 2.2 0 0 1 4 14.3Z" />,
  preview: <><rect x="3.5" y="4.5" width="17" height="12.5" rx="2" /><path d="M9 20.5h6M10.4 9.2v3.6l3.4-1.8Z" /></>,
  tools: <><circle cx="6" cy="6" r="2" /><circle cx="18" cy="6" r="2" /><circle cx="6" cy="18" r="2" /><circle cx="18" cy="18" r="2" /><circle cx="12" cy="12" r="2" /></>,
  activity: <path d="M3 12.5h3.6l2.2-6 3.6 12 2.6-8 1.4 2H21" />,
  genesis: <><circle cx="12" cy="12" r="3" /><path d="M12 3.5a8.5 8.5 0 1 0 8.5 8.5" /><path d="M20.5 5.5v.01" /></>,
  code: <path d="m8.5 7.5-5 4.5 5 4.5M15.5 7.5l5 4.5-5 4.5M13.3 5l-2.6 14" />,
  assets: <><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><circle cx="9" cy="9.7" r="1.6" /><path d="m4.5 17 4.7-4.3 3.3 2.9 2.7-2.3 4.3 3.7" /></>,
  dna: <><path d="M7.5 3.5c0 5 9 6.5 9 12 0 2-.6 3.7-1.6 5M16.5 3.5c0 5-9 6.5-9 12 0 2 .6 3.7 1.6 5" /><path d="M8.6 7h6.8M8.6 17h6.8" /></>,
  versions: <><path d="M4 12a8 8 0 1 0 2.6-5.9" /><path d="M4 4.5v3.8h3.8M12 8v4.3l2.8 1.7" /></>,
  token: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5 15.5 12 12 16.5 8.5 12Z" /></>,
  contracts: <><path d="M6.5 3.5h8l3.5 3.6v11.7a1.7 1.7 0 0 1-1.7 1.7H6.5a1.7 1.7 0 0 1-1.7-1.7V5.2a1.7 1.7 0 0 1 1.7-1.7Z" /><path d="M14 3.8v3.7h3.7M8.3 12h7M8.3 15.5h4.5" /></>,
  cloud: <path d="M7.2 18.5a4.2 4.2 0 0 1-.7-8.3 5.6 5.6 0 0 1 10.8-1.3 4.8 4.8 0 0 1-.6 9.6Z" />,
  hype: <><path d="M4 10v4l2.8.3 6.2 3.9V5.8L6.8 9.7Z" /><path d="M16.2 9.2a4 4 0 0 1 0 5.6M18.6 6.8a7.4 7.4 0 0 1 0 10.4" /></>,
  publish: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.6 2.4 3.9 5.2 3.9 8.5s-1.3 6.1-3.9 8.5c-2.6-2.4-3.9-5.2-3.9-8.5s1.3-6.1 3.9-8.500Z" /></>,
  more: <><circle cx="5.5" cy="12" r="1.2" /><circle cx="12" cy="12" r="1.2" /><circle cx="18.5" cy="12" r="1.2" /></>,
  back: <path d="M14.5 5.5 8 12l6.5 6.5" />,
  download: <path d="M12 4v11M7.5 11 12 15.5 16.5 11M5 19.500h14" />,
  shuffle: <path d="M3.5 7h3.200c4.3 0 6.3 10 10.6 10h3.200M17.8 14.300l2.7 2.7-2.7 2.700M3.5 17h3.200c1.3 0 2.4-.900 3.3-2.200M20.5 7h-3.200c-1.3 0-2.4.900-3.3 2.200M17.8 4.3 20.5 7l-2.7 2.7" />,
  expand: <path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  plus: <path d="M12 5v14M5 12h14" />,
  credits: <><circle cx="12" cy="12" r="8.5" /><path d="M14.8 9.300a3.2 3.2 0 1 0 0 5.4" /></>,
  island: <><path d="M12 3.8 19.6 8 12 12.2 4.4 8Z" /><path d="M4.4 8v4.4L12 16.6l7.6-4.2V8M12 12.2v4.4" /><path d="M7.5 20h9" /></>,
  home: <path d="M4 10.8 12 4l8 6.8V19a1.5 1.5 0 0 1-1.5 1.5H14.5v-5.5h-5V20.5H5.5A1.5 1.5 0 0 1 4 19Z" />,
  play: <path d="M7.5 5.2v13.6a.6.6 0 0 0 .9.5l11-6.8a.6.6 0 0 0 0-1L8.400 4.7a.6.6 0 0 0-.9.5Z" />,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></>,
  share: <><circle cx="6.5" cy="12" r="2.3" /><circle cx="17" cy="6" r="2.3" /><circle cx="17" cy="18" r="2.3" /><path d="m8.6 10.9 6.3-3.7M8.6 13.100l6.3 3.7" /></>,
  side: <><rect x="3.5" y="4.5" width="17" height="15" rx="2.5" /><path d="M9.5 4.5v15" /></>,
  wand: <><path d="m5 19 9.5-9.5M13 8l3 3" /><path d="M17.5 3.5v3M16 5h3M19.5 11.5v2M18.5 12.5h2M9.5 3.5v2M8.5 4.5h2" /></>,
  dice: <><rect x="4" y="4" width="16" height="16" rx="3.5" /><path d="M8.7 8.7h.01M15.3 8.7h.01M12 12h.01M8.7 15.3h.01M15.3 15.3h.01" strokeWidth="2.2" /></>,
  arrow: <path d="M4.5 12h15M13.5 6l6 6-6 6" />,
  up: <path d="M12 19V5M6 11l6-6 6 6" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  chevl: <path d="M14.5 5.5 8 12l6.5 6.5" />,
  chevr: <path d="M9.5 5.5 16 12l-6.5 6.5" />,
  refresh: <><path d="M19.5 12a7.5 7.5 0 1 1-2.400-5.5" /><path d="M19.5 4v4h-4" /></>,
  link: <><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></>,
  remix: <><path d="M7 4v9a4 4 0 0 0 4 4h6" /><path d="m14 14 3 3-3 3" /><circle cx="7" cy="4.5" r="1.5" /></>,
  bolt: <path d="M13 3 5.5 13.5H11L10 21l8-11h-5.5Z" />,
  pencil: <path d="M4.5 19.5 5.5 15 15.8 4.7a1.8 1.8 0 0 1 2.5 0l1 1a1.8 1.8 0 0 1 0 2.5L9 18.5ZM14 6.5l3.5 3.5" />,
  open: <path d="M9 5H6.5A1.5 1.5 0 0 0 5 6.5v11A1.5 1.5 0 0 0 6.5 19h11a1.5 1.5 0 0 0 1.5-1.5V15M13 5h6v6M19 5l-8 8" />,
  mail: <><rect x="3.5" y="5.5" width="17" height="13" rx="2.2" /><path d="m4 7 8 6 8-6" /></>,
  shield: <path d="M12 3.5 19 6v5.5c0 4.3-2.8 7.6-7 9-4.2-1.400-7-4.7-7-9V6Z" />,
  out: <path d="M10 4.500H6.200a1.7 1.7 0 0 0-1.7 1.700v11.600a1.7 1.7 0 0 0 1.7 1.700H10M14.5 8l4 4-4 4M18.5 12H9.5" />,
};
export type IconName = keyof typeof P;
export function Icon({ name, size = 22, className }: { name: string; size?: number; className?: string }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>{P[name] ?? null}</svg>;
}

/** Provider marks for the sign in buttons, in their own colours. */
export function GoogleMark({ size = 18 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23 12.27c0-.82-.07-1.6-.2-2.36H12v4.47h6.17a5.28 5.28 0 0 1-2.29 3.46v2.88h3.7C21.75 18.72 23 15.75 23 12.27Z" /><path fill="#34A853" d="M12 23.5c3.1 0 5.7-1.03 7.59-2.78l-3.7-2.88c-1.03.69-2.34 1.1-3.89 1.1-2.99 0-5.52-2.02-6.43-4.74H1.75v2.97A11.5 11.5 0 0 0 12 23.5Z" /><path fill="#FBBC05" d="M5.570 14.200a6.900 6.900 0 0 1 0-4.400V6.830H1.750a11.500 11.500 0 0 0 0 10.340l3.820-2.970Z" /><path fill="#EA4335" d="M12 5.060c1.690 0 3.200.580 4.390 1.720l3.280-3.280C17.690 1.650 15.100.5 12 .5A11.500 11.500 0 0 0 1.750 6.830l3.820 2.970C6.480 7.080 9.010 5.060 12 5.060Z" /></svg>;
}
export function DiscordMark({ size = 18 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path fill="#5865F2" d="M19.600 5.300A17.300 17.300 0 0 0 15.300 4l-.200.400a16 16 0 0 0-6.200 0L8.700 4a17.300 17.300 0 0 0-4.300 1.300C1.700 9.400.900 13.300 1.300 17.200a17.400 17.400 0 0 0 5.300 2.700l1.100-1.800c-.600-.200-1.200-.500-1.700-.800l.400-.300a12.400 12.400 0 0 0 11.200 0l.400.300c-.500.300-1.100.600-1.700.800l1.100 1.800a17.400 17.400 0 0 0 5.300-2.700c.500-4.500-.800-8.400-3.100-11.900ZM8.700 14.800c-1 0-1.900-1-1.900-2.100s.800-2.100 1.900-2.100 1.900 1 1.900 2.100-.800 2.100-1.900 2.100Zm6.600 0c-1 0-1.900-1-1.900-2.100s.800-2.100 1.900-2.100 1.900 1 1.900 2.100-.800 2.100-1.900 2.100Z" /></svg>;
}
