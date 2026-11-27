/**
 * Design tokens for the app (light + dark), the same values as the Figma file's variables and the
 * website's tokens. Colours are roles, not hues: change a client's brand by changing the primary family.
 * Contrast of the pairs the design uses is checked in tokens.test.ts.
 */

const light = {
  bg: '#ffffff',
  paper: '#fbfaf7',
  surface: '#f6f7f9',
  text: '#16181d',
  muted: '#596070',
  primary: '#1f3a5f', // brandable
  primaryPressed: '#172c49', // brandable
  onPrimary: '#ffffff', // brandable
  primaryTint: '#eef2f7', // brandable
  accent: '#b7791f', // graphics only (stars, highlights)
  accentText: '#8a5a12',
  accentTint: '#fbf3e4',
  border: '#e3e6ea', // decorative lines
  borderStrong: '#80868f', // field edges (3:1)
  success: '#136f36',
  successTint: '#e9f5ee',
  warning: '#8a5a12',
  warningTint: '#fbf3e4',
  danger: '#b42318',
  dangerTint: '#fdecea',
  inverseBg: '#16181d', // toast, offline banner
  inverseText: '#ffffff',
  mediaBg: '#000000', // video area, same in both modes
  mediaOn: '#ffffff', // controls on top of video
  scrim: 'rgba(22, 24, 29, 0.4)', // behind sheets and dialogs
};

export type ColorRole = keyof typeof light;

const dark: Record<ColorRole, string> = {
  bg: '#16191e',
  paper: '#111317',
  surface: '#1d2128',
  text: '#eceef2',
  muted: '#a4abb8',
  primary: '#9db8e0',
  primaryPressed: '#b7cbe9',
  onPrimary: '#0f1a2b',
  primaryTint: '#1e2a3d',
  accent: '#d9a24a',
  accentText: '#e3b46a',
  accentTint: '#2e2416',
  border: '#2b3038',
  borderStrong: '#757d8a',
  success: '#5cc58a',
  successTint: '#15291e',
  warning: '#e3b46a',
  warningTint: '#2e2416',
  danger: '#f28b80',
  dangerTint: '#3a1b18',
  inverseBg: '#eceef2',
  inverseText: '#16181d',
  mediaBg: '#000000',
  mediaOn: '#ffffff',
  scrim: 'rgba(0, 0, 0, 0.6)',
};

export const colors = { light, dark } as const;

/** Font family names as loaded by @expo-google-fonts (see useAppFonts). Noto, SIL Open Font License 1.1. */
export const fonts = {
  sans: 'NotoSans_400Regular',
  sansSemiBold: 'NotoSans_600SemiBold',
  sansBold: 'NotoSans_700Bold',
  serifSemiBold: 'NotoSerif_600SemiBold',
  serifBold: 'NotoSerif_700Bold',
} as const;

/** Text styles, the same names and sizes as the Figma text styles (App/…). */
export const type = {
  display: { fontFamily: fonts.serifBold, fontSize: 28, lineHeight: 34 },
  title: { fontFamily: fonts.serifSemiBold, fontSize: 22, lineHeight: 28 },
  heading: { fontFamily: fonts.sansBold, fontSize: 18, lineHeight: 24 },
  body: { fontFamily: fonts.sans, fontSize: 16, lineHeight: 24 },
  bodyStrong: { fontFamily: fonts.sansSemiBold, fontSize: 16, lineHeight: 24 },
  label: { fontFamily: fonts.sansSemiBold, fontSize: 15, lineHeight: 20 },
  meta: { fontFamily: fonts.sans, fontSize: 13, lineHeight: 18 },
  metaStrong: { fontFamily: fonts.sansSemiBold, fontSize: 13, lineHeight: 18 },
} as const;

export type TypeStyle = keyof typeof type;

export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 24, 6: 32, 7: 48, 8: 64 } as const;

export const radius = { sm: 4, md: 8, lg: 12, xl: 20, full: 999 } as const;

/** Minimum touch target (iOS 44 pt; Android asks 48 dp, so buttons and rows use 48). */
export const touch = { min: 44, comfortable: 48 } as const;

/** Fixed heights from the design: top bar, settings/list row, profile avatar. */
export const size = { bar: 56, row: 56, avatar: 56 } as const;
