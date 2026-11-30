import night from "#/assets/night.webp";
import { LogoMark } from "#/components/Logo";
import { m } from "#/paraglide/messages.js";
import { Laurel } from "./Laurel";

const WEEK = [58, 52, 61, 49, 64, 71, 66];
const W = 420;
const H = 150;
const POINTS = WEEK.map((value, i) => [(i / (WEEK.length - 1)) * W, H - ((value - 40) / 40) * H]);
const LINE = POINTS.reduce((d, [x, y], i) => {
	if (i === 0) return `M${x},${y}`;
	const [px, py] = POINTS[i - 1];
	const cx = (px + x) / 2;
	return `${d} C${cx},${py} ${cx},${y} ${x},${y}`;
}, "");
const AREA = `${LINE} L${W},${H} L0,${H} Z`;

export function AuthShowcase() {
	return (
		<div
			className="relative isolate flex h-full flex-col items-center justify-center overflow-hidden rounded-[20px] px-10 text-center text-white"
			aria-hidden="true"
		>
			<img src={night} alt="" className="absolute inset-0 -z-20 size-full object-cover" />
			<div className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgb(6_10_20/55%),rgb(6_10_20/25%)_60%,rgb(6_10_20/10%))]" />
			<p className="max-w-[15ch] text-balance font-semibold text-[44px] leading-[1.02] tracking-[-0.035em]">
				{m.showcase_title()}
			</p>
			<div className="mt-8 flex items-center gap-2 text-white/90">
				<Laurel />
				<div className="leading-tight">
					<p className="font-medium text-[15px]">Google Research</p>
					<p className="mt-1 font-mono text-[11px] text-white/70">Aorta Age, 2026</p>
				</div>
				<Laurel flip />
			</div>
			<div className="glass mt-10 w-full max-w-[460px] overflow-hidden rounded-[18px] text-left">
				<div className="flex items-start justify-between p-5 pb-0">
					<div>
						<p className="font-mono text-[11px] text-white/70">{m.showcase_recovery()}</p>
						<p className="mt-3 font-medium text-[30px] tabular-nums leading-none">66 %</p>
						<p className="mt-2 flex items-center gap-1.5 text-[13px] text-white/75">
							<span className="size-1.5 rounded-full bg-[#f5b544]" />
							{m.showcase_moderate()}
						</p>
					</div>
					<LogoMark className="size-8 border border-white/20 bg-transparent" />
				</div>
				<svg
					viewBox={`0 0 ${W} ${H}`}
					className="mt-4 block h-[150px] w-full"
					preserveAspectRatio="none"
				>
					<defs>
						<linearGradient id="showcase-fill" x1="0" y1="0" x2="0" y2="1">
							<stop offset="0" stopColor="#fff" stopOpacity="0.35" />
							<stop offset="1" stopColor="#fff" stopOpacity="0" />
						</linearGradient>
					</defs>
					<path d={AREA} fill="url(#showcase-fill)" />
					<path
						d={LINE}
						fill="none"
						stroke="#fff"
						strokeWidth="2"
						vectorEffect="non-scaling-stroke"
					/>
				</svg>
				<div className="flex justify-between px-5 pb-4 font-mono text-[11px] text-white/60">
					{m
						.showcase_days()
						.split(",")
						.map((day) => (
							<span key={day}>{day}</span>
						))}
				</div>
			</div>
		</div>
	);
}
