import { z } from "zod/mini";

const n = z.nullable(z.number());

export const stressDaySchema = z.object({
	date: z.string(),
	score: n,
	awake: n,
	sleep: n,
	peak: n,
	lowest: n,
	low_minutes: z.number(),
	medium_minutes: z.number(),
	high_minutes: z.number(),
	measured_minutes: z.number(),
	active_minutes: z.number(),
	bins: z.array(z.object({ score: n, state: z.enum(["rest", "sleep", "active", "none"]) })),
	resting_hr: z.optional(z.number()),
	max_hr: z.optional(z.number()),
});
export type StressDay = z.infer<typeof stressDaySchema>;

const normal = z.nullable(z.object({ mean: z.number(), lo: z.number(), hi: z.number() }));

export const stressTrendSchema = z.object({
	days: z.array(z.object({ date: z.string(), score: n, awake: n, sleep: n })),
	normals: z.object({ score: normal, awake: normal, sleep: normal }),
});
export type StressTrend = z.infer<typeof stressTrendSchema>;

export const STRESS_RANGES = ["7", "14", "30"] as const;
export const STRESS_METRICS = ["score", "awake", "sleep"] as const;
export type StressMetric = (typeof STRESS_METRICS)[number];
export const stressSearchSchema = z.object({
	metric: z.catch(z.optional(z.enum(STRESS_METRICS)), undefined),
	days: z.catch(
		z.pipe(
			z.transform((v: unknown) => (v == null ? undefined : String(v))),
			z.optional(z.enum(STRESS_RANGES)),
		),
		undefined,
	),
});

export type StressBand = "low" | "medium" | "high";
export const bandOfStress = (score: number): StressBand =>
	score <= 33 ? "low" : score <= 66 ? "medium" : "high";
export const STRESS_COLOR: Record<StressBand, string> = {
	low: "#4cb7a5",
	medium: "#f5b14c",
	high: "#e5484d",
};
