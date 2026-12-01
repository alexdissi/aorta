import { z } from "zod/mini";
import { sleepPartsSchema } from "#/features/health/schemas/health.schema";
import { highlightSchema } from "./highlight.schema";

const n = z.nullable(z.number());
const s = z.nullable(z.string());
const band = z.nullable(z.tuple([z.number(), z.number()]));

export const RANGES = ["7", "14", "30", "90"] as const;
export type RangeDays = (typeof RANGES)[number];

export const rangeSearchSchema = z.object({
	days: z.catch(
		z.pipe(
			z.transform((v: unknown) => (v == null ? undefined : String(v))),
			z.optional(z.enum(RANGES)),
		),
		undefined,
	),
});

export const sleepInsightsSchema = z.object({
	goal_minutes: z.number(),
	nights: z.array(
		z.object({
			date: z.string(),
			asleep: n,
			awake: n,
			deep: n,
			rem: n,
			light: n,
			efficiency: n,
			score: n,
			parts: z.optional(sleepPartsSchema),
			partial: z.optional(z.boolean()),
			bed: s,
			wake: s,
		}),
	),
	avg_asleep: n,
	avg_bed: s,
	avg_wake: s,
	consistency_minutes: n,
	debt_7: z.number(),
	debt_nights: z.number(),
	bank_14: z.number(),
	suggested_bedtime: s,
	typical: z.object({
		asleep: band,
		deep: band,
		rem: band,
		light: band,
		awake: band,
		efficiency: band,
	}),
	highlights: z.array(highlightSchema),
});
export type SleepInsights = z.infer<typeof sleepInsightsSchema>;
export type NightInsight = SleepInsights["nights"][number];

export const recoveryInsightsSchema = z.object({
	days: z.array(z.object({ date: z.string(), recovery: n, sleep: n, effort: n })),
	average: n,
	high: z.number(),
	moderate: z.number(),
	low: z.number(),
	metrics: z.array(
		z.object({
			key: z.enum(["hrv", "resting_hr", "respiratory_rate", "spo2", "skin_temp"]),
			unit: z.string(),
			better: z.enum(["up", "down", "stable"]),
			points: z.array(z.object({ date: z.string(), value: n })),
			mean: n,
			lo: n,
			hi: n,
			latest: n,
			last_7: n,
			prev_7: n,
		}),
	),
	highlights: z.array(highlightSchema),
});
export type RecoveryInsights = z.infer<typeof recoveryInsightsSchema>;
export type MetricInsight = RecoveryInsights["metrics"][number];

export const activityInsightsSchema = z.object({
	goals: z.object({ steps: z.number(), zone_minutes: z.number() }),
	days: z.array(
		z.object({
			date: z.string(),
			steps: n,
			zone_minutes: n,
			active_kcal: n,
			distance_m: n,
			effort: n,
		}),
	),
	steps_7: n,
	zone_week: z.number(),
	zone_week_goal: z.number(),
	week_days_elapsed: z.number(),
	load_ratio: n,
	acute: n,
	chronic: n,
	workouts: z.array(
		z.object({
			id: z.string(),
			date: z.string(),
			start: z.string(),
			title: s,
			type: s,
			minutes: z.number(),
			distance_m: n,
			kcal: n,
			avg_hr: n,
			max_hr: n,
		}),
	),
	workout_count: z.number(),
	workout_minutes: z.number(),
	by_type: z.array(
		z.object({
			type: z.string(),
			title: z.string(),
			count: z.number(),
			minutes: z.number(),
			distance_m: n,
		}),
	),
	highlights: z.array(highlightSchema),
});
export type ActivityInsights = z.infer<typeof activityInsightsSchema>;
