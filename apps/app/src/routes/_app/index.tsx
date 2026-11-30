import { createFileRoute } from "@tanstack/react-router";
import { healthProvidersQuery } from "#/features/account/services/accountQueries";
import { meQuery } from "#/features/auth/services/authQueries";
import { TodayContent } from "#/features/today/components/TodayContent";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/")({
	ssr: false,
	head: () => ({ meta: [{ title: m.today_meta() }] }),
	loader: ({ context }) =>
		Promise.all([
			context.queryClient.ensureQueryData(healthProvidersQuery()),
			context.queryClient.ensureQueryData(meQuery()),
		]),
	component: TodayContent,
});
