import type { RowData } from "@tanstack/react-table"

import { NON_DATA_COLUMN_IDS } from "../core/constants"
import type { DataTableInstance } from "../core/types"
import type { DataTableCell, DataTableRow } from "../core/table-types"
import { getCellEditState } from "./is-column-editable"

/**
 * Whether the table has any cell that spans columns (TanStack's cell
 * spanning, set with a column's `spanColumns`). TanStack's span index walks
 * every row, so it is read only when a visible column asks for spans.
 */
export function getHasColumnSpans<TData extends RowData>(
  table: DataTableInstance<TData>
): boolean {
  return (
    table
      .getVisibleLeafColumns()
      .some((column) => column.columnDef.spanColumns !== undefined) &&
    table.getCellSpanIndex().colSpans.length > 0
  )
}

/**
 * Cuts a span short before a column that the table adds itself (row actions,
 * expand and so on). Those columns hold controls, such as Save and Cancel of
 * a row being edited, that a span would hide. The columns the span no longer
 * covers are drawn as usual.
 */
export function stopSpansAtInjectedColumns(
  colSpans: number[],
  columnIds: string[]
): number[] {
  const spans = [...colSpans]
  colSpans.forEach((columns, start) => {
    if (columns <= 1) return
    const end = start + columns
    const injected = columnIds.findIndex(
      (id, index) => index > start && index < end && NON_DATA_COLUMN_IDS.has(id)
    )
    if (injected < 0) return
    spans[start] = injected - start
    spans.fill(1, injected, end)
  })
  return spans
}

/**
 * How many columns each visible cell of a row spans as the body draws it: 1
 * for a plain cell, 0 for a covered one. Returns undefined when the row draws
 * no span: a group row (its cells show aggregates), or a row where a covered
 * cell shows its editor. Call it only when `getHasColumnSpans` is true. The
 * body and the column autosize both use it. `colSpans` is what TanStack gives
 * for each cell, when the caller has it already.
 */
export function getRowColSpans<TData extends RowData>(
  row: DataTableRow<TData>,
  cells: DataTableCell<TData, unknown>[],
  table: DataTableInstance<TData>,
  colSpans?: number[]
): number[] | undefined {
  if (row.getIsGrouped()) return undefined
  colSpans ??= cells.map((cell) => cell.getColSpan())
  if (colSpans.every((columns) => columns === 1)) return undefined
  const spans = stopSpansAtInjectedColumns(
    colSpans,
    cells.map((cell) => cell.column.id)
  )
  const coversEditor = spans.some(
    (columns, index) =>
      columns === 0 && getCellEditState(cells[index]!, table).isEditing
  )
  return coversEditor ? undefined : spans
}

/**
 * Tells whether a row's cell in a column neither spans columns nor is covered
 * by a span. For reading many cells: `cell.getColSpan()` checks for every cell
 * whether the table changed, so this goes over TanStack's span index once.
 */
export function getUnspannedCellTest<TData extends RowData>(
  table: DataTableInstance<TData>
): (row: DataTableRow<TData>, columnId: string) => boolean {
  if (!getHasColumnSpans(table)) return () => true
  const { colSpans, columnIndexes, rows } = table.getCellSpanIndex()
  const spansByRow = new Map<DataTableRow<TData>, number[]>()
  // Only the rows with a span have an entry.
  colSpans.forEach((rowSpans, index) => {
    const row = rows[index]
    if (!row || !rowSpans) return
    const spans = getRowColSpans(
      row,
      row.getVisibleCells(),
      table,
      Array.from(rowSpans)
    )
    if (spans) spansByRow.set(row, spans)
  })
  return (row, columnId) => {
    const spans = spansByRow.get(row)
    return !spans || spans[columnIndexes[columnId] ?? -1] === 1
  }
}
