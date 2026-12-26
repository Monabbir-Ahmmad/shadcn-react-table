"use client"
"use no memo"

import type { RowData } from "@tanstack/react-table"

import { Button } from "@workspace/ui/components/button"
import { TableCell, TableRow } from "@workspace/ui/components/table"
import { cn } from "@workspace/ui/lib/utils"

import type { DataTableInstance } from "../../core/types"
import { useTableState } from "../../hooks/use-table-state"
import { getColumnLabel } from "../../helpers/column-label"
import { DataTableEditField } from "./data-table-edit-field"
import type { DataTableColumn } from "../../core/table-types"
import { BODY_CELL_CLASS } from "../../core/constants"
import { dt } from "../../core/internal"
import { getSlotProps } from "../../helpers/slot-props"
import { getEditSelectOptions } from "../../helpers/edit-select-options"
import { getPinSide } from "../../helpers/column-pinning"
import {
  getColumnPinningClass,
  getColumnPinningStyle,
} from "../../utils/column-styles"
import {
  getEditableColumns,
  getSaveButtonProps,
  saveRowDraft,
} from "./row-draft"

/**
 * Inline create row for `createDisplayMode: "row"`. Renders an editor per
 * editable column bound to the shared `rowDraft`, with Save/Cancel in a
 * full-width action strip beneath it. Save commits via `onCreatingRowSave`.
 */
export function DataTableCreateRow<TData extends RowData>({
  table,
}: {
  table: DataTableInstance<TData>
}) {
  const { cancelEditing, localization } = dt(table)
  // The body does not re-render for the edit draft.
  useTableState(table, (state) => state.rowDraft)

  // In the order of the header and the rows: pinned columns at their edge.
  // `getVisibleLeafColumns` leaves them where they were before pinning.
  const columns = [
    ...table.getStartVisibleLeafColumns(),
    ...table.getCenterVisibleLeafColumns(),
    ...table.getEndVisibleLeafColumns(),
  ]
  const editableColumns = new Set(getEditableColumns(table, undefined))

  return (
    <>
      <TableRow data-slot="data-table-create-row" className="align-top">
        {columns.map((column) => (
          <TableCell
            key={column.id}
            data-pinned={getPinSide(column) || undefined}
            style={getColumnPinningStyle(column)}
            className={cn(
              "align-top",
              // Opaque, so the cells that scroll under it don't show through.
              getPinSide(column) && BODY_CELL_CLASS,
              getColumnPinningClass(column)
            )}
          >
            {editableColumns.has(column) && (
              <CreateField column={column} table={table} />
            )}
          </TableCell>
        ))}
      </TableRow>
      <TableRow>
        <TableCell colSpan={columns.length}>
          <div className="flex items-center justify-end gap-2">
            <Button variant="outline" size="sm" onClick={cancelEditing}>
              {localization.cancel}
            </Button>
            <Button size="sm" {...getSaveButtonProps(table, undefined)}>
              {localization.save}
            </Button>
          </div>
        </TableCell>
      </TableRow>
    </>
  )
}

/** One editor in the create row, bound to the shared row draft. */
function CreateField<TData extends RowData>({
  column,
  table,
}: {
  column: DataTableColumn<TData, unknown>
  table: DataTableInstance<TData>
}) {
  const { rowDraft, setRowDraftValue, cancelEditing } = dt(table)
  const meta = column.columnDef.meta
  const value = rowDraft[column.id]
  return (
    <DataTableEditField
      value={value}
      variant={meta?.editVariant}
      options={getEditSelectOptions(column, table)}
      error={meta?.validate?.(value)}
      ariaLabel={getColumnLabel(column)}
      onChange={(next) => setRowDraftValue(column.id, next)}
      // Enter saves the new row, Escape drops it.
      onSubmit={() => saveRowDraft(table, undefined)}
      onCancel={cancelEditing}
      fieldProps={getSlotProps(
        table,
        "editField",
        { column },
        meta?.slotProps?.editField
      )}
    />
  )
}
