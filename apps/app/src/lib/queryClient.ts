import {
	MutationCache,
	QueryCache,
	QueryClient,
	type QueryExecuteOptions,
	type QueryKey,
} from "@tanstack/react-query";

import { STALE_TIME } from "#/config/staleTime";
import { APIError } from "#/lib/api";

const MAX_QUERY_RETRIES = 1;

function shouldRetryQuery(failureCount: number, error: Error): boolean {
	const isClientError = error instanceof APIError && error.status >= 400 && error.status < 500;
	return failureCount < MAX_QUERY_RETRIES && !isClientError;
}

function redirectOn401(error: unknown) {
	if (typeof window === "undefined" || !(error instanceof APIError) || error.status !== 401) {
		return;
	}
	const { pathname, search } = window.location;
	if (pathname.startsWith("/app/auth")) return;
	const here = pathname.replace(/^\/app/, "") + search;
	const target = here === "/" || here === "" ? "" : `?redirect=${encodeURIComponent(here)}`;
	window.location.assign(`/app/auth/login${target}`);
}

export function getContext() {
	return {
		queryClient: new QueryClient({
			defaultOptions: {
				queries: { retry: shouldRetryQuery, staleTime: STALE_TIME.DEFAULT },
				mutations: { retry: 0 },
			},
			queryCache: new QueryCache({ onError: redirectOn401 }),
			mutationCache: new MutationCache({ onError: redirectOn401 }),
		}),
	};
}

type LoaderQuery<TData, TKey extends QueryKey> = QueryExecuteOptions<
	TData,
	Error,
	TData,
	TData,
	TKey
>;

export function loadQuery<TData, TKey extends QueryKey>(
	queryClient: QueryClient,
	options: LoaderQuery<TData, TKey>,
): Promise<TData> {
	return queryClient.query({ ...options, staleTime: "static" });
}
