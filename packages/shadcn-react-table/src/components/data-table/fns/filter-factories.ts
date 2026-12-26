import type { RowData } from "@tanstack/react-table"
import { rankItem } from "@tanstack/match-sorter-utils"

import {
  MODE_FNS,
  getModeFn,
  isInactive,
  type FilterMode,
  type GlobalFilterMode,
} from "./filter-modes"
import type { DataTableFilterFn, DataTableRow } from "../core/table-types"

/** The consumer's `filterFns`, by name. */
export type CustomFilterFns<TData extends RowData> = Record<
  string,
  DataTableFilterFn<TData>
>

/**
 * Single dynamic filter function assigned to every column via `defaultColumn`.
 * It reads the column's current mode from the provided lookup and dispatches.
 * Mode state lives in the hook; this closure reads it through `getMode` (a ref
 * getter) so the function identity stays stable across renders.
 */
export function createDynamicFilterFn<TData extends RowData>(
  getMode: (columnId: string, filterValue: unknown) => FilterMode,
  getCustomFns: () => CustomFilterFns<TData> = () => ({}),
  getVariant: (columnId: string) => string | undefined = () => undefined
): DataTableFilterFn<TData> {
  const fn: DataTableFilterFn<TData> = (
    row,
    columnId,
    filterValue,
    addMeta
  ) => {
    const mode = getMode(columnId, filterValue)
    const custom = getCustomFns()[mode]
    if (custom) return custom(row, columnId, filterValue, addMeta)
    const modeFn = getModeFn(mode, getVariant(columnId)) ?? MODE_FNS.contains
    return modeFn(row.getValue(columnId), filterValue)
  }
  // Keep valueless modes active even with a blank value; otherwise drop blanks.
  fn.autoRemove = (value) => isInactive(value)
  return fn
}

/** A cell's text for the fuzzy search. A blank cell is "": match-sorter would
 *  read it as the word "null" or "undefined", which a search can match. */
export const searchText = <TData extends RowData>(
  row: DataTableRow<TData>,
  columnId: string
): string => String(row.getValue(columnId) ?? "")

/**
 * Mode-aware global search. `fuzzy` uses match-sorter's `rankItem` (MRT's own
 * choice); other modes reuse the column mode functions. Matches across every
 * searchable column (TanStack runs this per column and ORs the results).
 */
export function createGlobalFilterFn<TData extends RowData>(
  getMode: () => GlobalFilterMode,
  getCustomFns: () => CustomFilterFns<TData> = () => ({})
): DataTableFilterFn<TData> {
  const fn: DataTableFilterFn<TData> = (
    row,
    columnId,
    filterValue,
    addMeta
  ) => {
    const value = String(filterValue ?? "")
    if (value === "") return true
    const mode = getMode()
    const custom = getCustomFns()[mode]
    if (custom) return custom(row, columnId, value, addMeta)
    if (mode === "fuzzy") {
      // Stash the rank so `enableGlobalFilterRankedResults` can order rows by
      // match quality; the ranked row model reads it back off
      // columnFiltersMeta.
      const itemRank = rankItem(searchText(row, columnId), value)
      addMeta?.(itemRank)
      return itemRank.passed
    }
    const modeFn = getModeFn(mode) ?? MODE_FNS.contains
    return modeFn(row.getValue(columnId), value)
  }
  fn.autoRemove = (value) => value == null || value === ""
  return fn
}
