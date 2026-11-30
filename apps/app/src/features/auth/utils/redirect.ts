import { m } from "#/paraglide/messages.js";

export function safeRedirect(target: string | undefined): string {
	if (!target?.startsWith("/") || target.startsWith("//")) return "/";
	return target;
}

const OAUTH_ERRORS: Record<string, () => string> = {
	denied: m.oauth_denied,
	invalid_state: m.oauth_invalid_state,
	provider_failed: m.oauth_provider_failed,
	email_unverified: m.oauth_email_unverified,
	account_exists: m.oauth_account_exists,
	already_linked: m.oauth_already_linked,
};

export function oauthErrorMessage(code: string | undefined): string | undefined {
	if (!code) return undefined;
	return (OAUTH_ERRORS[code] ?? m.oauth_failed)();
}
