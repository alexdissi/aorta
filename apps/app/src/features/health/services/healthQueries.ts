import { type QueryClient, queryOptions } from "@tanstack/react-query";
import { STALE_TIME } from "#/config/staleTime";
import { accountKeys } from "#/features/account/services/accountQueries";
import { toast } from "#/lib/toast";
import {
	type DateRange,
	listDays,
	listScores,
	listSleep,
	listWorkouts,
	syncSource,
} from "./healthApi";

export const healthKeys = {
	all: ["health"] as const,
	days: (r: DateRange) => [...healthKeys.all, "days", r.from, r.to] as const,
	sleep: (r: DateRange) => [...healthKeys.all, "sleep", r.from, r.to] as const,
	workouts: (r: DateRange) => [...healthKeys.all, "workouts", r.from, r.to] as const,
	scores: (r: DateRange) => [...healthKeys.all, "scores", r.from, r.to] as const,
};

export const daysQuery = (r: DateRange) =>
	queryOptions({
		queryKey: healthKeys.days(r),
		queryFn: () => listDays(r),
		staleTime: STALE_TIME.SHORT,
	});
export const sleepQuery = (r: DateRange) =>
	queryOptions({
		queryKey: healthKeys.sleep(r),
		queryFn: () => listSleep(r),
		staleTime: STALE_TIME.SHORT,
	});
export const workoutsQuery = (r: DateRange) =>
	queryOptions({
		queryKey: healthKeys.workouts(r),
		queryFn: () => listWorkouts(r),
		staleTime: STALE_TIME.SHORT,
	});
export const scoresQuery = (r: DateRange) =>
	queryOptions({
		queryKey: healthKeys.scores(r),
		queryFn: () => listScores(r),
		staleTime: STALE_TIME.SHORT,
	});

export const syncSourceMutation = (qc: QueryClient) => ({
	mutationFn: syncSource,
	onSuccess: () => qc.invalidateQueries({ queryKey: accountKeys.health() }),
	onError: (err: Error) => toast.error(err.message),
});
