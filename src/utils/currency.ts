const ZERO_DECIMAL_CURRENCIES = new Set<string>([
  'BIF',
  'CLP',
  'COP',
  'DJF',
  'GNF',
  'ISK',
  'JPY',
  'KMF',
  'KRW',
  'PYG',
  'RWF',
  'UGX',
  'VND',
  'VUV',
  'XAF',
  'XOF',
  'XPF',
]);

const THREE_DECIMAL_CURRENCIES = new Set<string>([
  'BHD',
  'IQD',
  'JOD',
  'KWD',
  'LYD',
  'OMR',
  'TND',
]);

const FOUR_DECIMAL_CURRENCIES = new Set<string>(['CLF', 'UYW']);

const resolvedPrecisionCache = new Map<string, number>();

export const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  MXN: '$',
  COP: '$',
  PEN: 'S/',
  CLP: '$',
  CAD: '$',
  AUD: '$',
  NZD: '$',
  ARS: '$',
  BOB: 'Bs.',
  CRC: '₡',
  CUP: '$',
  DOP: 'RD$',
  GTQ: 'Q',
  HNL: 'L',
  NIO: 'C$',
  PYG: '₲',
  UYU: '$U',
  VES: 'Bs.S',
  XAF: 'FCFA',
  INR: '₹',
  ZAR: 'R',
  SGD: 'S$',
  PHP: '₱',
  NGN: '₦',
  PKR: '₨',
  JMD: 'J$',
  BSD: 'B$',
  TTD: 'TT$',
  BZD: 'BZ$',
  BBD: 'Bds$',
  KES: 'KSh',
  GHS: '₵',
  JPY: '¥',
  KRW: '₩',
  VND: '₫',
  BRL: 'R$',
  CHF: 'CHF',
  KWD: 'KD',
  BHD: 'BD',
  OMR: 'OMR',
  JOD: 'JD',
  TND: 'DT',
  IQD: 'IQD',
  LYD: 'LD',
};

export interface LocaleSeparators {
  thousandSeparator: string;
  decimalSeparator: string;
}

export type CurrencyInputError =
  'decimals_not_allowed' | 'too_many_decimals' | 'invalid_format';

export interface CurrencyInputParseResult {
  value: number | null;
  isValid: boolean;
  errorReason?: CurrencyInputError;
}

export interface CurrencyInputProcessResult {
  displayValue: string;
  numericValue: number;
  isValid: boolean;
  errorReason?: CurrencyInputError;
}

export const MIN_CURRENCY_PRECISION = 0;
export const MAX_CURRENCY_PRECISION = 4;

export type CurrencyPrecisionMap = Record<string, number>;

export interface CurrencyInputOptions {
  allowNegative?: boolean;
  customPrecisions?: CurrencyPrecisionMap;
}

export const isValidCurrencyPrecision = (value: unknown): value is number => {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= MIN_CURRENCY_PRECISION &&
    value <= MAX_CURRENCY_PRECISION
  );
};

export const clampCurrencyPrecision = (value: number): number => {
  if (!Number.isFinite(value)) {
    return 2;
  }
  return Math.max(
    MIN_CURRENCY_PRECISION,
    Math.min(MAX_CURRENCY_PRECISION, Math.trunc(value)),
  );
};

export const sanitizeCurrencyPrecisions = (
  raw: unknown,
): CurrencyPrecisionMap => {
  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    if (!raw.trim()) {
      return {};
    }
    try {
      parsed = JSON.parse(raw);
    } catch {
      return {};
    }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {};
  }

  const result: CurrencyPrecisionMap = {};
  for (const [key, val] of Object.entries(parsed)) {
    const normalizedKey = key.trim().toUpperCase();
    if (/^[A-Z]{3}$/.test(normalizedKey) && isValidCurrencyPrecision(val)) {
      result[normalizedKey] = val;
    }
  }
  return result;
};

export const getDefaultCurrencyPrecision = (
  currencyCode: string = 'COP',
): number => {
  const code = (currencyCode || 'COP').trim().toUpperCase();

  if (ZERO_DECIMAL_CURRENCIES.has(code)) {
    return 0;
  }
  if (THREE_DECIMAL_CURRENCIES.has(code)) {
    return 3;
  }
  if (FOUR_DECIMAL_CURRENCIES.has(code)) {
    return 4;
  }

  const cached = resolvedPrecisionCache.get(code);
  if (cached !== undefined) {
    return cached;
  }

  if (/^[A-Z]{3}$/.test(code)) {
    try {
      const resolved = new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: code,
      }).resolvedOptions().maximumFractionDigits;

      if (
        typeof resolved === 'number' &&
        Number.isFinite(resolved) &&
        Number.isInteger(resolved) &&
        resolved >= 0
      ) {
        resolvedPrecisionCache.set(code, resolved);
        return resolved;
      }
    } catch {
      return 2;
    }
  }

  return 2;
};

