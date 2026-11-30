import { z } from "zod/mini";

const n = z.nullable(z.number());

export const daySchema = z.object({
	date: z.string(),
	steps: n,
	distance_m: n,
	zone_minutes: n,
	active_kcal: n,
	resting_hr: n,
	hrv_ms: n,
	respiratory_rate: n,
	spo2_percent: n,
});
export type HealthDay = z.infer<typeof daySchema>;

export const stageSchema = z.object({
	start: z.string(),
	end: z.string(),
	kind: z.enum(["light", "deep", "rem", "awake"]),
});

export const sleepSchema = z.object({
	id: z.string(),
	wake_day: z.string(),
	start: z.string(),
	end: z.string(),
	minutes_asleep: z.number(),
	minutes_awake: z.number(),
	minutes_light: z.number(),
	minutes_deep: z.number(),
	minutes_rem: z.number(),
	stages: z.array(stageSchema),
});
export type SleepSession = z.infer<typeof sleepSchema>;

export const workoutSchema = z.object({
	id: z.string(),
	date: z.string(),
	start: z.string(),
	end: z.string(),
	activity_type: z.nullable(z.string()),
	display_name: z.nullable(z.string()),
	active_seconds: n,
	distance_m: n,
	kcal: n,
	avg_hr: n,
});
export type Workout = z.infer<typeof workoutSchema>;

const driverSchema = z.object({ value: n, baseline: n });
export type Driver = z.infer<typeof driverSchema>;

export const sleepPartsSchema = z.nullable(
	z.object({
		duration: z.number(),
		deep: z.number(),
		rem: z.number(),
		continuity: z.number(),
		timing: n,
		wake_bouts: z.number(),
		timing_offset: n,
	}),
);
export type SleepParts = z.infer<typeof sleepPartsSchema>;

export const scoreDaySchema = z.object({
	date: z.string(),
	recovery: n,
	sleep: n,
	sleep_parts: z.optional(sleepPartsSchema),
	effort: n,
	minutes_asleep: n,
	hrv: driverSchema,
	resting_hr: driverSchema,
});
export type ScoreDay = z.infer<typeof scoreDaySchema>;
