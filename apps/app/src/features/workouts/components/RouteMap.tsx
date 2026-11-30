import "maplibre-gl/dist/maplibre-gl.css";
import { useStore } from "@tanstack/react-store";
import type { GeoJSONSource, Map as MapLibre, Marker } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { m } from "#/paraglide/messages.js";
import { themeStore } from "#/store/theme";
import type { Samples } from "../schemas/workout.schema";
import { decodePolyline, type LngLat, paceLabel, paceSeries, smooth } from "../utils/route";

const STYLE = {
	light: "https://tiles.openfreemap.org/styles/positron",
	dark: "https://tiles.openfreemap.org/styles/dark",
};
const LINE = { light: "#f0712f", dark: "#ff9a6b" };
const RAMP = ["#4cb782", "#c6d94a", "#f5b14c", "#f0712f", "#e5484d"];

type Mode = "route" | "pace" | "hr" | "alt";

const point = (at: LngLat | null) => ({
	type: "FeatureCollection" as const,
	features: at
		? [
				{
					type: "Feature" as const,
					properties: {},
					geometry: { type: "Point" as const, coordinates: at },
				},
			]
		: [],
});

function series(samples: Samples, mode: Mode): (number | null)[] {
	if (mode === "pace")
		return smooth(paceSeries(samples.t, samples.d), 2).map((p) => (p == null ? null : -p));
	if (mode === "hr") return smooth(samples.hr, 2);
	if (mode === "alt") return smooth(samples.alt, 6);
	return samples.t.map(() => null);
}

function bounds(values: (number | null)[]) {
	const known = values.filter((v): v is number => v != null).sort((a, b) => a - b);
	if (known.length < 2) return null;
	return { lo: known[Math.floor(known.length * 0.05)], hi: known[Math.floor(known.length * 0.95)] };
}

function segments(samples: Samples, values: (number | null)[]) {
	const range = bounds(values);
	const lat = samples.lat ?? [];
	const lng = samples.lng ?? [];
	const features = [];
	for (let i = 1; i < samples.t.length; i++) {
		const a = [lng[i - 1], lat[i - 1]];
		const b = [lng[i], lat[i]];
		const v = values[i];
		if (a.some((x) => x == null) || b.some((x) => x == null) || v == null || !range) continue;
		const level = Math.min(Math.max((v - range.lo) / Math.max(range.hi - range.lo, 1e-6), 0), 1);
		features.push({
			type: "Feature" as const,
			properties: { level },
			geometry: { type: "LineString" as const, coordinates: [a as LngLat, b as LngLat] },
		});
	}
	return { type: "FeatureCollection" as const, features };
}

function kmMarkers(samples: Samples): { km: number; at: LngLat }[] {
	const out: { km: number; at: LngLat }[] = [];
	let next = 1000;
	samples.d.forEach((d, i) => {
		const lat = samples.lat?.[i];
		const lng = samples.lng?.[i];
		if (d >= next && lat != null && lng != null) {
			out.push({ km: next / 1000, at: [lng, lat] });
			next += 1000;
		}
	});
	return out;
}