export const getCurrencyPrecision = (
  currencyCode: string = 'COP',
  customPrecisions?: CurrencyPrecisionMap,
): number => {
  const code = (currencyCode || 'COP').trim().toUpperCase();
  if (customPrecisions && isValidCurrencyPrecision(customPrecisions[code])) {
    return customPrecisions[code];
  }
  return getDefaultCurrencyPrecision(code);
};

export const getStoragePrecision = (
  currencyCode?: string,
  customPrecisions?: CurrencyPrecisionMap,
): number => {
  return Math.max(
    getCurrencyPrecision(currencyCode, customPrecisions),
    MAX_CURRENCY_PRECISION,
  );
};

export const getCurrencySymbol = (currencyCode: string = 'COP'): string => {
  const code = (currencyCode || 'COP').trim().toUpperCase();
  return CURRENCY_SYMBOLS[code] || '$';
};

export const getLocaleSeparators = (
  language: string = 'en',
): LocaleSeparators => {
  if (language === 'es') {
    return { thousandSeparator: '.', decimalSeparator: ',' };
  }
  return { thousandSeparator: ',', decimalSeparator: '.' };
};

export const roundToPrecision = (value: number, precision: number): number => {
  if (!Number.isFinite(value)) {
    return 0;
  }

  const safePrecision = Math.max(0, Math.min(6, Math.trunc(precision)));
  if (safePrecision === 0) {
    const rounded = Math.round(value);
    return rounded === 0 ? 0 : rounded;
  }

  const valueStr = String(value);
  let rounded: number;
  if (
    !valueStr.includes('e') &&
    !valueStr.includes('E') &&
    Math.abs(value) < 1e15
  ) {
    rounded = Number(
      `${Math.round(Number(`${value}e${safePrecision}`))}e-${safePrecision}`,
    );
  } else {
    const factor = 10 ** safePrecision;
    rounded =
      Math.round((value + Math.sign(value) * Number.EPSILON) * factor) / factor;
  }

  return rounded === 0 ? 0 : rounded;
};

export const roundToCurrencyPrecision = (
  value: number,
  currencyCode?: string,
  customPrecisions?: CurrencyPrecisionMap,
): number => {
  return roundToPrecision(
    value,
    getCurrencyPrecision(currencyCode, customPrecisions),
  );
};

const addThousandSeparators = (
  integerDigits: string,
  thousandSeparator: string,
): string => {
  return integerDigits.replace(/\B(?=(\d{3})+(?!\d))/g, thousandSeparator);
};

export const formatNumber = (
  amount: number,
  language: string = 'en',
): string => {
  const { thousandSeparator } = getLocaleSeparators(language);
  const rounded = Math.round(amount);
  const normalized = rounded === 0 ? 0 : rounded;
  const isNegative = normalized < 0;
  const formatted = addThousandSeparators(
    Math.abs(normalized).toString(),
    thousandSeparator,
  );
  return isNegative ? `-${formatted}` : formatted;
};

export const formatCurrencyValue = (
  amount: number,
  currencyCode: string = 'COP',
  language: string = 'en',
  customPrecisions?: CurrencyPrecisionMap,
): string => {
  const precision = getCurrencyPrecision(currencyCode, customPrecisions);
  const rounded = roundToPrecision(amount, precision);
  const isNegative = rounded < 0;
  const absRounded = Math.abs(rounded);
  const { thousandSeparator, decimalSeparator } = getLocaleSeparators(language);

  if (precision === 0) {
    const intFormatted = addThousandSeparators(
      absRounded.toString(),
      thousandSeparator,
    );
    return isNegative ? `-${intFormatted}` : intFormatted;
  }

  const [intPart, fracPart = ''] = absRounded.toFixed(precision).split('.');
  const formattedInt = addThousandSeparators(intPart, thousandSeparator);
  const combined =
    fracPart.length > 0
      ? `${formattedInt}${decimalSeparator}${fracPart}`
      : formattedInt;

  return isNegative ? `-${combined}` : combined;
};

