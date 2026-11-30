import { z } from "zod/mini";
import {
	daySchema,
	type HealthDay,
	type ScoreDay,
	type SleepSession,
	scoreDaySchema,
	sleepSchema,
	type Workout,
	workoutSchema,
} from "#/features/health/schemas/health.schema";
import { apiGet, apiRaw } from "#/lib/api";

export type DateRange = { from: string; to: string };

export function listDays(r: DateRange): Promise<HealthDay[]> {
	return apiGet("/health/days", z.array(daySchema), { query: r });
}

export function listSleep(r: DateRange): Promise<SleepSession[]> {
	return apiGet("/health/sleep", z.array(sleepSchema), { query: r });
}

export function listWorkouts(r: DateRange): Promise<Workout[]> {
	return apiGet("/health/workouts", z.array(workoutSchema), { query: r });
}

export function listScores(r: DateRange): Promise<ScoreDay[]> {
	return apiGet("/scores", z.array(scoreDaySchema), { query: r });
}

export async function syncSource(connectionId: string): Promise<void> {
	await apiRaw("POST", `/connections/${connectionId}/sync`);
}
