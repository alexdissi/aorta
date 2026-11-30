import { z } from "zod/mini";

export const methodsSchema = z.object({
	password: z.boolean(),
	passkeys: z.number(),
	providers: z.array(z.string()),
});
export type Methods = z.infer<typeof methodsSchema>;

export const passkeySchema = z.object({
	id: z.string(),
	name: z.string(),
	synced: z.boolean(),
	created_at: z.string(),
	last_used_at: z.nullable(z.string()),
});
export type Passkey = z.infer<typeof passkeySchema>;

export const sessionSchema = z.object({
	id: z.string(),
	method: z.string(),
	client: z.string(),
	ip_address: z.string(),
	user_agent: z.string(),
	created_at: z.string(),
	last_seen_at: z.string(),
	current: z.boolean(),
});
export type Session = z.infer<typeof sessionSchema>;

export const connectionSchema = z.object({
	id: z.string(),
	provider: z.string(),
	status: z.enum(["active", "reauth_required"]),
	scopes: z.array(z.string()),
	connected_at: z.string(),
	last_synced_at: z.nullable(z.string()),
	last_error: z.nullable(z.string()),
	syncing: z.boolean(),
	backfilled: z.boolean(),
});

export const healthProviderSchema = z.object({
	id: z.string(),
	name: z.string(),
	connection: z.nullable(connectionSchema),
});
export type HealthProvider = z.infer<typeof healthProviderSchema>;

export const settingsSearchSchema = z.object({
	linked: z.catch(z.optional(z.string().check(z.maxLength(64))), undefined),
	auth_error: z.catch(z.optional(z.string().check(z.maxLength(64))), undefined),
});