export const formatCurrency = (
  amount: number,
  currencyCode: string = 'COP',
  language: string = 'en',
  customPrecisions?: CurrencyPrecisionMap,
): string => {
  const symbol = getCurrencySymbol(currencyCode);
  return `${symbol} ${formatCurrencyValue(amount, currencyCode, language, customPrecisions)}`;
};

export const formatAmountForInput = (
  value: number,
  currencyCode: string = 'COP',
  language: string = 'en',
  options?: CurrencyInputOptions,
): string => {
  if (!Number.isFinite(value)) {
    return '';
  }
  const precision = getCurrencyPrecision(
    currencyCode,
    options?.customPrecisions,
  );
  const rounded = roundToPrecision(Math.abs(value), precision);
  const isNegative =
    Boolean(options?.allowNegative) && value < 0 && rounded > 0;
  const { thousandSeparator, decimalSeparator } = getLocaleSeparators(language);

  if (precision === 0) {
    const intFormatted = addThousandSeparators(
      rounded.toString(),
      thousandSeparator,
    );
    return isNegative ? `-${intFormatted}` : intFormatted;
  }

  const [intPart, fracPart = ''] = rounded.toFixed(precision).split('.');
  const formattedInt = addThousandSeparators(intPart, thousandSeparator);
  const trimmedFrac = fracPart.replace(/0+$/, '');
  const combined =
    trimmedFrac.length > 0
      ? `${formattedInt}${decimalSeparator}${trimmedFrac}`
      : formattedInt;

  return isNegative ? `-${combined}` : combined;
};

const isValidThousandGrouped = (
  text: string,
  thousandSeparator: string,
): boolean => {
  const escaped = thousandSeparator.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`^\\d{1,3}(?:${escaped}\\d{3})+$`);
  return pattern.test(text);
};

const normalizeSpanishDecimalDot = (
  unsignedText: string,
  precision: number,
): string => {
  if (unsignedText.includes(',') || !unsignedText.includes('.')) {
    return unsignedText;
  }

  if (unsignedText.endsWith('.')) {
    const beforeDot = unsignedText.slice(0, -1);
    if (/^[\d.]*$/.test(beforeDot) && !beforeDot.includes('.')) {
      return `${beforeDot},`;
    }
    if (isValidThousandGrouped(beforeDot, '.')) {
      return `${beforeDot},`;
    }
  }

  const dotCount = (unsignedText.match(/\./g) || []).length;
  if (dotCount === 1) {
    const [left, right] = unsignedText.split('.');
    if (
      /^\d*$/.test(left) &&
      /^\d+$/.test(right) &&
      (right.length !== 3 || left === '' || right.length <= precision)
    ) {
      if (right.length === 3 && left.length >= 1 && left.length <= 3) {
        return unsignedText;
      }
      return `${left},${right}`;
    }
  }

  return unsignedText;
};

interface AnalyzedInput {
  isNegative: boolean;
  intDigits: string;
  fracDigits: string;
  hasDecimalSeparator: boolean;
  numericValue: number;
  isEmpty: boolean;
  isOnlyMinus: boolean;
}

