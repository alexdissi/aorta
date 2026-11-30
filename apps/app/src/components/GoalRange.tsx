import type { CSSProperties } from "react";
import { cn } from "#/lib/utils";

type Props = {
	label: string;
	value: number;
	min: number;
	max: number;
	step: number;
	color: string;
	onChange: (value: number) => void;
	className?: string;
};

export function GoalRange({ label, value, min, max, step, color, onChange, className }: Props) {
	const fill = `${((value - min) / (max - min)) * 100}%`;
	return (
		<input
			type="range"
			aria-label={label}
			min={min}
			max={max}
			step={step}
			value={value}
			onChange={(e) => onChange(Number(e.target.value))}
			className={cn("goal-range w-full", className)}
			style={{ "--goal": color, "--fill": fill } as CSSProperties}
		/>
	);
}
