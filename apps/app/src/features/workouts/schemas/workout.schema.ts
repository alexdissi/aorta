import { z } from "zod/mini";
import { workoutSchema } from "#/features/health/schemas/health.schema";

const n = z.nullable(z.number());

export const workoutDetailSchema = z.extend(workoutSchema, {
	end: z.string(),
	steps: n,
	max_hr: n,
	has_gps: z.boolean(),
	elevation_gain_m: n,
	splits: z.array(z.object({ distance_m: z.number(), active_seconds: z.number() })),
	zones: z.nullable(
		z.object({ light: z.number(), moderate: z.number(), vigorous: z.number(), peak: z.number() }),
	),
	route_status: z.nullable(z.enum(["ready", "unavailable"])),
	best_efforts: z.optional(
		z.array(
			z.object({ name: z.string(), distance_m: z.number(), seconds: z.number(), pr_rank: n }),
		),
	),
	gear: z.optional(z.nullable(z.object({ name: z.string(), distance_km: z.number() }))),
	avg_cadence: z.optional(n),
	relative_effort: z.optional(n),
	perceived_exertion: z.optional(n),
	description: z.optional(z.nullable(z.string())),
	sources: z.optional(z.number()),
	route: z.nullable(
		z.object({
			polyline: z.string(),
			samples: z.object({
				t: z.array(z.number()),
				d: z.array(z.number()),
				hr: z.array(n),
				alt: z.array(n),
				lat: z.optional(z.array(n)),
				lng: z.optional(z.array(n)),
				cad: z.optional(z.array(n)),
			}),
		}),
	),
});
export type WorkoutDetail = z.infer<typeof workoutDetailSchema>;
export type Samples = NonNullable<WorkoutDetail["route"]>["samples"];
