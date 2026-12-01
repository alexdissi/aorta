import { z } from "zod/mini";

export const aiServerSchema = z.object({
	url: z.string(),
	connections: z.array(
		z.object({
			id: z.string(),
			client_name: z.string(),
			created_at: z.string(),
			last_used_at: z.nullable(z.string()),
		}),
	),
});
export type AiServer = z.infer<typeof aiServerSchema>;
export type AiConnection = AiServer["connections"][number];

export const consentSchema = z.object({
	client_name: z.string(),
	redirect_host: z.string(),
	verified: z.boolean(),
});
export type Consent = z.infer<typeof consentSchema>;

export const redirectSchema = z.object({ redirect_url: z.string() });

export const consentSearchSchema = z.object({
	request: z.catch(z.optional(z.string().check(z.maxLength(64))), undefined),
});
