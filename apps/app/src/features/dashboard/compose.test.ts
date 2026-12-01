import { describe, expect, test } from "bun:test";
import { composeLayout, holes } from "./compose";

const ALL = [
	"scores",
	"goals",
	"recovery",
	"stress",
	"sleep",
	"effort",
	"hrv",
	"resting_hr",
	"steps",
	"workout",
];
const SIZES: Record<string, string> = {
	scores: "wml",
	goals: "swm",
	recovery: "swml",
	stress: "swml",
	sleep: "swml",
	effort: "swml",
	hrv: "swm",
	resting_hr: "swm",
	steps: "swm",
	workout: "sw",
};

const subsets = Array.from({ length: (1 << ALL.length) - 1 }, (_, i) =>
	ALL.filter((_, b) => ((i + 1) >> b) & 1),
);

describe("composeLayout", () => {
	test("keeps every picked widget once, in a size it supports", () => {
		for (const picked of subsets) {
			const layout = composeLayout(picked);
			expect(layout.map((w) => w.kind).sort()).toEqual([...picked].sort());
			for (const w of layout) expect(SIZES[w.kind]).toContain(w.size);
		}
	});

	test("fills the desktop grid without gaps unless a lone small widget makes it impossible", () => {
		const gaps = subsets.filter((picked) => holes(composeLayout(picked)) > 0);
		expect(gaps).toEqual([["goals"], ["hrv"], ["resting_hr"], ["steps"], ["workout"]]);
	});

	test("gives each widget its natural size when the grid allows it", () => {
		expect(composeLayout(ALL)).toEqual([
			{ kind: "scores", size: "w" },
			{ kind: "goals", size: "w" },
			{ kind: "recovery", size: "m" },
			{ kind: "stress", size: "m" },
			{ kind: "sleep", size: "m" },
			{ kind: "effort", size: "m" },
			{ kind: "hrv", size: "s" },
			{ kind: "resting_hr", size: "s" },
			{ kind: "steps", size: "s" },
			{ kind: "workout", size: "s" },
		]);
		expect(composeLayout(["recovery", "sleep", "stress"])).toEqual([
			{ kind: "recovery", size: "m" },
			{ kind: "stress", size: "m" },
			{ kind: "sleep", size: "l" },
		]);
	});

	test("one layout is fast enough to recompute on every tick", () => {
		const start = performance.now();
		composeLayout(ALL);
		expect(performance.now() - start).toBeLessThan(50);
	});
});
