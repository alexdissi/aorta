import { type QueryClient, queryOptions } from "@tanstack/react-query";
import { disconnectAi, getAiServer, getConsent } from "./aiApi";

export const aiKeys = {
	all: ["ai"] as const,
	server: () => [...aiKeys.all, "server"] as const,
	consent: (id: string) => [...aiKeys.all, "consent", id] as const,
};

export const aiServerQuery = () =>
	queryOptions({ queryKey: aiKeys.server(), queryFn: getAiServer, refetchOnWindowFocus: true });

export const consentQuery = (id: string) =>
	queryOptions({
		queryKey: aiKeys.consent(id),
		queryFn: () => getConsent(id),
		retry: false,
		staleTime: Number.POSITIVE_INFINITY,
	});

export const disconnectAiMutation = (qc: QueryClient) => ({
	mutationFn: disconnectAi,
	onSuccess: () => qc.invalidateQueries({ queryKey: aiKeys.server() }),
});
