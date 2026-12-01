import {
	closestCenter,
	DndContext,
	type DragEndEvent,
	KeyboardSensor,
	PointerSensor,
	TouchSensor,
	useSensor,
	useSensors,
} from "@dnd-kit/core";
import {
	arrayMove,
	rectSortingStrategy,
	SortableContext,
	sortableKeyboardCoordinates,
	useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { RiAddLine, RiCloseLine, RiDraggable } from "@remixicon/react";
import type { ReactNode } from "react";
import { PanelChromeContext } from "#/components/Panel";
import { cn } from "#/lib/utils";
import { m } from "#/paraglide/messages.js";
import type { WidgetPlacement } from "../services/dashboardApi";
import type { WidgetSize } from "../size";
import { type DashboardData, isKind, WIDGETS, type WidgetKind } from "../widgets";

const SPAN: Record<WidgetSize, string> = {
	s: "col-span-1 row-span-1",
	w: "sm:col-span-2 row-span-1",
	m: "sm:col-span-2 row-span-2",
	l: "sm:col-span-2 lg:col-span-4 row-span-2",
};

const SIZE_LABEL: Record<WidgetSize, () => string> = {
	s: () => m.widget_size_s(),
	w: () => m.widget_size_w(),
	m: () => m.widget_size_m(),
	l: () => m.widget_size_l(),
};

const CELLS: Record<WidgetSize, [number, number]> = { s: [1, 1], w: [2, 1], m: [2, 2], l: [4, 2] };

function SizeSwitch({
	sizes,
	value,
	onChange,
}: {
	sizes: WidgetSize[];
	value: WidgetSize;
	onChange: (s: WidgetSize) => void;
}) {
	if (sizes.length < 2) return null;
	return (
		<fieldset
			className="m-0 flex min-w-0 items-center rounded-md border bg-card p-0.5"
			aria-label={m.widget_size()}
		>
			{sizes.map((s) => (
				<button
					key={s}
					type="button"
					aria-pressed={value === s}
					aria-label={SIZE_LABEL[s]()}
					title={SIZE_LABEL[s]()}
					onPointerDown={(e) => e.stopPropagation()}
					onClick={() => onChange(s)}
					className="grid h-6 w-8 place-items-center rounded text-muted-foreground hover:text-foreground aria-pressed:bg-accent aria-pressed:text-foreground"
				>
					<span className="grid grid-cols-4 gap-px" aria-hidden="true">
						{[0, 1].flatMap((row) =>
							[0, 1, 2, 3].map((col) => (
								<span
									key={`${row}${col}`}
									className={cn(
										"size-1 rounded-xs bg-current",
										col < CELLS[s][0] && row < CELLS[s][1] ? "" : "opacity-20",
									)}
								/>
							)),
						)}
					</span>
				</button>
			))}
		</fieldset>
	);
}

function SortableWidget({
	placement,
	editing,
	children,
	onResize,
	onRemove,
}: {
	placement: WidgetPlacement & { kind: WidgetKind };
	editing: boolean;
	children: ReactNode;
	onResize: (s: WidgetSize) => void;
	onRemove: () => void;
}) {
	const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
		id: placement.kind,
		disabled: !editing,
	});
	const widget = WIDGETS[placement.kind];
	return (
		<div
			ref={setNodeRef}
			className={cn(
				SPAN[placement.size],
				"min-h-0 min-w-0",
				editing && "rounded-2xl outline-1 outline-foreground/15 outline-dashed outline-offset-2",
				isDragging && "z-20 opacity-80 shadow-2xl",
			)}
			style={{ transform: CSS.Translate.toString(transform), transition }}
		>
			<PanelChromeContext.Provider
				value={{
					editing,
					handle: {
						...attributes,
						...listeners,
						"aria-label": m.widget_move({ name: widget.label() }),
					},
					controls: (
						<>
							<SizeSwitch
								sizes={widget.sizes as WidgetSize[]}
								value={placement.size}
								onChange={onResize}
							/>
							<button
								type="button"
								onPointerDown={(e) => e.stopPropagation()}
								onClick={onRemove}
								aria-label={m.widget_remove({ name: widget.label() })}
								title={m.widget_remove({ name: widget.label() })}
								className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
							>
								<RiCloseLine className="size-4" />
							</button>
							<RiDraggable className="size-4 text-muted-foreground" aria-hidden="true" />
						</>
					),
				}}
			>
				{children}
			</PanelChromeContext.Provider>
		</div>
	);
}

export function DashboardGrid({
	layout,
	data,
	editing,
	onChange,
}: {
	layout: WidgetPlacement[];
	data: DashboardData;
	editing: boolean;
	onChange: (next: WidgetPlacement[]) => void;
}) {
	const sensors = useSensors(
		useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
		useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
		useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
	);
	const placed = layout.filter((w): w is WidgetPlacement & { kind: WidgetKind } => isKind(w.kind));
	const hidden = (Object.keys(WIDGETS) as WidgetKind[]).filter(
		(k) => !placed.some((w) => w.kind === k),
	);

	const onDragEnd = ({ active, over }: DragEndEvent) => {
		if (!over || active.id === over.id) return;
		const from = placed.findIndex((w) => w.kind === active.id);
		const to = placed.findIndex((w) => w.kind === over.id);
		onChange(arrayMove(placed, from, to));
	};

	return (
		<DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
			<SortableContext items={placed.map((w) => w.kind)} strategy={rectSortingStrategy}>
				<div className="grid auto-rows-[13rem] grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
					{placed.map((w) => (
						<SortableWidget
							key={w.kind}
							placement={w}
							editing={editing}
							onResize={(size) =>
								onChange(placed.map((p) => (p.kind === w.kind ? { ...p, size } : p)))
							}
							onRemove={() => onChange(placed.filter((p) => p.kind !== w.kind))}
						>
							{WIDGETS[w.kind].render(data, w.size)}
						</SortableWidget>
					))}
				</div>
			</SortableContext>
			{editing && (
				<section className="mt-6 rounded-2xl border border-dashed p-5">
					<h2 className="font-medium text-sm">{m.widget_add_title()}</h2>
					{hidden.length === 0 ? (
						<p className="mt-1 text-muted-foreground text-sm">{m.widget_all_shown()}</p>
					) : (
						<>
							<p className="mt-1 text-muted-foreground text-sm">{m.widget_add_desc()}</p>
							<div className="mt-4 flex flex-wrap gap-2">
								{hidden.map((k) => {
									const W = WIDGETS[k];
									return (
										<button
											key={k}
											type="button"
											onClick={() =>
												onChange([
													...placed,
													{
														kind: k,
														size: W.sizes[0],
													},
												])
											}
											className="inline-flex h-9 items-center gap-2 rounded-lg border bg-card px-3 text-sm hover:bg-accent"
										>
											<W.icon className="size-4 text-muted-foreground" />
											{W.label()}
											<RiAddLine className="size-4 text-muted-foreground" />
										</button>
									);
								})}
							</div>
						</>
					)}
				</section>
			)}
			{!editing && placed.length === 0 && (
				<div className="rounded-2xl border border-dashed p-10 text-center">
					<p className="font-medium">{m.widget_empty_title()}</p>
					<p className="mt-1 text-muted-foreground text-sm">{m.widget_empty_desc()}</p>
				</div>
			)}
		</DndContext>
	);
}
