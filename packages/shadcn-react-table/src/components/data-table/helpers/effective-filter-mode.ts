import type { RowData } from "@tanstack/react-table"

import type { DataTableInstance } from "../core/types"
import {
  defaultModeForVariant,
  VALUELESS_MODES,
  type FilterMode,
} from "../fns/filter-fns"
import type { DataTableColumn } from "../core/table-types"
import { dt } from "../core/internal"

/**
 * Effective filter mode for a column: explicit selection → meta → variant
 * default. Empty and Not empty filter through a value of their own, so one
 * whose filter was cleared (the column menu, `resetColumnFilters()`, …) filters
 * nothing and is passed over.
 */
export function getEffectiveMode<TData extends RowData, TValue>(
  column: DataTableColumn<TData, TValue>,
  table: DataTableInstance<TData>
): FilterMode {
  const { filterVariant = "text", filterMode } = column.columnDef.meta ?? {}
  const applies = (mode: FilterMode) =>
    !VALUELESS_MODES.has(mode) || column.getIsFiltered()
  const chosen = dt(table).columnFilterModes[column.id]
  if (chosen !== undefined && applies(chosen)) return chosen
  if (filterMode !== undefined && applies(filterMode)) return filterMode
  return defaultModeForVariant(filterVariant)
}

/**
 * Sets a column's filter from its own field. A cleared Empty mode is still in
 * the table state, where it would take over again with the new value (and a
 * server would read it), so the mode the field shows replaces it.
 */
export function setFieldFilterValue<TData extends RowData, TValue>(
  column: DataTableColumn<TData, TValue>,
  table: DataTableInstance<TData>,
  value: unknown
): void {
  const { columnFilterModes, setColumnFilterMode } = dt(table)
  const { filterMode } = column.columnDef.meta ?? {}
  const mode = getEffectiveMode(column, table)
  const stored = columnFilterModes[column.id] ?? filterMode ?? mode
  if (value !== undefined && stored !== mode) {
    setColumnFilterMode(column.id, mode)
  }
  column.setFilterValue(value)
}
