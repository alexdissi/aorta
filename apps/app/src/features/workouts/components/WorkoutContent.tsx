import { RiArrowLeftLine, RiMapPin2Line } from "@remixicon/react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useState } from "react";
import { fullDay } from "#/components/charts/axis";
import { PageLayout } from "#/components/layout/PageLayout";
import { Panel } from "#/components/Panel";
import { Button } from "#/components/ui/button";
import { healthConnectUrl } from "#/features/account/services/accountApi";
import { healthProvidersQuery } from "#/features/account/services/accountQueries";
import { LOCATION_SCOPE } from "#/features/sources/permissions";
import { m } from "#/paraglide/messages.js";
import { getLocale } from "#/paraglide/runtime.js";
import { wholeNumber } from "#/utils/format";
import { workoutQuery } from "../services/workoutQueries";
import {
	cadence,
	clockDuration,
	km,
	type LngLat,
	lapsOf,
	paceLabel,
	plausibleLaps,
} from "../utils/route";
import { AnalysisPanel } from "./AnalysisPanel";
import { EffortsPanel } from "./EffortsPanel";
import { LapsPanel } from "./LapsPanel";
import { RouteMap } from "./RouteMap";
import { ZonesPanel } from "./ZonesPanel";

const route = getRouteApi("/_app/workouts/$id");
const DISTANCE = /WALK|RUN|BIK|CYCL|HIK|SWIM|ROW|SKI/;

type HeroItem = { label: string; value: string; unit?: string };

function Hero({ items }: { items: HeroItem[] }) {
	return (
		<dl className="grid grid-cols-3 gap-4">
			{items.map((s) => (
				<div key={s.label}>
					<dt className="text-muted-foreground text-xs">{s.label}</dt>
					<dd className="mt-1.5 whitespace-nowrap font-light text-[32px] tabular-nums leading-none tracking-[-0.03em] sm:text-[42px]">
						{s.value}
						{s.unit && (
							<span className="ml-1 text-base text-muted-foreground tracking-normal">{s.unit}</span>
						)}
					</dd>
				</div>
			))}
		</dl>
	);
}

function Details({ items }: { items: { label: string; value: string }[] }) {
	return (
		<dl className="grid gap-x-6 text-sm sm:grid-cols-2 lg:grid-cols-1">
			{items.map((s) => (
				<div key={s.label} className="flex items-baseline justify-between gap-3 border-t py-2.5">
					<dt className="text-muted-foreground">{s.label}</dt>
					<dd className="whitespace-nowrap tabular-nums">{s.value}</dd>
				</div>
			))}
		</dl>
	);
}

function RouteNotice({ granted }: { granted: boolean }) {
	return (
		<Panel icon={RiMapPin2Line} title={m.route_title()}>
			<div className="flex flex-wrap items-center justify-between gap-4 p-5">
				<div className="max-w-xl">
					<p className="font-medium text-sm">
						{granted ? m.route_pending_title() : m.route_locked_title()}
					</p>
					<p className="mt-1 text-muted-foreground text-sm">
						{granted ? m.route_pending_body() : m.route_locked_body()}
					</p>
				</div>
				{!granted && (
					<Button size="sm" render={<a href={healthConnectUrl("google_health")} />}>
						{m.route_locked_cta()}
					</Button>
				)}
			</div>
		</Panel>
	);
}

