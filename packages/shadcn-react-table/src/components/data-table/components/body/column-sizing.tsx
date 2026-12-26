"use no memo"

import type { RowData } from "@tanstack/react-table"
import type { VirtualItem } from "@tanstack/react-virtual"
import * as React from "react"

import type { DataTableInstance } from "../../core/types"
import { getWidthStyle } from "../../utils/column-styles"

interface ColumnSizingProps<TData extends RowData> {
  table: DataTableInstance<TData>
  /** The rendered columns, when columns are virtualized. */
  virtualColumns: VirtualItem[]
  /** The width of all columns, when columns are virtualized. */
  totalWidth: number
}

/**
 * Sets the width of each column with a `<colgroup>`, for a fixed-layout table
 * whose first row can hold a cell that spans columns: a header group, or a
 * spanned cell of the body when there is no header. The browser reads the
 * widths from the first row, and would share the width of that cell equally
 * between its columns. When columns are virtualized, each run of skipped columns gets
 * one `<col>`, to match the spacer cells.
 */
export function ColumnSizing<TData extends RowData>({
  table,
  virtualColumns,
  totalWidth,
}: ColumnSizingProps<TData>) {
  const columns = (table.getHeaderGroups().at(-1)?.headers ?? []).map(
    (header) => header.column
  )
  const renderCol = (index: number) => {
    const column = columns[index]
    return column ? (
      <col key={column.id} style={getWidthStyle(column, table)} />
    ) : null
  }
  if (virtualColumns.length === 0) {
    return <colgroup>{columns.map((_, index) => renderCol(index))}</colgroup>
  }
  const elements: React.ReactNode[] = []
  let end = 0
  for (const virtualColumn of virtualColumns) {
    if (virtualColumn.start > end) {
      elements.push(
        <col
          key={`gap-${virtualColumn.index}`}
          style={{ width: virtualColumn.start - end }}
        />
      )
    }
    elements.push(renderCol(virtualColumn.index))
    end = virtualColumn.end
  }
  if (totalWidth > end) {
    elements.push(<col key="gap-end" style={{ width: totalWidth - end }} />)
  }
  return <colgroup>{elements}</colgroup>
}
