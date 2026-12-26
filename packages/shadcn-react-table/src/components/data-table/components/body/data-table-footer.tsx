"use client"

import type * as React from "react"

import { flexRender, type RowData } from "@tanstack/react-table"

import {
  TableCell,
  TableFooter,
  TableRow,
} from "@workspace/ui/components/table"
import { cn } from "@workspace/ui/lib/utils"

import {
  ALIGN_CELL,
  CELL_PADDING_Y,
  FOOTER_CELL_CLASS,
} from "../../core/constants"
import type { DataTableInstance } from "../../core/types"
import { getHeaderRows } from "../../helpers/column-pinning"
import { getDataRowCount, getHeaderRowCount } from "../../helpers/grid-rows"
import type {
  VirtualHeaderLayout,
  WithHeaderSpacers,
} from "../../hooks/use-table-virtualizers"
import {
  getColumnDragStyle,
  getColumnPinningClass,
  getColumnPinningStyle,
  getHeaderPinColumns,
  getHeaderWidthStyle,
  getStickySectionClass,
} from "../../utils/column-styles"
import type { DataTableHeader } from "../../core/table-types"
import { dt } from "../../core/internal"
import { getSlotProps, mergeProps } from "../../helpers/slot-props"

interface DataTableFooterProps<TData extends RowData> {
  table: DataTableInstance<TData>
  withHeaderSpacers: WithHeaderSpacers
}

/** Whether a visible column or column group defines a footer (controls whether
 *  a `<tfoot>` renders). */
export function hasFooter<TData extends RowData>(
  table: DataTableInstance<TData>
): boolean {
  return table
    .getFooterGroups()
    .some(({ headers }) =>
      headers.some(
        (header) =>
          !header.isPlaceholder && header.column.columnDef.footer != null
      )
    )
}

/**
 * The table `<tfoot>` (aggregation / footer cells). Stickiness is controlled by
 * `enableStickyFooter` (off by default), independent of whether a footer exists.
 */
export function DataTableFooter<TData extends RowData>({
  table,
  withHeaderSpacers,
}: DataTableFooterProps<TData>) {
  const {
    enableColumnVirtualization,
    enableStickyFooter,
    enableKeyboardNavigation,
    refs,
  } = dt(table)
  const padding = CELL_PADDING_Y
  // The cells of each row, as the header draws them: a group's footer ends at
  // the pinned edge.
  const footerRows = getHeaderRows(table).reverse()

  return (
    <TableFooter
      {...mergeProps(
        {
          // Forwarding the exposed DOM ref object as a JSX ref.
          ref: refs.tableFooterRef,
          className: cn(
            enableStickyFooter && [
              "sticky bottom-0 z-20",
              getStickySectionClass("foot"),
            ]
          ),
        } as React.ComponentProps<"tfoot">,
        getSlotProps(table, "footer", {})
      )}
    >
      {table.getFooterGroups().map((footerGroup, index) => (
        <TableRow
          key={footerGroup.id}
          {...mergeProps(
            {
              // Grid row position, after the header and data rows.
              "aria-rowindex": enableKeyboardNavigation
                ? getHeaderRowCount(table) + getDataRowCount(table) + index + 1
                : undefined,
            } as React.ComponentProps<"tr">,
            getSlotProps(table, "footerRow", { footerGroup })
          )}
        >
          {enableColumnVirtualization
            ? withHeaderSpacers(
                footerRows[index]!,
                renderFooterCell,
                `footer-${footerGroup.id}`
              )
            : footerRows[index]!.map((header) => renderFooterCell(header))}
        </TableRow>
      ))}
    </TableFooter>
  )

  function renderFooterCell(
    header: DataTableHeader<TData, unknown>,
    layout?: VirtualHeaderLayout
  ) {
    const { pinColumn, edgeColumn } = getHeaderPinColumns(header)
    const pinningStyle = getColumnPinningStyle(pinColumn)
    return (
      <TableCell
        key={layout?.key ?? header.id}
        {...mergeProps(
          {
            colSpan: layout?.colSpan ?? header.colSpan,
            "data-column-id": header.column.id,
            style: {
              ...(layout?.widthStyle ?? getHeaderWidthStyle(header, table)),
              ...pinningStyle,
              // Follows its header while the column is dragged.
              ...(dt(table).enableColumnOrdering &&
                getColumnDragStyle(
                  header.column.id,
                  pinningStyle.zIndex as number | undefined
                )),
            },
            className: cn(
              FOOTER_CELL_CLASS,
              padding,
              ALIGN_CELL[header.column.columnDef.meta?.align ?? "left"],
              getColumnPinningClass(edgeColumn)
            ),
          } as React.ComponentProps<"td">,
          getSlotProps(
            table,
            "footerCell",
            { header, column: header.column },
            header.column.columnDef.meta?.slotProps?.footerCell
          )
        )}
      >
        {header.isPlaceholder
          ? null
          : flexRender(header.column.columnDef.footer, {
              ...header.getContext(),
              table,
            })}
      </TableCell>
    )
  }
}
