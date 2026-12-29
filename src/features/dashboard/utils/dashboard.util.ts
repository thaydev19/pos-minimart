// ============================================================================
// Dashboard Utilities: Time Range Bucketing & Analytics Calculations
// ============================================================================

import { DashboardTimeRange } from "../types/dashboard.types";
import { getDateRangeBounds } from "@/utils/dateRange.util";

export function getDateBoundsForRange(
  range: DashboardTimeRange,
  customDate?: string
): { start: Date; end?: Date } {
  const { start, end } = getDateRangeBounds(range, {
    customDate,
    weekLookbackDays: 6,
    monthMode: "rolling_30_days",
  });
  return {
    start: start || new Date(new Date().setHours(0, 0, 0, 0)),
    end,
  };
}

export function getStartDateForRange(
  range: DashboardTimeRange,
  customDate?: string
): Date {
  return getDateBoundsForRange(range, customDate).start;
}

