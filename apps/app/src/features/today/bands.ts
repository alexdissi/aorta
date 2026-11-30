import { m } from "#/paraglide/messages.js";

export type Band = "high" | "moderate" | "low";

export function bandOf(score: number): Band {
	if (score >= 67) return "high";
	if (score >= 34) return "moderate";
	return "low";
}

export const BAND_COLOR: Record<Band, string> = {
	high: "#3fb67f",
	moderate: "#f0a43a",
	low: "#e5484d",
};

export function verdict(band: Band): { title: string; advice: string } {
	if (band === "high") return { title: m.verdict_high(), advice: m.advice_high() };
	if (band === "moderate") return { title: m.verdict_moderate(), advice: m.advice_moderate() };
	return { title: m.verdict_low(), advice: m.advice_low() };
}
