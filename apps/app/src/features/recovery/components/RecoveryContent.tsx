import { RiHeartPulseLine, RiPulseLine } from "@remixicon/react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { fullDay } from "#/components/charts/axis";
import { BarChart } from "#/components/charts/BarChart";
import { TipRow, TipTitle } from "#/components/charts/ChartTip";
import { PageLayout } from "#/components/layout/PageLayout";
import { Panel } from "#/components/Panel";
import { RangeTabs } from "#/components/RangeTabs";
import { StatCard, StatRow } from "#/components/StatCard";
import { Highlights } from "#/features/insights/components/Highlights";
import { recoveryInsightsQuery } from "#/features/insights/services/insightsQueries";
import { BAND_COLOR, bandOf, verdict } from "#/features/today/bands";
import { m } from "#/paraglide/messages.js";
import { getLocale } from "#/paraglide/runtime.js";
import { MetricRow } from "./MetricCard";

const route = getRouteApi("/_app/recovery");

const longDay = (date: string) =>
	new Intl.DateTimeFormat(getLocale(), {
		weekday: "long",
		day: "numeric",
		month: "long",
		timeZone: "UTC",
	}).format(new Date(`${date}T12:00:00Z`));

export function RecoveryContent() {
	const { days = "30" } = route.useSearch();
	const { data } = useSuspenseQuery(recoveryInsightsQuery(days));
	const bars = data.days.map((d) => ({
		date: d.date,
		tip: (
			<>
				<TipTitle>{fullDay(d.date)}</TipTitle>
				{d.recovery != null ? (
					<>
						<TipRow
							label={m.metric_recovery()}
							value={d.recovery}
							color={BAND_COLOR[bandOf(d.recovery)]}
						/>
						<p className="mb-1 text-muted-foreground">{verdict(bandOf(d.recovery)).title}</p>
					</>
				) : (
					<p className="text-muted-foreground">{m.waiting_data()}</p>
				)}
				{d.sleep != null && <TipRow label={m.driver_sleep()} value={d.sleep} />}
				{d.effort != null && <TipRow label={m.metric_effort()} value={d.effort} />}
			</>
		),
		segments:
			d.recovery != null
				? [{ key: "recovery", value: d.recovery, color: BAND_COLOR[bandOf(d.recovery)] }]
				: [],
	}));
	const latest = data.days.findLast((d) => d.recovery != null);

	return (
		<PageLayout
			title={m.nav_recovery()}
			description={m.recovery_page_desc()}
			actions={<RangeTabs value={days} />}
		>
			<div className="space-y-4">
				<StatRow>
					<StatCard
						label={m.recovery_today()}
						value={latest?.recovery ?? "—"}
						detail={latest ? longDay(latest.date) : undefined}
					/>
					<StatCard
						label={m.recovery_average()}
						value={data.average != null ? Math.round(data.average) : "—"}
						detail={m.range_days({ days })}
					/>
					<StatCard label={m.days_high()} value={data.high} detail={m.days_high_detail()} />
					<StatCard
						label={m.days_low()}
						value={data.low}
						detail={m.days_moderate_detail({ count: data.moderate })}
					/>
				</StatRow>
				<Highlights items={data.highlights} />
				<Panel icon={RiHeartPulseLine} title={m.recovery_trend()}>
					<div className="p-5">
						<BarChart
							bars={bars}
							ticks={[0, 34, 67, 100]}
							format={String}
							height={220}
							legend={[
								{ key: "high", label: m.recovery_legend_high(), color: BAND_COLOR.high },
								{ key: "moderate", label: m.recovery_legend_mid(), color: BAND_COLOR.moderate },
								{ key: "low", label: m.recovery_legend_low(), color: BAND_COLOR.low },
							]}
						/>
					</div>
				</Panel>
				<Panel
					icon={RiPulseLine}
					title={m.vitals_title()}
					action={
						<span className="hidden text-muted-foreground text-xs sm:inline">
							{m.vitals_desc()}
						</span>
					}
				>
					<div className="divide-y">
						{data.metrics.map((metric) => (
							<MetricRow key={metric.key} metric={metric} />
						))}
					</div>
				</Panel>
			</div>
		</PageLayout>
	);
}
