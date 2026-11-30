import {
	type Ceremony,
	ceremonySchema,
	flowSchema,
	providersSchema,
	sessionOutputSchema,
	type User,
	userSchema,
} from "#/features/auth/schemas/auth.schema";
import { apiGet, apiPost, apiRaw } from "#/lib/api";
import { getLocale } from "#/paraglide/runtime.js";

export function getMe(): Promise<User> {
	return apiGet("/me", userSchema);
}

export async function getProviders(): Promise<string[]> {
	return (await apiGet("/auth/providers", providersSchema)).providers;
}

export async function logout(): Promise<void> {
	await apiRaw("POST", "/auth/logout");
}

export async function passwordLogin(input: { email: string; password: string }): Promise<void> {
	await apiPost("/auth/password/login", input, sessionOutputSchema);
}

export async function passwordRegister(input: {
	email: string;
	password: string;
}): Promise<string> {
	return (await apiPost("/auth/password/register", { ...input, locale: getLocale() }, flowSchema))
		.flow_id;
}

export async function passwordRegisterVerify(input: {
	flow_id: string;
	email: string;
	code: string;
}): Promise<void> {
	await apiPost("/auth/password/register/verify", input, sessionOutputSchema);
}

export async function passwordForgot(email: string): Promise<void> {
	await apiRaw("POST", "/auth/password/forgot", { body: { email } });
}

export async function passwordReset(input: {
	email: string;
	code: string;
	password: string;
}): Promise<void> {
	await apiPost("/auth/password/reset", input, sessionOutputSchema);
}

export async function passkeyRegister(email: string): Promise<void> {
	await apiRaw("POST", "/auth/passkey/register", { body: { email, locale: getLocale() } });
}

export function passkeyRegisterVerify(input: { email: string; code: string }): Promise<Ceremony> {
	return apiPost("/auth/passkey/register/verify", input, ceremonySchema);
}

export async function passkeyRegisterFinish(flowId: string, credential: string): Promise<void> {
	await apiRaw("POST", "/auth/passkey/register/finish", {
		query: { flow_id: flowId },
		rawBody: credential,
	});
}

export function passkeyLogin(): Promise<Ceremony> {
	return apiPost("/auth/passkey/login", undefined, ceremonySchema);
}

export async function passkeyLoginFinish(flowId: string, credential: string): Promise<void> {
	await apiRaw("POST", "/auth/passkey/login/finish", {
		query: { flow_id: flowId },
		rawBody: credential,
	});
}

export const GOOGLE_START_URL = "/api/auth/oauth/google/start";
