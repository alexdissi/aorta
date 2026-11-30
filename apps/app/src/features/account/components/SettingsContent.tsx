import { getRouteApi } from "@tanstack/react-router";
import { PageLayout } from "#/components/layout/PageLayout";
import { oauthErrorMessage } from "#/features/auth/utils/redirect";
import { m } from "#/paraglide/messages.js";
import { DeleteAccountSection } from "./DeleteAccountSection";
import { ProfileSection } from "./ProfileSection";
import { SessionsSection } from "./SessionsSection";
import { SignInSection } from "./SignInSection";

const route = getRouteApi("/_app/settings");

function notice(search: ReturnType<typeof route.useSearch>) {
	if (search.linked) return { ok: true, text: m.google_linked_toast() };
	const authError = oauthErrorMessage(search.auth_error);
	return authError ? { ok: false, text: authError } : null;
}

export function SettingsContent() {
	const message = notice(route.useSearch());
	return (
		<PageLayout title={m.nav_settings()}>
			{message && (
				<p
					role="status"
					className={
						message.ok
							? "mb-8 block rounded-lg bg-mint px-4 py-3 text-mint-foreground text-sm"
							: "mb-8 block rounded-lg border border-destructive/20 bg-destructive/5 px-4 py-3 text-destructive-foreground text-sm"
					}
				>
					{message.text}
				</p>
			)}
			<ProfileSection />
			<SignInSection />
			<SessionsSection />
			<DeleteAccountSection />
		</PageLayout>
	);
}
