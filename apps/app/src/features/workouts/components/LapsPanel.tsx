import { RiFlagLine } from "@remixicon/react";
import { useState } from "react";
import { Panel } from "#/components/Panel";
import { m } from "#/paraglide/messages.js";
import { getLocale } from "#/paraglide/runtime.js";
import type { Samples } from "../schemas/workout.schema";
import { clockDuration, type Lap, paceLabel } from "../utils/route";

const HEIGHT = 220;

function paceAxis(laps: Lap[]) {
	const fastest = Math.min(...laps.map((l) => l.pace));
	const slowest = Math.max(...laps.map((l) => l.pace));
	const top = Math.floor((fastest - 15) / 30) * 30;
	const bottom = Math.ceil((slowest + 15) / 30) * 30;
	const ticks: number[] = [];
	const step = bottom - top > 150 ? 60 : 30;
	for (let v = top; v <= bottom; v += step) ticks.push(v);
	return { top, bottom: Math.max(bottom, top + step), ticks };
}

function Profile({ samples, total }: { samples: Samples; total: number }) {
	const alt = samples.alt;
	const values = alt.filter((v): v is number => v != null);
	if (values.length < 2) return null;
	const lo = Math.min(...values);
	const hi = Math.max(...values);
	const span = Math.max(hi - lo, 8);
	const points = samples.d.flatMap((d, i) => {
		const a = alt[i];
		return a == null ? [] : [`${(d / total) * 100},${100 - ((a - lo) / span) * 45 - 5}`];
	});
	return (
		<svg
			viewBox="0 0 100 100"
			preserveAspectRatio="none"
			className="absolute inset-0 size-full"
			aria-hidden="true"
		>
			<path d={`M0,100L${points.join("L")}L100,100Z`} className="fill-foreground/[0.07]" />
		</svg>
	);
}

export function LapsPanel({ laps, samples }: { laps: Lap[]; samples?: Samples }) {
	const [hover, setHover] = useState<number | null>(null);
	const total = laps.reduce((sum, l) => sum + l.distanceM, 0);
	const { top, bottom, ticks } = paceAxis(laps);
	const y = (pace: number) => ((pace - top) / (bottom - top)) * 100;
	const fastest = Math.min(...laps.map((l) => l.pace));
	const showHr = laps.some((l) => l.heartRate != null);
	const showElevation = laps.some((l) => l.elevation != null);
	let covered = 0;
	const distance = (meters: number) =>
		(meters / 1000).toLocaleString(getLocale(), { maximumFractionDigits: 2 });

	return (
		<Panel icon={RiFlagLine} title={m.laps_title()}>
			<div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 px-5 pt-5">
				<div
					className="relative text-right text-[11px] text-muted-foreground tabular-nums"
					style={{ height: HEIGHT }}
				>
					{ticks.map((t) => (
						<span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: `${y(t)}%` }}>
							{paceLabel(t)}
						</span>
					))}
					<span className="invisible">0:00</span>
				</div>
				<div className="relative" style={{ height: HEIGHT }} onPointerLeave={() => setHover(null)}>
					{ticks.map((t) => (
						<div
							key={t}
							className="absolute inset-x-0 border-foreground/[0.07] border-t"
							style={{ top: `${y(t)}%` }}
						/>
					))}
					{samples && <Profile samples={samples} total={total} />}
					<div className="absolute inset-0 flex items-end gap-0.5">
						{laps.map((l, i) => (
							<div
								key={l.index}
								className="h-full"
								style={{ width: `${(l.distanceM / total) * 100}%` }}
								onPointerEnter={() => setHover(i)}
							>
								<div className="flex h-full items-end">
									<div
										className="w-full rounded-t-[3px] transition-colors"
										style={{
											height: `${100 - y(l.pace)}%`,
											background:
												hover === i || (hover == null && l.pace === fastest)
													? "var(--effort)"
													: "color-mix(in srgb, var(--foreground) 22%, transparent)",
										}}
									/>
								</div>
							</div>
						))}
					</div>
				</div>
				<span />
				<div className="mt-1.5 flex gap-0.5 text-[11px] text-muted-foreground tabular-nums">
					{laps.map((l) => (
						<span
							key={l.index}
							className="text-center"
							style={{ width: `${(l.distanceM / total) * 100}%` }}
						>
							{l.index}
						</span>
					))}
				</div>
			</div>
			<table className="mt-4 w-full text-sm">
				<thead>
					<tr className="border-t text-left text-muted-foreground text-xs">
						<th className="px-4 py-2.5 font-normal sm:px-5">km</th>
						<th className="px-3 py-2.5 font-normal">{m.pace()}</th>
						{showHr && <th className="px-3 py-2.5 text-right font-normal">{m.avg_hr()}</th>}
						{showElevation && (
							<th className="hidden px-3 py-2.5 text-right font-normal sm:table-cell">
								{m.elevation_short()}
							</th>
						)}
						<th className="px-5 py-2.5 text-right font-normal">{m.elapsed()}</th>
					</tr>
				</thead>
				<tbody className="divide-y border-t">
					{laps.map((l, i) => {
						covered += l.distanceM;
						const active = hover === i;
						return (
							<tr
								key={l.index}
								className={active ? "bg-foreground/[0.04]" : undefined}
								onPointerEnter={() => setHover(i)}
								onPointerLeave={() => setHover(null)}
							>
								<td className="px-5 py-2.5 text-muted-foreground tabular-nums">
									{l.distanceM >= 990 ? l.index : distance(covered)}
								</td>
								<td
									className={`whitespace-nowrap px-3 py-2.5 tabular-nums ${l.pace === fastest ? "font-medium text-effort" : ""}`}
								>
									{paceLabel(l.pace)} /km
								</td>
								{showHr && (
									<td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">
										{l.heartRate != null ? `${Math.round(l.heartRate)} bpm` : "—"}
									</td>
								)}
								{showElevation && (
									<td className="hidden whitespace-nowrap px-3 py-2.5 text-right text-muted-foreground tabular-nums sm:table-cell">
										{l.elevation != null
											? `${l.elevation > 0 ? "+" : ""}${Math.round(l.elevation)} m`
											: "—"}
									</td>
								)}
								<td className="whitespace-nowrap px-5 py-2.5 text-right tabular-nums">
									{clockDuration(laps.slice(0, i + 1).reduce((s, x) => s + x.seconds, 0))}
								</td>
							</tr>
						);
					})}
				</tbody>
			</table>
		</Panel>
	);
}
