import { createFileRoute } from "@tanstack/react-router";
import { SettingsContent } from "#/features/account/components/SettingsContent";
import { SettingsSkeleton } from "#/features/account/components/SettingsSkeleton";
import { settingsSearchSchema } from "#/features/account/schemas/account.schema";
import {
	methodsQuery,
	passkeysQuery,
	sessionsQuery,
} from "#/features/account/services/accountQueries";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/settings")({
	ssr: false,
	head: () => ({ meta: [{ title: m.settings_meta() }] }),
	validateSearch: settingsSearchSchema,
	loader: ({ context: { queryClient } }) =>
		Promise.all([
			queryClient.ensureQueryData(methodsQuery()),
			queryClient.ensureQueryData(passkeysQuery()),
			queryClient.ensureQueryData(sessionsQuery()),
		]),
	pendingComponent: SettingsSkeleton,
	component: SettingsContent,
});
