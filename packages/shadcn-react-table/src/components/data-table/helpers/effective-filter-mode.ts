import { setStateSlice, type RowData } from "@tanstack/react-table"

import type { DataTableInstance, FilterVariant } from "../core/types"
import {
  defaultModeForVariant,
  VALUELESS_MODES,
  type FilterMode,
} from "../fns/filter-fns"
import type { DataTableColumn } from "../core/table-types"
import { dt } from "../core/internal"

/** Whether a filter value only keeps an Empty / Not empty filter on: the mode's
 *  name, which the mode menu sets, or a `true` or blank text (what Material
 *  React Table sets) from the consumer's own state. */
const isValuelessValue = (value: unknown): boolean =>
  value === true ||
  (typeof value === "string" &&
    (VALUELESS_MODES.has(value) || (value !== "" && value.trim() === "")))

/**
 * The mode a column's filter value is applied with, for the filtering and for
 * the filter field alike: the chosen mode → `meta.filterMode` → the variant's
 * default. Empty and Not empty are passed over unless the value is theirs: the
 * chosen mode outlives its filter, which anything can clear or replace (the
 * column menu, `setColumnFilters`, a toolbar filter, stored state).
 */
export function resolveFilterMode(
  chosen: FilterMode | undefined,
  meta: { filterVariant?: FilterVariant; filterMode?: FilterMode } | undefined,
  filterValue: unknown
): FilterMode {
  const applies = (mode: FilterMode | undefined): mode is FilterMode =>
    mode !== undefined &&
    (!VALUELESS_MODES.has(mode) || isValuelessValue(filterValue))
  if (applies(chosen)) return chosen
  if (applies(meta?.filterMode)) return meta.filterMode
  return defaultModeForVariant(meta?.filterVariant ?? "text")
}

/** The mode a column's current filter is applied with. */
export function getEffectiveMode<TData extends RowData, TValue>(
  column: DataTableColumn<TData, TValue>,
  table: DataTableInstance<TData>
): FilterMode {
  return resolveFilterMode(
    dt(table).columnFilterModes[column.id],
    column.columnDef.meta,
    column.getFilterValue()
  )
}

/**
 * Sets a column's filter from its own field. An Empty mode whose filter is gone
 * is still in the table state, where text such as "empty" would bring it back
 * and a server would read it, so the mode the field shows replaces it.
 */
export function setFieldFilterValue<TData extends RowData, TValue>(
  column: DataTableColumn<TData, TValue>,
  table: DataTableInstance<TData>,
  value: unknown
): void {
  const mode = getEffectiveMode(column, table)
  const stored =
    dt(table).columnFilterModes[column.id] ?? column.columnDef.meta?.filterMode
  if (value !== undefined && stored !== undefined && stored !== mode) {
    // Not `setColumnFilterMode`, which would clear the value first.
    setStateSlice(
      table as never,
      "columnFilterModes" as never,
      ((prev: Record<string, FilterMode>) => ({
        ...prev,
        [column.id]: mode,
      })) as never
    )
  }
  column.setFilterValue(value)
}
