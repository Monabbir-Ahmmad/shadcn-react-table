import type { RowData } from "@tanstack/react-table"

import { dt } from "../core/internal"
import type { DataTableRow } from "../core/table-types"
import type { DataTableInstance } from "../core/types"

/** Whether the dragged row may be dropped on `target`: a drop only reorders
 *  when row ordering is on, and `canDropRow` can refuse a target. The row
 *  highlight and the drop itself both ask here. */
export function canDropRowOn<TData extends RowData>(
  table: DataTableInstance<TData>,
  draggedRowId: string,
  target: DataTableRow<TData>
): boolean {
  const { enableRowOrdering, canDropRow } = dt(table)
  if (!enableRowOrdering) return false
  const row = table.getCoreRowModel().rowsById[draggedRowId]
  return !canDropRow || !row || canDropRow(row, target)
}
