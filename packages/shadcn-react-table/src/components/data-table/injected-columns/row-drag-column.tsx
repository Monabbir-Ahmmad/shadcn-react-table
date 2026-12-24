"use client"
"use no memo"

import * as React from "react"
import type { RowData } from "@tanstack/react-table"

import { Button } from "@workspace/ui/components/button"

import type { DataTableIcons, IconComponent } from "../core/icons"
import type { DataTableLocalization } from "../core/localization"
import type { DataTableColumnDef } from "../core/table-types"
import { stopPropagation } from "../helpers/stop-propagation"

export const ROW_DRAG_COLUMN_ID = "cn-row-drag"

/** dnd-kit activator props for the current row's drag handle. */
export interface RowDragHandleProps {
  attributes: Record<string, unknown>
  listeners: Record<string, unknown> | undefined
  setActivatorNodeRef: (el: HTMLElement | null) => void
  /** When false, the `enableRowOrdering` function refuses the row, and it
   *  shows no handle. */
  canDrag: boolean
}

export const RowDragContext = React.createContext<RowDragHandleProps | null>(
  null
)

/** Drag-handle column for row ordering. The handle reads dnd-kit props from
 *  {@link RowDragContext}, set by the sortable row wrapper. */
export function createRowDragHandleColumn<TData extends RowData>(
  localization: DataTableLocalization,
  icons: DataTableIcons
): DataTableColumnDef<TData> {
  return {
    id: ROW_DRAG_COLUMN_ID,
    enableSorting: false,
    enableHiding: false,
    enableColumnFilter: false,
    enableResizing: false,
    size: 40,
    minSize: 40,
    meta: { enableColumnActions: false, align: "center" },
    header: () => <span className="sr-only">{localization.reorderRow}</span>,
    cell: () => (
      <RowDragHandle label={localization.reorderRow} Icon={icons.dragHandle} />
    ),
  }
}

function RowDragHandle({
  label,
  Icon,
}: {
  label: string
  Icon: IconComponent
}) {
  const ctx = React.useContext(RowDragContext)
  // A row that cannot be dragged shows no handle.
  if (ctx && !ctx.canDrag) return null
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      aria-label={label}
      ref={ctx?.setActivatorNodeRef}
      suppressHydrationWarning
      {...(ctx?.attributes ?? {})}
      {...(ctx?.listeners ?? {})}
      onClick={stopPropagation}
      onDoubleClick={stopPropagation}
      // touch-none: let dnd-kit's pointer sensor own the touch gesture
      // (otherwise the browser scrolls/selects text before a drag can start on
      // a phone).
      className="cursor-grab touch-none active:cursor-grabbing"
    >
      <Icon />
    </Button>
  )
}
