import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/mini";
import { healthProvidersQuery } from "#/features/account/services/accountQueries";
import { SourcesContent } from "#/features/sources/components/SourcesContent";
import { m } from "#/paraglide/messages.js";

const sourcesSearchSchema = z.object({
	connected: z.catch(z.optional(z.string().check(z.maxLength(64))), undefined),
	connect_error: z.catch(z.optional(z.string().check(z.maxLength(64))), undefined),
});

export const Route = createFileRoute("/_app/sources")({
	ssr: false,
	head: () => ({ meta: [{ title: m.sources_meta() }] }),
	validateSearch: sourcesSearchSchema,
	loader: ({ context }) => context.queryClient.ensureQueryData(healthProvidersQuery()),
	component: SourcesContent,
});
