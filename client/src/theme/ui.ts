export const PANEL =
  'rounded-lg border border-crt-line/70 bg-neutral-950/85 shadow-[0_0_24px_rgba(255,77,61,0.18)] backdrop-blur-sm'

export const PANEL_TITLE =
  'font-display text-lg font-black uppercase italic tracking-wide text-crt-accent'

const BUTTON_BASE =
  'rounded-md px-4 py-2 font-sans text-sm font-bold uppercase tracking-wide transition-colors disabled:cursor-not-allowed disabled:opacity-40'

export const PRIMARY_BUTTON = `${BUTTON_BASE} bg-crt-accent text-black shadow-[0_0_14px_rgba(255,77,61,0.6)] hover:bg-crt-text disabled:shadow-none disabled:hover:bg-crt-accent`

export const SECONDARY_BUTTON = `${BUTTON_BASE} border border-crt-accent bg-crt-accent/10 text-crt-accent shadow-[0_0_12px_rgba(255,77,61,0.35)] hover:bg-crt-accent/20 disabled:border-neutral-700 disabled:bg-transparent disabled:text-neutral-400 disabled:shadow-none disabled:hover:bg-transparent`

export const TEXT_INPUT =
  'w-full rounded-md border border-neutral-700 bg-black/70 px-3 py-2 font-sans text-neutral-100 placeholder:text-neutral-600 focus:border-crt-accent focus:outline-none aria-invalid:border-crt-accent'

export const SMALL_HEADER_BUTTON =
  'flex h-9 items-center justify-center rounded-lg border border-neutral-800 bg-black/60 px-3 font-sans text-sm text-neutral-300 hover:border-crt-accent hover:text-crt-accent'

export const NAV_BUTTON =
  'flex h-11 items-center justify-center gap-2 rounded-lg px-3 font-sans text-sm whitespace-nowrap text-neutral-300 transition-colors hover:bg-crt-accent/10 hover:text-crt-accent focus-visible:outline-2 focus-visible:outline-crt-accent aria-expanded:text-crt-accent md:h-9'
