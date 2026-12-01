import type { DateRange } from "#/features/health/services/healthApi";
import { addDays, todayIn } from "#/utils/dates";
import type { Period } from "../schemas/list.schema";

export function periodRange(timeZone: string, period: Period | string): DateRange {
	const to = todayIn(timeZone);
	return { from: addDays(to, -(Number(period) - 1)), to };
}
