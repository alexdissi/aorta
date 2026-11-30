import { m } from "#/paraglide/messages.js";

const PATH =
	"M0,62 C40,58 60,40 100,44 C140,48 160,70 200,64 C240,58 260,30 300,34 C340,38 360,52 400,48";

export function EmptyMetric({
	description,
	tall = false,
}: {
	description: string;
	tall?: boolean;
}) {
	return (
		<div className="p-5">
			<p className="text-[13px] text-muted-foreground">{description}</p>
			<p className="mt-3 font-medium text-[40px] text-muted-foreground/50 tabular-nums leading-none tracking-tight">
				—
			</p>
			<div className={`relative mt-4 ${tall ? "h-40" : "h-24"}`}>
				<svg
					viewBox="0 0 400 80"
					preserveAspectRatio="none"
					className="absolute inset-0 size-full bg-[repeating-linear-gradient(to_bottom,var(--border)_0_1px,transparent_1px_25%)]"
					aria-hidden="true"
				>
					<path
						d={PATH}
						fill="none"
						stroke="currentColor"
						strokeWidth="1.5"
						strokeDasharray="4 5"
						vectorEffect="non-scaling-stroke"
						className="text-muted-foreground/30"
					/>
				</svg>
				<div className="absolute inset-0 flex flex-col items-center justify-center text-center">
					<p className="font-medium text-[13px]">{m.waiting_data()}</p>
					<p className="mt-0.5 text-[12px] text-muted-foreground">{m.waiting_data_desc()}</p>
				</div>
			</div>
		</div>
	);
}
