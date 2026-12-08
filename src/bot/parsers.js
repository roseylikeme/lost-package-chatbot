/** Pulls structured values (tracking number, ZIP code) out of free text. */

// "EG" + 9 digits + 2-letter country code, e.g. EG100000001US. Spaces and dashes are tolerated.
const TRACKING_NUMBER = /\bEG[\s-]?(\d{9})[\s-]?([A-Z]{2})\b/i;
// Any long-ish token containing a digit: the customer tried, but got the format wrong.
const TRACKING_ATTEMPT = /\b(?=[A-Z0-9-]*\d)[A-Z0-9-]{6,}\b/i;
const ZIP_CODE = /\b(\d{5})\b/;

/** @returns {string|null} Normalized tracking number, or null if none is present. */
export function extractTrackingNumber(input) {
  const match = TRACKING_NUMBER.exec(input);
  return match ? `EG${match[1]}${match[2].toUpperCase()}` : null;
}

/** True when the text resembles a tracking number but does not match the format. */
export function looksLikeTrackingAttempt(input) {
  return TRACKING_ATTEMPT.test(input);
}

/** @returns {string|null} */
export function extractZip(input) {
  return ZIP_CODE.exec(input)?.[1] ?? null;
}
