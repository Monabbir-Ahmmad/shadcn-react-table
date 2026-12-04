import type { RowData } from "@tanstack/react-table"

import { NON_DATA_COLUMN_IDS } from "../core/constants"
import { dt } from "../core/internal"
import type { DataTableRow } from "../core/table-types"
import type { DataTableInstance } from "../core/types"

/** The id TanStack gives a column def: its `id`, else its `accessorKey` with
 *  the dots as underscores, else its header when that is a string. */
export function getColumnDefId(def: {
  id?: string
  accessorKey?: unknown
  header?: unknown
}): string | undefined {
  if (def.id != null) return def.id
  if (def.accessorKey != null) {
    return String(def.accessorKey).replaceAll(".", "_")
  }
  return typeof def.header === "string" ? def.header : undefined
}

/** The first of these column ids that is not one the table adds (selection,
 *  expand, drag handle...): the column that holds the tree of tree data.
 *  The table and the sizing of its column defs both use it, so they agree. */
export function findFirstDataColumnId(
  columnIds: Iterable<string>
): string | undefined {
  for (const id of columnIds) if (!NON_DATA_COLUMN_IDS.has(id)) return id
}

/** The id of the first visible column that is not one the table adds. */
export function getFirstDataColumnId<TData extends RowData>(
  table: DataTableInstance<TData>
): string | undefined {
  return findFirstDataColumnId(
    table.getVisibleLeafColumns().map((column) => column.id)
  )
}

/** Whether a row shows its expand button inside the tree column
 *  (`positionExpandColumn: "inline"`). A group row keeps its own chevron. */
export function rowHasInlineExpander<TData extends RowData>(
  table: DataTableInstance<TData>,
  row: DataTableRow<TData>
): boolean {
  return dt(table).isExpanderInline && !row.getIsGrouped()
}

/** Whether the row, not its inline expand button, holds `aria-expanded`:
 *  the grid's rows are those of a treegrid, a plain table's are not. */
export function rowHoldsAriaExpanded<TData extends RowData>(
  table: DataTableInstance<TData>,
  row: DataTableRow<TData>
): boolean {
  return (
    rowHasInlineExpander(table, row) &&
    dt(table).enableKeyboardNavigation &&
    row.getCanExpand()
  )
}
