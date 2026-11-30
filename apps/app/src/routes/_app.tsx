import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { z } from "zod/mini";
import { AppSidebar } from "#/components/layout/AppSidebar";
import { MobileBar } from "#/components/layout/MobileBar";
import { useSyncWatcher } from "#/features/health/hooks/useSyncWatcher";
import { useTimezoneSync } from "#/features/health/hooks/useTimezoneSync";
import { requireAuth } from "#/guards/auth";

const appSearchSchema = z.object({
	auth_error: z.catch(z.optional(z.string().check(z.maxLength(64))), undefined),
});

export const Route = createFileRoute("/_app")({
	ssr: false,
	validateSearch: appSearchSchema,
	beforeLoad: async ({ context, location, search }) => {
		const session = await requireAuth(context.queryClient, {
			href: location.href,
			authError: search.auth_error,
		});
		if (!session.user.onboarded) throw redirect({ to: "/onboarding" });
		return session;
	},
	component: AppLayout,
});

function AppLayout() {
	useSyncWatcher();
	useTimezoneSync();
	return (
		<div className="flex min-h-svh bg-background">
			<AppSidebar />
			<div className="min-w-0 flex-1">
				<MobileBar />
				<Outlet />
			</div>
		</div>
	);
}
