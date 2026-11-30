import { z } from "zod/mini";

export const highlightSchema = z.object({
	key: z.string(),
	tone: z.enum(["good", "warn", "neutral"]),
	values: z.record(z.string(), z.union([z.number(), z.string(), z.boolean()])),
});
export type Highlight = z.infer<typeof highlightSchema>;
