import type { HealthProvider } from "#/features/account/schemas/account.schema";

export const LOCATION_SCOPE = "https://www.googleapis.com/auth/googlehealth.location.readonly";

export function missingLocation(providers: HealthProvider[]): HealthProvider | undefined {
	return providers.find(
		(p) =>
			p.id === "google_health" &&
			p.connection?.status === "active" &&
			!p.connection.scopes.includes(LOCATION_SCOPE),
	);
}
