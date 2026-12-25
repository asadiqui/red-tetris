export const MUTE_KEY = 'm'

export const CONTROLS = [
  { key: 'ArrowLeft', label: '\u2190', action: 'Move left' },
  { key: 'ArrowRight', label: '\u2192', action: 'Move right' },
  { key: 'ArrowUp', label: '\u2191', action: 'Rotate' },
  { key: 'ArrowDown', label: '\u2193', action: 'Soft drop' },
  { key: ' ', label: 'Space', action: 'Hard drop' },
  { key: 'p', label: 'P', action: 'Pause (solo only)' },
  { key: MUTE_KEY, label: 'M', action: 'Sound on or off' },
] as const
