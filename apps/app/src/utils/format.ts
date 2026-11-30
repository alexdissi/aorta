import { m } from "#/paraglide/messages.js";
import { getLocale } from "#/paraglide/runtime.js";

const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
	["year", 365 * 24 * 3600],
	["month", 30 * 24 * 3600],
	["week", 7 * 24 * 3600],
	["day", 24 * 3600],
	["hour", 3600],
	["minute", 60],
];

export function timeAgo(iso: string): string {
	const seconds = (new Date(iso).getTime() - Date.now()) / 1000;
	for (const [unit, size] of STEPS) {
		if (Math.abs(seconds) >= size) {
			return new Intl.RelativeTimeFormat(getLocale(), { numeric: "auto" }).format(
				Math.round(seconds / size),
				unit,
			);
		}
	}
	return m.just_now();
}

export function longDate(iso: string): string {
	return new Intl.DateTimeFormat(getLocale(), { dateStyle: "long" }).format(new Date(iso));
}

export function deviceName(userAgent: string): string {
	const browser =
		[
			["Edg/", "Edge"],
			["Firefox/", "Firefox"],
			["Chrome/", "Chrome"],
			["Safari/", "Safari"],
		].find(([token]) => userAgent.includes(token))?.[1] ?? m.browser();
	const os =
		[
			["iPhone", "iPhone"],
			["iPad", "iPad"],
			["Android", "Android"],
			["Mac OS X", "macOS"],
			["Windows", "Windows"],
			["Linux", "Linux"],
		].find(([token]) => userAgent.includes(token))?.[1] ?? "";
	return os ? m.device_on({ browser, os }) : browser;
}

export function sleepDuration(totalMinutes: number): string {
	const rounded = Math.round(Math.abs(totalMinutes));
	const hours = Math.floor(rounded / 60);
	const minutes = String(rounded % 60).padStart(2, "0");
	return m.sleep_duration({ hours, minutes });
}

export function hoursTick(totalMinutes: number): string {
	const hours = Math.floor(totalMinutes / 60);
	const minutes = Math.round(totalMinutes % 60);
	return minutes === 0 ? `${hours} h` : `${hours} h ${String(minutes).padStart(2, "0")}`;
}

export function longDuration(totalMinutes: number): string {
	if (totalMinutes < 60) return `${Math.round(totalMinutes)} min`;
	return sleepDuration(totalMinutes);
}

export function wholeNumber(value: number): string {
	return new Intl.NumberFormat(getLocale()).format(value);
}

export function addMinutes(clock: string, minutes: number): string {
	const [h, min] = clock.split(":").map(Number);
	const total = (h * 60 + min + minutes) % (24 * 60);
	return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export function ageFrom(birthDate: string): number | null {
	const born = new Date(birthDate);
	if (Number.isNaN(born.getTime())) return null;
	return Math.floor((Date.now() - born.getTime()) / (365.2425 * 24 * 3600 * 1000));
}
