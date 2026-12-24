"use client"
"use no memo"

import type { RowData } from "@tanstack/react-table"

import { SelectionCheckbox } from "../components/body/selection-checkbox"
import type { DataTableLocalization } from "../core/localization"
import type { DataTableColumnDef } from "../core/table-types"
import { getSlotProps } from "../helpers/slot-props"
import type { DataTableCoreTable, DataTableRow } from "../core/table-types"
import { dt } from "../core/internal"

export const SELECTION_COLUMN_ID = "cn-select"

/** The row last clicked in each table: the anchor of a shift-click range. */
const rangeAnchors = new WeakMap<object, string>()

/**
 * Sets `row` in `selection` with its sub-rows, as `row.toggleSelected` does: a
 * collapsed parent or a group row stands for the rows under it.
 */
function setRowSelected<TData extends RowData>(
  selection: Record<string, boolean>,
  row: DataTableRow<TData>,
  value: boolean
) {
  if (!value) delete selection[row.id]
  else if (row.getCanSelect() && row.getCanMultiSelect()) {
    selection[row.id] = true
  }
  if (!row.getCanSelectSubRows()) return
  for (const subRow of row.subRows) setRowSelected(selection, subRow, value)
}

/**
 * Toggles `row`; with shift held (and batch selection on) sets every row from
 * the last-clicked one to `row`, in display order, to the same value.
 */
function toggleRow<TData extends RowData>(
  table: DataTableCoreTable<TData>,
  row: DataTableRow<TData>,
  value: boolean,
  shiftKey: boolean
) {
  const anchorId = rangeAnchors.get(table)
  rangeAnchors.set(table, row.id)
  const batch =
    shiftKey &&
    anchorId != null &&
    anchorId !== row.id &&
    row.getCanMultiSelect() &&
    dt(table as never).enableBatchRowSelection
  if (!batch) {
    row.toggleSelected(value)
    return
  }
  // Display order: top-pinned, then the rest, then bottom-pinned.
  const rows = [
    ...table.getTopRows(),
    ...table.getCenterRows(),
    ...table.getBottomRows(),
  ]
  const from = rows.findIndex((r) => r.id === anchorId)
  const to = rows.findIndex((r) => r.id === row.id)
  if (from === -1 || to === -1 || !rows[from]!.getCanMultiSelect()) {
    row.toggleSelected(value)
    return
  }
  const range = rows.slice(Math.min(from, to), Math.max(from, to) + 1)
  table.setRowSelection((prev) => {
    const next = { ...prev }
    for (const r of range) {
      if (!r.getCanSelect() || !r.getCanMultiSelect()) continue
      setRowSelected(next, r, value)
    }
    return next
  })
}

/**
 * The select-all checkbox (indeterminate while some rows are selected) of the
 * selection column's header; the selection banner over the header row
 * (`positionToolbarAlertBanner: "head-overlay"`) shows the same one.
 * `selectAllMode` toggles the current page ("page") or every row ("all").
 */
export function SelectAllCheckbox<TData extends RowData>({
  table,
  label,
  selectAllMode,
}: {
  table: DataTableCoreTable<TData>
  label: string
  selectAllMode: "page" | "all"
}) {
  const allMode = selectAllMode === "all"
  const allSelected = allMode
    ? table.getIsAllRowsSelected()
    : table.getIsAllPageRowsSelected()
  const someSelected = allMode
    ? table.getIsSomeRowsSelected()
    : table.getIsSomePageRowsSelected()
  return (
    <SelectionCheckbox
      {...getSlotProps(table as never, "selectCheckbox", {})}
      aria-label={label}
      checked={allSelected}
      indeterminate={someSelected && !allSelected}
      onCheckedChange={(value) =>
        allMode
          ? table.toggleAllRowsSelected(!!value)
          : table.toggleAllPageRowsSelected(!!value)
      }
    />
  )
}

/**
 * Builds the auto-injected selection column. The header carries the
 * select-all checkbox (with indeterminate state) for multi-select tables; for
 * single-select tables the header is empty. `selectAllMode` selects the current
 * page ("page", default) or every row ("all"); `enableSelectAll: false` hides
 * the header checkbox. Clicks are isolated from row click handlers via
 * `stopPropagation`.
 */
export function createSelectionColumn<TData extends RowData>(
  localization: DataTableLocalization,
  selectAllMode: "page" | "all" = "page",
  enableSelectAll = true
): DataTableColumnDef<TData> {
  return {
    id: SELECTION_COLUMN_ID,
    enableSorting: false,
    enableHiding: false,
    enableColumnFilter: false,
    enableResizing: false,
    size: 44,
    minSize: 44,
    meta: { enableColumnActions: false, align: "center" },
    header: ({ table }) => {
      // No select-all affordance for single-select tables or when disabled;
      // the header still names the column for screen readers.
      if (!enableSelectAll || table.options.enableMultiRowSelection === false)
        return <span className="sr-only">{localization.selectRow}</span>
      return (
        <div
          className="flex items-center justify-center"
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
        >
          <SelectAllCheckbox
            table={table as unknown as DataTableCoreTable<TData>}
            label={localization.selectAll}
            selectAllMode={selectAllMode}
          />
        </div>
      )
    },
    cell: ({ row, table }) => {
      const single = table.options.enableMultiRowSelection === false
      return (
        <div
          className="flex items-center justify-center"
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
        >
          <SelectionCheckbox
            {...getSlotProps(table as never, "selectCheckbox", {
              row: row as never,
            })}
            aria-label={localization.selectRow}
            variant={single ? "radio" : "checkbox"}
            // A group row stands for its rows: checked when all of them
            // are, partly checked when some are.
            checked={row.getIsSelected() || row.getIsAllSubRowsSelected()}
            indeterminate={
              !row.getIsSelected() &&
              !row.getIsAllSubRowsSelected() &&
              row.getIsSomeSelected()
            }
            disabled={!row.getCanSelect()}
            onCheckedChange={(value, event) =>
              toggleRow(
                table as unknown as DataTableCoreTable<TData>,
                row as unknown as DataTableRow<TData>,
                value,
                event.shiftKey
              )
            }
          />
        </div>
      )
    },
  }
}