export function WorkoutContent() {
	const { id } = route.useParams();
	const { data: w } = useSuspenseQuery(workoutQuery(id));
	const { data: providers } = useSuspenseQuery(healthProvidersQuery());
	const [hover, setHover] = useState<number | null>(null);
	const granted = providers.some((p) => p.connection?.scopes.includes(LOCATION_SCOPE));
	const clock = new Intl.DateTimeFormat(getLocale(), { hour: "2-digit", minute: "2-digit" });
	const seconds =
		w.active_seconds ?? (new Date(w.end).getTime() - new Date(w.start).getTime()) / 1000;
	const showsDistance =
		w.distance_m != null && w.distance_m >= 100 && DISTANCE.test(w.activity_type ?? "");
	const samples = w.route?.samples;
	const cursor: LngLat | null =
		hover != null && samples?.lat?.[hover] != null && samples.lng?.[hover] != null
			? [samples.lng[hover] as number, samples.lat[hover] as number]
			: null;

	const distance = showsDistance && w.distance_m != null ? w.distance_m : null;
	const steps = w.steps != null && w.steps > 0 ? w.steps : null;
	const spm = distance != null ? cadence(steps, seconds) : null;
	const avgPace = distance != null ? (seconds / distance) * 1000 : null;
	const hero: (HeroItem | null)[] = [
		distance != null
			? { label: m.distance(), value: km(distance).replace(" km", ""), unit: "km" }
			: null,
		{ label: m.moving_time(), value: clockDuration(seconds) },
		avgPace != null
			? { label: m.avg_pace(), value: paceLabel(avgPace), unit: "/km" }
			: w.avg_hr != null
				? { label: m.avg_hr(), value: String(Math.round(w.avg_hr)), unit: "bpm" }
				: null,
		distance == null && w.kcal != null
			? { label: m.calories_active(), value: String(Math.round(w.kcal)), unit: "kcal" }
			: null,
	];
	const details = [
		distance != null && w.avg_hr != null
			? { label: m.avg_hr(), value: `${Math.round(w.avg_hr)} bpm` }
			: null,
		w.max_hr != null ? { label: m.max_hr(), value: `${Math.round(w.max_hr)} bpm` } : null,
		w.elevation_gain_m != null && distance != null
			? { label: m.elevation_gain(), value: `${Math.round(w.elevation_gain_m)} m` }
			: null,
		spm != null ? { label: m.cadence(), value: m.cadence_value({ value: Math.round(spm) }) } : null,
		distance != null && w.kcal != null
			? { label: m.calories_active(), value: `${Math.round(w.kcal)} kcal` }
			: null,
		steps != null ? { label: m.steps_label(), value: wholeNumber(steps) } : null,
		{
			label: m.elapsed_time(),
			value: clockDuration((new Date(w.end).getTime() - new Date(w.start).getTime()) / 1000),
		},
	].filter((s) => s != null);
	const laps = plausibleLaps(lapsOf(w.splits, samples));
	const map = w.route ? (
		<div className="overflow-hidden rounded-2xl border bg-card p-1 shadow-xs/5">
			<RouteMap polyline={w.route.polyline} samples={samples} cursor={cursor} />
		</div>
	) : w.has_gps && w.route_status !== "unavailable" ? (
		<RouteNotice granted={granted} />
	) : null;

	return (
		<PageLayout
			title={w.display_name ?? m.workout()}
			description={`${fullDay(w.date)} · ${clock.format(new Date(w.start))} – ${clock.format(new Date(w.end))}`}
			actions={
				<Button
					variant="ghost"
					size="sm"
					render={<Link to="/activity" search={{ days: undefined }} />}
				>
					<RiArrowLeftLine />
					{m.nav_activity()}
				</Button>
			}
		>
			<div className="space-y-4">
				<div
					className={`grid gap-4 ${map ? "lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]" : ""}`}
				>
					<section className="flex flex-col justify-between gap-6 rounded-2xl border bg-card p-6 shadow-xs/5">
						<Hero items={hero.filter((h) => h != null).slice(0, 3)} />
						<Details items={details} />
					</section>
					{map}
				</div>
				{samples && (
					<AnalysisPanel samples={samples} avgPace={avgPace} hover={hover} onHover={setHover} />
				)}
				{(laps.length > 0 || w.zones) && (
					<div
						className={`grid items-stretch gap-4 ${laps.length > 0 ? "lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]" : ""}`}
					>
						{laps.length > 0 && <LapsPanel laps={laps} samples={samples} />}
						<div className="flex flex-col gap-4 [&>*:last-child]:flex-1">
							{w.zones && <ZonesPanel zones={w.zones} samples={samples} seconds={seconds} />}
							{samples && <EffortsPanel samples={samples} />}
						</div>
					</div>
				)}
			</div>
		</PageLayout>
	);
}
