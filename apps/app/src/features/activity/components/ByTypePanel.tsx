import { RiPieChart2Line } from "@remixicon/react";
import { Panel } from "#/components/Panel";
import type { ActivityInsights } from "#/features/insights/schemas/insights.schema";
import { m } from "#/paraglide/messages.js";
import { longDuration } from "#/utils/format";

const LIMIT = 5;

export function ByTypePanel({ types: all }: { types: ActivityInsights["by_type"] }) {
	const rest = all.slice(LIMIT - 1);
	const types =
		all.length > LIMIT
			? [
					...all.slice(0, LIMIT - 1),
					{
						type: "OTHER",
						title: m.other_activities(),
						count: rest.reduce((a, t) => a + t.count, 0),
						minutes: rest.reduce((a, t) => a + t.minutes, 0),
						distance_m: null,
					},
				]
			: all;
	const top = Math.max(...types.map((t) => t.minutes), 1);
	return (
		<Panel icon={RiPieChart2Line} title={m.per_type()}>
			{types.length === 0 ? (
				<p className="p-5 text-muted-foreground text-sm">{m.no_workouts()}</p>
			) : (
				<ul className="divide-y">
					{types.map((t) => (
						<li key={t.type} className="grid gap-2 px-4 py-3 text-sm">
							<div className="flex items-baseline justify-between gap-3">
								<span className="truncate font-medium">{t.title}</span>
								<span className="shrink-0 text-muted-foreground text-xs tabular-nums">
									{t.count} × · {longDuration(t.minutes)}
									{t.distance_m != null && t.distance_m >= 1000
										? ` · ${(t.distance_m / 1000).toFixed(1)} km`
										: ""}
								</span>
							</div>
							<div className="h-1.5 rounded-full bg-foreground/[0.06]">
								<div
									className="h-full rounded-full bg-effort"
									style={{ width: `${(t.minutes / top) * 100}%` }}
								/>
							</div>
						</li>
					))}
				</ul>
			)}
		</Panel>
	);
}
