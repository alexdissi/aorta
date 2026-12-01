import { RiHeartPulseLine } from "@remixicon/react";
import { Panel } from "#/components/Panel";
import { m } from "#/paraglide/messages.js";
import type { Samples, WorkoutDetail } from "../schemas/workout.schema";

type Zones = NonNullable<WorkoutDetail["zones"]>;
type Key = keyof Zones;

const ZONES: { key: Key; label: () => string; hint: () => string; color: string }[] = [
	{ key: "peak", label: m.zone_peak, hint: m.zone_peak_hint, color: "#e5484d" },
	{ key: "vigorous", label: m.zone_vigorous, hint: m.zone_vigorous_hint, color: "#f0712f" },
	{ key: "moderate", label: m.zone_moderate, hint: m.zone_moderate_hint, color: "#f5b14c" },
	{ key: "light", label: m.zone_light, hint: m.zone_light_hint, color: "#4cb782" },
];
const BELOW = "color-mix(in srgb, var(--foreground) 14%, transparent)";

function thresholds(hr: number[], zones: Zones, seconds: number) {
	const sorted = [...hr].sort((a, b) => a - b);
	const at = (share: number) =>
		sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(sorted.length * (1 - share))))];
	const counted = ZONES.reduce((sum, z) => sum + zones[z.key], 0);
	const total = Math.max(seconds, counted, 1);
	let above = 0;
	const out: Partial<Record<Key, number>> = {};
	for (const z of ZONES) {
		above += zones[z.key] / total;
		out[z.key] = zones[z.key] > 0 ? at(Math.min(above, 1)) : undefined;
	}
	return out;
}

function zoneOf(bpm: number, limits: Partial<Record<Key, number>>): Key | null {
	for (const z of ZONES) {
		const limit = limits[z.key];
		if (limit != null && bpm >= limit) return z.key;
	}
	return null;
}

export function ZonesPanel({
	zones,
	samples,
	seconds,
}: {
	zones: Zones;
	samples?: Samples;
	seconds: number;
}) {
	const total = Math.max(
		ZONES.reduce((sum, z) => sum + zones[z.key], 0),
		1,
	);
	const top = Math.max(...ZONES.map((z) => zones[z.key]), 1);
	const hr = samples?.hr.filter((v): v is number => v != null) ?? [];
	const limits = hr.length > 20 ? thresholds(hr, zones, seconds) : null;
	const lowest = ZONES.findLastIndex((z) => zones[z.key] > 0);
	const range = (i: number) => {
		if (!limits) return null;
		const low = limits[ZONES[i].key];
		if (low == null) return null;
		const higher = ZONES.slice(0, i)
			.map((z) => limits[z.key])
			.findLast((v) => v != null);
		if (higher == null) return `≥ ${Math.round(low)} bpm`;
		if (i === lowest) return `< ${Math.round(higher)} bpm`;
		return `${Math.round(low)}–${Math.round(higher) - 1} bpm`;
	};
	const strip =
		limits && samples
			? samples.hr.map((v, i) => ({
					color:
						v == null
							? "transparent"
							: (ZONES.find((z) => z.key === zoneOf(v, limits))?.color ?? BELOW),
					width:
						((samples.t[Math.min(i + 1, samples.t.length - 1)] - samples.t[i]) /
							Math.max(samples.t[samples.t.length - 1], 1)) *
						100,
				}))
			: null;

	return (
		<Panel icon={RiHeartPulseLine} title={m.zones_title()}>
			{strip && (
				<div className="border-b px-5 pt-4 pb-3">
					<div className="flex h-3 overflow-hidden rounded-full">
						{strip.map((s, i) => (
							<span key={samples?.t[i]} style={{ width: `${s.width}%`, background: s.color }} />
						))}
					</div>
					<p className="mt-2 text-muted-foreground text-xs">
						{m.zones_timeline()} ·{" "}
						<span title={m.zones_estimate_note()}>{m.zones_estimated()}</span>
					</p>
				</div>
			)}
			<ul className="divide-y">
				{ZONES.map((z, i) => {
					if (zones[z.key] < 30) return null;
					const share = zones[z.key] / total;
					const bpm = range(i);
					return (
						<li
							key={z.key}
							className="grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-3 px-5 py-3 text-sm sm:grid-cols-[2.25rem_minmax(0,9rem)_minmax(0,1fr)_4rem]"
						>
							<span className="font-mono text-muted-foreground text-xs">Z{ZONES.length - i}</span>
							<span>
								{z.label()}
								<span className="block text-muted-foreground text-xs tabular-nums">
									{bpm ?? z.hint()}
								</span>
							</span>
							<div className="hidden items-center gap-3 sm:flex">
								<div className="h-2 flex-1 rounded-full bg-foreground/[0.06]">
									<div
										className="h-full rounded-full"
										style={{ width: `${(zones[z.key] / top) * 100}%`, background: z.color }}
									/>
								</div>
								<span className="w-10 text-right text-muted-foreground text-xs tabular-nums">
									{Math.round(share * 100)} %
								</span>
							</div>
							<span className="whitespace-nowrap text-right tabular-nums">
								{Math.round(zones[z.key] / 60)} min
								<span className="ml-2 text-muted-foreground text-xs sm:hidden">
									{Math.round(share * 100)} %
								</span>
							</span>
						</li>
					);
				})}
			</ul>
		</Panel>
	);
}
