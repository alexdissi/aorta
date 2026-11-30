import type { z } from "zod/mini";
import { m } from "#/paraglide/messages.js";

const BASE = "/api";

const MESSAGES: Record<string, () => string> = {
	invalid_credentials: m.api_invalid_credentials,
	invalid_code: m.api_invalid_code,
	weak_password: m.api_weak_password,
	too_many_attempts: m.api_too_many_attempts,
	reauth_required: m.api_reauth_required,
	last_method: m.api_last_method,
	passkey_failed: m.api_passkey_failed,
	passkey_not_found: m.api_passkey_not_found,
	session_not_found: m.api_session_not_found,
	wrong_password: m.api_wrong_password,
	provider_not_linked: m.api_provider_not_linked,
	rate_limited: m.api_rate_limited,
	validation_failed: m.api_validation_failed,
};

export class APIError extends Error {
	status: number;
	code?: string;
	fields?: Record<string, string>;

	constructor(message: string, status: number, code?: string, fields?: Record<string, string>) {
		super(message);
		this.name = "APIError";
		this.status = status;
		this.code = code;
		this.fields = fields;
	}
}

class NetworkError extends Error {
	constructor(cause: unknown) {
		super(m.api_network());
		this.name = "NetworkError";
		this.cause = cause;
	}
}

class ValidationError extends Error {
	zodError: z.core.$ZodError;

	constructor(zodError: z.core.$ZodError) {
		super(m.api_unexpected());
		this.name = "ValidationError";
		this.zodError = zodError;
	}
}

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

type RequestOpts = {
	query?: Record<string, string>;
	rawBody?: string;
	signal?: AbortSignal;
};

type ErrorBody = { error?: string; code?: string; fields?: Record<string, string> };

async function request(
	method: Method,
	path: string,
	body?: unknown,
	opts?: RequestOpts,
): Promise<Response> {
	const headers: Record<string, string> = {};
	let payload: string | undefined = opts?.rawBody;
	if (payload === undefined && body !== undefined) payload = JSON.stringify(body);
	if (payload !== undefined) headers["Content-Type"] = "application/json";
	const query = opts?.query ? `?${new URLSearchParams(opts.query)}` : "";

	let res: Response;
	try {
		res = await fetch(`${BASE}${path}${query}`, {
			method,
			headers,
			body: payload,
			credentials: "same-origin",
			signal: opts?.signal,
		});
	} catch (cause) {
		throw new NetworkError(cause);
	}

	if (!res.ok) {
		const error = (await res.json().catch(() => null)) as ErrorBody | null;
		const code = error?.code;
		throw new APIError(
			((code && MESSAGES[code]?.()) || error?.error) ?? res.statusText,
			res.status,
			code,
			error?.fields,
		);
	}
	return res;
}

async function parseBody<T>(res: Response, schema: z.ZodMiniType<T>): Promise<T> {
	const result = schema.safeParse(await res.json());
	if (!result.success) throw new ValidationError(result.error);
	return result.data;
}

export async function apiGet<T>(
	path: string,
	schema: z.ZodMiniType<T>,
	opts?: RequestOpts,
): Promise<T> {
	return parseBody(await request("GET", path, undefined, opts), schema);
}

const withBody =
	(method: Method) =>
	async <T>(
		path: string,
		body: unknown,
		schema: z.ZodMiniType<T>,
		opts?: RequestOpts,
	): Promise<T> =>
		parseBody(await request(method, path, body, opts), schema);

export const apiPost = withBody("POST");
export const apiPatch = withBody("PATCH");
export const apiPut = withBody("PUT");

export async function apiDelete(path: string): Promise<void> {
	await request("DELETE", path);
}

export function apiRaw(
	method: Method,
	path: string,
	opts?: RequestOpts & { body?: unknown },
): Promise<Response> {
	return request(method, path, opts?.body, opts);
}
