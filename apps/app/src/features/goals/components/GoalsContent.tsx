import { RiFlashlightLine, RiFootprintLine, RiMoonClearLine } from "@remixicon/react";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { PageLayout } from "#/components/layout/PageLayout";
import { meQuery } from "#/features/auth/services/authQueries";
import type { GoalsInput } from "#/features/goals/services/goalsApi";
import { updateGoalsMutation } from "#/features/goals/services/goalsQueries";
import { m } from "#/paraglide/messages.js";
import { sleepDuration, wholeNumber } from "#/utils/format";
import { BedtimeTile } from "./BedtimeTile";
import { GoalTile } from "./GoalTile";

export function GoalsContent() {
	const qc = useQueryClient();
	const { data: me } = useSuspenseQuery(meQuery());
	const save = useMutation(updateGoalsMutation(qc));
	const [goals, setGoals] = useState<GoalsInput>({ ...me.goals, bedtime: me.goals.bedtime ?? "" });
	const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
	useEffect(() => () => clearTimeout(timer.current), []);

	const update = <K extends keyof GoalsInput>(name: K, value: GoalsInput[K]) => {
		const next = { ...goals, [name]: value };
		setGoals(next);
		clearTimeout(timer.current);
		timer.current = setTimeout(() => save.mutate(next), 500);
	};
	const status = save.isPending ? m.saving() : save.isSuccess ? m.saved() : null;

	return (
		<PageLayout
			title={m.nav_goals()}
			description={m.goals_desc()}
			actions={status && <span className="text-muted-foreground text-sm">{status}</span>}
		>
			<div className="grid gap-4 md:grid-cols-2">
				<GoalTile
					icon={RiMoonClearLine}
					label={m.sleep_goal()}
					color="var(--sleep)"
					value={goals.sleep_minutes}
					display={sleepDuration}
					min={360}
					max={600}
					step={15}
					presets={[420, 450, 480, 510]}
					affects={m.goal_affects_sleep()}
					onChange={(value) => update("sleep_minutes", value)}
				/>
				<BedtimeTile
					bedtime={goals.bedtime}
					sleepMinutes={goals.sleep_minutes}
					onChange={(value) => update("bedtime", value)}
				/>
				<GoalTile
					icon={RiFootprintLine}
					label={m.steps_goal()}
					color="var(--effort)"
					value={goals.steps}
					display={wholeNumber}
					min={2000}
					max={20000}
					step={500}
					presets={[6000, 8000, 10000, 12000]}
					affects={m.goal_affects_steps()}
					onChange={(value) => update("steps", value)}
				/>
				<GoalTile
					icon={RiFlashlightLine}
					label={m.zone_goal()}
					color="var(--effort)"
					value={goals.zone_minutes}
					display={(value) => `${value} min`}
					min={5}
					max={90}
					step={1}
					presets={[15, 22, 30, 45]}
					affects={m.goal_affects_zone()}
					onChange={(value) => update("zone_minutes", value)}
				/>
			</div>
		</PageLayout>
	);
}