const analyzeCurrencyInput = (
  rawText: string,
  currencyCode: string,
  language: string,
  options?: CurrencyInputOptions,
):
  | { ok: true; data: AnalyzedInput }
  | { ok: false; error: CurrencyInputError } => {
  const trimmed = rawText.trim();
  const allowNegative = Boolean(options?.allowNegative);
  const isNegative = trimmed.startsWith('-');

  if (isNegative && !allowNegative) {
    return { ok: false, error: 'invalid_format' };
  }

  const unsignedText = isNegative ? trimmed.slice(1).trim() : trimmed;

  if (unsignedText === '') {
    return {
      ok: true,
      data: {
        isNegative,
        intDigits: '',
        fracDigits: '',
        hasDecimalSeparator: false,
        numericValue: 0,
        isEmpty: !isNegative,
        isOnlyMinus: isNegative,
      },
    };
  }

  const precision = getCurrencyPrecision(
    currencyCode,
    options?.customPrecisions,
  );
  const { thousandSeparator, decimalSeparator } = getLocaleSeparators(language);

  if (precision === 0) {
    if (unsignedText.includes(decimalSeparator)) {
      return { ok: false, error: 'decimals_not_allowed' };
    }

    if (thousandSeparator === '.' && unsignedText.includes('.')) {
      if (!isValidThousandGrouped(unsignedText, '.')) {
        return { ok: false, error: 'decimals_not_allowed' };
      }
    }

    const withoutThousands = unsignedText.split(thousandSeparator).join('');
    if (!/^\d+$/.test(withoutThousands)) {
      return { ok: false, error: 'invalid_format' };
    }

    const parsed = parseInt(withoutThousands, 10);
    const signed = isNegative && parsed !== 0 ? -parsed : parsed;
    return {
      ok: true,
      data: {
        isNegative,
        intDigits: withoutThousands,
        fracDigits: '',
        hasDecimalSeparator: false,
        numericValue: signed,
        isEmpty: false,
        isOnlyMinus: false,
      },
    };
  }

  const normalizedText =
    language === 'es'
      ? normalizeSpanishDecimalDot(unsignedText, precision)
      : unsignedText;

  const sepCount = normalizedText.split(decimalSeparator).length - 1;
  if (sepCount > 1) {
    return { ok: false, error: 'invalid_format' };
  }

  const hasDecimalSeparator = sepCount === 1;
  const [rawIntPart, rawFracPart = ''] = normalizedText.split(decimalSeparator);

  if (hasDecimalSeparator && rawFracPart !== '' && !/^\d+$/.test(rawFracPart)) {
    return { ok: false, error: 'invalid_format' };
  }

  if (rawFracPart.length > precision) {
    return { ok: false, error: 'too_many_decimals' };
  }

  const intDigits = rawIntPart.split(thousandSeparator).join('');
  if (intDigits !== '' && !/^\d+$/.test(intDigits)) {
    return { ok: false, error: 'invalid_format' };
  }

  if (intDigits === '' && rawFracPart === '' && !hasDecimalSeparator) {
    return { ok: false, error: 'invalid_format' };
  }

  const numericString = `${intDigits || '0'}${rawFracPart ? `.${rawFracPart}` : ''}`;
  const parsed = parseFloat(numericString);
  if (Number.isNaN(parsed)) {
    return { ok: false, error: 'invalid_format' };
  }

  const signed = isNegative && parsed !== 0 ? -parsed : parsed;
  return {
    ok: true,
    data: {
      isNegative,
      intDigits,
      fracDigits: rawFracPart,
      hasDecimalSeparator,
      numericValue: signed,
      isEmpty: false,
      isOnlyMinus: false,
    },
  };
};

export const parseCurrencyInput = (
  rawText: string,
  currencyCode: string = 'COP',
  language: string = 'en',
  options?: CurrencyInputOptions,
): CurrencyInputParseResult => {
  const result = analyzeCurrencyInput(rawText, currencyCode, language, options);
  if (!result.ok) {
    return {
      value: null,
      isValid: false,
      errorReason: result.error,
    };
  }

  return {
    value: result.data.numericValue,
    isValid: true,
  };
};

export const processCurrencyInput = (
  rawText: string,
  previousDisplay: string,
  currencyCode: string = 'COP',
  language: string = 'en',
  options?: CurrencyInputOptions,
): CurrencyInputProcessResult => {
  const result = analyzeCurrencyInput(rawText, currencyCode, language, options);
  if (!result.ok) {
    const prevParsed = parseCurrencyInput(
      previousDisplay,
      currencyCode,
      language,
      options,
    );
    return {
      displayValue: previousDisplay,
      numericValue: prevParsed.value ?? 0,
      isValid: false,
      errorReason: result.error,
    };
  }

  const {
    isNegative,
    intDigits,
    fracDigits,
    hasDecimalSeparator,
    numericValue,
    isEmpty,
    isOnlyMinus,
  } = result.data;

  if (isEmpty) {
    return {
      displayValue: '',
      numericValue: 0,
      isValid: true,
    };
  }

  if (isOnlyMinus) {
    return {
      displayValue: '-',
      numericValue: 0,
      isValid: true,
    };
  }

  const { thousandSeparator, decimalSeparator } = getLocaleSeparators(language);
  const normalizedInt =
    intDigits === ''
      ? hasDecimalSeparator
        ? '0'
        : ''
      : intDigits.replace(/^0+(?=\d)/, '');
  const formattedInt = addThousandSeparators(normalizedInt, thousandSeparator);
  const unsignedDisplay = hasDecimalSeparator
    ? `${formattedInt}${decimalSeparator}${fracDigits}`
    : formattedInt;
  const displayValue = isNegative ? `-${unsignedDisplay}` : unsignedDisplay;

  return {
    displayValue,
    numericValue,
    isValid: true,
  };
};
