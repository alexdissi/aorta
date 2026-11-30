import { z } from "zod/mini";
import {
	type HealthProvider,
	healthProviderSchema,
	type Methods,
	methodsSchema,
	type Passkey,
	passkeySchema,
	type Session,
	sessionSchema,
} from "#/features/account/schemas/account.schema";
import {
	type Ceremony,
	ceremonySchema,
	type User,
	userSchema,
} from "#/features/auth/schemas/auth.schema";
import { apiDelete, apiGet, apiPatch, apiPost, apiRaw } from "#/lib/api";

export function getMethods(): Promise<Methods> {
	return apiGet("/auth/methods", methodsSchema);
}

export function listPasskeys(): Promise<Passkey[]> {
	return apiGet("/auth/passkeys", z.array(passkeySchema));
}

export function passkeyAdd(): Promise<Ceremony> {
	return apiPost("/auth/passkeys", undefined, ceremonySchema);
}

export async function passkeyAddFinish(flowId: string, credential: string): Promise<void> {
	await apiRaw("POST", "/auth/passkeys/finish", {
		query: { flow_id: flowId },
		rawBody: credential,
	});
}

export function deletePasskey(id: string): Promise<void> {
	return apiDelete(`/auth/passkeys/${id}`);
}

export function listSessions(): Promise<Session[]> {
	return apiGet("/auth/sessions", z.array(sessionSchema));
}

export function revokeSession(id: string): Promise<void> {
	return apiDelete(`/auth/sessions/${id}`);
}

export function revokeOtherSessions(): Promise<void> {
	return apiDelete("/auth/sessions");
}

export async function changePassword(input: {
	current_password: string;
	new_password: string;
}): Promise<void> {
	await apiRaw("PUT", "/auth/password", { body: input });
}

export function unlinkGoogle(): Promise<void> {
	return apiDelete("/auth/oauth/google");
}

export function updateProfile(input: {
	display_name?: string;
	locale?: string;
	timezone?: string;
}): Promise<User> {
	return apiPatch("/me", input, userSchema);
}

export function deleteAccount(): Promise<void> {
	return apiDelete("/me");
}

export function listHealthProviders(): Promise<HealthProvider[]> {
	return apiGet("/connections/providers", z.array(healthProviderSchema));
}

export function disconnectHealth(id: string): Promise<void> {
	return apiDelete(`/connections/${id}`);
}

export const GOOGLE_LINK_URL = "/api/auth/oauth/google/start?intent=link";
export const healthConnectUrl = (provider: string) => `/api/connections/${provider}/start`;
