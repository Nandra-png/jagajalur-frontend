/** Trip date rules shared by the API route and its tests. */

const MAX_TRIP_DAYS = 30;

/** True only for a real calendar date in YYYY-MM-DD form. */
export function isRealDate(iso: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return false;
  const [, y, m, d] = match;
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  return (
    date.getUTCFullYear() === Number(y) &&
    date.getUTCMonth() === Number(m) - 1 &&
    date.getUTCDate() === Number(d)
  );
}

function daysBetween(fromIso: string, toIso: string): number {
  const from = Date.parse(`${fromIso}T00:00:00Z`);
  const to = Date.parse(`${toIso}T00:00:00Z`);
  return Math.round((to - from) / 86_400_000);
}

/**
 * Returns a field-keyed error, or null when the range is acceptable.
 * `todayIso` is injected so the caller controls the WIB reference date.
 */
export function validateTripDates(
  startDate: string,
  endDate: string,
  todayIso: string
): { start_date?: string; end_date?: string } | null {
  if (!isRealDate(startDate)) {
    return { start_date: "Tanggal naik tidak valid." };
  }
  if (!isRealDate(endDate)) {
    return { end_date: "Tanggal turun tidak valid." };
  }
  if (startDate < todayIso) {
    return { start_date: "Tanggal naik tidak boleh sebelum hari ini." };
  }
  const span = daysBetween(startDate, endDate);
  if (span < 0) {
    return { end_date: "Tanggal turun tidak boleh sebelum tanggal naik." };
  }
  if (span > MAX_TRIP_DAYS) {
    return { end_date: `Rombongan maksimal ${MAX_TRIP_DAYS} hari.` };
  }
  return null;
}
