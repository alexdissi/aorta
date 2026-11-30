import type { DateRange } from "#/features/health/services/healthApi";
import { addDays, todayIn } from "#/utils/dates";

export const TREND_DAYS = 14;

export function todayRanges(timeZone: string): {
	today: string;
	trend: DateRange;
	week: DateRange;
} {
	const today = todayIn(timeZone);
	return {
		today,
		trend: { from: addDays(today, -(TREND_DAYS - 1)), to: today },
		week: { from: addDays(today, -6), to: today },
	};
}
