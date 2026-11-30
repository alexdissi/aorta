import { RiTimerFlashLine } from "@remixicon/react";
import { Panel } from "#/components/Panel";
import { m } from "#/paraglide/messages.js";
import type { Samples } from "../schemas/workout.schema";
import { bestEffort, clockDuration, paceLabel } from "../utils/route";

const DISTANCES = [
	{ meters: 400, label: "400 m" },
	{ meters: 1000, label: "1 km" },
	{ meters: 1609, label: "1 mile" },
	{ meters: 5000, label: "5 km" },
	{ meters: 10000, label: "10 km" },
	{ meters: 21097, label: "Semi" },
];

export function EffortsPanel({ samples }: { samples: Samples }) {
	const rows = DISTANCES.flatMap((d) => {
		const seconds = bestEffort(samples.t, samples.d, d.meters);
		return seconds != null ? [{ ...d, seconds }] : [];
	});
	if (rows.length === 0) return null;
	return (
		<Panel icon={RiTimerFlashLine} title={m.best_efforts()}>
			<ul className="divide-y">
				{rows.map((r) => (
					<li
						key={r.meters}
						className="flex items-baseline justify-between gap-3 px-5 py-3 text-sm"
					>
						<span className="text-muted-foreground">{r.label}</span>
						<span className="tabular-nums">
							{clockDuration(r.seconds)}
							<span className="ml-3 text-muted-foreground text-xs">
								{paceLabel((r.seconds / r.meters) * 1000)} /km
							</span>
						</span>
					</li>
				))}
			</ul>
		</Panel>
	);
}
