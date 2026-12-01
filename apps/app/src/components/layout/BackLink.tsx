import { RiArrowLeftSLine } from "@remixicon/react";
import { createLink } from "@tanstack/react-router";
import { type AnchorHTMLAttributes, forwardRef } from "react";

const Anchor = forwardRef<HTMLAnchorElement, AnchorHTMLAttributes<HTMLAnchorElement>>(
	({ children, ...props }, ref) => (
		<a
			ref={ref}
			{...props}
			className="-ml-1 inline-flex items-center gap-0.5 text-muted-foreground text-sm transition-colors hover:text-foreground"
		>
			<RiArrowLeftSLine className="size-4" />
			{children}
		</a>
	),
);

export const BackLink = createLink(Anchor);
