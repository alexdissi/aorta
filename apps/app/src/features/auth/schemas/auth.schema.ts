import { z } from "zod/mini";
import { m } from "#/paraglide/messages.js";

export const userSchema = z.object({
	id: z.string(),
	email: z.string(),
	email_verified: z.boolean(),
	display_name: z.string(),
	avatar_url: z.nullable(z.string()),
	locale: z.string(),
	created_at: z.string(),
	birth_date: z.nullable(z.string()),
	sex: z.nullable(z.enum(["female", "male"])),
	goals: z.object({
		sleep_minutes: z.number(),
		bedtime: z.nullable(z.string()),
		steps: z.number(),
		zone_minutes: z.number(),
	}),
	onboarded: z.boolean(),
	timezone: z.string(),
	dashboard: z.optional(
		z.nullable(z.array(z.object({ kind: z.string(), size: z.enum(["s", "w", "m", "l"]) }))),
	),
});
export type User = z.infer<typeof userSchema>;

export const flowSchema = z.object({ flow_id: z.string() });

export const ceremonySchema = z.object({
	flow_id: z.string(),
	options: z.unknown(),
});
export type Ceremony = z.infer<typeof ceremonySchema>;

export const sessionOutputSchema = z.object({ expires_at: z.string() });

export const providersSchema = z.object({ providers: z.array(z.string()) });

export const emailField = z.email({ error: () => m.err_email() });
export const passwordField = z
	.string()
	.check(
		z.minLength(10, { error: () => m.err_password_min() }),
		z.maxLength(128, { error: () => m.err_password_max() }),
	);
export const nameField = z.string().check(z.maxLength(100, { error: () => m.err_name_max() }));
export const otpField = z.string().check(z.length(6, { error: () => m.err_code() }));

export const loginSearchSchema = z.object({
	redirect: z.catch(z.optional(z.string().check(z.maxLength(2000))), undefined),
	error: z.catch(z.optional(z.string().check(z.maxLength(64))), undefined),
});
