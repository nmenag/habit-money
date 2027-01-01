import {
  clampCurrencyPrecision,
  formatAmountForInput,
  formatCurrency,
  formatCurrencyValue,
  formatNumber,
  getCurrencyPrecision,
  getCurrencySymbol,
  getDefaultCurrencyPrecision,
  getLocaleSeparators,
  getStoragePrecision,
  isValidCurrencyPrecision,
  parseCurrencyInput,
  processCurrencyInput,
  roundToCurrencyPrecision,
  roundToPrecision,
  sanitizeCurrencyPrecisions,
} from '../currency';

describe('currency utility', () => {
  describe('getDefaultCurrencyPrecision & getCurrencyPrecision', () => {
    it('returns ISO 4217 defaults clamped to 0..2 decimals', () => {
      expect(getDefaultCurrencyPrecision('COP')).toBe(0);
      expect(getDefaultCurrencyPrecision('JPY')).toBe(0);
      expect(getDefaultCurrencyPrecision('CLP')).toBe(0);
      expect(getDefaultCurrencyPrecision('PYG')).toBe(0);
      expect(getDefaultCurrencyPrecision('XAF')).toBe(0);
      expect(getDefaultCurrencyPrecision('KRW')).toBe(0);
      expect(getDefaultCurrencyPrecision('USD')).toBe(2);
      expect(getDefaultCurrencyPrecision('EUR')).toBe(2);
      expect(getDefaultCurrencyPrecision('GBP')).toBe(2);
      expect(getDefaultCurrencyPrecision('KWD')).toBe(2);
    });

    it('uses custom configured precision (0..2) when provided and falls back to default otherwise', () => {
      const custom = { COP: 2, USD: 0, EUR: 1 };
      expect(getCurrencyPrecision('COP', custom)).toBe(2);
      expect(getCurrencyPrecision('cop', custom)).toBe(2);
      expect(getCurrencyPrecision('USD', custom)).toBe(0);
      expect(getCurrencyPrecision('EUR', custom)).toBe(1);
      expect(getCurrencyPrecision('JPY', custom)).toBe(0);
    });

    it('ignores invalid custom precision values (outside 0..2) and falls back to default', () => {
      expect(getCurrencyPrecision('COP', { COP: -1 })).toBe(0);
      expect(getCurrencyPrecision('COP', { COP: 3 })).toBe(0);
      expect(getCurrencyPrecision('COP', { COP: 4 })).toBe(0);
      expect(getCurrencyPrecision('USD', { USD: 1.5 })).toBe(2);
    });

    it('handles unknown currency fallback', () => {
      expect(getCurrencyPrecision('UNKNOWN')).toBe(2);
    });
  });

  describe('precision validation & sanitization helpers', () => {
    it('validates and clamps precision bounds 0..2', () => {
      expect(isValidCurrencyPrecision(0)).toBe(true);
      expect(isValidCurrencyPrecision(1)).toBe(true);
      expect(isValidCurrencyPrecision(2)).toBe(true);
      expect(isValidCurrencyPrecision(-1)).toBe(false);
      expect(isValidCurrencyPrecision(3)).toBe(false);
      expect(isValidCurrencyPrecision(4)).toBe(false);
      expect(isValidCurrencyPrecision(1.5)).toBe(false);

      expect(clampCurrencyPrecision(-2)).toBe(0);
      expect(clampCurrencyPrecision(3)).toBe(2);
      expect(clampCurrencyPrecision(7)).toBe(2);
      expect(clampCurrencyPrecision(Number.NaN)).toBe(2);
    });

    it('sanitizes JSON strings and objects safely', () => {
      expect(
        sanitizeCurrencyPrecisions('{"cop": 2, "usd": 1, "bad": 3, "x": 1}'),
      ).toEqual({
        COP: 2,
        USD: 1,
      });
      expect(sanitizeCurrencyPrecisions('not-valid-json')).toEqual({});
      expect(sanitizeCurrencyPrecisions([1, 2])).toEqual({});
      expect(sanitizeCurrencyPrecisions({ EUR: 1, JPY: 0, KWD: 4 })).toEqual({
        EUR: 1,
        JPY: 0,
      });
    });
  });

  describe('getStoragePrecision', () => {
    it('preserves 2 decimal places so lowering display precision never truncates stored amounts', () => {
      expect(getStoragePrecision('COP')).toBe(2);
      expect(getStoragePrecision('USD')).toBe(2);
      expect(getStoragePrecision('COP', { COP: 0 })).toBe(2);
    });
  });

  describe('getCurrencySymbol & getLocaleSeparators', () => {
    it('returns expected symbols and falls back to $', () => {
      expect(getCurrencySymbol('COP')).toBe('$');
      expect(getCurrencySymbol('EUR')).toBe('€');
      expect(getCurrencySymbol('JPY')).toBe('¥');
      expect(getCurrencySymbol('KWD')).toBe('KD');
      expect(getCurrencySymbol('UNKNOWN')).toBe('$');
    });

    it('returns locale-specific thousand and decimal separators', () => {
      expect(getLocaleSeparators('en')).toEqual({
        thousandSeparator: ',',
        decimalSeparator: '.',
      });
      expect(getLocaleSeparators('es')).toEqual({
        thousandSeparator: '.',
        decimalSeparator: ',',
      });
    });
  });

  describe('roundToPrecision & roundToCurrencyPrecision', () => {
    it('avoids floating-point precision errors', () => {
      expect(roundToPrecision(0.1 + 0.2, 2)).toBe(0.3);
      expect(roundToPrecision(-0.001, 0)).toBe(0);
      expect(roundToCurrencyPrecision(10.456, 'USD')).toBe(10.46);
      expect(roundToCurrencyPrecision(10.456, 'COP', { COP: 2 })).toBe(10.46);
      expect(roundToCurrencyPrecision(10.6, 'COP')).toBe(11);
    });
  });

  describe('formatCurrency & formatCurrencyValue', () => {
    it('formats COP and JPY without decimals by default', () => {
      expect(formatCurrency(150000, 'COP', 'en')).toBe('$ 150,000');
      expect(formatCurrency(150000, 'COP', 'es')).toBe('$ 150.000');
      expect(formatCurrency(1500, 'JPY', 'en')).toBe('¥ 1,500');
    });

    it('formats COP with custom 0..2 precision in Spanish and English', () => {
      expect(formatCurrency(150000.25, 'COP', 'es', { COP: 0 })).toBe(
        '$ 150.000',
      );
      expect(formatCurrency(150000.2, 'COP', 'es', { COP: 1 })).toBe(
        '$ 150.000,2',
      );
      expect(formatCurrency(150000.25, 'COP', 'es', { COP: 2 })).toBe(
        '$ 150.000,25',
      );
      expect(formatCurrency(150000.25, 'COP', 'en', { COP: 2 })).toBe(
        '$ 150,000.25',
      );
    });

    it('formats USD and EUR with configured precision', () => {
      expect(formatCurrency(100, 'USD', 'en')).toBe('$ 100.00');
      expect(formatCurrency(100.5, 'USD', 'en')).toBe('$ 100.50');
      expect(formatCurrency(100, 'USD', 'en', { USD: 0 })).toBe('$ 100');
      expect(formatCurrency(1234.5, 'EUR', 'es')).toBe('€ 1.234,50');
    });

    it('handles negative values and -0 cleanly', () => {
      expect(formatCurrencyValue(-0, 'USD', 'en')).toBe('0.00');
      expect(formatCurrencyValue(-45.5, 'USD', 'en')).toBe('-45.50');
      expect(formatNumber(-1200, 'es')).toBe('-1.200');
    });
  });

  describe('formatAmountForInput', () => {
    it('formats amounts for input honoring custom precision and allowNegative', () => {
      expect(formatAmountForInput(50000, 'COP', 'en')).toBe('50,000');
      expect(
        formatAmountForInput(150000.25, 'COP', 'es', {
          customPrecisions: { COP: 2 },
        }),
      ).toBe('150.000,25');
      expect(formatAmountForInput(123.4, 'USD', 'es')).toBe('123,4');
      expect(
        formatAmountForInput(-50.25, 'USD', 'en', { allowNegative: true }),
      ).toBe('-50.25');
    });
  });

  describe('parseCurrencyInput & processCurrencyInput', () => {
    it('rejects decimal input for COP with 0 decimals and accepts up to 2 decimals when COP is configured to 2', () => {
      expect(parseCurrencyInput('150000.25', 'COP', 'en')).toEqual({
        value: null,
        isValid: false,
        errorReason: 'decimals_not_allowed',
      });

      expect(
        parseCurrencyInput('150000.25', 'COP', 'en', {
          customPrecisions: { COP: 2 },
        }),
      ).toEqual({
        value: 150000.25,
        isValid: true,
      });

      expect(
        parseCurrencyInput('150.000,25', 'COP', 'es', {
          customPrecisions: { COP: 2 },
        }),
      ).toEqual({
        value: 150000.25,
        isValid: true,
      });

      expect(
        parseCurrencyInput('150000.255', 'COP', 'en', {
          customPrecisions: { COP: 2 },
        }),
      ).toEqual({
        value: null,
        isValid: false,
        errorReason: 'too_many_decimals',
      });
    });

    it('rejects decimals exceeding configured precision without silent truncation', () => {
      const processed = processCurrencyInput('1000.', '1,000', 'COP', 'en');
      expect(processed.isValid).toBe(false);
      expect(processed.errorReason).toBe('decimals_not_allowed');
      expect(processed.displayValue).toBe('1,000');
      expect(processed.numericValue).toBe(1000);

      const tooMany = processCurrencyInput('12.345', '12.34', 'USD', 'en');
      expect(tooMany.isValid).toBe(false);
      expect(tooMany.errorReason).toBe('too_many_decimals');
      expect(tooMany.displayValue).toBe('12.34');
      expect(tooMany.numericValue).toBe(12.34);
    });

    it('handles Spanish mobile decimal dot convenience and preserves trailing zero while typing', () => {
      const typingDot = processCurrencyInput('12.', '12', 'USD', 'es');
      expect(typingDot.isValid).toBe(true);
      expect(typingDot.displayValue).toBe('12,');
      expect(typingDot.numericValue).toBe(12);

      const typingZero = processCurrencyInput('12,50', '12,5', 'USD', 'es');
      expect(typingZero.isValid).toBe(true);
      expect(typingZero.displayValue).toBe('12,50');
      expect(typingZero.numericValue).toBe(12.5);
    });

    it('handles negative values only when allowNegative is true', () => {
      expect(
        parseCurrencyInput('-25.5', 'USD', 'en', { allowNegative: false }),
      ).toEqual({
        value: null,
        isValid: false,
        errorReason: 'invalid_format',
      });
      expect(
        parseCurrencyInput('-25.5', 'USD', 'en', { allowNegative: true }),
      ).toEqual({
        value: -25.5,
        isValid: true,
      });
    });
  });
});
