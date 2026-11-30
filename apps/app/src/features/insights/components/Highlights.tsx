import { RiLightbulbFlashLine } from "@remixicon/react";
import { weekdayName } from "#/components/charts/axis";
import { Panel } from "#/components/Panel";
import type { Highlight } from "#/features/insights/schemas/highlight.schema";
import { m } from "#/paraglide/messages.js";
import { longDuration, sleepDuration, wholeNumber } from "#/utils/format";

const TONE: Record<Highlight["tone"], string> = {
	good: "bg-success",
	warn: "bg-warning",
	neutral: "bg-muted-foreground/60",
};

const METRIC: Record<string, () => string> = {
	hrv: m.driver_hrv,
	resting_hr: m.driver_resting_hr,
	respiratory_rate: m.metric_resp,
	spo2: m.metric_spo2,
	skin_temp: m.metric_temp,
};

const num = (v: unknown) => Number(v);

function sentence(h: Highlight): string | null {
	const v = h.values;
	switch (h.key) {
		case "sleep_vs_goal":
			return num(v.diff) >= 0
				? m.hl_sleep_over({
						avg: sleepDuration(num(v.avg)),
						diff: longDuration(Math.abs(num(v.diff))),
					})
				: m.hl_sleep_under({
						avg: sleepDuration(num(v.avg)),
						diff: longDuration(Math.abs(num(v.diff))),
					});
		case "regularity":
			if (v.level === "regular") return m.hl_regular({ sd: num(v.sd) });
			if (v.level === "fair") return m.hl_fair({ sd: num(v.sd) });
			return m.hl_irregular({ sd: num(v.sd) });
		case "short_weekday":
			return m.hl_short_weekday({
				weekday: weekdayName(num(v.weekday)),
				avg: sleepDuration(num(v.avg)),
				gap: sleepDuration(num(v.gap)),
			});
		case "sleep_debt":
			return m.hl_sleep_debt({ debt: sleepDuration(num(v.debt)), bedtime: String(v.bedtime) });
		case "recovery_trend":
			return num(v.delta) >= 0
				? m.hl_recovery_up({ last: num(v.last), delta: num(v.delta) })
				: m.hl_recovery_down({ last: num(v.last), delta: Math.abs(num(v.delta)) });
		case "sleep_effect":
			return m.hl_sleep_effect({
				rested: num(v.rested),
				short: num(v.short),
				gap: Math.abs(num(v.gap)),
			});
		case "vital_off": {
			const metric = (METRIC[String(v.metric)] ?? (() => String(v.metric)))();
			const values = { metric, last: `${num(v.last)} ${v.unit}`, mean: `${num(v.mean)} ${v.unit}` };
			return v.above ? m.hl_vital_above(values) : m.hl_vital_below(values);
		}
		case "steps_goal_days":
			return m.hl_steps_goal({
				reached: num(v.reached),
				days: num(v.days),
				goal: wholeNumber(num(v.goal)),
			});
		case "who_minutes":
			return num(v.minutes) >= 150
				? m.hl_who_ok({ minutes: num(v.minutes) })
				: m.hl_who_low({ minutes: num(v.minutes) });
		case "effort_effect":
			return num(v.gap) > 0
				? m.hl_effort_costs({ hard: num(v.hard), easy: num(v.easy) })
				: m.hl_effort_free({ hard: num(v.hard), easy: num(v.easy) });
		case "top_activity":
			return m.hl_top_activity({
				title: String(v.title),
				count: num(v.count),
				time: longDuration(num(v.minutes)),
			});
		default:
			return null;
	}
}

const signed = (v: number, text: string) => `${v >= 0 ? "+" : "−"}${text}`;

function figure(h: Highlight): string {
	const v = h.values;
	switch (h.key) {
		case "sleep_vs_goal":
			return signed(num(v.diff), longDuration(Math.abs(num(v.diff))));
		case "regularity":
			return `± ${num(v.sd)} min`;
		case "short_weekday": {
			const day = weekdayName(num(v.weekday));
			return day.charAt(0).toUpperCase() + day.slice(1);
		}
		case "sleep_debt":
			return sleepDuration(num(v.debt));
		case "recovery_trend":
			return signed(num(v.delta), `${Math.abs(num(v.delta))} pts`);
		case "sleep_effect":
			return `+${Math.abs(num(v.gap))} pts`;
		case "vital_off":
			return `${num(v.last)} ${v.unit}`;
		case "steps_goal_days":
			return `${num(v.reached)} / ${num(v.days)}`;
		case "who_minutes":
			return `${num(v.minutes)} min`;
		case "effort_effect":
			return signed(-num(v.gap), `${Math.abs(num(v.gap))} pts`);
		default:
			return "";
	}
}

const COLS: Record<number, string> = {
	1: "",
	2: "md:grid-cols-2",
	3: "md:grid-cols-3",
	4: "md:grid-cols-2 xl:grid-cols-4",
};

export function Highlights({ items }: { items: Highlight[] }) {
	const cards = items.flatMap((h) => {
		const text = h.key === "top_activity" ? null : sentence(h);
		return text
			? [
					{
						key: `${h.key}-${String(h.values.metric ?? "")}`,
						tone: h.tone,
						text,
						figure: figure(h),
					},
				]
			: [];
	});
	if (cards.length === 0) return null;
	const shown = cards.slice(0, 4);
	return (
		<Panel icon={RiLightbulbFlashLine} title={m.highlights_title()}>
			<ul className={`grid divide-y md:divide-y-0 ${COLS[shown.length]}`}>
				{shown.map((c, i) => (
					<li
						key={c.key}
						className={`flex flex-col gap-2 p-5 ${i > 0 ? "md:border-l" : ""} ${shown.length === 4 && i === 2 ? "md:border-l-0 xl:border-l" : ""} ${shown.length === 4 && i >= 2 ? "md:border-t xl:border-t-0" : ""}`}
					>
						<span className="flex items-center gap-2">
							<span className={`size-2 shrink-0 rounded-full ${TONE[c.tone]}`} />
							<span className="font-light text-[22px] tabular-nums leading-none tracking-[-0.02em]">
								{c.figure}
							</span>
						</span>
						<p className="text-pretty text-muted-foreground text-sm leading-relaxed">{c.text}</p>
					</li>
				))}
			</ul>
		</Panel>
	);
}
