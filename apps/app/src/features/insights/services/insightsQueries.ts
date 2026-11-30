import { queryOptions } from "@tanstack/react-query";
import { STALE_TIME } from "#/config/staleTime";
import { healthKeys } from "#/features/health/services/healthQueries";
import type { RangeDays } from "#/features/insights/schemas/insights.schema";
import { getActivityInsights, getRecoveryInsights, getSleepInsights } from "./insightsApi";

export const insightsKeys = {
	all: [...healthKeys.all, "insights"] as const,
	sleep: (days: RangeDays) => [...insightsKeys.all, "sleep", days] as const,
	recovery: (days: RangeDays) => [...insightsKeys.all, "recovery", days] as const,
	activity: (days: RangeDays) => [...insightsKeys.all, "activity", days] as const,
};

export const sleepInsightsQuery = (days: RangeDays) =>
	queryOptions({
		queryKey: insightsKeys.sleep(days),
		queryFn: () => getSleepInsights(days),
		staleTime: STALE_TIME.SHORT,
	});
export const recoveryInsightsQuery = (days: RangeDays) =>
	queryOptions({
		queryKey: insightsKeys.recovery(days),
		queryFn: () => getRecoveryInsights(days),
		staleTime: STALE_TIME.SHORT,
	});
export const activityInsightsQuery = (days: RangeDays) =>
	queryOptions({
		queryKey: insightsKeys.activity(days),
		queryFn: () => getActivityInsights(days),
		staleTime: STALE_TIME.SHORT,
	});
