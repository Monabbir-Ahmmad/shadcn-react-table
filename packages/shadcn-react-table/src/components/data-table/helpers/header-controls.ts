import type { RowData } from "@tanstack/react-table"

import { DISPLAY_COLUMN_IDS } from "../core/constants"
import type { ColumnFilterDisplayMode, DataTableInstance } from "../core/types"
import type { DataTableColumn, DataTableColumnDef } from "../core/table-types"
import { getPinSide } from "./column-pinning"
import { getFirstDataColumnId } from "./first-data-column"
import { dt } from "../core/internal"

/**
 * Feature flags that decide which affordances a column header renders. Single
 * source of truth so the autosize measurement, the per-column minimum width,
 * and the header components themselves can never disagree about what shows (the
 * disagreement that let controls get clipped under the fixed table layout).
 */
export interface HeaderControlsOptions {
  enableColumnActions: boolean
  enableColumnOrdering: boolean
  enableGrouping: boolean
  enableColumnPinning: boolean
  enableColumnVirtualization: boolean
  columnFilterDisplayMode: ColumnFilterDisplayMode
  /** Whether the header of the tree column holds the expand-all button
   *  (`positionExpandColumn: "inline"`). */
  isExpanderInline: boolean
}

// size-7 (28px) icon button + the header's gap-0.5 (2px) between affordances.
const ICON_BUTTON_WIDTH = 30
// The size-6 (24px) button, its me-1.5 margin (6px) and the header's
// gap-0.5 (2px).
const EXPAND_ALL_WIDTH = 32
// The sort glyph + its gap, rendered inside the label button.
const SORT_INDICATOR_WIDTH = 20
// Horizontal cell padding + a sliver of label, so a column never collapses to
// controls-only. A coarse constant: the exact (density-dependent) padding isn't
// knowable without the DOM, and over-reserving a few px is harmless.
const LABEL_AND_PADDING_MIN = 56
// Rough width of one header character at the table's text-sm scale (on the
// wide side: over-reserving is harmless). Deterministic (no canvas) so the SSR and client size vars
// agree — a canvas measurement would differ between them and warn on hydration.
const HEADER_CHAR_WIDTH = 8.5
// Horizontal cell padding reserved around the header label.
const HEADER_PADDING = 24
// Cap so a very long header can't create an enormous default column.
const HEADER_LABEL_MAX = 260

/** Build {@link HeaderControlsOptions} from a live table's resolved config. */
export function headerControlsOptionsFromTable<TData extends RowData>(
  table: DataTableInstance<TData>
): HeaderControlsOptions {
  const config = dt(table)
  return {
    enableColumnActions: config.enableColumnActions,
    enableColumnOrdering: config.enableColumnOrdering,
    enableGrouping: config.enableGrouping,
    enableColumnPinning: config.enableColumnPinning,
    enableColumnVirtualization: config.enableColumnVirtualization,
    columnFilterDisplayMode: config.columnFilterDisplayMode,
    isExpanderInline: config.isExpanderInline,
  }
}

/** Whether the column-reorder drag grip renders in this column's header. */
export function shouldShowColumnDragGrip<TData extends RowData, TValue>(
  column: DataTableColumn<TData, TValue>,
  opts: HeaderControlsOptions
): boolean {
  if (DISPLAY_COLUMN_IDS.has(column.id)) return false
  return (
    (opts.enableColumnOrdering ||
      (opts.enableGrouping && column.getCanGroup())) &&
    !getPinSide(column)
  )
}

/** Whether the column-actions (⋮) trigger renders in this column's header. */
export function shouldShowColumnActions<TData extends RowData, TValue>(
  column: DataTableColumn<TData, TValue>,
  opts: HeaderControlsOptions
): boolean {
  return (
    opts.enableColumnActions &&
    column.columnDef.meta?.enableColumnActions !== false &&
    (column.getCanSort() ||
      column.getCanHide() ||
      column.getCanFilter() ||
      (opts.enableColumnPinning && column.getCanPin()) ||
      (opts.enableGrouping && column.getCanGroup()))
  )
}

/** Whether the popover filter button renders in this column's header. */
export function shouldShowColumnFilterButton<TData extends RowData, TValue>(
  column: DataTableColumn<TData, TValue>,
  opts: HeaderControlsOptions
): boolean {
  return opts.columnFilterDisplayMode === "popover" && column.getCanFilter()
}

/**
 * Width (px) to reserve beside the label for the header affordances that will
 * actually render for this column — the sort indicator plus any of the drag
 * grip, actions trigger, and filter button. Used as `extraWidth` when
 * autosizing and as the controls portion of {@link getHeaderControlsMinWidth}.
 */
export function getHeaderControlsWidth<TData extends RowData, TValue>(
  column: DataTableColumn<TData, TValue>,
  opts: HeaderControlsOptions
): number {
  return (
    (column.getCanSort() ? SORT_INDICATOR_WIDTH : 0) +
    (shouldShowColumnDragGrip(column, opts) ? ICON_BUTTON_WIDTH : 0) +
    (shouldShowColumnActions(column, opts) ? ICON_BUTTON_WIDTH : 0) +
    (shouldShowColumnFilterButton(column, opts) ? ICON_BUTTON_WIDTH : 0)
  )
}

