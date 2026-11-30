import {
	type ActivityInsights,
	activityInsightsSchema,
	type RangeDays,
	type RecoveryInsights,
	recoveryInsightsSchema,
	type SleepInsights,
	sleepInsightsSchema,
} from "#/features/insights/schemas/insights.schema";
import { apiGet } from "#/lib/api";

export function getSleepInsights(days: RangeDays): Promise<SleepInsights> {
	return apiGet("/insights/sleep", sleepInsightsSchema, { query: { days } });
}

export function getRecoveryInsights(days: RangeDays): Promise<RecoveryInsights> {
	return apiGet("/insights/recovery", recoveryInsightsSchema, { query: { days } });
}

export function getActivityInsights(days: RangeDays): Promise<ActivityInsights> {
	return apiGet("/insights/activity", activityInsightsSchema, { query: { days } });
}
