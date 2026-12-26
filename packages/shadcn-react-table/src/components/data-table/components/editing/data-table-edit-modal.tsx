"use client"
"use no memo"

import type { RowData } from "@tanstack/react-table"
import * as React from "react"

import { Button } from "@workspace/ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"
import { Label } from "@workspace/ui/components/label"

import type { DataTableInstance } from "../../core/types"
import { useTableState } from "../../hooks/use-table-state"
import { getColumnLabel } from "../../helpers/column-label"
import {
  getOpenChangeKey,
  isComposingKey,
  type OpenChangeDetails,
} from "../../helpers/key-press"
import { ReturnFocus } from "../return-focus"
import { DataTableEditField } from "./data-table-edit-field"
import { dt } from "../../core/internal"
import { getSlotProps, mergeProps } from "../../helpers/slot-props"
import { getEditSelectOptions } from "../../helpers/edit-select-options"
import {
  getEditableColumns,
  getSaveButtonProps,
  hasRowDraftErrors,
  saveRowDraft,
} from "./row-draft"

/**
 * Edit/create dialog for `editDisplayMode: "modal"` (and the create form in any
 * mode). Renders an editor per editable column bound to the shared row draft;
 * Save commits via `onEditingRowSave` / `onCreatingRowSave`.
 */
export function DataTableEditModal<TData extends RowData>({
  table,
}: {
  table: DataTableInstance<TData>
}) {
  const {
    localization,
    editDisplayMode,
    createDisplayMode,
    editingRowId,
    isCreating,
    rowDraft,
    setRowDraftValue,
    cancelEdit,
    cancelEditing,
    renderEditRowDialogContent,
    renderCreateRowDialogContent,
    getCanEditRow,
  } = dt(table)
  // The table around this dialog does not re-render for the edit draft.
  useTableState(table, (state) => [
    state.rowDraft,
    state.editingRowId,
    state.isCreating,
  ])
  // Ties each field to its label.
  const idBase = React.useId()

  // `table.getRow` throws when the id is gone (row deleted / refetched while
  // the dialog is open); look it up without throwing and bail out below.
  const editingRow =
    editingRowId != null
      ? table.getCoreRowModel().rowsById[editingRowId]
      : undefined
  const editingRowMissing = editingRowId != null && editingRow == null
  React.useEffect(() => {
    if (editingRowMissing) cancelEdit()
  }, [editingRowMissing, cancelEdit])

  const open =
    (isCreating && createDisplayMode === "modal") ||
    (editDisplayMode === "modal" &&
      editingRow != null &&
      getCanEditRow(editingRow))
  if (!open) return null

  const editableColumns = getEditableColumns(table, editingRow)
  const hasErrors = hasRowDraftErrors(table, editingRow)
  const savedRow = isCreating ? undefined : editingRow
  const submit = () => saveRowDraft(table, savedRow)

  const internalEditComponents = editableColumns.map((column) => {
    const meta = column.columnDef.meta
    const value =
      column.id in rowDraft
        ? rowDraft[column.id]
        : editingRow?.getValue(column.id)
    return (
      <div key={column.id} className="flex flex-col gap-1.5">
        <Label htmlFor={`${idBase}-${column.id}`}>
          {getColumnLabel(column)}
        </Label>
        <DataTableEditField
          id={`${idBase}-${column.id}`}
          value={value}
          variant={meta?.editVariant}
          options={getEditSelectOptions(column, table, editingRow)}
          error={meta?.validate?.(value)}
          ariaLabel={getColumnLabel(column)}
          onChange={(next) => setRowDraftValue(column.id, next)}
          // Enter saves the dialog (Escape is the dialog's own).
          onSubmit={submit}
          fieldProps={getSlotProps(
            table,
            "editField",
            { column, row: editingRow ?? undefined },
            meta?.slotProps?.editField
          )}
        />
      </div>
    )
  })

  const contentProps = {
    table,
    internalEditComponents,
    save: submit,
    cancel: cancelEditing,
    hasErrors,
  }
  const custom = isCreating
    ? renderCreateRowDialogContent?.(contentProps)
    : editingRow &&
      renderEditRowDialogContent?.({
        ...contentProps,
        row: editingRow,
      })

  // Changed from what the row holds (blank and missing count as the same).
  const isDirty = editableColumns.some((column) => {
    if (!(column.id in rowDraft)) return false
    const original = editingRow?.getValue(column.id)
    return !Object.is(rowDraft[column.id] ?? "", original ?? "")
  })

  const onOpenChange = (next: boolean, details?: OpenChangeDetails) => {
    if (next) return
    // Base UI's form of `onInteractOutside` below.
    const isOutside =
      details?.reason === "outside-press" || details?.reason === "focus-out"
    if (isOutside && isDirty) return
    // The Escape that drops an input method's composition is not for the
    // dialog.
    const key = getOpenChangeKey(details)
    if (key && isComposingKey(key)) return
    cancelEditing()
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <ReturnFocus />
      <DialogContent
        {...mergeProps(
          {
            className: "sm:max-w-lg",
            // A stray click outside does not throw changes away; Cancel and
            // Escape still do. This is Radix's prop.
            onInteractOutside: (event: Event) => {
              if (isDirty) event.preventDefault()
            },
          } as React.ComponentProps<typeof DialogContent>,
          getSlotProps(table, "editDialog", {
            row: editingRow ?? undefined,
            isCreating,
          })
        )}
      >
        {custom ?? (
          <>
            <DialogHeader>
              <DialogTitle>
                {isCreating ? localization.createNewRow : localization.editRow}
              </DialogTitle>
            </DialogHeader>
            <div className="flex flex-col gap-3 py-2">
              {internalEditComponents}
            </div>
            <DialogFooter>
              <Button variant="outline" size="sm" onClick={cancelEditing}>
                {localization.cancel}
              </Button>
              <Button size="sm" {...getSaveButtonProps(table, savedRow)}>
                {localization.save}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