// ----------------------------------------------------------------------------
// ColumnDef-based reservation
//
// The functions above read a *built* column (capabilities via getCan*). The
// size/minSize floors, however, must be baked into the column defs *before*
// `useReactTable` — a pure transform, so React Compiler keeps it and SSR/client
// agree (mutating a built column in an effect/memo gets dead-code-eliminated on
// the client and desyncs hydration). These mirror the predicates above but
// derive capabilities from the def + flags. They err toward reserving (a column
// counts as sortable/filterable unless explicitly disabled) so the reservation
// is always ≥ what actually renders — controls can never end up clipped.
// ----------------------------------------------------------------------------

type AnyColumnDef<TData extends RowData> = DataTableColumnDef<
  TData,
  unknown
> & {
  accessorKey?: unknown
  accessorFn?: unknown
  columns?: unknown
  enableSorting?: boolean
  enableHiding?: boolean
  enableColumnFilter?: boolean
  enableGrouping?: boolean
  enablePinning?: boolean
  minSize?: number
  size?: number
}

function hasAccessor<TData extends RowData>(def: AnyColumnDef<TData>): boolean {
  return def.accessorKey != null || def.accessorFn != null
}

function defLabel<TData extends RowData>(def: AnyColumnDef<TData>): string {
  if (def.meta?.label) return def.meta.label
  if (typeof def.header === "string" && def.header.length > 0) return def.header
  if (typeof def.accessorKey === "string") return def.accessorKey
  return ""
}

function getColumnDefControlsWidth<TData extends RowData>(
  def: AnyColumnDef<TData>,
  opts: HeaderControlsOptions
): number {
  const canSort = def.enableSorting !== false && hasAccessor(def)
  const canHide = def.enableHiding !== false
  const canFilter = def.enableColumnFilter !== false && hasAccessor(def)
  const canGroup = def.enableGrouping !== false && hasAccessor(def)
  const canPin = def.enablePinning !== false

  const showGrip =
    opts.enableColumnOrdering || (opts.enableGrouping && canGroup)
  const showActions =
    opts.enableColumnActions &&
    def.meta?.enableColumnActions !== false &&
    (canSort ||
      canHide ||
      canFilter ||
      (opts.enableColumnPinning && canPin) ||
      (opts.enableGrouping && canGroup))
  const showFilter = opts.columnFilterDisplayMode === "popover" && canFilter

  return (
    (canSort ? SORT_INDICATOR_WIDTH : 0) +
    (showGrip ? ICON_BUTTON_WIDTH : 0) +
    (showActions ? ICON_BUTTON_WIDTH : 0) +
    (showFilter ? ICON_BUTTON_WIDTH : 0)
  )
}

/** The room that the expand-all button takes in the header of the tree
 *  column when the chevron is inline: the size-6 button, its margin and the
 *  header's gap. */
export function getInlineExpandAllWidth(opts: HeaderControlsOptions): number {
  return opts.isExpanderInline ? EXPAND_ALL_WIDTH : 0
}

/** The narrowest a column may be, from the table as it is now: the floor of
 *  its def and, for the tree column (the first data column, which holds the
 *  expand-all button), the floor with that button. The defs count the button
 *  for the column that is first when they are sized. A column moved or pinned
 *  to the front later gets it here. */
export function getColumnMinSize<TData extends RowData, TValue>(
  table: DataTableInstance<TData>,
  column: DataTableColumn<TData, TValue>
): number {
  const def = column.columnDef as DataTableColumnDef<TData, unknown>
  const floor = typeof def.minSize === "number" ? def.minSize : 0
  const opts = headerControlsOptionsFromTable(table)
  if (!opts.isExpanderInline || column.id !== getFirstDataColumnId(table)) {
    return floor
  }
  return Math.max(
    floor,
    getColumnDefMinWidth(def, opts) + getInlineExpandAllWidth(opts)
  )
}

/** {@link getHeaderControlsMinWidth} computed from a column def (pre-build). */
export function getColumnDefMinWidth<TData extends RowData>(
  def: DataTableColumnDef<TData, unknown>,
  opts: HeaderControlsOptions
): number {
  return LABEL_AND_PADDING_MIN + getColumnDefControlsWidth(def, opts)
}

/** {@link getHeaderPreferredWidth} computed from a column def (pre-build). */
export function getColumnDefPreferredWidth<TData extends RowData>(
  def: DataTableColumnDef<TData, unknown>,
  opts: HeaderControlsOptions
): number {
  const labelWidth = Math.min(
    HEADER_LABEL_MAX,
    defLabel(def).length * HEADER_CHAR_WIDTH
  )
  return Math.ceil(
    HEADER_PADDING + labelWidth + getColumnDefControlsWidth(def, opts)
  )
}

/** True for a leaf user/data column def (not an injected display column or a
 *  header group) — the only defs that get a control-aware size/minSize. */
export function isDataColumnDef<TData extends RowData>(
  def: DataTableColumnDef<TData, unknown>
): boolean {
  const anyDef = def as AnyColumnDef<TData>
  if (Array.isArray(anyDef.columns)) return false
  if (def.id != null && DISPLAY_COLUMN_IDS.has(def.id)) return false
  return hasAccessor(anyDef)
}
