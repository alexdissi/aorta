import { queryOptions } from "@tanstack/react-query";
import { STALE_TIME } from "#/config/staleTime";
import { healthKeys } from "#/features/health/services/healthQueries";
import { getWorkout } from "./workoutApi";

export const workoutQuery = (id: string) =>
	queryOptions({
		queryKey: [...healthKeys.all, "workout", id] as const,
		queryFn: () => getWorkout(id),
		staleTime: STALE_TIME.SHORT,
	});
