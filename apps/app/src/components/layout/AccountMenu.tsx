import {
	RiExpandUpDownLine,
	RiLogoutBoxRLine,
	RiMoonLine,
	RiSettings3Line,
	RiSunLine,
	RiTranslate2,
} from "@remixicon/react";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useStore } from "@tanstack/react-store";
import { Avatar, AvatarFallback, AvatarImage } from "#/components/ui/avatar";
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from "#/components/ui/menu";
import { updateProfile } from "#/features/account/services/accountApi";
import { logoutMutation, meQuery } from "#/features/auth/services/authQueries";
import { m } from "#/paraglide/messages.js";
import { getLocale, type Locale, setLocale } from "#/paraglide/runtime.js";
import { themeStore, toggleTheme } from "#/store/theme";

const OTHER: Record<Locale, { locale: Locale; label: string }> = {
	fr: { locale: "en", label: "English" },
	en: { locale: "fr", label: "Français" },
};

async function switchLocale(locale: Locale) {
	await updateProfile({ locale }).catch(() => undefined);
	await setLocale(locale);
}

function initials(name: string, email: string) {
	return (name || email).slice(0, 1).toUpperCase();
}

export function AccountMenu() {
	const qc = useQueryClient();
	const { data: me } = useSuspenseQuery(meQuery());
	const theme = useStore(themeStore);
	const logout = useMutation(logoutMutation(qc));
	const other = OTHER[getLocale()];

	return (
		<Menu>
			<MenuTrigger
				className="flex w-full items-center gap-2.5 rounded-lg p-2 text-left outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring data-popup-open:bg-accent"
				aria-label={m.account()}
			>
				<Avatar className="size-8 shrink-0">
					{me.avatar_url && <AvatarImage src={me.avatar_url} alt="" />}
					<AvatarFallback className="text-xs">{initials(me.display_name, me.email)}</AvatarFallback>
				</Avatar>
				<span className="min-w-0 flex-1">
					<span className="block truncate font-medium text-[13px]">
						{me.display_name || m.your_account()}
					</span>
					<span className="block truncate text-[12px] text-muted-foreground">{me.email}</span>
				</span>
				<RiExpandUpDownLine className="size-4 shrink-0 text-muted-foreground" />
			</MenuTrigger>
			<MenuPopup side="top" align="start" className="w-(--anchor-width) min-w-56">
				<MenuItem render={<Link to="/settings" />}>
					<RiSettings3Line />
					{m.nav_settings()}
				</MenuItem>
				<MenuItem closeOnClick={false} onClick={toggleTheme}>
					{theme === "dark" ? <RiSunLine /> : <RiMoonLine />}
					{theme === "dark" ? m.theme_light() : m.theme_dark()}
				</MenuItem>
				<MenuItem onClick={() => void switchLocale(other.locale)}>
					<RiTranslate2 />
					<span lang={other.locale}>{other.label}</span>
				</MenuItem>
				<MenuSeparator />
				<MenuItem disabled={logout.isPending} onClick={() => logout.mutate()}>
					<RiLogoutBoxRLine />
					{m.sign_out()}
				</MenuItem>
			</MenuPopup>
		</Menu>
	);
}
