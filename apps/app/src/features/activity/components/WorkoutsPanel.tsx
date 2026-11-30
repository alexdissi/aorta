import { RiRunLine } from "@remixicon/react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Panel } from "#/components/Panel";
import { Button } from "#/components/ui/button";
import type { ActivityInsights } from "#/features/insights/schemas/insights.schema";
import { m } from "#/paraglide/messages.js";
import { getLocale } from "#/paraglide/runtime.js";

const COLLAPSED = 8;
const DISTANCE = /WALK|RUN|BIK|CYCL|HIK|SWIM|ROW|SKI/;

export function WorkoutsPanel({ data }: { data: ActivityInsights }) {
	const [all, setAll] = useState(false);
	const navigate = useNavigate();
	const shown = all ? data.workouts : data.workouts.slice(0, COLLAPSED);
	const day = new Intl.DateTimeFormat(getLocale(), {
		weekday: "short",
		day: "numeric",
		month: "short",
		timeZone: "UTC",
	});
	return (
		<Panel
			icon={RiRunLine}
			title={m.recent_workouts()}
			action={
				<span className="text-muted-foreground text-xs tabular-nums">
					{m.workout_minutes({ minutes: data.workout_minutes })}
				</span>
			}
		>
			{data.workouts.length === 0 ? (
				<p className="p-5 text-muted-foreground text-sm">{m.no_workouts()}</p>
			) : (
				<div className="overflow-x-auto">
					<table className="w-full text-sm">
						<thead>
							<tr className="text-left text-muted-foreground text-xs">
								<th className="px-4 py-2.5 font-normal">{m.workout()}</th>
								<th className="px-4 py-2.5 text-right font-normal">{m.duration()}</th>
								<th className="px-4 py-2.5 text-right font-normal">{m.distance()}</th>
								<th className="px-4 py-2.5 text-right font-normal">{m.avg_hr()}</th>
								<th className="hidden px-4 py-2.5 text-right font-normal sm:table-cell">kcal</th>
							</tr>
						</thead>
						<tbody className="divide-y border-t">
							{shown.map((w) => (
								<tr
									key={w.id}
									className="cursor-pointer transition-colors hover:bg-foreground/[0.03]"
									onClick={() => navigate({ to: "/workouts/$id", params: { id: w.id } })}
								>
									<td className="px-4 py-3">
										<Link
											to="/workouts/$id"
											params={{ id: w.id }}
											className="font-medium hover:underline"
										>
											{w.title ?? m.workout()}
										</Link>
										<p className="text-muted-foreground text-xs">
											{day.format(new Date(`${w.date}T12:00:00Z`))}
										</p>
									</td>
									<td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
										{w.minutes} min
									</td>
									<td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
										{w.distance_m != null && w.distance_m >= 100 && DISTANCE.test(w.type ?? "")
											? `${(w.distance_m / 1000).toFixed(1)} km`
											: "—"}
									</td>
									<td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
										{w.avg_hr != null ? `${Math.round(w.avg_hr)} bpm` : "—"}
									</td>
									<td className="hidden whitespace-nowrap px-4 py-3 text-right tabular-nums sm:table-cell">
										{w.kcal != null ? Math.round(w.kcal) : "—"}
									</td>
								</tr>
							))}
						</tbody>
					</table>
					{data.workouts.length > COLLAPSED && (
						<div className="border-t p-2">
							<Button
								variant="ghost"
								size="sm"
								className="w-full"
								onClick={() => setAll((v) => !v)}
							>
								{all ? m.show_less() : m.show_all_workouts({ count: data.workouts.length })}
							</Button>
						</div>
					)}
				</div>
			)}
		</Panel>
	);
}
