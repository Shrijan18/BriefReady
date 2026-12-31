const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

// Matches Indian mobile numbers (10 digits starting 6-9, optional +91 or 0, optional space in the middle)
const INDIAN_MOBILE_REGEX = /(?<![\d+])(?:\+91[\s-]?|0)?[6-9]\d{4}\s?\d{5}(?!\d)/g;

// Matches international phone numbers starting with '+' (at least 7 digits total)
const INTERNATIONAL_PHONE_REGEX = /(?<!\w)\+\d(?:[\s-]?\d){6,14}(?!\d)/g;

function maskMatch(match: string): string {
  return "•".repeat(match.length);
}

/**
 * Replaces emails and phone numbers with bullet characters ('•') of the exact
 * same length so character indices in the original text remain unchanged.
 * Leaves budgets, ranges, and dates (e.g. 10000-20000, ₹25,000, 15-01-2027) intact.
 */
export function redactSensitiveInfo(text: string): string {
  return text
    .replace(EMAIL_REGEX, maskMatch)
    .replace(INDIAN_MOBILE_REGEX, maskMatch)
    .replace(INTERNATIONAL_PHONE_REGEX, maskMatch);
}
