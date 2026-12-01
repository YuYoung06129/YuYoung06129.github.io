/** Browser chrome colors for the fixed ink palette. Keep these in sync with
 *  the `--paper` tokens in `src/assets/styles/tokens.css`. */
export const THEME_COLORS = {
  light: '#faf8f5',
  dark: '#181511'
} as const

/** Browser chrome color (theme-color meta) for the current mode. */
export function themeColorHex(dark: boolean): string {
  return THEME_COLORS[dark ? 'dark' : 'light']
}
