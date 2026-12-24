"use client"

import * as React from "react"
import type { ColumnFiltersState, RowData } from "@tanstack/react-table"

import {
  createDynamicFilterFn,
  type CustomFilterFns,
  type FilterMode,
} from "../fns/filter-fns"
import { resolveFilterMode } from "../helpers/effective-filter-mode"
import { getColumnDefId } from "../helpers/first-data-column"
import { flattenLeafColumns } from "../helpers/flatten-leaf-columns"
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

/**
 * The dynamic filter function behind per-column filter modes. The chosen modes
 * are table state (`columnFilterModes`, read through `getModes` at filter
 * time); defaults come from each column's `meta.filterMode` / `meta.filterVariant`,
 * with a column's own `meta` replacing the one of `defaultColumn`.
 * The filter fn keeps a stable identity (changing it would thrash the filtered
 * row model every render).
 *
 * The value-resetting `setColumnFilterMode` action lives in `useDataTable`
 * because it needs the table instance, which can't exist before this hook
 * supplies `dynamicFilterFn`.
 */
export function useColumnFilterModes<TData extends RowData>(
  columns: ReadonlyArray<DataTableColumnDef<TData, unknown>>,
  getModes: () => Record<string, FilterMode>,
  /** The consumer's `filterFns`, read when filtering. */
  getCustomFns: () => CustomFilterFns<TData>,
  /** `defaultColumn.meta`, for columns with no `meta` of their own. */
  defaultMeta?: DataTableColumnDef<TData, unknown>["meta"]
): ColumnFilterModes<TData> {
  // What each column's `meta` says about its filter.
  const metas = React.useMemo(() => {
    const metas: Record<string, DataTableColumnDef<TData, unknown>["meta"]> = {}
    for (const def of flattenLeafColumns(columns)) {
      const key = getColumnDefId(def)
      if (!key) continue
      // Merged as TanStack builds the column, whose meta the filter UI reads.
      metas[key] = { meta: defaultMeta, ...def }.meta
    }
    return metas
  }, [columns, defaultMeta])

  // Refs let the dynamic filterFn read current modes without re-creating its
  // identity (which would thrash the filtered row model on every render).
  // The render-phase writes are load-bearing: TanStack filters during render,
  // so the filterFn must see this render's modes (an effect write would
  // filter with stale modes for a full frame).
  const getModesRef = React.useRef(getModes)
  // eslint-disable-next-line react-hooks/refs
  getModesRef.current = getModes
  const metasRef = React.useRef(metas)
  // eslint-disable-next-line react-hooks/refs
  metasRef.current = metas
  const getCustomFnsRef = React.useRef(getCustomFns)
  // eslint-disable-next-line react-hooks/refs
  getCustomFnsRef.current = getCustomFns

  const getColumnMode = React.useCallback(
    (columnId: string, filterValue: unknown): FilterMode =>
      resolveFilterMode(
        getModesRef.current()[columnId],
        metasRef.current[columnId],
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
      () => getCustomFnsRef.current(),
      (columnId) => metasRef.current[columnId]?.filterVariant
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
          metasRef.current[id]?.filterVariant,
        ])
      ),
    [getColumnMode]
  )

  return {
    getColumnFilterKey,
    dynamicFilterFn,
  }
}
