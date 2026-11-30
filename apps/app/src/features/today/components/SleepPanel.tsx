import { RiMoonClearLine } from "@remixicon/react";
import { useState } from "react";
import { ChartTip, TipRow, TipTitle } from "#/components/charts/ChartTip";
import { Panel } from "#/components/Panel";
import type { SleepParts, SleepSession } from "#/features/health/schemas/health.schema";
import { scoreRows } from "#/features/sleep/components/ScoreParts";
import { m } from "#/paraglide/messages.js";
import { getLocale } from "#/paraglide/runtime.js";
import { sleepDuration } from "#/utils/format";

const STAGES = [
	{ kind: "deep", color: "#4f46e5", label: m.stage_deep },
	{ kind: "rem", color: "#8f9bff", label: m.stage_rem },
	{ kind: "light", color: "#c3c9ff", label: m.stage_light },
	{ kind: "awake", color: "#ffb38a", label: m.stage_awake },
] as const;

function StageTip({
	stage,
	start,
	span,
	clock,
}: {
	stage: SleepSession["stages"][number];
	start: number;
	span: number;
	clock: Intl.DateTimeFormat;
}) {
	const from = new Date(stage.start).getTime();
	const to = new Date(stage.end).getTime();
	return (
		<ChartTip left={(((from + to) / 2 - start) / span) * 100} top={0}>
			<TipTitle>{STAGES.find((st) => st.kind === stage.kind)?.label()}</TipTitle>
			<TipRow
				label={`${clock.format(from)} → ${clock.format(to)}`}
				value={sleepDuration(Math.round((to - from) / 60000))}
			/>
		</ChartTip>
	);
}

export function SleepPanel({
	night,
	score,
	parts,
	goal,
	timeZone,
}: {
	night: SleepSession | undefined;
	score: number | null;
	parts: SleepParts;
	goal: number;
	timeZone: string;
}) {
	const [hover, setHover] = useState<number | null>(null);
	const [scoreOpen, setScoreOpen] = useState(false);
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
	const start = new Date(night.start).getTime();
	const span = new Date(night.end).getTime() - start;
	const minutes: Record<string, number> = {
		deep: night.minutes_deep,
		rem: night.minutes_rem,
		light: night.minutes_light,
		awake: night.minutes_awake,
	};
	return (
		<Panel icon={RiMoonClearLine} title={m.metric_sleep()}>
			<div className="p-5">
				<div className="flex items-end justify-between gap-4">
					<div>
						<p className="font-light text-[40px] tabular-nums leading-none tracking-[-0.04em]">
							{sleepDuration(night.minutes_asleep)}
						</p>
						<p className="mt-2 text-muted-foreground text-sm tabular-nums">
							{clock.format(new Date(night.start))} → {clock.format(new Date(night.end))}
						</p>
					</div>
					{score != null && (
						<div
							className="relative cursor-help text-right"
							onPointerEnter={() => setScoreOpen(true)}
							onPointerLeave={() => setScoreOpen(false)}
						>
							<span className="font-medium text-2xl tabular-nums">{score}</span>
							<span className="block text-muted-foreground text-xs underline decoration-dotted underline-offset-2">
								{m.sleep_score()}
							</span>
							{scoreOpen && parts && (
								<ChartTip left={100} top={0}>
									<TipTitle>{m.score_parts_title()}</TipTitle>
									{scoreRows(parts, {
										asleep: night.minutes_asleep,
										deep: night.minutes_deep,
										rem: night.minutes_rem,
										efficiency: (night.minutes_asleep / Math.max(span / 60000, 1)) * 100,
										goal,
									}).map((r) => (
										<TipRow key={r.key} label={r.label} value={`${r.value ?? "—"} / ${r.max}`} />
									))}
								</ChartTip>
							)}
						</div>
					)}
				</div>
				<div
					className="relative mt-5 h-8 rounded-lg bg-foreground/5"
					onPointerLeave={() => setHover(null)}
				>
					<div className="absolute inset-0 overflow-hidden rounded-lg">
						{night.stages.map((s, i) => {
							const left = ((new Date(s.start).getTime() - start) / span) * 100;
							const width =
								((new Date(s.end).getTime() - new Date(s.start).getTime()) / span) * 100;
							const color = STAGES.find((st) => st.kind === s.kind)?.color;
							return (
								<span
									key={s.start}
									className="absolute inset-y-0 transition-opacity duration-150"
									style={{
										left: `${left}%`,
										width: `${width}%`,
										background: color,
										opacity: hover == null || hover === i ? 1 : 0.45,
									}}
									onPointerEnter={() => setHover(i)}
								/>
							);
						})}
					</div>
					{hover != null && night.stages[hover] && (
						<StageTip stage={night.stages[hover]} start={start} span={span} clock={clock} />
					)}
				</div>
				<dl className="mt-4 grid grid-cols-4 gap-2 text-xs">
					{STAGES.map((st) => (
						<div key={st.kind}>
							<dt className="flex items-center gap-1.5 text-muted-foreground">
								<span className="size-2 rounded-full" style={{ background: st.color }} />
								{st.label()}
							</dt>
							<dd className="mt-1 font-medium text-sm tabular-nums">
								{sleepDuration(minutes[st.kind])}
							</dd>
						</div>
					))}
				</dl>
			</div>
		</Panel>
	);
}
