import type { WidgetPlacement } from "./services/dashboardApi";
import type { WidgetSize } from "./size";

const ORDER = [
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

const CHOICES: Record<string, [WidgetSize, number][]> = {
	scores: [
		["w", 0],
		["l", 3],
		["m", 4],
	],
	goals: [
		["w", 0],
		["m", 1],
		["s", 3],
	],
	recovery: [
		["m", 0],
		["l", 1],
		["w", 3],
		["s", 5],
	],
	stress: [
		["m", 0],
		["l", 1],
		["w", 3],
		["s", 5],
	],
	sleep: [
		["m", 0],
		["l", 1],
		["w", 3],
		["s", 5],
	],
	effort: [
		["m", 0],
		["l", 1],
		["w", 3],
		["s", 5],
	],
	hrv: [
		["s", 0],
		["w", 1],
		["m", 3],
	],
	resting_hr: [
		["s", 0],
		["w", 1],
		["m", 3],
	],
	steps: [
		["s", 0],
		["w", 1],
		["m", 3],
	],
	workout: [
		["s", 0],
		["w", 1],
	],
};

export const SHAPE: Record<WidgetSize, [number, number]> = {
	s: [1, 1],
	w: [2, 1],
	m: [2, 2],
	l: [4, 2],
};

const HOLE = 100;

export function holes(layout: WidgetPlacement[], columns = 4): number {
	const rows: number[] = [];
	let row = 0;
	let col = 0;
	let used = 0;
	for (const w of layout) {
		const [width, height] = SHAPE[w.size];
		const span = Math.min(width, columns);
		const mask = (1 << span) - 1;
		for (;;) {
			if (col + span > columns) {
				row++;
				col = 0;
				continue;
			}
			let free = true;
			for (let r = row; r < row + height; r++) if ((rows[r] ?? 0) & (mask << col)) free = false;
			if (free) break;
			col++;
		}
		for (let r = row; r < row + height; r++) rows[r] = (rows[r] ?? 0) | (mask << col);
		used += span * height;
		col += span;
	}
	return rows.length * columns - used;
}

export function composeLayout(selected: string[]): WidgetPlacement[] {
	const kinds = ORDER.filter((k) => selected.includes(k));
	let best: WidgetPlacement[] = [];
	let bestCost = Number.POSITIVE_INFINITY;
	const current: WidgetPlacement[] = [];
	const walk = (i: number, cost: number) => {
		if (cost >= bestCost) return;
		if (i === kinds.length) {
			const total = cost + holes(current) * HOLE;
			if (total < bestCost) {
				bestCost = total;
				best = [...current];
			}
			return;
		}
		for (const [size, penalty] of CHOICES[kinds[i]]) {
			current.push({ kind: kinds[i], size });
			walk(i + 1, cost + penalty);
			current.pop();
		}
	};
	walk(0, 0);
	return best;
}
