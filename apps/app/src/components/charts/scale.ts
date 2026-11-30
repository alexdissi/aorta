const UNITS = [1, 2, 2.5, 5, 10];

function niceStep(raw: number): number {
	const power = 10 ** Math.floor(Math.log10(raw));
	return (UNITS.find((u) => raw / power <= u) ?? 10) * power;
}

export function niceTicks(
	max: number,
	{ step: forced, count = 4 }: { step?: number; count?: number } = {},
): number[] {
	if (max <= 0) return [0];
	const step = forced ?? niceStep(max / count);
	const top = Math.ceil(max / step) * step;
	const ticks: number[] = [];
	for (let v = 0; v <= top + step / 1000; v += step) ticks.push(Math.round(v * 1000) / 1000);
	return ticks;
}

export function minuteTicks(max: number): number[] {
	const hours = max / 60;
	const step = hours <= 3 ? 60 : hours <= 8 ? 120 : 180;
	return niceTicks(max, { step });
}
