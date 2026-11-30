import { createFileRoute } from "@tanstack/react-router";
import { meQuery } from "#/features/auth/services/authQueries";
import { GoalsContent } from "#/features/goals/components/GoalsContent";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/goals")({
	ssr: false,
	head: () => ({ meta: [{ title: m.goals_meta() }] }),
	loader: ({ context }) => context.queryClient.ensureQueryData(meQuery()),
	component: GoalsContent,
});
