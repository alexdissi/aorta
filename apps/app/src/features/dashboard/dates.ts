import { addDays } from "#/utils/dates";

export const trailing = (today: string, count: number) =>
	Array.from({ length: count }, (_, i) => addDays(today, i - (count - 1)));
