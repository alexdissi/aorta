import { RiMoonClearLine } from "@remixicon/react";
import { fullDay } from "#/components/charts/axis";
import { BarChart } from "#/components/charts/BarChart";
import { TipRow, TipTitle } from "#/components/charts/ChartTip";
import { Panel } from "#/components/Panel";
import type { SleepSession } from "#/features/health/schemas/health.schema";
import { m } from "#/paraglide/messages.js";
import { getLocale } from "#/paraglide/runtime.js";
import { sleepDuration } from "#/utils/format";
import { trailing } from "../dates";
import type { WidgetSize } from "../size";
import { Big, MiniBars, StageBar, StageLegend } from "./parts";

function longestByDay(nights: SleepSession[]) {
	const out = new Map<string, number>();
	for (const n of nights) out.set(n.wake_day, Math.max(out.get(n.wake_day) ?? 0, n.minutes_asleep));
	return out;
}

export function SleepWidget({
	night,
	nights,
	score,
	goal,
	today,
	timeZone,
	size,
}: {
	night: SleepSession | undefined;
	nights: SleepSession[];
	score: number | null;
	goal: number;
	today: string;
	timeZone: string;
	size: WidgetSize;
}) {
	if (!night) {
		return (
			<Panel icon={RiMoonClearLine} title={m.metric_sleep()}>
				<p className="p-5 text-muted-foreground text-sm">{m.no_night()}</p>
			</Panel>
		);
	}
	const clock = new Intl.DateTimeFormat(getLocale(), {
		hour: "2-digit",
		minute: "2-digit",
		timeZone,
	});
	const head = (
		<div className="flex items-start justify-between gap-4">
			<div>
				<Big size={size === "s" ? 32 : 38}>{sleepDuration(night.minutes_asleep)}</Big>
				<p className="mt-2 text-muted-foreground text-sm tabular-nums">
					{clock.format(new Date(night.start))} → {clock.format(new Date(night.end))}
				</p>
			</div>
			{score != null && (
				<div className="text-right">
					<p className="font-medium text-2xl tabular-nums leading-none">{score}</p>
					<p className="mt-1 text-muted-foreground text-xs">{m.sleep_score()}</p>
				</div>
			)}
		</div>
	);
	const byDay = longestByDay(nights);
	const chart = (days: number, height: number) => (
		<BarChart
			ticks={[0, 240, 480, 720]}
			format={(v) => `${v / 60} h`}
			height={height}
			references={[
				{ value: goal, label: m.goal_label({ value: sleepDuration(goal) }), dashed: true },
			]}
			bars={trailing(today, days).map((date) => {
				const v = byDay.get(date);
				return {
					date,
					segments: v != null ? [{ key: "s", value: v, color: "var(--sleep)" }] : [],
					tip: (
						<>
							<TipTitle>{fullDay(date)}</TipTitle>
							{v != null ? (
								<TipRow label={m.metric_sleep()} value={sleepDuration(v)} color="var(--sleep)" />
							) : (
								<p className="text-muted-foreground">{m.no_night()}</p>
							)}
						</>
					),
				};
			})}
		/>
	);
	return (
		<Panel icon={RiMoonClearLine} title={m.metric_sleep()}>
			{size === "s" ? (
				<div className="flex h-full flex-col justify-between gap-3 p-4">
					{head}
					<MiniBars
						dates={trailing(today, 7)}
						values={trailing(today, 7).map((d) => byDay.get(d) ?? null)}
						color="var(--sleep)"
						label={m.metric_sleep()}
						format={sleepDuration}
						baseline={0.7}
					/>
				</div>
			) : size === "w" ? (
				<div className="flex h-full flex-col justify-between gap-3 p-4">
					{head}
					<div className="shrink-0">
						<StageBar night={night} clock={clock} height={20} />
					</div>
				</div>
			) : size === "m" ? (
				<div className="flex h-full flex-col gap-4 p-5">
					{head}
					<StageBar night={night} clock={clock} />
					<StageLegend night={night} />
					<div className="mt-auto">{chart(7, 90)}</div>
				</div>
			) : (
				<div className="grid h-full gap-8 p-5 lg:grid-cols-[22rem_minmax(0,1fr)]">
					<div className="flex flex-col justify-between gap-4">
						{head}
						<StageBar night={night} clock={clock} height={36} />
						<StageLegend night={night} />
					</div>
					<div className="flex flex-col justify-end">
						<p className="mb-3 text-muted-foreground text-xs">{m.last_14_days()}</p>
						{chart(14, 210)}
					</div>
				</div>
			)}
		</Panel>
	);
}
