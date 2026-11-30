import { createFileRoute } from "@tanstack/react-router";
import { LoginContent } from "#/features/auth/components/LoginContent";
import { loginSearchSchema } from "#/features/auth/schemas/auth.schema";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/auth/login")({
	head: () => ({ meta: [{ title: m.login_meta() }] }),
	validateSearch: loginSearchSchema,
	component: LoginContent,
});
