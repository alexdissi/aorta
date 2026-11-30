import { RiHotelBedLine } from "@remixicon/react";
import { Button } from "#/components/ui/button";
import { m } from "#/paraglide/messages.js";
import { addMinutes } from "#/utils/format";
import { bigNumber, Stepper, TileShell } from "./GoalTile";

const START = 18 * 60;
const SPAN = 18 * 60;
const HOURS = [18, 21, 0, 3, 6, 9, 12];

const toMinutes = (clock: string) => {
	const [h, min] = clock.split(":").map(Number);
	return h * 60 + min;
};
const toClock = (minutes: number) => {
	const total = ((minutes % 1440) + 1440) % 1440;
	return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
};
const offset = (clock: string) => (toMinutes(clock) - START + 1440) % 1440;

export function BedtimeTile({
	bedtime,
	sleepMinutes,
	onChange,
}: {
	bedtime: string;
	sleepMinutes: number;
	onChange: (bedtime: string) => void;
}) {
	return (
		<TileShell
			icon={RiHotelBedLine}
			label={m.bedtime_goal()}
			action={
				bedtime && (
					<button
						type="button"
						onClick={() => onChange("")}
						className="rounded-sm text-muted-foreground text-xs outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
					>
						{m.bedtime_remove()}
					</button>
				)
			}
		>
			{bedtime ? (
				<>
					<div className="mt-5 flex items-end justify-between gap-4">
						<span className={bigNumber}>{bedtime}</span>
						<Stepper
							label={m.bedtime_goal()}
							onStep={(direction) => onChange(toClock(toMinutes(bedtime) + direction * 15))}
						/>
					</div>
					<div className="relative mt-6 h-9 rounded-xl bg-foreground/[0.04]">
						<div
							className="absolute inset-y-1.5 rounded-lg bg-sleep/25 ring-1 ring-sleep/50 ring-inset"
							style={{
								left: `${(offset(bedtime) / SPAN) * 100}%`,
								width: `${(Math.min(sleepMinutes, SPAN - offset(bedtime)) / SPAN) * 100}%`,
							}}
						/>
						<div
							className="absolute inset-y-0 w-0.5 bg-sleep"
							style={{ left: `${(offset(bedtime) / SPAN) * 100}%` }}
						/>
						<input
							type="range"
							aria-label={m.bedtime_goal()}
							min={0}
							max={SPAN - 15}
							step={15}
							value={offset(bedtime)}
							onChange={(e) => onChange(toClock(START + Number(e.target.value)))}
							className="absolute inset-0 w-full cursor-ew-resize opacity-0"
						/>
					</div>
					<div className="mt-2 flex justify-between text-[10px] text-muted-foreground tabular-nums">
						{HOURS.map((hour) => (
							<span key={hour}>{`${String(hour).padStart(2, "0")}:00`}</span>
						))}
					</div>
					<div className="mt-auto pt-5 text-xs">
						<p className="text-foreground/75">
							{m.sleep_window({ time: addMinutes(bedtime, sleepMinutes) })}
						</p>
						<p className="mt-0.5 text-muted-foreground">{m.goal_affects_bedtime()}</p>
					</div>
				</>
			) : (
				<div className="mt-5 flex flex-1 flex-col justify-between gap-5">
					<p className="max-w-[44ch] text-muted-foreground text-sm leading-relaxed">
						{m.bedtime_none()}
					</p>
					<Button variant="outline" className="self-start" onClick={() => onChange("23:00")}>
						{m.bedtime_set()}
					</Button>
				</div>
			)}
		</TileShell>
	);
}
