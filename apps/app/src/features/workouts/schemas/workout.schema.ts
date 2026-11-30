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
			}),
		}),
	),
});
export type WorkoutDetail = z.infer<typeof workoutDetailSchema>;
export type Samples = NonNullable<WorkoutDetail["route"]>["samples"];
