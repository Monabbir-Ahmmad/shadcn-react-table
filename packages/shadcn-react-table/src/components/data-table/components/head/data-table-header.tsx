"use client"
"use no memo"

import {
  SortableContext,
  horizontalListSortingStrategy,
} from "@dnd-kit/sortable"
import type { RowData } from "@tanstack/react-table"
import * as React from "react"

import {
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table"
import { cn } from "@workspace/ui/lib/utils"

import { CELL_PADDING_Y } from "../../core/constants"
import type { DataTableInstance } from "../../core/types"
import {
  headerControlsOptionsFromTable,
  shouldShowColumnDragGrip,
} from "../../helpers/header-controls"
import type {
  VirtualHeaderLayout,
  WithHeaderSpacers,
} from "../../hooks/use-table-virtualizers"
import {
  getColumnDragStyle,
  getColumnPinningClass,
  getColumnPinningStyle,
  getHeaderWidthStyle,
  getStickySectionClass,
  getWidthStyle,
} from "../../utils/column-styles"
import { DataTableHeadCell } from "../body/dnd"
import { DataTableColumnFilterContent } from "./data-table-column-filter"
import { DataTableColumnHeader } from "./data-table-column-header"
import { getHeaderRows } from "../../helpers/column-pinning"
import { isFilterRowVisible } from "../../helpers/grid-rows"
import { getSlotProps, mergeProps } from "../../helpers/slot-props"
import type { DataTableHeader } from "../../core/table-types"
import { dt } from "../../core/internal"
import { useDndId } from "../../core/dnd-scope"

interface DataTableHeaderProps<TData extends RowData> {
  table: DataTableInstance<TData>
  withHeaderSpacers: WithHeaderSpacers
}

/**
 * The table `<thead>`: the (optionally sticky) header-group rows and, when
 * enabled, the per-column filter subheader row. Honors column virtualization,
 * ordering (drag handles), pinning, and resizing.
 */
export function DataTableHeader<TData extends RowData>({
  table,
  withHeaderSpacers,
}: DataTableHeaderProps<TData>) {
  const {
    enableColumnResizing,
    enableColumnVirtualization,
    enableStickyHeader,
    enableKeyboardNavigation,
    refs,
  } = dt(table)

  const controls = headerControlsOptionsFromTable(table)
  const padding = CELL_PADDING_Y
  const dndId = useDndId()
  // The columns that a drag sorts, in the order they are drawn. Pinned columns
  // are drawn apart from them, at the edges, and stay in place.
  const sortableColumnIds = table
    .getCenterVisibleLeafColumns()
    .map((c) => dndId("column", c.id))

  const filterRowVisible = isFilterRowVisible(table)
  const headerGroups = table.getHeaderGroups()
  // The cells of each row: a group's header ends at the pinned edge.
  const headerRows = getHeaderRows(table)
  // Grid row positions (keyboard navigation makes the table a grid).
  const rowIndex = (index: number) =>
    enableKeyboardNavigation ? index + 1 : undefined

  const renderHeadCell = (
    header: DataTableHeader<TData, unknown>,
    layout?: VirtualHeaderLayout
  ) => (
    <DataTableHeadCell
      key={layout?.key ?? header.id}
      header={header}
      table={table}
      colSpan={layout?.colSpan}
      // Draggable for reordering (column ordering) or to drag onto the group
      // zone (grouping) — the drag-end handler routes by the drop target. The
      // grip's presence drives the column's reserved width, so both read the
      // same predicate (see helpers/header-controls).
      draggable={shouldShowColumnDragGrip(header.column, controls)}
      resizable={enableColumnResizing}
      widthStyle={layout?.widthStyle ?? getHeaderWidthStyle(header, table)}
      padding={padding}
    >
      {header.isPlaceholder ? null : (
        <DataTableColumnHeader header={header} table={table} />
      )}
    </DataTableHeadCell>
  )

  const renderFilterCell = (
    header: DataTableHeader<TData, unknown>,
    layout?: VirtualHeaderLayout
  ) => (
    <TableHead
      key={layout?.key ?? header.id}
      {...mergeProps(
        {
          // The filter row holds controls, not column headers.
          role: enableKeyboardNavigation ? "gridcell" : "cell",
          "data-column-id": header.column.id,
          colSpan: layout?.colSpan ?? header.colSpan,
          style: {
            ...(layout?.widthStyle ?? getWidthStyle(header.column, table)),
            ...getColumnPinningStyle(header.column),
            // Follows its header while the column is dragged.
            ...(dt(table).enableColumnOrdering &&
              getColumnDragStyle(
                header.column.id,
                getColumnPinningStyle(header.column).zIndex as
                  number | undefined
              )),
          },
          className: cn("bg-card", getColumnPinningClass(header.column)),
        } as React.ComponentProps<"th">,
        getSlotProps(
          table,
          "filterCell",
          { header, column: header.column },
          header.column.columnDef.meta?.slotProps?.filterCell
        )
      )}
    >
      <DataTableColumnFilterContent header={header} table={table} />
    </TableHead>
  )

  return (
    <TableHeader
      {...mergeProps(
        {
          // Forwarding the exposed DOM ref object as a JSX ref.
          ref: refs.tableHeadRef,
          className: cn(
            enableStickyHeader && [
              "sticky top-0 z-20 bg-card",
              getStickySectionClass("head"),
            ]
          ),
        } as React.ComponentProps<"thead">,
        getSlotProps(table, "head", {})
      )}
    >
      {headerGroups.map((headerGroup, index) => (
        <TableRow
          key={headerGroup.id}
          {...mergeProps(
            {
              "aria-rowindex": rowIndex(index),
              className: "group/th",
            } as React.ComponentProps<"tr">,
            getSlotProps(table, "headRow", { headerGroup })
          )}
        >
          <SortableContext
            items={sortableColumnIds}
            strategy={horizontalListSortingStrategy}
          >
            {enableColumnVirtualization
              ? withHeaderSpacers(
                  headerRows[index]!,
                  renderHeadCell,
                  `head-${headerGroup.id}`
                )
              : headerRows[index]!.map((header) => renderHeadCell(header))}
          </SortableContext>
        </TableRow>
      ))}

      {filterRowVisible &&
        // Only leaf columns filter; group header rows would render empty.
        headerGroups.slice(-1).map((headerGroup) => (
          <TableRow
            key={`${headerGroup.id}-filters`}
            // Found by the row motion, which fades it in and out.
            data-filter-row=""
            aria-rowindex={rowIndex(headerGroups.length)}
          >
            {enableColumnVirtualization
              ? withHeaderSpacers(
                  headerGroup.headers,
                  renderFilterCell,
                  `filter-${headerGroup.id}`
                )
              : headerGroup.headers.map((header) => renderFilterCell(header))}
          </TableRow>
        ))}
    </TableHeader>
  )
}
