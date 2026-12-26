"use client"

import {
  setStateSlice,
  type RowData,
  type Updater,
} from "@tanstack/react-table"

import type { EditingCell } from "../core/types"
import type { DataTableRow } from "../core/table-types"
import {
  getUiState,
  type DataTableUiState,
  type DataTableUiStateKey,
} from "../core/ui-state"

export interface EditingActions<TData extends RowData> {
  setEditingCell: (updater: Updater<EditingCell | null>) => void
  setRowDraftValue: (columnId: string, value: unknown) => void
  beginRowEdit: (row: DataTableRow<TData>) => void
  beginCreate: () => void
  cancelEdit: () => void
}

/** The table, as far as the editing transitions need it. */
interface StateTable {
  options: object
  store: { state: object }
}

function setSlice<K extends DataTableUiStateKey>(
  table: StateTable,
  key: K,
  updater: Updater<DataTableUiState[K]>
) {
  setStateSlice(table as never, key as never, updater as never)
}

// Which opening of the row form (editing or creating) a table is in, by its
// store. A new object each time the form opens or closes, so two openings for
// the same row, or two new rows, can be told apart.
const sessions = new WeakMap<object, object>()

const startNewSession = (table: StateTable) => sessions.set(table.store, {})

/**
 * The `exit()` for a save of the row form that is open now. A save can finish
 * long after the user cancelled it and opened another form, so it closes only
 * the form it was made for, and does nothing once that one is gone.
 */
export function getSessionExit(table: StateTable): () => void {
  const session = sessions.get(table.store)
  const { editingRowId, isCreating } = getUiState(table)
  return () => {
    const current = getUiState(table)
    if (
      sessions.get(table.store) !== session ||
      // The owner of a controlled `state` can open a form without the table's
      // actions.
      current.editingRowId !== editingRowId ||
      current.isCreating !== isCreating
    ) {
      return
    }
    startNewSession(table)
    // `editingCell` stays: opening the form cleared it, so a cell being edited
    // now was opened later.
    setSlice(table, "editingRowId", null)
    setSlice(table, "isCreating", false)
    setSlice(table, "rowDraft", {})
  }
}

/**
 * Inline editing / create-form transitions. The state they move between
 * (`editingCell`, `editingRowId`, `isCreating`, `rowDraft`) is table state, so
 * each step goes through the slice's change handler like any TanStack setter.
 * The draft is seeded from the row's accessor cells on edit, or from
 * `createRowDefaults` on create. Created once per table: everything is read
 * through the getters when an action runs.
 */
export function createEditingActions<TData extends RowData>(
  getTable: () => StateTable | null,
  getCreateRowDefaults: () => Record<string, unknown> | undefined
): EditingActions<TData> {
  const set = <K extends DataTableUiStateKey>(
    key: K,
    updater: Updater<DataTableUiState[K]>
  ) => {
    const table = getTable()
    if (table) setSlice(table, key, updater)
  }
  const newSession = () => {
    const table = getTable()
    if (table) startNewSession(table)
  }

  return {
    setEditingCell: (updater) => set("editingCell", updater),
    setRowDraftValue: (columnId, value) =>
      set("rowDraft", (prev) => ({ ...prev, [columnId]: value })),
    beginRowEdit: (row) => {
      const draft: Record<string, unknown> = {}
      for (const cell of row.getAllCells()) {
        if (cell.column.accessorFn != null) {
          draft[cell.column.id] = cell.getValue()
        }
      }
      newSession()
      set("rowDraft", draft)
      set("editingRowId", row.id)
      set("isCreating", false)
      set("editingCell", null)
    },
    beginCreate: () => {
      const defaults = getCreateRowDefaults()
      newSession()
      set("rowDraft", defaults ? { ...defaults } : {})
      set("isCreating", true)
      set("editingRowId", null)
      set("editingCell", null)
    },
    cancelEdit: () => {
      newSession()
      set("editingCell", null)
      set("editingRowId", null)
      set("isCreating", false)
      set("rowDraft", {})
    },
  }
}
