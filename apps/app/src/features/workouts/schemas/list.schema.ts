import { z } from "zod/mini";

export const PERIODS = ["30", "90", "180", "365"] as const;
export type Period = (typeof PERIODS)[number];
export const SPORTS = [
	"all",
	"run",
	"walk",
	"ride",
	"swim",
	"racket",
	"strength",
	"other",
] as const;
export type SportFilter = (typeof SPORTS)[number];

const text = (v: unknown) => (v == null ? undefined : String(v));

export const workoutsSearchSchema = z.object({
	period: z.catch(z.pipe(z.transform(text), z.optional(z.enum(PERIODS))), undefined),
	sport: z.catch(z.pipe(z.transform(text), z.optional(z.enum(SPORTS))), undefined),
});
