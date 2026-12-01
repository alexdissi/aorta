import { RiArrowRightSLine, RiPulseLine } from "@remixicon/react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Panel } from "#/components/Panel";
import { bandLabel } from "#/features/stress/components/bandLabel";
import { StressCurve } from "#/features/stress/components/StressCurve";
import {
	bandOfStress,
	STRESS_COLOR,
	type StressDay,
} from "#/features/stress/schemas/stress.schema";
import { stressDayQuery } from "#/features/stress/services/stressQueries";
import { m } from "#/paraglide/messages.js";
import { longDuration } from "#/utils/format";
import type { WidgetSize } from "../size";
import { Big, Stat } from "./parts";

function Score({
	day,
	compact = false,
}: {
	day: StressDay & { score: number };
	compact?: boolean;
}) {
	return (
		<div>
			<Big unit="/ 100" size={compact ? 30 : 36}>
				{day.score}
			</Big>
			<p className="mt-1.5 flex items-center gap-2 font-medium text-sm">
				<span
					className="size-2 rounded-full"
					style={{ background: STRESS_COLOR[bandOfStress(day.score)] }}
				/>
				{bandLabel(day.score)}
			</p>
		</div>
	);
}

function Figures({ day, cols = 3 }: { day: StressDay; cols?: number }) {
	const items = [
		{ label: m.stress_peak(), value: day.peak },
		{ label: m.stress_lowest(), value: day.lowest },
		{ label: m.stress_metric_awake(), value: day.awake },
	].slice(0, cols);
	return (
		<dl className="grid gap-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
			{items.map((i) => (
				<Stat
					key={i.label}
					label={i.label}
					value={i.value ?? "—"}
					color={i.value != null ? STRESS_COLOR[bandOfStress(i.value)] : undefined}
				/>
			))}
		</dl>
	);
}

function Bands({ day }: { day: StressDay }) {
	const total = Math.max(day.low_minutes + day.medium_minutes + day.high_minutes, 1);
	const rows = [
		{ key: "high", label: m.stress_high(), minutes: day.high_minutes, color: STRESS_COLOR.high },
		{
			key: "medium",
			label: m.stress_medium(),
			minutes: day.medium_minutes,
			color: STRESS_COLOR.medium,
		},
		{ key: "low", label: m.stress_low(), minutes: day.low_minutes, color: STRESS_COLOR.low },
	];
	return (
		<ul className="space-y-2">
			{rows.map((r) => (
				<li
					key={r.key}
					className="grid grid-cols-[4rem_minmax(0,1fr)_3.5rem] items-center gap-3 text-sm"
				>
					<span>{r.label}</span>
					<span className="h-1.5 rounded-full bg-foreground/[0.06]">
						<span
							className="block h-full rounded-full"
							style={{ width: `${(r.minutes / total) * 100}%`, background: r.color }}
						/>
					</span>
					<span className="text-right tabular-nums">{longDuration(r.minutes)}</span>
				</li>
			))}
		</ul>
	);
}

export function StressWidget({ size }: { size: WidgetSize }) {
	const { data } = useSuspenseQuery(stressDayQuery());
	const day = data.score != null ? (data as StressDay & { score: number }) : null;
	return (
		<Panel
			icon={RiPulseLine}
			title={m.stress_today()}
			action={
				<Link
					to="/stress"
					search={{ days: undefined, metric: undefined }}
					className="inline-flex items-center text-muted-foreground text-xs hover:text-foreground"
				>
					{m.details()}
					<RiArrowRightSLine className="size-4" />
				</Link>
			}
		>
			{!day ? (
				<p className="p-5 text-muted-foreground text-sm">{m.stress_not_enough()}</p>
			) : size === "s" ? (
				<div className="flex h-full flex-col justify-between p-4">
					<Score day={day} compact />
					<Figures day={day} cols={2} />
				</div>
			) : size === "w" ? (
				<div className="grid h-full grid-cols-[9rem_minmax(0,1fr)] items-center gap-4 p-4">
					<div className="flex h-full flex-col justify-between">
						<Score day={day} compact />
						<Figures day={day} cols={2} />
					</div>
					<StressCurve day={day} height={96} compact />
				</div>
			) : size === "m" ? (
				<div className="flex h-full flex-col gap-5 p-5">
					<div className="flex items-start justify-between gap-4">
						<Score day={day} />
						<div className="w-1/2">
							<Figures day={day} />
						</div>
					</div>
					<StressCurve day={day} height={120} compact />
					<div className="mt-auto">
						<Bands day={day} />
					</div>
				</div>
			) : (
				<div className="grid h-full gap-8 p-5 lg:grid-cols-[16rem_minmax(0,1fr)]">
					<div className="flex flex-col justify-between gap-5">
						<Score day={day} />
						<Figures day={day} />
						<Bands day={day} />
					</div>
					<StressCurve day={day} height={300} />
				</div>
			)}
		</Panel>
	);
}
