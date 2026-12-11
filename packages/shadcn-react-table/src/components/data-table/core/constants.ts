import {
  EXPAND_COLUMN_ID,
  ROW_DRAG_COLUMN_ID,
  ROW_NUMBER_COLUMN_ID,
  ROW_PIN_COLUMN_ID,
} from "../injected-columns/injected-columns"
import { ROW_ACTIONS_COLUMN_ID } from "../injected-columns/data-table-row-actions"
import { SELECTION_COLUMN_ID } from "../injected-columns/selection-column"
import type { Density } from "./types"

export const DENSITY_ORDER: Density[] = ["comfortable", "compact", "spacious"]

/** Vertical padding for header, body and footer cells: the density's
 *  `--dt-cell-py`, which the table root sets. Cells don't depend on the
 *  density, so changing it re-renders no row. */
export const CELL_PADDING_Y = "py-(--dt-cell-py)"

/** Sets `--dt-cell-py` and `--dt-toolbar-p` (the toolbars' padding and the
 *  drop-to-group zone's margin) on the table root from its `data-density`
 *  (comfortable, compact, spacious). */
/** Pads the first and last cell of every header, body and footer row by the
 *  toolbars' padding (`--dt-toolbar-p`), so the edge columns line up with the
 *  toolbars instead of sitting a primitive cell's 8px from the border. Only
 *  the table's own rows: a table in a detail panel keeps its own. A column
 *  virtualization spacer keeps its inline `padding: 0`. The detail panel's
 *  cell, the only cell of its row, keeps its own padding too. */
export const EDGE_CELL_PADDING =
  "[&>*>tr>:first-child:not([data-slot=data-table-detail-cell])]:ps-(--dt-toolbar-p) [&>*>tr>:last-child:not([data-slot=data-table-detail-cell])]:pe-(--dt-toolbar-p)"

export const DENSITY_PADDING_VARS =
  "[--dt-cell-py:calc(var(--spacing)*2.5)] [--dt-toolbar-p:calc(var(--spacing)*4)] data-[density=compact]:[--dt-cell-py:calc(var(--spacing)*1)] data-[density=compact]:[--dt-toolbar-p:calc(var(--spacing)*3)] data-[density=spacious]:[--dt-cell-py:calc(var(--spacing)*4)] data-[density=spacious]:[--dt-toolbar-p:calc(var(--spacing)*5)]"

/** Horizontal alignment → text-align utility, applied to body cells. */
export const ALIGN_CELL = {
  left: "text-start",
  center: "text-center",
  right: "text-end",
} as const

// All injected (non-user) columns, used to find the first real data column so
// tree (sub-row) rows can be indented by depth there.
export const NON_DATA_COLUMN_IDS = new Set([
  SELECTION_COLUMN_ID,
  ROW_NUMBER_COLUMN_ID,
  ROW_PIN_COLUMN_ID,
  ROW_DRAG_COLUMN_ID,
  EXPAND_COLUMN_ID,
  ROW_ACTIONS_COLUMN_ID,
])

/** Injected columns that should never be draggable in the header. */
export const DISPLAY_COLUMN_IDS = NON_DATA_COLUMN_IDS

/**
 * Body-row state tint, shared by the virtualized row and the DnD/normal row so
 * both paths stay in sync. Cells are opaque (pinned columns must cover
 * scrolled content), so the row's own background would be hidden; instead the
 * row publishes its tint as `--row-tint` and {@link BODY_CELL_CLASS} layers it
 * over the card. Mirrors shadcn's row states: hover / open menu → muted/50,
 * selected → muted (a shade deeper under hover), dragging → muted.
 */
export const BODY_ROW_CLASS =
  "group [--row-tint:transparent] hover:[--row-tint:color-mix(in_oklab,var(--muted)_50%,transparent)] has-aria-expanded:[--row-tint:color-mix(in_oklab,var(--muted)_50%,transparent)] data-[state=selected]:[--row-tint:var(--muted)] data-[state=selected]:hover:[--row-tint:color-mix(in_oklab,var(--muted),var(--foreground)_5%)] data-[dragging=true]:[--row-tint:var(--muted)]!"

/**
 * Body-cell background: the row's `--row-tint` painted over an opaque card
 * fill, plus the selected row's 2px accent bar on its first cell's outer
 * edge (the right one in right-to-left).
 */
export const BODY_CELL_CLASS =
  "bg-card bg-[linear-gradient(var(--row-tint),var(--row-tint))] group-data-[state=selected]:first:shadow-[inset_2px_0_0_0_var(--primary)] rtl:group-data-[state=selected]:first:shadow-[inset_-2px_0_0_0_var(--primary)]"

/**
 * Footer-cell background: opaque card fill with the muted footer tint painted
 * over it, so sticky / pinned footer cells cover body text (the shadcn
 * `<tfoot>` background is translucent).
 */
export const FOOTER_CELL_CLASS =
  "bg-card bg-[linear-gradient(color-mix(in_oklab,var(--muted)_50%,transparent),color-mix(in_oklab,var(--muted)_50%,transparent))]"
