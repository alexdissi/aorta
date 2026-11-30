import { cn } from "#/lib/utils";
import { getLocale, type Locale, locales, setLocale } from "#/paraglide/runtime.js";

const LABELS: Record<Locale, string> = { fr: "FR", en: "EN" };

export function LanguageSwitch({ className }: { className?: string }) {
	const current = getLocale();
	return (
		<div className={cn("inline-flex rounded-lg border p-0.5", className)}>
			{locales.map((locale) => (
				<button
					key={locale}
					type="button"
					lang={locale}
					aria-pressed={locale === current}
					onClick={() => locale !== current && setLocale(locale)}
					className="rounded-md px-2 py-1 font-medium text-muted-foreground text-xs outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-accent aria-pressed:text-foreground"
				>
					{LABELS[locale]}
				</button>
			))}
		</div>
	);
}
