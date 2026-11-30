import { createFileRoute } from "@tanstack/react-router";
import { RegisterContent } from "#/features/auth/components/RegisterContent";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/auth/register")({
	head: () => ({ meta: [{ title: m.register_meta() }] }),
	component: RegisterContent,
});
