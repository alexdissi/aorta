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

const LABELS: Record<string, string> = {
	"400m": "400 m",
	"1/2 mile": "1/2 mile",
	"1K": "1 km",
	"1 mile": "1 mile",
	"2 mile": "2 miles",
	"5K": "5 km",
	"10K": "10 km",
	"15K": "15 km",
	"10 mile": "10 miles",
	"20K": "20 km",
	"Half-Marathon": "Semi",
	Marathon: "Marathon",
};

type Row = { meters: number; label: string; seconds: number; rank: number | null };

function RankBadge({ rank }: { rank: number }) {
	return (
		<span
			className={`rounded-md px-1.5 py-0.5 font-medium text-[11px] ${rank === 1 ? "bg-effort text-white" : "bg-effort/15 text-effort"}`}
		>
			{rank === 1 ? m.record() : m.rank_nth({ rank })}
		</span>
	);
}

export function EffortsPanel({
	samples,
	efforts,
}: {
	samples?: Samples;
	efforts: { name: string; distance_m: number; seconds: number; pr_rank: number | null }[];
}) {
	const rows: Row[] =
		efforts.length > 0
			? efforts.map((e) => ({
					meters: e.distance_m,
					label: LABELS[e.name] ?? e.name,
					seconds: e.seconds,
					rank: e.pr_rank,
				}))
			: samples
				? DISTANCES.flatMap((d) => {
						const seconds = bestEffort(samples.t, samples.d, d.meters);
						return seconds != null ? [{ ...d, seconds, rank: null }] : [];
					})
				: [];
	if (rows.length === 0) return null;
	return (
		<Panel icon={RiTimerFlashLine} title={m.best_efforts()}>
			<ul className="divide-y">
				{rows.map((r) => (
					<li
						key={r.meters}
						className="flex items-baseline justify-between gap-3 px-5 py-3 text-sm"
					>
						<span className="flex items-center gap-2 text-muted-foreground">
							{r.label}
							{r.rank != null && r.rank <= 3 && <RankBadge rank={r.rank} />}
						</span>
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
