import type { RowData } from "@tanstack/react-table"

import { dt } from "../core/internal"
import type { DataTableInstance } from "../core/types"
import { usesRowDragMode } from "./uses-row-drag-mode"

/** Whether the dragged row may be dropped on the target row, both given by
 *  id: a drop only reorders when row ordering is on, and in row mode
 *  `canDropRow` can refuse a target. Both rows come from the table's data, as
 *  `canDropRow` gets them. The row highlight, the drop and the screen-reader
 *  text all ask here. */
export function canDropRowOn<TData extends RowData>(
  table: DataTableInstance<TData>,
  draggedRowId: string,
  targetRowId: string
): boolean {
  const { enableRowOrdering, canDropRow } = dt(table)
  if (!enableRowOrdering) return false
  if (!usesRowDragMode(table)) return true
  const { rowsById } = table.getCoreRowModel()
  const row = rowsById[draggedRowId]
  const target = rowsById[targetRowId]
  return !!row && !!target && (!canDropRow || canDropRow(row, target))
}

// What the drop handler last did with a row dropped on another row of the same
// table, for the screen-reader text that dnd-kit builds right after it.
const lastRowDrops = new WeakMap<
  object,
  { draggedRowId: string; targetRowId: string; dropped: boolean }
>()

/** Records whether the drop handler moved the row (`dropped`) or refused it. */
export function recordRowDrop<TData extends RowData>(
  table: DataTableInstance<TData>,
  draggedRowId: string,
  targetRowId: string,
  dropped: boolean
) {
  lastRowDrops.set(table, { draggedRowId, targetRowId, dropped })
}

/** What the drop handler did with this drop, once: undefined when it did not
 *  record it. */
export function takeRowDrop<TData extends RowData>(
  table: DataTableInstance<TData>,
  draggedRowId: string,
  targetRowId: string
): boolean | undefined {
  const drop = lastRowDrops.get(table)
  lastRowDrops.delete(table)
  return drop?.draggedRowId === draggedRowId && drop.targetRowId === targetRowId
    ? drop.dropped
    : undefined
}
