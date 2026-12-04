"use client"

import * as React from "react"
import type { RowData } from "@tanstack/react-table"
import { useSortable } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"

import { TableRow } from "@workspace/ui/components/table"
import { cn } from "@workspace/ui/lib/utils"

import { mergeProps } from "../../../helpers/slot-props"

import { BODY_ROW_CLASS } from "../../../core/constants"
import { RowDragContext } from "../../../injected-columns/injected-columns"
import type { DataTableRow } from "../../../core/table-types"
import { DndKeyContext, useDndId } from "../../../core/dnd-scope"

/**
 * Body row. `useSortable` is always called (disabled when row ordering is off).
 * Exposes its drag-handle props through {@link RowDragContext} so the drag
 * column's handle can activate it. Applies the selected-row accent.
 */
export function DataTableBodyRow<TData extends RowData>({
  row,
  draggable,
  canDrag = true,
  children,
  className,
  onClick,
  onDoubleClick,
  ...rest
}: Omit<React.ComponentProps<"tr">, "children"> & {
  row: DataTableRow<TData>
  draggable: boolean
  /** When false, the row cannot be dragged and has no handle, but it is
   *  still a drop target. */
  canDrag?: boolean
  children: React.ReactNode
  className?: string
  onClick?: React.MouseEventHandler<HTMLTableRowElement>
  onDoubleClick?: React.MouseEventHandler<HTMLTableRowElement>
}) {
  const tableKey = React.useContext(DndKeyContext)
  const dndId = useDndId()
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: dndId(row.id),
    // A boolean `disabled` only stops the drag: a row that cannot be dragged
    // is still a drop target.
    disabled: !(draggable && canDrag),
    data: { type: "row", tableKey, rowId: row.id },
  })

  // Inside a DataTableDndProvider a floating preview follows the pointer, so
  // the dragged row stays in place, dimmed.
  const previewed = isDragging && tableKey != null
  const style: React.CSSProperties = {
    transform: previewed ? undefined : CSS.Transform.toString(transform),
    transition,
    position: isDragging ? "relative" : undefined,
    zIndex: isDragging ? 1 : undefined,
    opacity: previewed ? 0.5 : undefined,
  }

  const dragProps = React.useMemo(
    () => ({
      attributes: attributes as unknown as Record<string, unknown>,
      listeners: listeners as Record<string, unknown> | undefined,
      setActivatorNodeRef,
      // Hides the handle of a row that the function refuses. A pinned or
      // grouped row keeps its handle, which does nothing.
      canDrag,
    }),
    [attributes, listeners, setActivatorNodeRef, canDrag]
  )

  return (
    <RowDragContext.Provider value={dragProps}>
      <TableRow
        {...mergeProps(
          {
            ref: setNodeRef,
            style,
            "data-state": row.getIsSelected() ? "selected" : undefined,
            "data-dragging": isDragging || undefined,
            className: cn(
              BODY_ROW_CLASS,
              (onClick || onDoubleClick) && "cursor-pointer"
            ),
          } as React.ComponentProps<"tr">,
          { ...rest, onClick, onDoubleClick, className }
        )}
      >
        {children}
      </TableRow>
    </RowDragContext.Provider>
  )
}
