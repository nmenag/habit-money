import { COLORS } from '../../constants';
import {
  addAlpha,
  getContrastRatio,
  getContrastTextColor,
  getReadableAccentColor,
  getRelativeLuminance,
  parseColorToRgb,
} from '../colorUtils';

describe('colorUtils', () => {
  describe('parseColorToRgb', () => {
    it('parses 6-digit hex colors', () => {
      expect(parseColorToRgb('#18181b')).toEqual([24, 24, 27]);
      expect(parseColorToRgb('#FFFFFF')).toEqual([255, 255, 255]);
    });

    it('parses 3-digit hex colors', () => {
      expect(parseColorToRgb('#000')).toEqual([0, 0, 0]);
      expect(parseColorToRgb('#fff')).toEqual([255, 255, 255]);
    });

    it('parses 8-digit hex colors ignoring alpha', () => {
      expect(parseColorToRgb('#18181b80')).toEqual([24, 24, 27]);
    });

    it('parses rgb and rgba strings', () => {
      expect(parseColorToRgb('rgb(34, 197, 94)')).toEqual([34, 197, 94]);
      expect(parseColorToRgb('rgba(15, 23, 42, 0.5)')).toEqual([15, 23, 42]);
    });

    it('returns null for invalid inputs', () => {
      expect(parseColorToRgb(null)).toBeNull();
      expect(parseColorToRgb(undefined)).toBeNull();
      expect(parseColorToRgb('not-a-color')).toBeNull();
      expect(parseColorToRgb('#12')).toBeNull();
    });
  });

  describe('getRelativeLuminance', () => {
    it('returns 0 for black and 1 for white', () => {
      expect(getRelativeLuminance('#000000')).toBeCloseTo(0, 5);
      expect(getRelativeLuminance('#FFFFFF')).toBeCloseTo(1, 5);
    });
  });

  describe('getContrastTextColor', () => {
    it('returns white text for black and very dark colors', () => {
      expect(getContrastTextColor('#000000')).toBe('#FFFFFF');
      expect(getContrastTextColor('#18181b')).toBe('#FFFFFF');
      expect(getContrastTextColor('#1e293b')).toBe('#FFFFFF');
      expect(getContrastTextColor('#3f51b5')).toBe('#FFFFFF');
    });

    it('returns dark text for light and bright colors', () => {
      expect(getContrastTextColor('#FFFFFF')).toBe('#020617');
      expect(getContrastTextColor('#ffc107')).toBe('#020617');
      expect(getContrastTextColor('#22C55E')).toBe('#020617');
    });

    it('guarantees WCAG AA contrast (>= 4.5:1) for every color in COLORS', () => {
      COLORS.forEach((bgColor) => {
        const textColor = getContrastTextColor(bgColor);
        const ratio = getContrastRatio(textColor, bgColor);
        expect(ratio).toBeGreaterThanOrEqual(4.5);
      });
    });

    it('falls back to lightText when background color is invalid', () => {
      expect(getContrastTextColor(undefined)).toBe('#FFFFFF');
      expect(getContrastTextColor('invalid')).toBe('#FFFFFF');
    });
  });

  describe('getReadableAccentColor', () => {
    it('replaces dark colors on dark surfaces with fallback', () => {
      expect(getReadableAccentColor('#18181b', '#0A110F', '#E2E8F0')).toBe(
        '#E2E8F0',
      );
      expect(getReadableAccentColor('#1e293b', '#0A110F', '#E2E8F0')).toBe(
        '#E2E8F0',
      );
    });

    it('preserves dark colors on light surfaces', () => {
      expect(getReadableAccentColor('#18181b', '#F8FAFC', '#0F172A')).toBe(
        '#18181b',
      );
    });

    it('preserves vibrant colors on dark surfaces', () => {
      expect(getReadableAccentColor('#22C55E', '#0A110F', '#E2E8F0')).toBe(
        '#22C55E',
      );
      expect(getReadableAccentColor('#f44336', '#0A110F', '#E2E8F0')).toBe(
        '#f44336',
      );
    });

    it('preserves yellow on light surfaces and keeps it distinct from orange', () => {
      const yellowResult = getReadableAccentColor(
        '#ffc107',
        '#F8FAFC',
        '#0F172A',
      );
      const orangeResult = getReadableAccentColor(
        '#ff9800',
        '#F8FAFC',
        '#0F172A',
      );
      expect(yellowResult).toBe('#ffc107');
      expect(orangeResult).toBe('#ff9800');
      expect(yellowResult).not.toBe(orangeResult);
    });

    it('preserves yellow on dark surfaces', () => {
      expect(getReadableAccentColor('#ffc107', '#0A110F', '#E2E8F0')).toBe(
        '#ffc107',
      );
    });

    it('guarantees readable contrast for every color in COLORS on light and dark surfaces', () => {
      COLORS.forEach((c) => {
        const lightResult = getReadableAccentColor(c, '#F8FAFC', '#0F172A');
        expect(getContrastRatio(lightResult, '#F8FAFC')).toBeGreaterThanOrEqual(
          1.5,
        );
        const darkResult = getReadableAccentColor(c, '#0A110F', '#E2E8F0');
        expect(getContrastRatio(darkResult, '#0A110F')).toBeGreaterThanOrEqual(
          2.0,
        );
      });
    });
  });

  describe('addAlpha', () => {
    it('appends hex alpha channel', () => {
      expect(addAlpha('#22C55E', 0.5, '#000000')).toBe('#22C55E80');
    });
  });
});
