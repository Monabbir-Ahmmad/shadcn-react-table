"use client"

import type { RowData } from "@tanstack/react-table"
import type { ReactNode } from "react"

import { Button } from "@workspace/ui/components/button"

import type { DataTableIcons } from "../core/icons"
import type { DataTableLocalization } from "../core/localization"
import type { DataTableColumnDef, DataTableRow } from "../core/table-types"
import type { DataTableInstance } from "../core/types"
import { stopPropagation } from "../helpers/stop-propagation"
import { dt } from "../core/internal"

export const EXPAND_COLUMN_ID = "cn-expand"

/** Expand/collapse column for detail panels and tree (sub-row) expansion. */
export function createExpandColumn<TData extends RowData>(
  localization: DataTableLocalization,
  icons: DataTableIcons
): DataTableColumnDef<TData> {
  return {
    id: EXPAND_COLUMN_ID,
    enableSorting: false,
    enableHiding: false,
    enableColumnFilter: false,
    enableResizing: false,
    size: 44,
    minSize: 44,
    meta: { enableColumnActions: false },
    // The tree chevron inside the first data column
    // (`positionExpandColumn: "inline"`) uses the same buttons.
    header: ({ table }) => (
      <ExpandAllButton
        table={table as never}
        localization={localization}
        icons={icons}
      >
        <span className="sr-only">{localization.toggleRowExpanded}</span>
      </ExpandAllButton>
    ),
    cell: ({ row }) => (
      <RowExpandButton row={row} localization={localization} icons={icons} />
    ),
  }
}

/** The button that expands or collapses every row, when `enableExpandAll`
 *  is on and a row can expand. Otherwise it renders `children`. */
export function ExpandAllButton<TData extends RowData>({
  table,
  localization,
  icons,
  className,
  children = null,
}: {
  table: DataTableInstance<TData>
  localization: DataTableLocalization
  icons: DataTableIcons
  className?: string
  children?: ReactNode
}) {
  if (!dt(table).enableExpandAll || !table.getCanSomeRowsExpand()) {
    return children
  }
  return (
    <Button
      variant="ghost"
      size="icon-xs"
      aria-label={localization.expandAll}
      onClick={table.getToggleAllRowsExpandedHandler()}
      className={className}
    >
      {table.getIsAllRowsExpanded() ? (
        <icons.expanded />
      ) : (
        <icons.collapsed className="rtl:rotate-180" />
      )}
    </Button>
  )
}

/** A row's expand / collapse button, or nothing when the row cannot
 *  expand. In a tree cell (`isTreeToggle`), the button marks itself with
 *  `data-tree-toggle`: the grid's arrow keys then open and close the row,
 *  and its Enter key prefers another control of the cell. The row holds
 *  `aria-expanded` when `ariaExpandedOnRow` is set; otherwise the button does. */
export function RowExpandButton<TData extends RowData>({
  row,
  localization,
  icons,
  isTreeToggle = false,
  ariaExpandedOnRow = false,
}: {
  row: DataTableRow<TData>
  localization: DataTableLocalization
  icons: DataTableIcons
  isTreeToggle?: boolean
  ariaExpandedOnRow?: boolean
}) {
  if (!row.getCanExpand()) return null
  return (
    <Button
      variant="ghost"
      size="icon-xs"
      aria-label={localization.toggleRowExpanded}
      aria-expanded={ariaExpandedOnRow ? undefined : row.getIsExpanded()}
      data-tree-toggle={isTreeToggle ? "" : undefined}
      onClick={(event) => {
        stopPropagation(event)
        row.getToggleExpandedHandler()()
      }}
      onDoubleClick={stopPropagation}
    >
      {row.getIsExpanded() ? (
        <icons.expanded />
      ) : (
        <icons.collapsed className="rtl:rotate-180" />
      )}
    </Button>
  )
}
