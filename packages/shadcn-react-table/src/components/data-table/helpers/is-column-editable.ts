import type { RowData } from "@tanstack/react-table"
import type {
  DataTableCell,
  DataTableColumn,
  DataTableRow,
} from "../core/table-types"
import { dt } from "../core/internal"
import type { DataTableInstance } from "../core/types"

/**
 * A column is editable when it has an accessor and isn't opted out via
 * `meta.enableEditing` — `false`, or a function returning false for `row`.
 * Without a row (the create form) a function counts as editable.
 */
export function isColumnEditable<TData extends RowData, TValue>(
  column: DataTableColumn<TData, TValue>,
  row?: DataTableRow<TData>
): boolean {
  if (column.accessorFn == null) return false
  const enabled = column.columnDef.meta?.enableEditing
  if (typeof enabled === "function") return row ? enabled(row) : true
  return enabled !== false
}

/**
 * Tells whether a cell can be edited and whether it shows its editor now: the
 * edited cell in "cell" mode, any cell of the edited row in "row" mode, or any
 * editable cell in "table" mode. The editing cell and the body share it,
 * because a span never covers a cell that shows its editor.
 */
export function getCellEditState<TData extends RowData>(
  cell: DataTableCell<TData, unknown>,
  table: DataTableInstance<TData>
): { editable: boolean; isEditing: boolean } {
  const { editingCell, editingRowId, editDisplayMode, getCanEditRow } =
    dt(table)
  const { row, column } = cell
  const editable = getCanEditRow(row) && isColumnEditable(column, row)
  const isEditing =
    editable &&
    ((editDisplayMode === "cell" &&
      editingCell?.rowId === row.id &&
      editingCell?.columnId === column.id) ||
      (editDisplayMode === "row" && editingRowId === row.id) ||
      editDisplayMode === "table")
  return { editable, isEditing }
}
