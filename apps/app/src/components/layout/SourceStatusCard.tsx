import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Button } from "#/components/ui/button";
import { healthProvidersQuery } from "#/features/account/services/accountQueries";
import { sourceStatus } from "#/features/sources/components/SourceActions";
import { m } from "#/paraglide/messages.js";
import { timeAgo } from "#/utils/format";

export function SourceStatusCard() {
	const { data: providers } = useQuery(healthProvidersQuery());
	if (!providers) return null;
	const connected = providers.find((p) => p.connection);
	const connection = connected?.connection;

	if (connection) {
		return (
			<div className="rounded-xl border bg-card/90 p-3 shadow-xs/5 backdrop-blur">
				<p className="flex items-center gap-2 font-medium text-[13px]">
					<span
						className={`size-1.5 rounded-full ${connection.status === "active" ? "bg-success" : "bg-warning"}`}
					/>
					{connected.name}
				</p>
				<p className="mt-1 text-[12px] text-muted-foreground">{sourceStatus(connected, timeAgo)}</p>
				{connection.status === "reauth_required" && (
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
