"use client"

import * as React from "react"
import type { ColumnFiltersState, RowData } from "@tanstack/react-table"

import {
  createDynamicFilterFn,
  type CustomFilterFns,
  type FilterMode,
} from "../fns/filter-fns"
import { resolveFilterMode } from "../helpers/effective-filter-mode"
import type { DataTableColumnDef, DataTableFilterFn } from "../core/table-types"

const modeFilterFns = new WeakSet<object>()

/** Whether a column's `filterFn` is the table's own, which goes by the filter
 *  modes, not one that the consumer set on the column or in `defaultColumn`. */
export const isModeFilterFn = (filterFn: unknown): boolean =>
  typeof filterFn === "function" && modeFilterFns.has(filterFn)

export interface ColumnFilterModes<TData extends RowData> {
  /** The mode and variant each of the filters is applied with, as a key: the
   *  rows are filtered again when it changes. Stable. */
  getColumnFilterKey: (filters: ColumnFiltersState) => string
  /** Single dynamic filter fn assigned to every column via `defaultColumn`. */
  dynamicFilterFn: DataTableFilterFn<TData>
}

interface UseColumnFilterModesParams<TData extends RowData> {
  /** The chosen modes (table state), read when filtering. */
  getModes: () => Record<string, FilterMode>
  /** The consumer's `filterFns`, read when filtering. */
  getCustomFns: () => CustomFilterFns<TData>
  /** The `meta` of a built column, read when filtering. */
  getMeta: (
    columnId: string
  ) => DataTableColumnDef<TData, unknown>["meta"] | undefined
}

/**
 * The dynamic filter function behind per-column filter modes. The chosen modes
 * are table state (`columnFilterModes`); defaults come from each column's
 * `meta.filterMode` / `meta.filterVariant`.
 * The filter fn keeps a stable identity (changing it would thrash the filtered
 * row model every render).
 *
 * The value-resetting `setColumnFilterMode` action lives in `useDataTable`
 * because it needs the table instance, which can't exist before this hook
 * supplies `dynamicFilterFn`.
 */
export function useColumnFilterModes<TData extends RowData>(
  params: UseColumnFilterModesParams<TData>
): ColumnFilterModes<TData> {
  // The render-phase write is load-bearing: TanStack filters during render, so
  // the stable filterFn must see this render's getters (an effect write would
  // filter with stale ones for a full frame).
  const paramsRef = React.useRef(params)
  // eslint-disable-next-line react-hooks/refs
  paramsRef.current = params

  const getColumnMode = React.useCallback(
    (columnId: string, filterValue: unknown): FilterMode =>
      resolveFilterMode(
        paramsRef.current.getModes()[columnId],
        paramsRef.current.getMeta(columnId),
        filterValue
      ),
    []
  )

  // The getters read refs inside TanStack's filtering pass, not during this
  // hook's render.
  /* eslint-disable react-hooks/refs */
  const dynamicFilterFn = React.useMemo(() => {
    const filterFn = createDynamicFilterFn<TData>(
      getColumnMode,
      () => paramsRef.current.getCustomFns(),
      (columnId) => paramsRef.current.getMeta(columnId)?.filterVariant
    )
    modeFilterFns.add(filterFn)
    return filterFn
  }, [getColumnMode])
  /* eslint-enable react-hooks/refs */

  const getColumnFilterKey = React.useCallback(
    (filters: ColumnFiltersState) =>
      JSON.stringify(
        filters.map(({ id, value }) => [
          id,
          getColumnMode(id, value),
          paramsRef.current.getMeta(id)?.filterVariant,
        ])
      ),
    [getColumnMode]
  )

  return {
    getColumnFilterKey,
    dynamicFilterFn,
  }
}
