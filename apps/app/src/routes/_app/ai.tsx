import { createFileRoute } from "@tanstack/react-router";
import { AiContent } from "#/features/ai/components/AiContent";
import { aiServerQuery } from "#/features/ai/services/aiQueries";
import { sleepInsightsQuery } from "#/features/insights/services/insightsQueries";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/ai")({
	ssr: false,
	head: () => ({ meta: [{ title: m.ai_meta() }] }),
	loader: ({ context }) =>
		Promise.all([
			context.queryClient.ensureQueryData(aiServerQuery()),
			context.queryClient.ensureQueryData(sleepInsightsQuery("7")),
		]),
	component: AiContent,
});