export function RouteMap({
	polyline,
	samples,
	cursor,
}: {
	polyline: string;
	samples?: Samples;
	cursor: LngLat | null;
}) {
	const container = useRef<HTMLDivElement>(null);
	const map = useRef<MapLibre | null>(null);
	const theme = useStore(themeStore);
	const [mode, setMode] = useState<Mode>("route");
	const [ready, setReady] = useState(false);
	const hasPositions = samples?.lat?.some((v) => v != null) ?? false;
	const values = samples && mode !== "route" ? series(samples, mode) : [];
	const range = mode === "route" ? null : bounds(values);

	useEffect(() => {
		const path = decodePolyline(polyline);
		if (!container.current || path.length < 2) return;
		let cancelled = false;
		let instance: MapLibre | null = null;
		const markers: Marker[] = [];
		void import("maplibre-gl").then(({ default: maplibre }) => {
			if (cancelled || !container.current) return;
			const box = path.reduce((b, p) => b.extend(p), new maplibre.LngLatBounds(path[0], path[0]));
			instance = new maplibre.Map({
				container: container.current,
				style: STYLE[theme],
				bounds: box,
				fitBoundsOptions: { padding: 48 },
				attributionControl: { compact: true },
				cooperativeGestures: true,
			});
			instance.addControl(new maplibre.NavigationControl({ showCompass: false }), "top-right");
			instance.addControl(new maplibre.FullscreenControl(), "top-right");
			const observer = new ResizeObserver(() => instance?.resize());
			observer.observe(container.current);
			instance.once("remove", () => observer.disconnect());
			instance.on("load", () => {
				if (!instance) return;
				instance.resize();
				instance.fitBounds(box, { padding: 48, duration: 0 });
				instance
					.getContainer()
					.querySelector(".maplibregl-ctrl-attrib")
					?.classList.remove("maplibregl-compact-show");
				instance.addSource("route", {
					type: "geojson",
					data: {
						type: "Feature",
						properties: {},
						geometry: { type: "LineString", coordinates: path },
					},
				});
				instance.addLayer({
					id: "route-casing",
					type: "line",
					source: "route",
					layout: { "line-join": "round", "line-cap": "round" },
					paint: {
						"line-color": theme === "dark" ? "#000" : "#fff",
						"line-width": 8,
						"line-opacity": 0.6,
					},
				});
				instance.addLayer({
					id: "route",
					type: "line",
					source: "route",
					layout: { "line-join": "round", "line-cap": "round" },
					paint: { "line-color": LINE[theme], "line-width": 4 },
				});
				instance.addSource("metric", {
					type: "geojson",
					data: { type: "FeatureCollection", features: [] },
				});
				instance.addLayer({
					id: "metric",
					type: "line",
					source: "metric",
					layout: { "line-join": "round", "line-cap": "round" },
					paint: {
						"line-width": 4.5,
						"line-color": [
							"interpolate",
							["linear"],
							["get", "level"],
							0,
							RAMP[0],
							0.25,
							RAMP[1],
							0.5,
							RAMP[2],
							0.75,
							RAMP[3],
							1,
							RAMP[4],
						],
					},
				});
				instance.addSource("ends", {
					type: "geojson",
					data: {
						type: "FeatureCollection",
						features: [
							{
								type: "Feature",
								properties: { kind: "start" },
								geometry: { type: "Point", coordinates: path[0] },
							},
							{
								type: "Feature",
								properties: { kind: "end" },
								geometry: { type: "Point", coordinates: path[path.length - 1] },
							},
						],
					},
				});
				instance.addLayer({
					id: "ends",
					type: "circle",
					source: "ends",
					paint: {
						"circle-radius": 6,
						"circle-color": ["match", ["get", "kind"], "start", "#22a06b", "#e5484d"],
						"circle-stroke-color": "#fff",
						"circle-stroke-width": 2,
					},
				});
				instance.addSource("cursor", { type: "geojson", data: point(null) });
				instance.addLayer({
					id: "cursor",
					type: "circle",
					source: "cursor",
					paint: {
						"circle-radius": 7,
						"circle-color": LINE[theme],
						"circle-stroke-color": "#fff",
						"circle-stroke-width": 3,
					},
				});
				for (const k of samples ? kmMarkers(samples) : []) {
					const el = document.createElement("span");
					el.className =
						"grid size-5 place-items-center rounded-full border border-white/70 bg-black/75 font-medium text-[10px] text-white tabular-nums";
					el.textContent = String(k.km);
					markers.push(new maplibre.Marker({ element: el }).setLngLat(k.at).addTo(instance));
				}
				map.current = instance;
				setReady(true);
			});
		});
		return () => {
			cancelled = true;
			map.current = null;
			setReady(false);
			for (const mk of markers) mk.remove();
			instance?.remove();
		};
	}, [polyline, theme, samples]);

	useEffect(() => {
		const instance = map.current;
		if (!(ready && instance && samples)) return;
		const source = instance.getSource("metric") as GeoJSONSource | undefined;
		source?.setData(
			mode === "route"
				? { type: "FeatureCollection", features: [] }
				: segments(samples, series(samples, mode)),
		);
		instance.setLayoutProperty("route", "visibility", mode === "route" ? "visible" : "none");
	}, [mode, ready, samples]);

	useEffect(() => {
		const source = map.current?.getSource("cursor") as GeoJSONSource | undefined;
		source?.setData(point(cursor));
	}, [cursor]);

	const modes: { key: Mode; label: string }[] = [
		{ key: "route", label: m.route_title() },
		{ key: "pace", label: m.pace() },
		{ key: "hr", label: m.heart_rate_short() },
		{ key: "alt", label: m.altitude() },
	];
	const format = (v: number) =>
		mode === "pace"
			? `${paceLabel(-v)} /km`
			: mode === "hr"
				? `${Math.round(v)} bpm`
				: `${Math.round(v)} m`;

	return (
		<div className="relative h-[320px] w-full overflow-hidden rounded-xl sm:h-[380px] lg:h-full lg:min-h-[380px]">
			<div ref={container} className="size-full" />
			{hasPositions && (
				<div className="absolute top-2.5 left-2.5 flex gap-0.5 rounded-lg bg-card/90 p-0.5 text-xs shadow-sm backdrop-blur">
					{modes.map((mo) => (
						<button
							key={mo.key}
							type="button"
							onClick={() => setMode(mo.key)}
							className={`rounded-md px-2.5 py-1 ${mo.key === mode ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}
						>
							{mo.label}
						</button>
					))}
				</div>
			)}
			{range && (
				<div className="absolute bottom-2.5 left-2.5 rounded-lg bg-card/90 px-2.5 py-2 text-[11px] shadow-sm backdrop-blur">
					<div
						className="h-1.5 w-40 rounded-full"
						style={{ background: `linear-gradient(90deg, ${RAMP.join(",")})` }}
					/>
					<div className="mt-1 flex justify-between gap-6 text-muted-foreground tabular-nums">
						<span>{format(range.lo)}</span>
						<span>{format(range.hi)}</span>
					</div>
				</div>
			)}
		</div>
	);
}
