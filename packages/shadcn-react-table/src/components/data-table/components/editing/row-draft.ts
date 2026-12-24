import type { RowData } from "@tanstack/react-table"

import { dt } from "../../core/internal"
import type { DataTableColumn, DataTableRow } from "../../core/table-types"
import type { DataTableInstance } from "../../core/types"
import { isColumnEditable } from "../../helpers/is-column-editable"
import { getSessionExit } from "../../hooks/use-editing-state"

/**
 * The columns the row form asks for, editing `row` or creating one (no
 * `row`). The dialog shows a field for hidden columns too. The inline forms
 * only have the cells on screen, so there a hidden column is not asked for:
 * checking it would block the save with no field to correct.
 */
export function getEditableColumns<TData extends RowData>(
  table: DataTableInstance<TData>,
  row: DataTableRow<TData> | undefined
): DataTableColumn<TData, unknown>[] {
  const { editDisplayMode, createDisplayMode } = dt(table)
  const isInline = (row ? editDisplayMode : createDisplayMode) === "row"
  const columns = isInline
    ? table.getVisibleLeafColumns()
    : table.getAllLeafColumns()
  return columns.filter((column) => isColumnEditable(column, row))
}

/**
 * Whether the row draft's value for any of the form's columns fails its
 * `validate`. A column the draft has not touched is checked with the row's own
 * value (none while creating, when there is no row). Reads.
 */
export function hasRowDraftErrors<TData extends RowData>(
  table: DataTableInstance<TData>,
  row: DataTableRow<TData> | undefined
) {
  const { rowDraft } = dt(table)
  return getEditableColumns(table, row).some((column) => {
    const value =
      column.id in rowDraft ? rowDraft[column.id] : row?.getValue(column.id)
    return column.columnDef.meta?.validate?.(value) != null
  })
}

/** Whether the form can be saved now: every field is valid and no save is
 *  running (`isSaving`), which a second one would repeat. */
export function canSaveRowDraft<TData extends RowData>(
  table: DataTableInstance<TData>,
  row: DataTableRow<TData> | undefined
) {
  return !dt(table).isSaving && !hasRowDraftErrors(table, row)
}

/** Saves the row being edited through `onEditingRowSave`, or without a `row`
 *  the one being created through `onCreatingRowSave`, when it can be saved. */
export function saveRowDraft<TData extends RowData>(
  table: DataTableInstance<TData>,
  row: DataTableRow<TData> | undefined
) {
  if (!canSaveRowDraft(table, row)) return
  const { rowDraft, onEditingRowSave, onCreatingRowSave } = dt(table)
  const shared = { values: rowDraft, table, exit: getSessionExit(table) }
  if (row) onEditingRowSave?.({ row, ...shared })
  else onCreatingRowSave?.(shared)
}
