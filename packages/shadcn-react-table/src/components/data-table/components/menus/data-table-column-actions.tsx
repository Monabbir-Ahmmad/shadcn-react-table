"use client"
"use no memo"

import type { RowData } from "@tanstack/react-table"
import * as React from "react"

import { Button } from "@workspace/ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip"
import { cn } from "@workspace/ui/lib/utils"

import type { DataTableInstance } from "../../core/types"
import { getColumnLabel } from "../../helpers/column-label"
import { getPinSide, pinColumn } from "../../helpers/column-pinning"
import type { DataTableColumn } from "../../core/table-types"
import { dt } from "../../core/internal"
import { EDITING_STATE, ownLayoutPart } from "../region"

interface DataTableColumnActionsProps<TData extends RowData, TValue> {
  column: DataTableColumn<TData, TValue>
  table: DataTableInstance<TData>
  className?: string
}

/**
 * The MRT-signature per-column menu: a vertical-dots ghost button after the
 * header label that opens sort / hide / filter actions. Items render only when
 * the column supports them, so an ID column with sorting/filtering off shows
 * just the hide controls.
 */
export function DataTableColumnActionsContent<TData extends RowData, TValue>({
  column,
  table,
  className,
}: DataTableColumnActionsProps<TData, TValue>) {
  const {
    localization,
    icons,
    setShowColumnFilters,
    columnFilterDisplayMode,
    enableColumnPinning,
    enableGrouping,
    renderColumnActionsMenuItems,
  } = dt(table)
  const canSort = column.getCanSort()
  const canHide = column.getCanHide()
  const canFilter = column.getCanFilter()
  const canPin = enableColumnPinning && column.getCanPin()
  const canGroup = enableGrouping && column.getCanGroup()
  const isGrouped = column.getIsGrouped()
  const sorted = column.getIsSorted()
  const pinned = getPinSide(column)
  const hasFilter = column.getFilterValue() != null
  const [open, setOpen] = React.useState(false)

  // Hiding the column takes this menu and its button with it, which would
  // drop focus to the page: focus moves to the next column's menu button (the
  // previous one for the last column) once the header has re-rendered.
  const hideColumn = () => {
    const visible = table.getVisibleLeafColumns()
    const at = visible.findIndex((c) => c.id === column.id)
    const neighbor = visible[at + 1] ?? visible[at - 1]
    column.toggleVisibility(false)
    if (!neighbor) return
    const head = dt(table).refs.tableHeadRef
    requestAnimationFrame(() => {
      const th = head.current?.querySelector(
        `th[data-column-id="${CSS.escape(neighbor.id)}"]`
      )
      const target =
        th?.querySelector<HTMLElement>(
          `button[aria-label="${CSS.escape(localization.columnActions)}"]`
        ) ?? th?.querySelector<HTMLElement>("button")
      target?.focus()
    })
  }

  // Pinning can replace the header cell this menu is in: a group with only
  // some of its columns pinned has a cell on each side of the pinned edge,
  // and one cell again once all or none of them are pinned. The menu's button
  // goes with the old cell, which would drop focus to the page: focus moves
  // to the column's menu button once the header has re-rendered.
  const pin = (side: "left" | "right" | false) => {
    pinColumn(column, side)
    const head = dt(table).refs.tableHeadRef
    requestAnimationFrame(() => {
      const active = document.activeElement
      if (active && active !== document.body) return
      // (JSON quotes like a CSS string; jsdom has no `CSS.escape`.)
      head.current
        ?.querySelector<HTMLElement>(
          `th[data-column-id=${JSON.stringify(column.id)}] button[aria-label=${JSON.stringify(localization.columnActions)}]`
        )
        ?.focus()
    })
  }

  const internalMenuItems = (
    <>
      {canSort && (
        <>
          <DropdownMenuItem
            onClick={() => column.toggleSorting(false)}
            disabled={sorted === "asc"}
          >
            <icons.sortAscending />
            {localization.sortAscending}
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => column.toggleSorting(true)}
            disabled={sorted === "desc"}
          >
            <icons.sortDescending />
            {localization.sortDescending}
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => column.clearSorting()}
            disabled={!sorted}
          >
            <icons.clearSort />
            {localization.clearSort}
          </DropdownMenuItem>
        </>
      )}

      {canFilter && (
        <>
          {canSort && <DropdownMenuSeparator />}
          {columnFilterDisplayMode === "subheader" && (
            <DropdownMenuItem onClick={() => setShowColumnFilters(true)}>
              <icons.filter />
              {localization.filterByColumn(getColumnLabel(column))}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            onClick={() => column.setFilterValue(undefined)}
            disabled={!hasFilter}
          >
            <icons.clearFilter />
            {localization.clearFilter}
          </DropdownMenuItem>
        </>
      )}

      {canHide && (
        <>
          {(canSort || canFilter) && <DropdownMenuSeparator />}
          <DropdownMenuItem onClick={() => hideColumn()}>
            <icons.hide />
            {localization.hideColumn}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => table.toggleAllColumnsVisible(true)}>
            <icons.clearAll />
            {localization.showAllColumns}
          </DropdownMenuItem>
        </>
      )}

      {canGroup && (
        <>
          {(canSort || canFilter || canHide) && <DropdownMenuSeparator />}
          <DropdownMenuItem onClick={() => column.toggleGrouping()}>
            <icons.group />
            {isGrouped
              ? localization.ungroupByColumn(getColumnLabel(column))
              : localization.groupByColumn(getColumnLabel(column))}
          </DropdownMenuItem>
        </>
      )}

      {canPin && (
        <>
          {(canSort || canFilter || canHide || canGroup) && (
            <DropdownMenuSeparator />
          )}
          <DropdownMenuItem
            onClick={() => pin("left")}
            disabled={pinned === "left"}
          >
            <icons.pinLeft />
            {localization.pinToLeft}
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => pin("right")}
            disabled={pinned === "right"}
          >
            <icons.pinRight />
            {localization.pinToRight}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => pin(false)} disabled={!pinned}>
            <icons.unpin />
            {localization.unpin}
          </DropdownMenuItem>
        </>
      )}
    </>
  )

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={localization.columnActions}
              className={cn(
                "shrink-0 opacity-70 transition-opacity group-hover/th:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100",
                className
              )}
            >
              <icons.columnActions />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>{localization.columnActions}</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="start" className="w-48">
        {renderColumnActionsMenuItems
          ? renderColumnActionsMenuItems({
              column: column as DataTableColumn<TData, unknown>,
              table,
              internalMenuItems,
              closeMenu: () => setOpen(false),
            })
          : internalMenuItems}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** A column's actions menu for your own layout. It follows the table state by
 *  itself, as the header does (see `ownLayoutPart`). */
export const DataTableColumnActions = ownLayoutPart(
  DataTableColumnActionsContent,
  EDITING_STATE
)
