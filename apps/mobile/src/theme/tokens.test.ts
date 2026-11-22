import { colors, radius, space, type } from './tokens';

/** WCAG 2.x contrast ratio of two #rrggbb colours. */
function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

describe('colour tokens', () => {
  it('define every role in both light and dark', () => {
    expect(Object.keys(colors.dark).sort()).toEqual(Object.keys(colors.light).sort());
  });

  // [foreground, background, minimum ratio]: the pairs the design uses (design file app.md §5)
  const pairs: [keyof typeof colors.light, keyof typeof colors.light, number][] = [
    ['text', 'bg', 4.5],
    ['muted', 'bg', 4.5],
    ['muted', 'surface', 4.5],
    ['onPrimary', 'primary', 4.5],
    ['primary', 'bg', 4.5],
    ['primary', 'primaryTint', 3],
    ['danger', 'dangerTint', 4.5],
    ['danger', 'bg', 4.5],
    ['inverseText', 'inverseBg', 4.5],
    ['borderStrong', 'bg', 3],
    ['accent', 'bg', 3],
    ['accentText', 'accentTint', 4.5],
    ['success', 'successTint', 4.5],
  ];
  for (const mode of ['light', 'dark'] as const) {
    it.each(pairs)(`${mode}: %s on %s reaches %s:1`, (fg, bg, min) => {
      expect(contrast(colors[mode][fg] as string, colors[mode][bg] as string)).toBeGreaterThanOrEqual(min);
    });
  }
});

describe('type, space and radius tokens', () => {
  it('never set body-size text below 13 px, and line height above font size', () => {
    for (const style of Object.values(type)) {
      expect(style.fontSize).toBeGreaterThanOrEqual(13);
      expect(style.lineHeight).toBeGreaterThan(style.fontSize);
    }
  });

  it('keep the 4-based spacing scale and the design radii', () => {
    expect(Object.values(space).every((v) => v % 4 === 0)).toBe(true);
    expect(radius).toMatchObject({ sm: 4, md: 8, lg: 12 });
  });
});
