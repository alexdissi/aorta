import { RiDashboard3Line } from "@remixicon/react";
import { Panel } from "#/components/Panel";
import { BAND_COLOR, bandOf, verdict } from "#/features/today/bands";
import { m } from "#/paraglide/messages.js";
import type { WidgetSize } from "../size";
import { Dial } from "./Dial";

const effortWord = (v: number) =>
	v < 34 ? m.effort_calm() : v < 67 ? m.effort_moderate() : m.effort_intense();
const sleepWord = (v: number) =>
	v >= 85 ? m.sleep_word_great() : v >= 70 ? m.sleep_word_good() : m.sleep_word_short();

export function ScoresWidget({
	recovery,
	sleep,
	effort,
	size,
}: {
	recovery: number | null;
	sleep: number | null;
	effort: number | null;
	size: WidgetSize;
}) {
	const dial = size === "w" ? 76 : size === "m" ? 140 : 180;
	const items = [
		{
			key: "effort",
			value: effort,
			color: "var(--effort)",
			label: m.metric_effort(),
			caption: effort != null ? effortWord(effort) : undefined,
		},
		{
			key: "recovery",
			value: recovery,
			color: recovery != null ? BAND_COLOR[bandOf(recovery)] : "",
			label: m.metric_recovery(),
			caption: recovery != null ? verdict(bandOf(recovery)).title : undefined,
		},
		{
			key: "sleep",
			value: sleep,
			color: "var(--sleep)",
			label: m.metric_sleep(),
			caption: sleep != null ? sleepWord(sleep) : undefined,
		},
	];
	const advice = recovery != null ? verdict(bandOf(recovery)).advice : null;
	return (
		<Panel icon={RiDashboard3Line} title={m.widget_scores()}>
			<div className="flex h-full flex-col">
				<div className="grid flex-1 grid-cols-3 items-center divide-x">
					{items.map((i) => (
						<div key={i.key} className="px-2">
							<Dial
								value={i.value}
								color={i.color}
								label={i.label}
								caption={i.caption}
								size={dial}
							/>
						</div>
					))}
				</div>
				{size !== "w" && advice && (
					<p className="border-t px-5 py-4 text-pretty text-muted-foreground text-sm leading-relaxed">
						{advice}
					</p>
				)}
			</div>
		</Panel>
	);
}
