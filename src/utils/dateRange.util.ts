// ============================================================================
// Shared Date Range Utilities (Local Calendar Safe - Lao Timezone)
// Handles Today, Yesterday, Rolling Ranges & Exact Single-Day Pickers
// ============================================================================

export type DateRangePreset =
  | "today"
  | "yesterday"
  | "week"
  | "month"
  | "custom"
  | "all";

/**
 * Formats a Date into local YYYY-MM-DD for HTML date inputs.
 */
export function toLocalDateInputValue(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Parses a YYYY-MM-DD string into local [startOfDay, startOfNextDay).
 */
export function parseLocalDateBounds(
  dateStr?: string | null
): { start: Date; end: Date } | null {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split("-").map(Number);
  const start = new Date(y, m - 1, d, 0, 0, 0, 0);
  if (Number.isNaN(start.getTime())) return null;
  const end = new Date(y, m - 1, d + 1, 0, 0, 0, 0);
  return { start, end };
}

/**
 * Resolves inclusive start and exclusive end Date bounds in local calendar time.
 */
export function getDateRangeBounds(
  range: DateRangePreset,
  options?: {
    customDate?: string;
    weekLookbackDays?: number;
    monthMode?: "calendar_month" | "rolling_30_days";
  }
): { start?: Date; end?: Date } {
  if (range === "all") return {};

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);

  if (range === "today") {
    return { start: todayStart };
  }

  if (range === "yesterday") {
    const yesterdayStart = new Date(todayStart);
    yesterdayStart.setDate(yesterdayStart.getDate() - 1);
    return { start: yesterdayStart, end: todayStart };
  }

  if (range === "custom") {
    const parsed = parseLocalDateBounds(options?.customDate);
    return parsed || { start: todayStart };
  }

  if (range === "week") {
    const lookback = options?.weekLookbackDays ?? 6;
    const start = new Date(todayStart);
    start.setDate(start.getDate() - lookback);
    return { start };
  }

  // month (rolling_30_days = today + 29 prior days = 30 calendar days total)
  if (options?.monthMode === "rolling_30_days") {
    const start = new Date(todayStart);
    start.setDate(start.getDate() - 29);
    return { start };
  }

  return { start: new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0) };
}
