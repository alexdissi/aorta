import { RiMenuLine } from "@remixicon/react";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Wordmark } from "#/components/Logo";
import { Button } from "#/components/ui/button";
import { Sheet, SheetPopup, SheetTitle } from "#/components/ui/sheet";
import { m } from "#/paraglide/messages.js";
import { SidebarContent } from "./AppSidebar";

export function MobileBar() {
	const [open, setOpen] = useState(false);
	return (
		<header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b bg-background/85 px-4 backdrop-blur-md lg:hidden">
			<Link to="/" className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring">
				<Wordmark />
			</Link>
			<Button variant="ghost" size="icon" aria-label={m.open_menu()} onClick={() => setOpen(true)}>
				<RiMenuLine />
			</Button>
			<Sheet open={open} onOpenChange={setOpen}>
				<SheetPopup side="left" className="w-72 max-w-[85vw] p-0" showCloseButton={false}>
					<SheetTitle className="sr-only">{m.open_menu()}</SheetTitle>
					<SidebarContent onNavigate={() => setOpen(false)} />
				</SheetPopup>
			</Sheet>
		</header>
	);
}
