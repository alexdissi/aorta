import { brand } from "#/brand";
import { cn } from "#/lib/utils";

export function LogoMark({ className }: { className?: string }) {
	return (
		<span className={cn("grid size-8 place-items-center rounded-lg bg-brand-mark", className)}>
			<img src={brand.mark} alt="" className="size-[60%]" />
		</span>
	);
}

export function Wordmark() {
	return (
		<span className="flex items-center gap-2.5">
			<LogoMark />
			<span className="font-semibold text-base tracking-tight">{brand.name}</span>
		</span>
	);
}
