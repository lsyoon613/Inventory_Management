export const NO_ACQUISITION_DATE = '__NO_ACQUISITION_DATE__';

function validYear(year: string): string | null {
  const value = Number(year);
  return Number.isInteger(value) && value >= 1900 && value <= 2100 ? year : null;
}

/** Google Sheets / Excel serial date (days since 1899-12-30) -> year. */
function yearFromSerial(value: number): string | null {
  if (!Number.isFinite(value) || value < 1000 || value > 2958465) return null;
  const date = new Date(Date.UTC(1899, 11, 30) + Math.round(value) * 86400000);
  const year = date.getUTCFullYear();
  return year >= 1900 && year <= 2100 ? String(year) : null;
}

/**
 * Extracts the 4-digit acquisition year from the 취득일자 value regardless of the
 * format entered in the sheet (2024-03-01, 2024. 3. 1., 2024년 3월 1일, 20240301,
 * date serial number, or a plain year). Returns null when there is no usable date.
 */
export function acquisitionYearOf(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    if (Number.isInteger(value) && value >= 1900 && value <= 2100) return String(value);
    return yearFromSerial(value);
  }

  const text = String(value).trim();
  if (!text) return null;

  const compact = text.match(/^((?:19|20)\d{2})(\d{4})$/);
  if (compact) return validYear(compact[1]);

  const anyYear = text.match(/(?:^|\D)((?:19|20)\d{2})(?:\D|$)/);
  if (anyYear) return validYear(anyYear[1]);

  const numeric = Number(text.replace(/,/g, ''));
  if (Number.isFinite(numeric)) {
    if (Number.isInteger(numeric) && numeric >= 1900 && numeric <= 2100) return String(numeric);
    return yearFromSerial(numeric);
  }
  return null;
}
