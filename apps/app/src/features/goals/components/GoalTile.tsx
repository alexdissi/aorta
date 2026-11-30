import { RiAddLine, RiSubtractLine } from "@remixicon/react";
import type { ComponentType, ReactNode } from "react";
import { GoalRange } from "#/components/GoalRange";
import { cn } from "#/lib/utils";
import { m } from "#/paraglide/messages.js";

type Icon = ComponentType<{ className?: string }>;

export function Stepper({ label, onStep }: { label: string; onStep: (direction: -1 | 1) => void }) {
	return (
		<div className="flex gap-1.5">
			{([-1, 1] as const).map((direction) => (
				<button
					key={direction}
					type="button"
					aria-label={direction < 0 ? m.decrease({ label }) : m.increase({ label })}
					onClick={() => onStep(direction)}
					className="grid size-9 place-items-center rounded-full border bg-foreground/[0.03] text-foreground/80 outline-none transition-colors hover:bg-foreground/[0.08] focus-visible:ring-2 focus-visible:ring-ring active:scale-95"
				>
					{direction < 0 ? <RiSubtractLine className="size-4" /> : <RiAddLine className="size-4" />}
				</button>
			))}
		</div>
	);
}

export function TileShell({
	icon: Icon,
	label,
	action,
	children,
}: {
	icon: Icon;
	label: string;
	action?: ReactNode;
	children: ReactNode;
}) {
	return (
		<section className="flex flex-col rounded-2xl border bg-card p-5 shadow-xs/5 sm:p-6">
			<header className="flex items-center gap-2.5">
				<Icon className="size-[18px] text-muted-foreground" />
				<h2 className="font-medium text-[15px]">{label}</h2>
				{action && <div className="ml-auto">{action}</div>}
			</header>
			{children}
		</section>
	);
}

export const bigNumber = "font-light text-[52px] tabular-nums leading-[0.9] tracking-[-0.04em]";

export function GoalTile({
	icon,
	label,
	color,
	value,
	display,
	min,
	max,
	step,
	presets,
	affects,
	onChange,
}: {
	icon: Icon;
	label: string;
	color: string;
	value: number;
	display: (value: number) => string;
	min: number;
	max: number;
	step: number;
	presets: number[];
	affects: string;
	onChange: (value: number) => void;
}) {
	const clamp = (next: number) => Math.min(max, Math.max(min, Math.round(next / step) * step));
	return (
		<TileShell icon={icon} label={label}>
			<div className="mt-5 flex items-end justify-between gap-4">
				<span className={bigNumber}>{display(value)}</span>
				<Stepper label={label} onStep={(direction) => onChange(clamp(value + direction * step))} />
			</div>
			<GoalRange
				label={label}
				value={value}
				min={min}
				max={max}
				step={step}
				color={color}
				onChange={onChange}
				className="mt-6"
			/>
			<div className="mt-4 flex flex-wrap gap-1.5">
				{presets.map((preset) => (
					<button
						key={preset}
						type="button"
						onClick={() => onChange(preset)}
						aria-pressed={value === preset}
						className={cn(
							"rounded-full border px-2.5 py-1 text-xs tabular-nums outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
							value === preset
								? "border-transparent bg-foreground/10 text-foreground"
								: "text-muted-foreground hover:text-foreground",
						)}
					>
						{display(preset)}
					</button>
				))}
			</div>
			<p className="mt-auto pt-5 text-muted-foreground text-xs">{affects}</p>
		</TileShell>
	);
}
