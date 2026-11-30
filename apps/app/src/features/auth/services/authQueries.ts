import { type QueryClient, queryOptions } from "@tanstack/react-query";

import { STALE_TIME } from "#/config/staleTime";
import { toast } from "#/lib/toast";
import { getMe, getProviders, logout } from "./authApi";

export const authKeys = {
	all: ["auth"] as const,
	me: () => [...authKeys.all, "me"] as const,
	providers: () => [...authKeys.all, "providers"] as const,
};

export const meQuery = () =>
	queryOptions({
		queryKey: authKeys.me(),
		queryFn: getMe,
		retry: false,
	});

export const providersQuery = () =>
	queryOptions({
		queryKey: authKeys.providers(),
		queryFn: getProviders,
		staleTime: STALE_TIME.LONG,
	});

export const logoutMutation = (qc: QueryClient) => ({
	mutationFn: logout,
	onSuccess: () => {
		qc.clear();
		window.location.assign("/app/auth/login");
	},
	onError: (err: Error) => toast.error(err.message),
});
