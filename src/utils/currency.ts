/**
 * Currency utilities for precise Indian Rupee (INR) arithmetic and formatting.
 * Uses integer paise arithmetic to avoid JavaScript floating point errors.
 */

export const PAISE_MULTIPLIER = 100;

export function toPaise(rupees: number): number {
  if (isNaN(rupees) || !isFinite(rupees)) return 0;
  return Math.round(rupees * PAISE_MULTIPLIER);
}

export function fromPaise(paise: number): number {
  if (isNaN(paise) || !isFinite(paise)) return 0;
  return paise / PAISE_MULTIPLIER;
}

export function roundCurrency(amount: number): number {
  return fromPaise(toPaise(amount));
}

export function addCurrency(...amounts: number[]): number {
  const sumPaise = amounts.reduce((acc, curr) => acc + toPaise(curr), 0);
  return fromPaise(sumPaise);
}

export function subtractCurrency(minuend: number, ...subtrahends: number[]): number {
  const totalSubtrahendPaise = subtrahends.reduce((acc, curr) => acc + toPaise(curr), 0);
  return fromPaise(toPaise(minuend) - totalSubtrahendPaise);
}

export function multiplyCurrency(amount: number, factor: number): number {
  const paise = toPaise(amount);
  return fromPaise(Math.round(paise * factor));
}

/**
 * Formats a number according to the Indian Rupee numbering system (e.g., ₹1,00,000.00).
 */
export function formatINR(
  amount: number | null | undefined,
  options?: {
    showSymbol?: boolean;
    showPaise?: boolean;
    useAbs?: boolean;
  }
): string {
  if (amount === null || amount === undefined || isNaN(amount)) {
    return options?.showSymbol !== false ? '₹0.00' : '0.00';
  }

  const rounded = roundCurrency(amount);
  const isNegative = rounded < 0;
  const absValue = options?.useAbs ? Math.abs(rounded) : rounded;
  const positiveVal = Math.abs(absValue);

  const parts = positiveVal.toFixed(2).split('.');
  let integerPart = parts[0];
  const decimalPart = parts[1];

  // Indian numbering format: 3 digits from right, then groups of 2 digits
  let lastThree = integerPart.substring(integerPart.length - 3);
  const otherNumbers = integerPart.substring(0, integerPart.length - 3);
  if (otherNumbers !== '') {
    lastThree = ',' + lastThree;
  }
  const formattedInteger = otherNumbers.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + lastThree;

  const showPaise = options?.showPaise !== false;
  const valueString = showPaise ? `${formattedInteger}.${decimalPart}` : formattedInteger;
  const symbol = options?.showSymbol !== false ? '₹' : '';

  if (isNegative && !options?.useAbs) {
    return `-${symbol}${valueString}`;
  }
  return `${symbol}${valueString}`;
}

/**
 * Converts Indian Rupee amounts into words (e.g. "One Lakh Forty Thousand Rupees Only").
 */
export function numberToWordsINR(amount: number): string {
  const abs = Math.abs(roundCurrency(amount));
  if (abs === 0) return 'Zero Rupees Only';

  const [rupeeStr, paiseStr] = abs.toFixed(2).split('.');
  const rupeeNum = parseInt(rupeeStr, 10);
  const paiseNum = parseInt(paiseStr, 10);

  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen'
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  function convertTwoDigits(num: number): string {
    if (num === 0) return '';
    if (num < 20) return ones[num];
    const rem = num % 10;
    return tens[Math.floor(num / 10)] + (rem > 0 ? ' ' + ones[rem] : '');
  }

  function convertThreeDigits(num: number): string {
    if (num === 0) return '';
    const hundred = Math.floor(num / 100);
    const rest = num % 100;
    let res = '';
    if (hundred > 0) {
      res += ones[hundred] + ' Hundred';
      if (rest > 0) res += ' and ';
    }
    if (rest > 0) {
      res += convertTwoDigits(rest);
    }
    return res;
  }

  let words = '';
  let crore = Math.floor(rupeeNum / 10000000);
  let remAfterCrore = rupeeNum % 10000000;
  let lakh = Math.floor(remAfterCrore / 100000);
  let remAfterLakh = remAfterCrore % 100000;
  let thousand = Math.floor(remAfterLakh / 1000);
  let remainder = remAfterLakh % 1000;

  if (crore > 0) {
    words += convertTwoDigits(crore) + ' Crore ';
  }
  if (lakh > 0) {
    words += convertTwoDigits(lakh) + ' Lakh ';
  }
  if (thousand > 0) {
    words += convertTwoDigits(thousand) + ' Thousand ';
  }
  if (remainder > 0) {
    words += convertThreeDigits(remainder) + ' ';
  }

  words = words.trim();
  if (words === '') {
    words = 'Zero';
  }
  words += ' Rupees';

  if (paiseNum > 0) {
    words += ' and ' + convertTwoDigits(paiseNum) + ' Paise';
  }

  return words + ' Only';
}
