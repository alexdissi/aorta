import { RiRefreshLine } from "@remixicon/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Button } from "#/components/ui/button";
import { accountKeys, healthProvidersQuery } from "#/features/account/services/accountQueries";
import { syncSource } from "#/features/health/services/healthApi";
import { sourceStatus } from "#/features/sources/components/SourceActions";
import { m } from "#/paraglide/messages.js";
import { timeAgo } from "#/utils/format";

export function SourceStatusCard() {
	const qc = useQueryClient();
	const { data: providers } = useQuery(healthProvidersQuery());
	const connected = (providers ?? []).filter((p) => p.connection);
	const active = connected.filter((p) => p.connection?.status === "active");
	const refresh = useMutation({
		mutationFn: () => Promise.allSettled(active.map((p) => syncSource(p.connection?.id ?? ""))),
		onSettled: () => qc.invalidateQueries({ queryKey: accountKeys.health() }),
	});
	if (!providers) return null;

	if (connected.length > 0) {
		const syncing = refresh.isPending || connected.some((p) => p.connection?.syncing);
		const needsReconnect = connected.some((p) => p.connection?.status === "reauth_required");
		return (
			<div className="rounded-xl border bg-card/90 p-3 shadow-xs/5 backdrop-blur">
				<div className="flex items-start justify-between gap-2">
					<ul className="min-w-0 space-y-2">
						{connected.map((p) => (
							<li key={p.id} className="min-w-0">
								<p className="flex items-center gap-2 font-medium text-[13px]">
									<span
										className={`size-1.5 shrink-0 rounded-full ${p.connection?.status === "active" ? "bg-success" : "bg-warning"}`}
									/>
									<span className="truncate">{p.name}</span>
								</p>
								<p className="mt-0.5 truncate pl-3.5 text-[12px] text-muted-foreground">
									{sourceStatus(p, timeAgo)}
								</p>
							</li>
						))}
					</ul>
					{active.length > 0 && (
						<button
							type="button"
							onClick={() => refresh.mutate()}
							disabled={syncing}
							aria-label={m.sync_now()}
							title={m.sync_now()}
							className="-mt-1 -mr-1 grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-60"
						>
							<RiRefreshLine className={`size-4 ${syncing ? "animate-spin" : ""}`} />
						</button>
					)}
				</div>
				{needsReconnect && (
					<Button size="sm" className="mt-3 w-full" render={<Link to="/sources" />}>
						{m.reconnect()}
					</Button>
				)}
			</div>
		);
	}

	return (
		<div className="rounded-xl border bg-card/90 p-3 shadow-xs/5 backdrop-blur">
			<p className="font-medium text-[13px]">{m.card_no_source_title()}</p>
			<p className="mt-1 text-pretty text-[12px] text-muted-foreground leading-relaxed">
				{m.card_no_source_body()}
			</p>
			<Button size="sm" variant="outline" className="mt-3 w-full" render={<Link to="/sources" />}>
				{m.connect_source()}
			</Button>
		</div>
	);
}
