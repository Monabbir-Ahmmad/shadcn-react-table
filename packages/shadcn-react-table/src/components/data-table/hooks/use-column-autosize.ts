"use client"
"use no memo"

import type { RowData } from "@tanstack/react-table"
import * as React from "react"

import { dt } from "../core/internal"
import { NOT_IN_LEAVE_COPY } from "../core/motion"
import type { DataTableConfig, DataTableInstance } from "../core/types"
import { getColumnLabel } from "../helpers/column-label"
import { getUnspannedCellTest } from "../helpers/column-spans"
import {
  getFirstDataColumnId,
  rowHasInlineExpander,
} from "../helpers/first-data-column"
import {
  getHeaderControlsWidth,
  getInlineExpandAllWidth,
  type HeaderControlsOptions,
} from "../helpers/header-controls"
import {
  applyTextTransform,
  measureColumnWidth,
} from "../helpers/measure-column-width"
import { getTreeCellInsetRem } from "../helpers/tree-inset"

/**
 * Fits columns to their widest value: `table.autoSizeColumn`,
 * `table.autoSizeAllColumns` and `fitColumns`, which a resize handle calls on
 * Enter or a double click for the columns under its header.
 */
export function useColumnAutosize<TData extends RowData>(
  table: DataTableInstance<TData>,
  headerControlsOptions: HeaderControlsOptions
): Pick<
  DataTableConfig<TData>,
  "autoSizeColumn" | "autoSizeAllColumns" | "fitColumns"
> {
  // Fits the given columns in one pass and one state change, so a consumer that
  // keeps the sizes gets one `onColumnSizingChange` however many columns there
  // are.
  const fitColumns = React.useCallback(
    (columnIds: string[]) => {
      const columns = columnIds
        // A column group is as wide as the columns under it.
        .flatMap(
          (columnId) => table.getColumn(columnId)?.getLeafColumns() ?? []
        )
        .filter((column) => column.getCanResize())
      if (columns.length === 0) return

      // The text style and horizontal padding come from real rendered cells so
      // measurement matches the actual type scale and density; fall back to
      // sane defaults.
      const containerEl = table.dataTable.refs.tableContainerRef.current
      const readCell = (selector: string) => {
        const cell = containerEl?.querySelector<HTMLElement>(selector)
        if (!cell) return undefined
        const cs = getComputedStyle(cell)
        return {
          font: cs.font || "14px sans-serif",
          padding: parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight),
          // "normal" is no number.
          letterSpacing: parseFloat(cs.letterSpacing) || 0,
          textTransform: cs.textTransform,
          text: cell.textContent ?? "",
        }
      }
      const sample = readCell(`tbody td${NOT_IN_LEAVE_COPY}`) ??
        readCell("thead th") ?? {
          font: "14px sans-serif",
          padding: 24,
          letterSpacing: 0,
          textTransform: "none",
          text: "",
        }

      // A column's raw values are all that its cells show, except in these
      // cases. The room for the header controls then stays beside the values
      // too, for what else is in the cells.
      const {
        columnsWithCustomCell,
        enableEditing,
        editDisplayMode,
        enableGrouping,
      } = dt(table)
      const hasFullerCells =
        // The group chevron and row count, and labelled aggregations.
        (enableGrouping && table.getState().grouping.length > 0) ||
        // Every cell holds an input.
        (enableEditing && editDisplayMode === "table")

      // The raw values of every row of the current page (of all rows without
      // pagination), also of the rows that virtualization leaves out.
      const allRows = table.getRowModel().rows
      // A cell that spans columns, or that a span covers, does not set the
      // width of its column.
      const isUnspanned = getUnspannedCellTest(table)
      const indentedColumnId = table.options.getSubRows
        ? getFirstDataColumnId(table)
        : undefined

      const widths: Record<string, number> = {}
      for (const column of columns) {
        const columnId = column.id
        const rows = allRows.filter((row) => isUnspanned(row, columnId))
        // The tree column holds the indentation of each row (and its inline
        // chevron) and the expand-all button.
        const isTreeColumn = columnId === indentedColumnId
        const remPx = isTreeColumn
          ? parseFloat(getComputedStyle(document.documentElement).fontSize) ||
            16
          : 0
        const valueInsets = isTreeColumn
          ? rows.map(
              (row) =>
                getTreeCellInsetRem(
                  row.depth,
                  rowHasInlineExpander(table, row)
                ) * remPx
            )
          : undefined

        // Reserve room beside the label for the header affordances that actually
        // render (sort indicator, drag grip, column-actions trigger, popover
        // filter button). Shared with the per-column minSize floor so
        // measurement and the floor can never disagree — see helpers/header-controls.
        const headerExtraWidth =
          getHeaderControlsWidth(column, headerControlsOptions) +
          (isTreeColumn ? getInlineExpandAllWidth(headerControlsOptions) : 0)

        // The first and last columns have a wider padding than the others, so
        // it is read from the column's own cells.
        // (JSON quotes the id like a CSS string; jsdom has no `CSS.escape`.)
        const inColumn = `[data-column-id=${JSON.stringify(columnId)}]`
        const cell =
          readCell(`tbody td${inColumn}${NOT_IN_LEAVE_COPY}`) ?? sample
        const headerCell = readCell(`thead th${inColumn}`) ?? sample
        // A total is often wider than each of the values it adds up.
        const footerCell = readCell(`tfoot td${inColumn}[colspan="1"]`)

        const values = rows.map((row) => {
          const value = row.getValue(columnId)
          return value == null
            ? ""
            : applyTextTransform(String(value), cell.textTransform)
        })
        const headerText = applyTextTransform(
          getColumnLabel(column),
          headerCell.textTransform
        )

        const valuesWidth = measureColumnWidth(values, headerText, {
          ...cell,
          headerFont: headerCell.font,
          headerLetterSpacing: headerCell.letterSpacing,
          headerPadding: Math.max(headerCell.padding, sample.padding),
          headerExtraWidth,
          valueExtraWidth:
            hasFullerCells || columnsWithCustomCell.has(columnId)
              ? headerExtraWidth
              : 0,
          valueInsets,
        })
        const footerWidth = footerCell
          ? measureColumnWidth(
              [applyTextTransform(footerCell.text, footerCell.textTransform)],
              "",
              footerCell
            )
          : 0
        const width = Math.max(valuesWidth, footerWidth)

        // Respect any per-column size bounds from the column def.
        const { maxSize } = column.columnDef
        let clamped = Math.max(width, column.columnDef.minSize ?? 0)
        if (typeof maxSize === "number") clamped = Math.min(clamped, maxSize)
        widths[columnId] = clamped
      }

      table.setColumnSizing((prev) => ({ ...prev, ...widths }))
    },
    [table, headerControlsOptions]
  )

  const autoSizeColumn = React.useCallback(
    (columnId: string) => fitColumns([columnId]),
    [fitColumns]
  )

  const autoSizeAllColumns = React.useCallback(
    () => fitColumns(table.getVisibleLeafColumns().map((column) => column.id)),
    [table, fitColumns]
  )

  return { autoSizeColumn, autoSizeAllColumns, fitColumns }
}
