import {
  formatAmountForInput,
  formatCurrency,
  formatCurrencyValue,
  formatNumber,
  getCurrencyPrecision,
  getCurrencySymbol,
  getLocaleSeparators,
  getStoragePrecision,
  parseCurrencyInput,
  processCurrencyInput,
  roundToCurrencyPrecision,
  roundToPrecision,
} from '../currency';

describe('currency utility', () => {
  describe('getCurrencyPrecision', () => {
    it('returns 0 for zero-decimal currencies (COP, JPY, CLP, PYG, XAF, KRW)', () => {
      expect(getCurrencyPrecision('COP')).toBe(0);
      expect(getCurrencyPrecision('JPY')).toBe(0);
      expect(getCurrencyPrecision('CLP')).toBe(0);
      expect(getCurrencyPrecision('PYG')).toBe(0);
      expect(getCurrencyPrecision('XAF')).toBe(0);
      expect(getCurrencyPrecision('KRW')).toBe(0);
    });

    it('returns 2 for two-decimal currencies (USD, EUR, GBP, MXN)', () => {
      expect(getCurrencyPrecision('USD')).toBe(2);
      expect(getCurrencyPrecision('EUR')).toBe(2);
      expect(getCurrencyPrecision('GBP')).toBe(2);
      expect(getCurrencyPrecision('MXN')).toBe(2);
    });

    it('returns 3 for three-decimal currencies (KWD, BHD, OMR, JOD, TND)', () => {
      expect(getCurrencyPrecision('KWD')).toBe(3);
      expect(getCurrencyPrecision('BHD')).toBe(3);
      expect(getCurrencyPrecision('OMR')).toBe(3);
      expect(getCurrencyPrecision('JOD')).toBe(3);
      expect(getCurrencyPrecision('TND')).toBe(3);
    });

    it('handles case-insensitivity and unknown currency fallback', () => {
      expect(getCurrencyPrecision('cop')).toBe(0);
      expect(getCurrencyPrecision('kwd')).toBe(3);
      expect(getCurrencyPrecision('usd')).toBe(2);
      expect(getCurrencyPrecision('UNKNOWN')).toBe(2);
    });
  });

  describe('getStoragePrecision', () => {
    it('preserves at least 2 decimal places for storage while honoring 3+ decimal currencies', () => {
      expect(getStoragePrecision('COP')).toBe(2);
      expect(getStoragePrecision('USD')).toBe(2);
      expect(getStoragePrecision('KWD')).toBe(3);
      expect(getStoragePrecision('CLF')).toBe(4);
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
      expect(roundToPrecision(1.234 + 0.001, 3)).toBe(1.235);
      expect(roundToPrecision(-0.001, 0)).toBe(0);
      expect(roundToCurrencyPrecision(10.456, 'USD')).toBe(10.46);
      expect(roundToCurrencyPrecision(10.456, 'KWD')).toBe(10.456);
      expect(roundToCurrencyPrecision(10.6, 'COP')).toBe(11);
    });
  });

  describe('formatCurrency & formatCurrencyValue', () => {
    it('formats COP and JPY without decimals', () => {
      expect(formatCurrency(50000, 'COP', 'en')).toBe('$ 50,000');
      expect(formatCurrency(50000, 'COP', 'es')).toBe('$ 50.000');
      expect(formatCurrency(1500, 'JPY', 'en')).toBe('¥ 1,500');
    });

    it('formats USD and EUR without unnecessary trailing zeros', () => {
      expect(formatCurrency(100, 'USD', 'en')).toBe('$ 100');
      expect(formatCurrency(100.5, 'USD', 'en')).toBe('$ 100.5');
      expect(formatCurrency(100.25, 'USD', 'en')).toBe('$ 100.25');
      expect(formatCurrency(1234.5, 'EUR', 'es')).toBe('€ 1.234,5');
      expect(formatCurrency(1234.56, 'EUR', 'es')).toBe('€ 1.234,56');
    });

    it('formats KWD with up to 3 decimals when needed', () => {
      expect(formatCurrency(10, 'KWD', 'en')).toBe('KD 10');
      expect(formatCurrency(10.5, 'KWD', 'en')).toBe('KD 10.5');
      expect(formatCurrency(10.255, 'KWD', 'en')).toBe('KD 10.255');
      expect(formatCurrency(1234.567, 'KWD', 'es')).toBe('KD 1.234,567');
    });

    it('handles negative values and -0 cleanly', () => {
      expect(formatCurrencyValue(-0, 'USD', 'en')).toBe('0');
      expect(formatCurrencyValue(-45.5, 'USD', 'en')).toBe('-45.5');
      expect(formatNumber(-1200, 'es')).toBe('-1.200');
    });
  });

  describe('formatAmountForInput', () => {
    it('formats amounts for input without trailing zeros and respects allowNegative', () => {
      expect(formatAmountForInput(50000, 'COP', 'en')).toBe('50,000');
      expect(formatAmountForInput(123.4, 'USD', 'es')).toBe('123,4');
      expect(formatAmountForInput(12.345, 'KWD', 'en')).toBe('12.345');
      expect(
        formatAmountForInput(-50.25, 'USD', 'en', { allowNegative: true }),
      ).toBe('-50.25');
    });
  });

  describe('parseCurrencyInput & processCurrencyInput', () => {
    it('rejects decimal input for zero-decimal currencies without silent truncation', () => {
      expect(parseCurrencyInput('12.34', 'COP', 'en')).toEqual({
        value: null,
        isValid: false,
        errorReason: 'decimals_not_allowed',
      });
      expect(parseCurrencyInput('12.34', 'COP', 'es')).toEqual({
        value: null,
        isValid: false,
        errorReason: 'decimals_not_allowed',
      });
      expect(parseCurrencyInput('12,5', 'JPY', 'es')).toEqual({
        value: null,
        isValid: false,
        errorReason: 'decimals_not_allowed',
      });

      const processed = processCurrencyInput('1000.', '1,000', 'COP', 'en');
      expect(processed.isValid).toBe(false);
      expect(processed.errorReason).toBe('decimals_not_allowed');
      expect(processed.displayValue).toBe('1,000');
      expect(processed.numericValue).toBe(1000);
    });

    it('accepts up to 2 decimals for USD/EUR and rejects a 3rd decimal', () => {
      expect(parseCurrencyInput('1,234.56', 'USD', 'en')).toEqual({
        value: 1234.56,
        isValid: true,
      });
      expect(parseCurrencyInput('1.234,56', 'EUR', 'es')).toEqual({
        value: 1234.56,
        isValid: true,
      });

      const tooMany = processCurrencyInput('12.345', '12.34', 'USD', 'en');
      expect(tooMany.isValid).toBe(false);
      expect(tooMany.errorReason).toBe('too_many_decimals');
      expect(tooMany.displayValue).toBe('12.34');
      expect(tooMany.numericValue).toBe(12.34);
    });

    it('accepts up to 3 decimals for KWD and rejects a 4th decimal', () => {
      expect(parseCurrencyInput('10.255', 'KWD', 'en')).toEqual({
        value: 10.255,
        isValid: true,
      });
      const tooMany = processCurrencyInput('10.2554', '10.255', 'KWD', 'en');
      expect(tooMany.isValid).toBe(false);
      expect(tooMany.errorReason).toBe('too_many_decimals');
      expect(tooMany.displayValue).toBe('10.255');
      expect(tooMany.numericValue).toBe(10.255);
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
