import { RiRouteLine } from "@remixicon/react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { PageLayout } from "#/components/layout/PageLayout";
import { Panel } from "#/components/Panel";
import { isSourceKey, type SourceKey, SourceLogo } from "#/components/SourceLogo";
import { Button } from "#/components/ui/button";
import { healthConnectUrl } from "#/features/account/services/accountApi";
import { healthProvidersQuery } from "#/features/account/services/accountQueries";
import { missingLocation } from "#/features/sources/permissions";
import { m } from "#/paraglide/messages.js";
import { timeAgo } from "#/utils/format";
import { SourceActions, sourceStatus } from "./SourceActions";

const route = getRouteApi("/_app/sources");

const COMING: { key: SourceKey; name: string }[] = [
	{ key: "apple_health", name: "Apple Health" },
	{ key: "garmin", name: "Garmin" },
	{ key: "oura", name: "Oura" },
	{ key: "polar", name: "Polar" },
	{ key: "whoop", name: "Whoop" },
];

const CONNECT_ERRORS: Record<string, () => string> = {
	denied: m.connect_denied,
	invalid_state: m.connect_expired,
};

function Notice() {
	const search = route.useSearch();
	if (search.connected) {
		return (
			<p role="status" className="mb-6 rounded-lg bg-mint px-4 py-3 text-mint-foreground text-sm">
				{m.notice_connected()}
			</p>
		);
	}
	if (!search.connect_error) return null;
	return (
		<p
			role="alert"
			className="mb-6 rounded-lg border border-destructive/20 bg-destructive/5 px-4 py-3 text-destructive-foreground text-sm"
		>
			{(CONNECT_ERRORS[search.connect_error] ?? m.connect_failed)()}
		</p>
	);
}

export function SourcesContent() {
	const { data: providers } = useSuspenseQuery(healthProvidersQuery());

	return (
		<PageLayout title={m.nav_sources()} description={m.sources_desc()}>
			<Notice />
			<div className="space-y-4">
				{missingLocation(providers) && (
					<section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-card p-5 shadow-xs/5">
						<div className="flex max-w-2xl gap-3">
							<RiRouteLine className="mt-0.5 size-5 shrink-0 text-effort" />
							<div>
								<p className="font-medium text-sm">{m.gps_permission_title()}</p>
								<p className="mt-1 text-muted-foreground text-sm">{m.gps_permission_body()}</p>
							</div>
						</div>
						<Button size="sm" render={<a href={healthConnectUrl("google_health")} />}>
							{m.route_locked_cta()}
						</Button>
					</section>
				)}
				<Panel title={m.sources_available()}>
					<ul className="divide-y">
						{providers.map((provider) => {
							const connection = provider.connection;
							return (
								<li key={provider.id} className="flex items-center gap-3 px-4 py-3.5">
									{isSourceKey(provider.id) ? (
										<SourceLogo source={provider.id} />
									) : (
										<span className="grid size-9 shrink-0 place-items-center rounded-[10px] border font-medium text-sm">
											{provider.name.slice(0, 1)}
										</span>
									)}
									<div className="min-w-0 flex-1">
										<p className="flex items-center gap-2 font-medium text-sm">
											{provider.name}
											{connection?.status === "active" && (
												<span className="rounded-md bg-mint px-1.5 py-0.5 font-normal text-[11px] text-mint-foreground">
													{m.connected()}
												</span>
											)}
										</p>
										<p
											className={`mt-0.5 truncate text-[13px] ${connection?.status === "reauth_required" || connection?.last_error ? "text-warning-foreground" : "text-muted-foreground"}`}
										>
											{sourceStatus(provider, timeAgo)}
										</p>
									</div>
									<SourceActions provider={provider} />
								</li>
							);
						})}
					</ul>
				</Panel>
				<Panel title={m.sources_coming()}>
					<ul className="grid gap-px overflow-hidden rounded-xl bg-border sm:grid-cols-2 lg:grid-cols-3 [&>li:last-child:nth-child(odd)]:sm:col-span-2 lg:[&>li:last-child:nth-child(odd)]:col-span-1 lg:[&>li:last-child:nth-child(3n+2)]:col-span-2">
						{COMING.map((source) => (
							<li key={source.key} className="flex items-center gap-3 bg-card px-4 py-3.5 text-sm">
								<SourceLogo source={source.key} />
								<span className="flex-1">{source.name}</span>
								<span className="font-mono text-[11px] text-muted-foreground">{m.soon()}</span>
							</li>
						))}
					</ul>
				</Panel>
			</div>
		</PageLayout>
	);
}
