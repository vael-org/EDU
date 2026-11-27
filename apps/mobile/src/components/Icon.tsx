import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useTheme } from '../theme';
import type { ColorRole } from '../theme';

/** The app's line icons (24 px grid, stroke 2), drawn for this design (Figma "EDU-APP" → Design system → Icons). */
const shapes = {
  book: <><Path d="M3 5h6a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H3z" /><Path d="M21 5h-6a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h7z" /></>,
  compass: <><Circle cx="12" cy="12" r="9" /><Path d="M15.5 8.5l-2 5-5 2 2-5z" /></>,
  message: <Path d="M4 5h16v11H9l-5 4z" />,
  user: <><Circle cx="12" cy="8" r="4" /><Path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" /></>,
  bell: <><Path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z" /><Path d="M10 21h4" /></>,
  cart: <><Path d="M3 4h2l2.4 11h11l2-8H6.2" /><Circle cx="9" cy="20" r="1.5" /><Circle cx="17" cy="20" r="1.5" /></>,
  search: <><Circle cx="11" cy="11" r="7" /><Path d="M20 20l-4-4" /></>,
  'chevron-left': <Path d="M15 5l-7 7 7 7" />,
  'chevron-right': <Path d="M9 5l7 7-7 7" />,
  'chevron-down': <Path d="M5 9l7 7 7-7" />,
  share: <><Path d="M12 3v12" /><Path d="M7 8l5-5 5 5" /><Path d="M5 13v7h14v-7" /></>,
  check: <Path d="M5 12l5 5 9-10" />,
  play: <Path d="M8 5l11 7-11 7z" />,
  close: <Path d="M6 6l12 12M18 6L6 18" />,
  list: <Path d="M9 6h11M9 12h11M9 18h11M4 6h1M4 12h1M4 18h1" />,
  send: <Path d="M4 12l16-8-6 16-3-7z" />,
  filter: <Path d="M4 6h16M7 12h10M10 18h4" />,
  award: <><Circle cx="12" cy="9" r="6" /><Path d="M9 14l-2 7 5-3 5 3-2-7" /></>,
  receipt: <><Path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><Path d="M9 8h6M9 12h6" /></>,
  device: <><Rect x="7" y="3" width="10" height="18" rx="2" /><Path d="M11 18h2" /></>,
  laptop: <><Rect x="5" y="5" width="14" height="10" rx="1" /><Path d="M3 19h18" /></>,
  globe: <><Circle cx="12" cy="12" r="9" /><Path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18" /></>,
  help: <><Circle cx="12" cy="12" r="9" /><Path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5V14M12 17v.5" /></>,
  logout: <><Path d="M10 4H5v16h5" /><Path d="M14 8l4 4-4 4M18 12H9" /></>,
  clock: <><Circle cx="12" cy="12" r="9" /><Path d="M12 7v5l3 2" /></>,
  alert: <><Circle cx="12" cy="12" r="9" /><Path d="M12 7v6M12 16v.5" /></>,
  article: <><Path d="M6 3h9l4 4v14H6z" /><Path d="M9 12h7M9 16h7" /></>,
  'wifi-off': <><Path d="M3 3l18 18" /><Path d="M8.5 16.5a5 5 0 0 1 7 0" /><Path d="M5 12.5a10 10 0 0 1 5-2.7M14 9.8a10 10 0 0 1 5 2.7M12 20v.5" /></>,
} as const;

export type IconName = keyof typeof shapes | 'star';
export const iconNames = [...(Object.keys(shapes) as IconName[]), 'star' as const];

/**
 * A line icon in a theme colour. Decorative by default (hidden from screen readers): the button or row around it
 * carries the label. Pass `label` only for an icon that stands alone and means something.
 */
export function Icon({ name, size = 24, color = 'text', label }: { name: IconName; size?: number; color?: ColorRole; label?: string }) {
  const theme = useTheme();
  const c = theme[color];
  const a11y = label ? { accessible: true, accessibilityLabel: label, accessibilityRole: 'image' as const } : { accessible: false, importantForAccessibility: 'no-hide-descendants' as const };
  if (name === 'star') {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" {...a11y}>
        <Path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1 6.2L12 17.4 6.5 20.3l1-6.2L3 9.7l6.2-.9z" fill={theme.accent} />
      </Svg>
    );
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" {...a11y}>
      {shapes[name]}
    </Svg>
  );
}
