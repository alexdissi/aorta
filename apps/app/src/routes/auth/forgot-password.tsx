import { createFileRoute } from "@tanstack/react-router";
import { ForgotPasswordContent } from "#/features/auth/components/ForgotPasswordContent";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/auth/forgot-password")({
	head: () => ({ meta: [{ title: m.forgot_meta() }] }),
	component: ForgotPasswordContent,
});
