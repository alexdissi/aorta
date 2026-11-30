import mark from "#/assets/mark.svg";
import { cn } from "#/lib/utils";

export function LogoMark({ className }: { className?: string }) {
	return (
		<span className={cn("grid size-8 place-items-center rounded-[9px] bg-[#0b0b0e]", className)}>
			<img src={mark} alt="" className="size-[60%]" />
		</span>
	);
}

export function Wordmark() {
	return (
		<span className="flex items-center gap-2.5">
			<LogoMark />
			<span className="font-semibold text-[15px] tracking-tight">Aorta</span>
		</span>
	);
}
