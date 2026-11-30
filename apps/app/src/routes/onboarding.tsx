import { createFileRoute, redirect } from "@tanstack/react-router";
import { OnboardingContent } from "#/features/onboarding/components/OnboardingContent";
import { requireAuth } from "#/guards/auth";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/onboarding")({
	ssr: false,
	head: () => ({ meta: [{ title: m.onb_meta() }] }),
	beforeLoad: async ({ context, location }) => {
		const { user } = await requireAuth(context.queryClient, { href: location.href });
		if (user.onboarded) throw redirect({ to: "/" });
	},
	component: OnboardingContent,
});
