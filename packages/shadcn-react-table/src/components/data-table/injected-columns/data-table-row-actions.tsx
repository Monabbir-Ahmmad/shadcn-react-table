"use client"
"use no memo"

import type { RowData } from "@tanstack/react-table"
import * as React from "react"

import { Button } from "@workspace/ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu"

import type { DataTableInstance } from "../core/types"
import type { DataTableColumnDef, DataTableRow } from "../core/table-types"
import { stopPropagation } from "../helpers/stop-propagation"
import { dt } from "../core/internal"
import { getSaveButtonProps } from "../components/editing/row-draft"

export const ROW_ACTIONS_COLUMN_ID = "cn-row-actions"

/** Actions column: edit/save/cancel controls + the consumer's
 *  `renderRowActions` slot. When positioned `"first"` the controls align to the
 *  left edge; when `"last"` (default) they align to the right. */
export function createRowActionsColumn<TData extends RowData>(
  position: "first" | "last" = "last"
): DataTableColumnDef<TData> {
  const align = position === "first" ? "left" : "right"
  return {
    id: ROW_ACTIONS_COLUMN_ID,
    enableSorting: false,
    enableHiding: false,
    enableColumnFilter: false,
    enableResizing: false,
    enableGrouping: false,
    size: 90,
    minSize: 80,
    meta: { enableColumnActions: false, align },
    // Named for screen readers; the column shows no header text.
    header: ({ table }) => (
      <span className="sr-only">
        {dt(table as never).localization.rowActions}
      </span>
    ),
    cell: ({ row, table }) => (
      <RowActionsCell
        row={row}
        table={table as DataTableInstance<TData>}
        align={align}
      />
    ),
  }
}

function RowActionsCell<TData extends RowData>({
  row,
  table,
  align,
}: {
  row: DataTableRow<TData>
  table: DataTableInstance<TData>
  align: "left" | "right"
}) {
  const justify = align === "left" ? "justify-start" : "justify-end"
  const {
    localization,
    icons,
    enableEditing,
    getCanEditRow,
    editDisplayMode,
    editingRowId,
    beginRowEdit,
    cancelEditing,
    renderRowActions,
    renderRowActionMenuItems,
  } = dt(table)

  const isEditingThisRow = editDisplayMode === "row" && editingRowId === row.id
  const [menuOpen, setMenuOpen] = React.useState(false)

  if (isEditingThisRow) {
    return (
      <div
        className={`flex items-center gap-1 ${justify}`}
        onClick={stopPropagation}
        onDoubleClick={stopPropagation}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return
          // As in the row's fields. Not also an Escape for the table around it
          // (full screen).
          event.preventDefault()
          event.stopPropagation()
          cancelEditing()
        }}
      >
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={localization.save}
          {...getSaveButtonProps(table, row)}
        >
          <icons.save />
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={localization.cancel}
          onClick={cancelEditing}
        >
          <icons.cancel />
        </Button>
      </div>
    )
  }

  const canInlineEdit =
    enableEditing &&
    getCanEditRow(row) &&
    (editDisplayMode === "row" || editDisplayMode === "modal")

  return (
    <div
      className={`flex items-center gap-1 ${justify}`}
      onClick={stopPropagation}
      onDoubleClick={stopPropagation}
    >
      {canInlineEdit && !renderRowActionMenuItems && (
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={localization.edit}
          onClick={() => beginRowEdit(row)}
        >
          <icons.edit />
        </Button>
      )}
      {renderRowActions?.({ row, table })}
      {renderRowActionMenuItems && (
        <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={localization.rowActions}
            >
              <icons.columnActions />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {renderRowActionMenuItems({
              row,
              table,
              // The edit action lives in the menu when there is one.
              internalMenuItems: canInlineEdit ? (
                <DropdownMenuItem onClick={() => beginRowEdit(row)}>
                  <icons.edit />
                  {localization.edit}
                </DropdownMenuItem>
              ) : null,
              closeMenu: () => setMenuOpen(false),
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  )
}
