import { toastManager } from "#/components/ui/toast";

type Options = { description?: string; action?: { label: string; onClick: () => void } };

const show =
	(type: "success" | "error" | "info" | "warning") => (title: string, options?: Options) => {
		if (!title) return;
		toastManager.add({
			title,
			description: options?.description,
			type,
			actionProps: options?.action && {
				children: options.action.label,
				onClick: options.action.onClick,
			},
		});
	};

export const toast = {
	success: show("success"),
	error: show("error"),
	info: show("info"),
	warning: show("warning"),
};
