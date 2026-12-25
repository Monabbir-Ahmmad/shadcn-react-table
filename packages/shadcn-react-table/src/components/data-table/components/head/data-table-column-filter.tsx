"use client"
"use no memo"

import type { RowData } from "@tanstack/react-table"

import { DataTableFilterModeMenuContent } from "../menus/data-table-filter-mode-menu"
import { EDITING_STATE, ownLayoutPart } from "../region"
import {
  AutocompleteFilterField,
  CheckboxFilterField,
  DateFilterField,
  DateTimeFilterField,
  MultiSelectFilterField,
  NumberFilterField,
  RangeSliderFilterField,
  SelectFilterField,
  TextFilterField,
  type FilterFieldProps,
} from "./filter-variants"
import type { DataTableInstance, FilterVariant } from "../../core/types"
import type { DataTableHeader } from "../../core/table-types"

/** Variants without a text-like input keep the mode menu beside the field;
 *  the rest render it inside their input group. */
const MENU_BESIDE_VARIANTS = new Set<FilterVariant>([
  "select",
  "multi-select",
  "checkbox",
  "range-slider",
])

interface DataTableColumnFilterProps<TData extends RowData, TValue> {
  header: DataTableHeader<TData, TValue>
  table: DataTableInstance<TData>
}

/**
 * One filter-row field. Reads `column.meta.filterVariant` and renders the matching
 * control with its filter-mode menu (where the variant supports modes): inside
 * the input group for text-like variants, beside the field for the rest.
 * `meta.renderColumnFilter` is an escape hatch for fully custom UI. Returns an
 * empty placeholder for non-filterable columns so the grid stays aligned.
 */
export function DataTableColumnFilterContent<TData extends RowData, TValue>({
  header,
  table,
}: DataTableColumnFilterProps<TData, TValue>) {
  const { column } = header

  if (header.isPlaceholder || !column.getCanFilter()) {
    return <div className="h-8" />
  }

  const custom = column.columnDef.meta?.renderColumnFilter
  if (custom) {
    return <>{custom({ column, table })}</>
  }

  const variant = column.columnDef.meta?.filterVariant ?? "text"

  return (
    <div className="flex items-center gap-0.5">
      {MENU_BESIDE_VARIANTS.has(variant) && (
        <DataTableFilterModeMenuContent column={column} table={table} />
      )}
      <div className="min-w-0 flex-1">
        <FilterField column={column} table={table} />
      </div>
    </div>
  )
}

/** A column's filter field for your own layout. It follows the table state by
 *  itself, as the header does (see `ownLayoutPart`). */
export const DataTableColumnFilter = ownLayoutPart(
  DataTableColumnFilterContent,
  EDITING_STATE
)

function FilterField<TData extends RowData, TValue>({
  column,
  table,
}: FilterFieldProps<TData, TValue>) {
  const variant = column.columnDef.meta?.filterVariant ?? "text"
  switch (variant) {
    case "select":
      return <SelectFilterField column={column} table={table} />
    case "multi-select":
      return <MultiSelectFilterField column={column} table={table} />
    case "checkbox":
      return <CheckboxFilterField column={column} table={table} />
    case "range":
      return <NumberFilterField column={column} table={table} />
    case "range-slider":
      return <RangeSliderFilterField column={column} table={table} />
    // Both go by the mode: `betweenDates`, the default of a date range, shows
    // the range picker.
    case "date":
    case "date-range":
      return <DateFilterField column={column} table={table} />
    case "datetime":
    case "datetime-range":
      return (
        <DateTimeFilterField column={column} table={table} kind="datetime" />
      )
    case "time":
    case "time-range":
      return <DateTimeFilterField column={column} table={table} kind="time" />
    case "autocomplete":
      return <AutocompleteFilterField column={column} table={table} />
    default:
      return <TextFilterField column={column} table={table} />
  }
}
