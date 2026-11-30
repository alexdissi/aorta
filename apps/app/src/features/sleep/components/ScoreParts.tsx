import type { SleepParts } from "#/features/health/schemas/health.schema";
import { m } from "#/paraglide/messages.js";
import { sleepDuration } from "#/utils/format";

type Night = { asleep: number; deep: number; rem: number; efficiency: number | null; goal: number };

export function scoreRows(parts: NonNullable<SleepParts>, night: Night) {
	const share = (v: number) => Math.round((v / Math.max(night.asleep, 1)) * 100);
	return [
		{
			key: "duration",
			label: m.part_duration(),
			value: parts.duration,
			max: 40,
			hint: m.part_duration_hint({
				asleep: sleepDuration(night.asleep),
				goal: sleepDuration(night.goal),
			}),
		},
		{
			key: "deep",
			label: m.part_deep(),
			value: parts.deep,
			max: 15,
			hint: m.part_deep_hint({ share: share(night.deep) }),
		},
		{
			key: "rem",
			label: m.part_rem(),
			value: parts.rem,
			max: 15,
			hint: m.part_rem_hint({ share: share(night.rem) }),
		},
		{
			key: "continuity",
			label: m.part_continuity(),
			value: parts.continuity,
			max: 15,
			hint: (parts.wake_bouts === 1 ? m.part_continuity_hint_one : m.part_continuity_hint)({
				efficiency: Math.round(night.efficiency ?? 0),
				bouts: parts.wake_bouts,
			}),
		},
		{
			key: "timing",
			label: m.part_timing(),
			value: parts.timing,
			max: 15,
			hint:
				parts.timing_offset != null
					? m.part_timing_hint({ offset: sleepDuration(parts.timing_offset) })
					: m.part_timing_pending(),
		},
	];
}

export function ScoreParts({ parts, night }: { parts: NonNullable<SleepParts>; night: Night }) {
	return (
		<ul className="grid gap-3">
			{scoreRows(parts, night).map((r) => (
				<li
					key={r.key}
					className="grid grid-cols-[6.5rem_minmax(0,1fr)_3.5rem] items-center gap-x-4 gap-y-1 text-sm"
				>
					<span>{r.label}</span>
					<div className="h-1.5 rounded-full bg-foreground/[0.06]">
						{r.value != null && (
							<div
								className="h-full rounded-full bg-sleep"
								style={{ width: `${(r.value / r.max) * 100}%` }}
							/>
						)}
					</div>
					<span className="text-right tabular-nums">
						{r.value ?? "—"}
						<span className="text-muted-foreground"> / {r.max}</span>
					</span>
					<span className="col-start-2 col-end-4 text-muted-foreground text-xs">{r.hint}</span>
				</li>
			))}
		</ul>
	);
}
