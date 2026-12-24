"use client"

import * as React from "react"
import type { RowData } from "@tanstack/react-table"

import {
  createDynamicFilterFn,
  defaultModeForVariant,
  type CustomFilterFns,
  type FilterMode,
} from "../fns/filter-fns"
import { getColumnDefId } from "../helpers/first-data-column"
import { flattenLeafColumns } from "../helpers/flatten-leaf-columns"
import type { DataTableColumnDef, DataTableFilterFn } from "../core/table-types"

export interface ColumnFilterModes<TData extends RowData> {
  /** Resolve the active mode for a column (active → default → "contains"). */
  getColumnMode: (columnId: string) => FilterMode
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
  // Per-column default mode derived from `meta.filterMode` / `meta.filterVariant`.
  const { defaultModes, variants } = React.useMemo(() => {
    const defaultModes: Record<string, FilterMode> = {}
    const variants: Record<string, string> = {}
    for (const def of flattenLeafColumns(columns)) {
      const key = getColumnDefId(def)
      if (!key) continue
      // Merged as TanStack builds the column, whose meta the filter UI reads.
      const { meta } = { meta: defaultMeta, ...def }
      const variant = meta?.filterVariant ?? "text"
      defaultModes[key] = meta?.filterMode ?? defaultModeForVariant(variant)
      variants[key] = variant
    }
    return { defaultModes, variants }
  }, [columns, defaultMeta])

  // Refs let the dynamic filterFn read current modes without re-creating its
  // identity (which would thrash the filtered row model on every render).
  // The render-phase writes are load-bearing: TanStack filters during render,
  // so the filterFn must see this render's modes (an effect write would
  // filter with stale modes for a full frame).
  const getModesRef = React.useRef(getModes)
  // eslint-disable-next-line react-hooks/refs
  getModesRef.current = getModes
  const defaultModesRef = React.useRef(defaultModes)
  // eslint-disable-next-line react-hooks/refs
  defaultModesRef.current = defaultModes
  const variantsRef = React.useRef(variants)
  // eslint-disable-next-line react-hooks/refs
  variantsRef.current = variants
  const getCustomFnsRef = React.useRef(getCustomFns)
  // eslint-disable-next-line react-hooks/refs
  getCustomFnsRef.current = getCustomFns

  const getColumnMode = React.useCallback(
    (columnId: string): FilterMode =>
      getModesRef.current()[columnId] ??
      defaultModesRef.current[columnId] ??
      "contains",
    []
  )

  // The getters read refs inside TanStack's filtering pass, not during this
  // hook's render.
  /* eslint-disable react-hooks/refs */
  const dynamicFilterFn = React.useMemo(
    () =>
      createDynamicFilterFn<TData>(
        getColumnMode,
        () => getCustomFnsRef.current(),
        (columnId) => variantsRef.current[columnId]
      ),
    [getColumnMode]
  )
  /* eslint-enable react-hooks/refs */

  return {
    getColumnMode,
    dynamicFilterFn,
  }
}
