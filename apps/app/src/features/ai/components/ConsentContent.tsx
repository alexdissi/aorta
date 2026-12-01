import {
	RiArrowLeftRightLine,
	RiCheckLine,
	RiCloseLine,
	RiErrorWarningLine,
} from "@remixicon/react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useState } from "react";
import { LogoMark } from "#/components/Logo";
import { Button } from "#/components/ui/button";
import { m } from "#/paraglide/messages.js";
import { AI_CLIENTS } from "../constants/clients";
import { approveConsent, denyConsent } from "../services/aiApi";
import { consentQuery } from "../services/aiQueries";

const route = getRouteApi("/oauth/consent");

function Shell({ children }: { children: React.ReactNode }) {
	return (
		<main className="grid min-h-svh place-items-center bg-background px-4 py-10">
			<div className="w-full max-w-md rounded-2xl border bg-card p-6 shadow-lg/5 sm:p-8">
				{children}
			</div>
		</main>
	);
}

function Expired() {
	return (
		<Shell>
			<RiErrorWarningLine className="size-6 text-muted-foreground" />
			<h1 className="mt-4 font-semibold text-xl tracking-[-0.02em]">{m.consent_expired_title()}</h1>
			<p className="mt-2 text-muted-foreground text-sm">{m.consent_expired_body()}</p>
			<Button className="mt-6" variant="outline" render={<Link to="/ai" />}>
				{m.nav_ai()}
			</Button>
		</Shell>
	);
}

export function ConsentContent() {
	const { request } = route.useSearch();
	const consent = useQuery({ ...consentQuery(request ?? ""), enabled: Boolean(request) });
	const [leaving, setLeaving] = useState(false);
	const go = (url: string) => {
		setLeaving(true);
		window.location.assign(url);
	};
	const allow = useMutation({
		mutationFn: () => approveConsent(request ?? ""),
		onSuccess: (r) => go(r.redirect_url),
	});
	const deny = useMutation({
		mutationFn: () => denyConsent(request ?? ""),
		onSuccess: (r) => go(r.redirect_url),
	});

	if (!request || consent.isError || allow.isError || deny.isError) return <Expired />;
	if (!consent.data) return <Shell>{null}</Shell>;

	const c = consent.data;
	const known = Object.values(AI_CLIENTS).find((x) => x.match.test(c.client_name));
	const busy = allow.isPending || deny.isPending || leaving;

	return (
		<Shell>
			<div className="flex items-center gap-3">
				{known ? (
					<img
						src={known.logo}
						alt=""
						className="size-11 rounded-xl ring-1 ring-black/8 dark:ring-white/10"
					/>
				) : (
					<span className="grid size-11 place-items-center rounded-xl border font-medium">
						{c.client_name.slice(0, 1)}
					</span>
				)}
				<RiArrowLeftRightLine className="size-4 text-muted-foreground" />
				<LogoMark className="size-11 rounded-xl" />
			</div>
			<h1 className="mt-5 font-semibold text-xl tracking-[-0.02em]">
				{m.consent_title({ client: c.client_name })}
			</h1>
			<p className="mt-1.5 text-muted-foreground text-sm">
				{m.consent_subtitle({ client: c.client_name })}
			</p>
			{!c.verified && (
				<p className="mt-4 flex gap-2 rounded-lg border border-warning/30 bg-warning/8 px-3 py-2.5 text-sm text-warning-foreground">
					<RiErrorWarningLine className="mt-0.5 size-4 shrink-0" />
					{m.consent_unverified({ host: c.redirect_host })}
				</p>
			)}
			<div className="mt-6 space-y-4 text-sm">
				<div>
					<p className="mb-2 font-medium">{m.consent_can({ client: c.client_name })}</p>
					<ul className="space-y-1.5">
						{[m.consent_can_health(), m.consent_can_profile()].map((t) => (
							<li key={t} className="flex gap-2">
								<RiCheckLine className="mt-0.5 size-4 shrink-0 text-success-foreground" />
								{t}
							</li>
						))}
					</ul>
				</div>
				<div>
					<p className="mb-2 font-medium">{m.consent_cannot()}</p>
					<ul className="space-y-1.5 text-muted-foreground">
						{[m.consent_cannot_change(), m.consent_cannot_private()].map((t) => (
							<li key={t} className="flex gap-2">
								<RiCloseLine className="mt-0.5 size-4 shrink-0" />
								{t}
							</li>
						))}
					</ul>
				</div>
			</div>
			<p className="mt-6 text-muted-foreground text-xs">
				{m.consent_back({ host: c.redirect_host })}
			</p>
			<div className="mt-4 flex gap-2">
				<Button variant="outline" className="flex-1" disabled={busy} onClick={() => deny.mutate()}>
					{m.cancel()}
				</Button>
				<Button className="flex-1" disabled={busy} onClick={() => allow.mutate()}>
					{m.consent_allow()}
				</Button>
			</div>
		</Shell>
	);
}
