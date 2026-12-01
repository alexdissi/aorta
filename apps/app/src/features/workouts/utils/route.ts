import { getLocale } from "#/paraglide/runtime.js";

export type LngLat = [number, number];

export function decodePolyline(encoded: string): LngLat[] {
	const out: LngLat[] = [];
	let index = 0;
	let lat = 0;
	let lng = 0;
	const next = () => {
		let result = 0;
		let shift = 0;
		let byte: number;
		do {
			byte = encoded.charCodeAt(index++) - 63;
			result |= (byte & 0x1f) << shift;
			shift += 5;
		} while (byte >= 0x20);
		return result & 1 ? ~(result >> 1) : result >> 1;
	};
	while (index < encoded.length) {
		lat += next();
		lng += next();
		out.push([lng / 1e5, lat / 1e5]);
	}
	return out;
}

export function paceLabel(secondsPerKm: number): string {
	const total = Math.round(secondsPerKm);
	return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export function clockDuration(seconds: number): string {
	const total = Math.round(seconds);
	const h = Math.floor(total / 3600);
	const min = Math.floor((total % 3600) / 60);
	const sec = total % 60;
	const mm = String(min).padStart(h ? 2 : 1, "0");
	return `${h ? `${h}:` : ""}${mm}:${String(sec).padStart(2, "0")}`;
}

export function km(meters: number): string {
	return `${(meters / 1000).toLocaleString(getLocale(), { maximumFractionDigits: 2, minimumFractionDigits: meters < 10000 ? 2 : 1 })} km`;
}

export function paceSeries(
	t: number[],
	d: number[],
	windowSeconds = 30,
	stoppedSpeed = 1.2,
): (number | null)[] {
	return t.map((_, i) => {
		let lo = i;
		let hi = i;
		while (lo > 0 && t[i] - t[lo] < windowSeconds / 2) lo--;
		while (hi < t.length - 1 && t[hi] - t[i] < windowSeconds / 2) hi++;
		const seconds = t[hi] - t[lo];
		const meters = d[hi] - d[lo];
		if (seconds <= 0) return null;
		const speed = meters / seconds;
		if (speed < stoppedSpeed) return null;
		return 1000 / speed;
	});
}

export type Lap = {
	index: number;
	distanceM: number;
	seconds: number;
	pace: number;
	heartRate: number | null;
	elevation: number | null;
};

type SampleSeries = { t: number[]; d: number[]; hr: (number | null)[]; alt: (number | null)[] };

function inRange(samples: SampleSeries, from: number, to: number) {
	const idx: number[] = [];
	samples.d.forEach((d, i) => {
		if (d >= from && d <= to) idx.push(i);
	});
	return idx;
}

export function lapsOf(
	splits: { distance_m: number; active_seconds: number }[],
	samples?: SampleSeries,
): Lap[] {
	let start = 0;
	return splits.map((s, i) => {
		const end = start + s.distance_m;
		let heartRate: number | null = null;
		let elevation: number | null = null;
		if (samples) {
			const idx = inRange(samples, start, end);
			const hr = idx.map((k) => samples.hr[k]).filter((v): v is number => v != null);
			if (hr.length) heartRate = hr.reduce((a, b) => a + b, 0) / hr.length;
			const alt = idx.map((k) => samples.alt[k]).filter((v): v is number => v != null);
			if (alt.length > 1) elevation = alt[alt.length - 1] - alt[0];
		}
		start = end;
		return {
			index: i + 1,
			distanceM: s.distance_m,
			seconds: s.active_seconds,
			pace: (s.active_seconds / Math.max(s.distance_m, 1)) * 1000,
			heartRate,
			elevation,
		};
	});
}

export function plausibleLaps(laps: Lap[]): Lap[] {
	const sorted = laps.map((l) => l.pace).sort((a, b) => a - b);
	const median = sorted[Math.floor(sorted.length / 2)];
	return laps.filter((l) => l.distanceM >= 990 || (l.pace > median * 0.6 && l.pace < median * 2));
}

export function cadence(steps: number | null, seconds: number): number | null {
	if (steps == null || seconds <= 0) return null;
	return steps / (seconds / 60);
}

export function smooth(values: (number | null)[], radius: number): (number | null)[] {
	return values.map((v, i) => {
		if (v == null) return null;
		let sum = 0;
		let count = 0;
		for (let k = Math.max(0, i - radius); k <= Math.min(values.length - 1, i + radius); k++) {
			const x = values[k];
			if (x != null) {
				sum += x;
				count++;
			}
		}
		return sum / count;
	});
}

export function clampToPercentiles(
	values: (number | null)[],
	low = 0.05,
	high = 0.95,
): (number | null)[] {
	const known = values.filter((v): v is number => v != null).sort((a, b) => a - b);
	if (known.length < 10) return values;
	const lo = known[Math.floor(known.length * low)];
	const hi = known[Math.floor(known.length * high)];
	return values.map((v) => (v == null ? null : Math.min(Math.max(v, lo), hi)));
}

export function bestEffort(t: number[], d: number[], meters: number): number | null {
	if (d.length < 2 || d[d.length - 1] < meters) return null;
	let best = Number.POSITIVE_INFINITY;
	let j = 0;
	for (let i = 0; i < d.length; i++) {
		while (j < d.length && d[j] - d[i] < meters) j++;
		if (j >= d.length) break;
		const over = d[j] - d[i] - meters;
		const segment = d[j] - d[j - 1];
		const correction = segment > 0 ? ((t[j] - t[j - 1]) * over) / segment : 0;
		best = Math.min(best, t[j] - t[i] - correction);
	}
	return Number.isFinite(best) ? best : null;
}

export function splitsFromSamples(samples: {
	t: number[];
	d: number[];
}): { distance_m: number; active_seconds: number }[] {
	const out: { distance_m: number; active_seconds: number }[] = [];
	let fromD = 0;
	let fromT = 0;
	let next = 1000;
	samples.d.forEach((d, i) => {
		if (d >= next) {
			out.push({ distance_m: d - fromD, active_seconds: samples.t[i] - fromT });
			fromD = d;
			fromT = samples.t[i];
			next += 1000;
		}
	});
	const lastD = samples.d.at(-1) ?? 0;
	const lastT = samples.t.at(-1) ?? 0;
	if (lastD - fromD >= 50) out.push({ distance_m: lastD - fromD, active_seconds: lastT - fromT });
	return out;
}
