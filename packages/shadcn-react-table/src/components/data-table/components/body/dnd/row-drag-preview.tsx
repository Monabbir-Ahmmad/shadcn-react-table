"use client"
"use no memo"

import { useDndContext } from "@dnd-kit/core"
import type { RowData } from "@tanstack/react-table"

import { RowDragOverlay, rowPreview } from "../../../core/dnd-scope"
import type { DataTableInstance } from "../../../core/types"

/**
 * The floating preview of a row dragged by itself (`rowDragMode: "row"`) in
 * the table's own drag context. The row stays in place, dimmed, so the
 * preview never covers the row it is dropped on. Inside a
 * `DataTableDndProvider`, the provider shows the preview instead.
 */
export function RowDragPreview<TData extends RowData>({
  table,
}: {
  table: DataTableInstance<TData>
}) {
  const { active } = useDndContext()
  const data = active?.data.current as
    { type?: string; rowId?: string } | undefined
  // Render only while a row is dragged: a drag overlay takes over the
  // measuring of every drag in the context, column drags included.
  if (data?.type !== "row" || !data.rowId) return null
  const row = table.getCoreRowModel().rowsById[data.rowId]
  return <RowDragOverlay label={rowPreview(row as never)} />
}
