const LEAVES = Array.from({ length: 7 }, (_, i) => {
	const angle = -70 + (i / 6) * 140;
	const rad = (angle * Math.PI) / 180;
	return { x: 22 - Math.cos(rad) * 16, y: 30 + Math.sin(rad) * 24, rotate: angle - 35 };
});

export function Laurel({ flip = false }: { flip?: boolean }) {
	return (
		<svg
			width="20"
			height="54"
			viewBox="0 0 30 62"
			fill="currentColor"
			aria-hidden="true"
			className={flip ? "-scale-x-100" : undefined}
		>
			<path
				d="M22 6 C 8 18, 8 44, 22 58"
				fill="none"
				stroke="currentColor"
				strokeWidth="1.4"
				strokeLinecap="round"
			/>
			{LEAVES.map((l) => (
				<ellipse
					key={l.y}
					cx={l.x}
					cy={l.y}
					rx="2.6"
					ry="5.6"
					transform={`rotate(${l.rotate} ${l.x} ${l.y})`}
				/>
			))}
		</svg>
	);
}
