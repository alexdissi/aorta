import { getLocale } from "#/paraglide/runtime.js";

const at = (date: string) => new Date(`${date}T12:00:00Z`);

export function fullDay(date: string): string {
	return new Intl.DateTimeFormat(getLocale(), {
		weekday: "long",
		day: "numeric",
		month: "long",
		timeZone: "UTC",
	}).format(at(date));
}

export type XLabel = { top: string; bottom?: string } | null;

export function xLabels(dates: string[]): XLabel[] {
	const count = dates.length;
	if (count <= 14) {
		const weekday = new Intl.DateTimeFormat(getLocale(), { weekday: "short", timeZone: "UTC" });
		return dates.map((d) => ({
			top: weekday.format(at(d)).replace(".", ""),
			bottom: String(at(d).getUTCDate()),
		}));
	}
	const every = count <= 31 ? 3 : 10;
	const short = new Intl.DateTimeFormat(getLocale(), {
		day: "numeric",
		month: "short",
		timeZone: "UTC",
	});
	return dates.map((d, i) =>
		(count - 1 - i) % every === 0 ? { top: short.format(at(d)).replace(".", "") } : null,
	);
}

export function shortDate(date: string): string {
	return new Intl.DateTimeFormat(getLocale(), { day: "numeric", month: "short", timeZone: "UTC" })
		.format(at(date))
		.replace(".", "");
}

export function weekdayName(index: number): string {
	const sunday = new Date(Date.UTC(2026, 10, 29, 12));
	sunday.setUTCDate(sunday.getUTCDate() + index);
	return new Intl.DateTimeFormat(getLocale(), { weekday: "long", timeZone: "UTC" }).format(sunday);
}
