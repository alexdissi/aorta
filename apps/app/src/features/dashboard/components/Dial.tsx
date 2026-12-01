const SWEEP = 270;

function arc(r: number, from: number, to: number) {
	const point = (deg: number) => {
		const rad = ((deg - 90) * Math.PI) / 180;
		return [60 + r * Math.cos(rad), 60 + r * Math.sin(rad)];
	};
	const [x1, y1] = point(from);
	const [x2, y2] = point(to);
	return `M${x1},${y1} A${r},${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x2},${y2}`;
}

export function Dial({
	value,
	color,
	label,
	caption,
	size = 104,
}: {
	value: number | null;
	color: string;
	label: string;
	caption?: string;
	size?: number;
}) {
	const start = -SWEEP / 2;
	const end = start + (SWEEP * Math.max(0, Math.min(value ?? 0, 100))) / 100;
	const rad = ((end - 90) * Math.PI) / 180;
	const ticks = Array.from({ length: 11 }, (_, k) => start + (SWEEP * k) / 10);
	return (
		<figure className="flex flex-col items-center">
			<div className="relative" style={{ width: size, height: size }}>
				<svg viewBox="0 0 120 120" className="absolute inset-0 size-full" aria-hidden="true">
					{ticks.map((t) => {
						const a = ((t - 90) * Math.PI) / 180;
						return (
							<line
								key={t}
								x1={60 + 56 * Math.cos(a)}
								y1={60 + 56 * Math.sin(a)}
								x2={60 + 59 * Math.cos(a)}
								y2={60 + 59 * Math.sin(a)}
								className="stroke-foreground/20"
								strokeWidth="1.2"
								strokeLinecap="round"
							/>
						);
					})}
					<path
						d={arc(46, start, start + SWEEP)}
						fill="none"
						className="stroke-foreground/[0.07]"
						strokeWidth="8"
						strokeLinecap="round"
					/>
					{value != null && value > 0 && (
						<>
							<path
								d={arc(46, start, end)}
								fill="none"
								stroke={color}
								strokeWidth="8"
								strokeLinecap="round"
							/>
							<circle
								cx={60 + 46 * Math.cos(rad)}
								cy={60 + 46 * Math.sin(rad)}
								r="2.2"
								className="fill-card"
							/>
						</>
					)}
				</svg>
				<span
					className="absolute inset-0 grid place-items-center font-light tabular-nums tracking-[-0.04em]"
					style={{ fontSize: size * 0.3 }}
				>
					{value ?? "—"}
				</span>
			</div>
			<figcaption className="mt-1.5 text-center">
				<span className="block text-muted-foreground text-xs">{label}</span>
				{caption && <span className="mt-0.5 block font-medium text-sm">{caption}</span>}
			</figcaption>
		</figure>
	);
}
