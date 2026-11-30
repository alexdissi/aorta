import type { QueryClient } from "@tanstack/react-query";
import { redirect } from "@tanstack/react-router";

import type { User } from "#/features/auth/schemas/auth.schema";
import { meQuery } from "#/features/auth/services/authQueries";
import { APIError } from "#/lib/api";
import { loadQuery } from "#/lib/queryClient";

async function sessionUser(queryClient: QueryClient): Promise<User | null> {
	try {
		return await loadQuery(queryClient, meQuery());
	} catch (error) {
		if (error instanceof APIError && error.status === 401) return null;
		throw error;
	}
}

export async function requireAuth(
	queryClient: QueryClient,
	location: { href: string; authError?: string },
): Promise<{ user: User }> {
	const user = await sessionUser(queryClient);
	if (!user) {
		throw redirect({
			to: "/auth/login",
			search: {
				redirect: location.authError ? undefined : location.href,
				error: location.authError,
			},
		});
	}
	return { user };
}

export async function requireGuest(queryClient: QueryClient): Promise<void> {
	const user = await loadQuery(queryClient, meQuery()).catch(() => null);
	if (user) throw redirect({ to: "/" });
}
