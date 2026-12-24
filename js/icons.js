const svg = body => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`
export const ICONS = {
  gold: svg('<path d="M12 3l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 16.9l-5.4 2.9 1.1-6.1L3.200 9.400l6.100-.8z" fill="currentColor"/>'),
  crumble: svg('<rect x="3" y="3" width="8" height="8" rx="2" fill="currentColor"/><path d="M17 3v8m-3.500-3.500L17 11l3.500-3.500"/><rect x="3" y="14" width="8" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2" fill="currentColor"/>'),
  power: svg('<path d="M13.500 2L4 14h7l-1 8 10-13h-7.500z" fill="currentColor"/>'),
  finale: svg('<path d="M6 3v18M6 4h13l-3 4.500 3 4.500H6" fill="currentColor"/>'),
  zip: svg('<path d="M5 5h14v7H5v7h14"/><circle cx="5" cy="5" r="2.200" fill="currentColor"/><circle cx="19" cy="19" r="2.200" fill="currentColor"/>'),
  patches: svg('<rect x="3" y="3" width="11" height="8" rx="2" fill="currentColor"/><rect x="17" y="3" width="4" height="18" rx="2"/><rect x="3" y="14" width="11" height="7" rx="2"/>'),
  tango: svg('<circle cx="7.500" cy="7.500" r="4.500" fill="currentColor"/><path d="M16 12a5 5 0 105 6.500A4.500 4.500 0 0116 12z" fill="currentColor"/><path d="M4 20L20 4" stroke-width="1.600"/>'),
  unzip: svg('<path d="M3 10L6.500 2.500h1L11 10M4.300 7.500h5.400"/><path d="M15 6h5v7H5v7h11"/><circle cx="18.500" cy="20" r="2.200" fill="currentColor"/>'),
  sumbreak: svg('<circle cx="6.500" cy="6.500" r="3.500" fill="currentColor"/><circle cx="17.500" cy="6.500" r="3.500" fill="currentColor"/><path d="M10 6.500h4M7.500 11l2 2.500M16.500 11l-2 2.500"/><circle cx="12" cy="17.500" r="4" fill="currentColor"/>'),
  double: '<svg viewBox="0 0 24 24" aria-hidden="true"><text x="12" y="17.500" text-anchor="middle" font-size="16" font-weight="800" fill="currentColor">×2</text></svg>',
  reveal: svg('<path d="M2 12s3.600-7 10-7 10 7 10 7-3.600 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3" fill="currentColor"/>'),
  freeze: svg('<path d="M12 2v20M3.300 7l17.400 10M20.700 7L3.300 17M9 3.500l3 3 3-3M9 20.500l3-3 3 3"/>'),
  ink: svg('<path d="M12 2.500s7 7.500 7 12a7 7 0 01-14 0c0-4.500 7-12 7-12z" fill="currentColor"/>'),
  flip: svg('<path d="M7 20V4M3 8l4-4 4 4M17 4v16M13 16l4 4 4-4"/>')
}
