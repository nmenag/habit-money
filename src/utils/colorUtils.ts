const DEFAULT_LIGHT_TEXT = '#FFFFFF';
const DEFAULT_DARK_TEXT = '#020617';

const toLinearChannel = (channel: number): number => {
  const sRgb = channel / 255;
  return sRgb <= 0.03928 ? sRgb / 12.92 : Math.pow((sRgb + 0.055) / 1.055, 2.4);
};

export const parseColorToRgb = (
  color: string | undefined | null,
): [number, number, number] | null => {
  if (!color || typeof color !== 'string') {
    return null;
  }

  const trimmed = color.trim();

  if (trimmed.startsWith('rgb')) {
    const match = trimmed.match(/\d+/g);
    if (match && match.length >= 3) {
      return [
        Math.min(255, Number(match[0])),
        Math.min(255, Number(match[1])),
        Math.min(255, Number(match[2])),
      ];
    }
    return null;
  }

  const hex = trimmed.replace(/^#/, '');
  if (hex.length === 3) {
    const r = parseInt(hex[0] + hex[0], 16);
    const g = parseInt(hex[1] + hex[1], 16);
    const b = parseInt(hex[2] + hex[2], 16);
    return Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)
      ? null
      : [r, g, b];
  }

  if (hex.length === 6 || hex.length === 8) {
    const r = parseInt(hex.substring(0, 2), 16);
    const g = parseInt(hex.substring(2, 4), 16);
    const b = parseInt(hex.substring(4, 6), 16);
    return Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)
      ? null
      : [r, g, b];
  }

  return null;
};

export const getRelativeLuminance = (
  color: string | undefined | null,
): number | null => {
  const rgb = parseColorToRgb(color);
  if (!rgb) {
    return null;
  }

  const [r, g, b] = rgb;
  return (
    0.2126 * toLinearChannel(r) +
    0.7152 * toLinearChannel(g) +
    0.0722 * toLinearChannel(b)
  );
};

export const getContrastRatio = (
  foreground: string,
  background: string,
): number => {
  const lum1 = getRelativeLuminance(foreground);
  const lum2 = getRelativeLuminance(background);
  if (lum1 === null || lum2 === null) {
    return 1;
  }

  const lighter = Math.max(lum1, lum2);
  const darker = Math.min(lum1, lum2);
  return (lighter + 0.05) / (darker + 0.05);
};

export const getContrastTextColor = (
  backgroundColor: string | undefined | null,
  lightText: string = DEFAULT_LIGHT_TEXT,
  darkText: string = DEFAULT_DARK_TEXT,
): string => {
  if (!backgroundColor || getRelativeLuminance(backgroundColor) === null) {
    return lightText;
  }

  const lightContrast = getContrastRatio(lightText, backgroundColor);
  const darkContrast = getContrastRatio(darkText, backgroundColor);
  return lightContrast >= darkContrast ? lightText : darkText;
};

const isChromaticColor = ([r, g, b]: [number, number, number]): boolean => {
  return (Math.max(r, g, b) - Math.min(r, g, b)) / 255 >= 0.15;
};

export const getReadableAccentColor = (
  color: string | undefined | null,
  surfaceColor: string,
  fallbackColor: string,
  minContrast: number = 2.0,
): string => {
  const rgb = parseColorToRgb(color);
  if (!rgb) {
    return fallbackColor;
  }

  const effectiveMinContrast = isChromaticColor(rgb)
    ? Math.min(minContrast, 1.5)
    : minContrast;

  return getContrastRatio(color as string, surfaceColor) >= effectiveMinContrast
    ? (color as string)
    : fallbackColor;
};

export const addAlpha = (
  color: string | undefined | null,
  opacity: number,
  fallbackHex: string,
): string => {
  let resolvedColor = color || fallbackHex;

  if (typeof resolvedColor !== 'string') {
    resolvedColor = fallbackHex;
  }

  if (resolvedColor.startsWith('rgb')) {
    const match = resolvedColor.match(/\d+/g);
    if (match && match.length >= 3) {
      return `rgba(${match[0]}, ${match[1]}, ${match[2]}, ${opacity})`;
    }
  }

  if (!resolvedColor.startsWith('#')) {
    resolvedColor = fallbackHex;
  }

  const hex = resolvedColor.replace('#', '');
  const alpha = Math.round(opacity * 255)
    .toString(16)
    .padStart(2, '0');
  return `#${hex}${alpha}`;
};
