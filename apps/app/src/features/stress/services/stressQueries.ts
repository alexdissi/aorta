import { queryOptions } from "@tanstack/react-query";
import { STALE_TIME } from "#/config/staleTime";
import { healthKeys } from "#/features/health/services/healthQueries";
import { apiGet } from "#/lib/api";
import { stressDaySchema, stressTrendSchema } from "../schemas/stress.schema";

export const stressDayQuery = () =>
	queryOptions({
		queryKey: [...healthKeys.all, "stress", "today"] as const,
		queryFn: () => apiGet("/stress", stressDaySchema),
		staleTime: STALE_TIME.SHORT,
	});

export const stressTrendQuery = (days: string) =>
	queryOptions({
		queryKey: [...healthKeys.all, "stress", "trend", days] as const,
		queryFn: () => apiGet("/stress/trend", stressTrendSchema, { query: { days } }),
		staleTime: STALE_TIME.SHORT,
	});
