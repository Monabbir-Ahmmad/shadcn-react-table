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
    // An empty message is no error: the field would show no reason for it.
    return Boolean(column.columnDef.meta?.validate?.(value))
  })
}

/**
 * Saves the row being edited through `onEditingRowSave`, or without a `row`
 * the one being created through `onCreatingRowSave`. Not while a field is
 * invalid, nor while a save is running (`isSaving`), which it would repeat.
 */
export function saveRowDraft<TData extends RowData>(
  table: DataTableInstance<TData>,
  row: DataTableRow<TData> | undefined
) {
  const { isSaving, rowDraft, onEditingRowSave, onCreatingRowSave } = dt(table)
  if (isSaving || hasRowDraftErrors(table, row)) return
  const shared = { values: rowDraft, table, exit: getSessionExit(table) }
  if (row) onEditingRowSave?.({ row, ...shared })
  else onCreatingRowSave?.(shared)
}

/**
 * The props that make a button the form's Save button. A disabled button drops
 * the focus to the page, and Save has it when it is what started the save, so
 * while a save is running it only looks disabled and does nothing.
 */
export function getSaveButtonProps<TData extends RowData>(
  table: DataTableInstance<TData>,
  row: DataTableRow<TData> | undefined
) {
  return {
    disabled: hasRowDraftErrors(table, row),
    "aria-disabled": dt(table).isSaving || undefined,
    className: "aria-disabled:cursor-default aria-disabled:opacity-50",
    onClick: () => saveRowDraft(table, row),
  }
}
