import { fullDay } from "#/components/charts/axis";
import { TipRow, TipTitle } from "#/components/charts/ChartTip";
import type { NightInsight } from "#/features/insights/schemas/insights.schema";
import { m } from "#/paraglide/messages.js";
import { sleepDuration } from "#/utils/format";
import { scoreRows } from "./ScoreParts";
import { STAGE_COLORS } from "./stages";

export function NightTip({ night, goal }: { night: NightInsight; goal: number }) {
	if (night.asleep == null) {
		return (
			<>
				<TipTitle>{fullDay(night.date)}</TipTitle>
				<p className="text-muted-foreground">{m.no_night_recorded()}</p>
			</>
		);
	}
	if (night.partial) {
		return (
			<>
				<TipTitle>{fullDay(night.date)}</TipTitle>
				<TipRow label={m.night_asleep()} value={sleepDuration(night.asleep)} />
				{night.bed && night.wake && (
					<TipRow label={m.schedule_title()} value={`${night.bed} → ${night.wake}`} />
				)}
				<p className="mt-1 max-w-56 whitespace-normal text-muted-foreground">{m.night_partial()}</p>
			</>
		);
	}
	const gap = night.asleep - goal;
	return (
		<>
			<TipTitle>{fullDay(night.date)}</TipTitle>
			<TipRow label={m.night_asleep()} value={sleepDuration(night.asleep)} />
			<TipRow
				label={m.vs_goal()}
				value={`${gap >= 0 ? "+" : "−"}${sleepDuration(Math.abs(gap))}`}
			/>
			{night.bed && night.wake && (
				<TipRow label={m.schedule_title()} value={`${night.bed} → ${night.wake}`} />
			)}
			<div className="my-1.5 border-t" />
			<TipRow
				label={m.stage_deep()}
				value={sleepDuration(night.deep ?? 0)}
				color={STAGE_COLORS.deep}
			/>
			<TipRow
				label={m.stage_rem()}
				value={sleepDuration(night.rem ?? 0)}
				color={STAGE_COLORS.rem}
			/>
			<TipRow
				label={m.stage_light()}
				value={sleepDuration(night.light ?? 0)}
				color={STAGE_COLORS.light}
			/>
			<TipRow
				label={m.stage_awake()}
				value={sleepDuration(night.awake ?? 0)}
				color={STAGE_COLORS.awake}
			/>
			<div className="my-1.5 border-t" />
			{night.efficiency != null && (
				<TipRow label={m.efficiency()} value={`${Math.round(night.efficiency)} %`} />
			)}
			{night.score != null && <TipRow label={m.driver_sleep()} value={`${night.score} / 100`} />}
			{night.parts &&
				scoreRows(night.parts, {
					asleep: night.asleep,
					deep: night.deep ?? 0,
					rem: night.rem ?? 0,
					efficiency: night.efficiency,
					goal,
				}).map((r) => (
					<p key={r.key} className="flex justify-between gap-6 pl-3 text-muted-foreground">
						<span>{r.label}</span>
						<span className="tabular-nums">
							{r.value ?? "—"} / {r.max}
						</span>
					</p>
				))}
		</>
	);
}
