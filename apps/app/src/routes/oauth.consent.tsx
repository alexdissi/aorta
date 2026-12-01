import { createFileRoute } from "@tanstack/react-router";
import { ConsentContent } from "#/features/ai/components/ConsentContent";
import { consentSearchSchema } from "#/features/ai/schemas/ai.schema";
import { requireAuth } from "#/guards/auth";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/oauth/consent")({
	ssr: false,
	head: () => ({ meta: [{ title: m.consent_meta() }] }),
	validateSearch: consentSearchSchema,
	beforeLoad: ({ context, location }) => requireAuth(context.queryClient, { href: location.href }),
	component: ConsentContent,
});
