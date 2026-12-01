import { RiArrowRightUpLine, RiCheckLine, RiLockLine } from "@remixicon/react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { PageLayout } from "#/components/layout/PageLayout";
import { sleepInsightsQuery } from "#/features/insights/services/insightsQueries";
import { m } from "#/paraglide/messages.js";
import { longDuration, sleepDuration } from "#/utils/format";
import {
	AI_CLIENTS,
	type AiClientKey,
	SOON_CLIENTS,
	suggestedQuestions,
} from "../constants/clients";
import { aiServerQuery } from "../services/aiQueries";
import { ClientLogo, ClientRow } from "./ClientRow";

const KEYS: AiClientKey[] = ["claude", "chatgpt"];

function SampleAnswer() {
	const { data } = useSuspenseQuery(sleepInsightsQuery("7"));
	if (data.avg_asleep == null) return <p className="text-sm">{m.ai_sample_empty()}</p>;
	const diff = data.avg_asleep - data.goal_minutes;
	return (
		<p className="text-pretty text-sm leading-relaxed">
			{diff >= 0
				? m.ai_sample_over({
						avg: sleepDuration(Math.round(data.avg_asleep)),
						diff: longDuration(Math.round(diff)),
					})
				: m.ai_sample_under({
						avg: sleepDuration(Math.round(data.avg_asleep)),
						diff: longDuration(Math.round(-diff)),
					})}{" "}
			{data.consistency_minutes != null &&
				m.ai_sample_regularity({ sd: Math.round(data.consistency_minutes) })}{" "}
			{data.suggested_bedtime && m.ai_sample_bedtime({ time: data.suggested_bedtime })}
		</p>
	);
}

export function AiContent() {
	const { data } = useSuspenseQuery(aiServerQuery());
	const byClient = (key: AiClientKey) =>
		data.connections.filter((c) => AI_CLIENTS[key].match.test(c.client_name));
	const connectedKey = KEYS.find((k) => byClient(k).length > 0);
	const questions = suggestedQuestions();

	return (
		<PageLayout title={m.nav_ai()} description={m.ai_desc()}>
			<div className="space-y-4">
				<section className="grid overflow-hidden rounded-2xl border bg-card shadow-xs/5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
					<div className="p-6 sm:p-8">
						<h2 className="font-semibold text-xl tracking-[-0.02em]">{m.ai_hero_title()}</h2>
						<p className="mt-2 text-muted-foreground text-sm">{m.ai_hero_body()}</p>
						<ul className="mt-5 space-y-2.5 text-sm">
							{[m.ai_can_sleep(), m.ai_can_recovery(), m.ai_can_workouts()].map((t) => (
								<li key={t} className="flex gap-2.5">
									<RiCheckLine className="mt-0.5 size-4 shrink-0 text-success-foreground" />
									{t}
								</li>
							))}
						</ul>
					</div>
					<div className="flex flex-col justify-center gap-3 border-t bg-muted/30 p-6 sm:p-8 lg:border-t-0 lg:border-l">
						<div className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-foreground px-4 py-2.5 text-background text-sm">
							{m.ai_sample_question()}
						</div>
						<div className="flex max-w-[92%] gap-3">
							<ClientLogo src={AI_CLIENTS[connectedKey ?? "claude"].logo} />
							<div className="rounded-2xl rounded-tl-md border bg-card px-4 py-3">
								<SampleAnswer />
							</div>
						</div>
						<p className="text-center text-muted-foreground text-xs">{m.ai_sample_note()}</p>
					</div>
				</section>

				<section className="overflow-hidden rounded-2xl border bg-card shadow-xs/5">
					<header className="border-b px-5 py-3.5">
						<h2 className="font-medium text-sm">{m.ai_assistants()}</h2>
					</header>
					<ul className="divide-y">
						{KEYS.map((key) => (
							<ClientRow key={key} client={key} serverUrl={data.url} connections={byClient(key)} />
						))}
						{SOON_CLIENTS.map((c) => (
							<li key={c.key} className="flex items-center gap-3 px-5 py-4 opacity-60">
								<ClientLogo src={c.logo} />
								<div className="min-w-0 flex-1">
									<p className="font-medium text-sm">{c.name}</p>
									<p className="text-muted-foreground text-xs">{m.ai_by({ vendor: c.vendor })}</p>
								</div>
								<span className="font-mono text-[11px] text-muted-foreground">{m.soon()}</span>
							</li>
						))}
					</ul>
				</section>

				{connectedKey && (
					<section className="overflow-hidden rounded-2xl border bg-card shadow-xs/5">
						<header className="border-b px-5 py-3.5">
							<h2 className="font-medium text-sm">
								{m.ai_try_in({ name: AI_CLIENTS[connectedKey].name })}
							</h2>
						</header>
						<ul className="divide-y">
							{questions.map((q) => (
								<li key={q}>
									<a
										href={AI_CLIENTS[connectedKey].ask(q)}
										target="_blank"
										rel="noopener noreferrer"
										className="flex items-center justify-between gap-3 px-5 py-3 text-sm transition-colors hover:bg-accent"
									>
										{q}
										<RiArrowRightUpLine className="size-4 shrink-0 text-muted-foreground" />
									</a>
								</li>
							))}
						</ul>
					</section>
				)}

				<p className="flex items-start gap-2 px-1 text-muted-foreground text-xs">
					<RiLockLine className="mt-px size-3.5 shrink-0" />
					{m.ai_privacy_line()}
				</p>
			</div>
		</PageLayout>
	);
}
