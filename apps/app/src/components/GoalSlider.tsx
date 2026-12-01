import type { ReactNode } from "react";
import { GoalRange } from "#/components/GoalRange";

export function GoalSlider({
	label,
	value,
	display,
	min,
	max,
	step,
	color,
	onChange,
}: {
	label: string;
	value: number;
	display: ReactNode;
	min: number;
	max: number;
	step: number;
	color: string;
	onChange: (value: number) => void;
}) {
	return (
		<div className="space-y-4">
			<div className="flex items-baseline justify-between gap-4">
				<span className="font-medium text-sm">{label}</span>
				<span className="font-light text-display-sm tabular-nums leading-none tracking-[-0.04em]">
					{display}
				</span>
			</div>
			<GoalRange
				label={label}
				value={value}
				min={min}
				max={max}
				step={step}
				color={color}
				onChange={onChange}
			/>
		</div>
	);
}
