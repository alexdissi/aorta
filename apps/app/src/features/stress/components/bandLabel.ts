import { m } from "#/paraglide/messages.js";
import { bandOfStress } from "../schemas/stress.schema";

export function bandLabel(score: number): string {
	const band = bandOfStress(score);
	return band === "low" ? m.stress_low() : band === "medium" ? m.stress_medium() : m.stress_high();
}
