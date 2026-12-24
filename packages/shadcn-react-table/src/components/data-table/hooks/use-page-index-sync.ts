"use client"

import * as React from "react"
import type { RowData } from "@tanstack/react-table"

import type { DataTableInstance } from "../core/types"
import { useTableStateListener } from "./use-table-state"

interface PageIndexSyncParams {
  enablePagination: boolean
  manualPagination?: boolean
  autoResetPageIndex?: boolean
  isLoading: boolean
  showSkeletons: boolean
}

/** What decides which rows are shown. */
const getFilters = <TData extends RowData>(table: DataTableInstance<TData>) => {
  const { columnFilters, globalFilter, advancedFilter, globalFilterMode } =
    table.getState()
  return [
    columnFilters,
    globalFilter,
    advancedFilter,
    // Without a search, its mode changes nothing.
    globalFilter ? globalFilterMode : undefined,
  ]
}

// Filter values are the consumer's own, and JSON throws on a bigint and drops
// what is in a `Set` or a `Map`.
const toPlainValue = (_key: string, value: unknown) =>
  typeof value === "bigint"
    ? { bigint: String(value) }
    : value instanceof Set || value instanceof Map
      ? [...value]
      : value

/** Whether two sets of filters hold the same values. By content: an owner of
 *  the state may pass new, equal objects on every render. */
const isSameFilters = (a: unknown[], b: unknown[]) =>
  a.every((slice, index) => Object.is(slice, b[index])) ||
  JSON.stringify(a, toPlainValue) === JSON.stringify(b, toPlainValue)

/**
 * Keeps `pageIndex` on a page that fits the rows. Skipped under manual
 * pagination (the server owns the page).
 *
 * - Goes back to the first page when the filters change (column filters,
 *   global search, its mode or the advanced filter; MRT behaviour), replacing TanStack's
 *   render-phase auto-reset (which warns in React 19 dev). Left to TanStack
 *   when the consumer sets `autoResetPageIndex`.
 * - Otherwise moves to the last page when the current one no longer exists
 *   (data refetched, rows deleted), so the user is never left on an empty
 *   page. Not while loading: an empty `data` during a refetch must not drop
 *   the user to the first page.
 *
 * Both live in one hook because a controlled page only moves when its owner
 * renders again. Until then the table still reports the old page, and a move
 * to the last page would override the reset the owner was just asked for.
 */
export function usePageIndexSync<TData extends RowData>(
  table: DataTableInstance<TData>,
  {
    enablePagination,
    manualPagination,
    autoResetPageIndex,
    isLoading,
    showSkeletons,
  }: PageIndexSyncParams
): void {
  const isActive = enablePagination && !manualPagination
  const prevFiltersRef = React.useRef<unknown[] | null>(null)
  // The page a reset was asked from, until the table has left it.
  const resetFromRef = React.useRef<number | null>(null)

  const clamp = () => {
    const { pageIndex, pageSize } = table.getState().pagination
    if (pageIndex !== resetFromRef.current) resetFromRef.current = null
    // On the first page there is nothing to do, so the row count (which
    // computes the filtered/sorted row models) is only read past page 0.
    if (!isActive || isLoading || showSkeletons || pageIndex === 0) return
    if (resetFromRef.current !== null) return
    const lastPage = Math.max(0, Math.ceil(table.getRowCount() / pageSize) - 1)
    if (pageIndex > lastPage) table.setPageIndex(lastPage)
  }

  // State changes may not re-render the component holding the table, so they
  // are followed through the store.
  useTableStateListener(table, () => {
    const filters = getFilters(table)
    const prevFilters = prevFiltersRef.current
    prevFiltersRef.current = filters
    const { pageIndex } = table.getState().pagination
    if (
      isActive &&
      autoResetPageIndex == null &&
      pageIndex !== 0 &&
      prevFilters !== null &&
      !isSameFilters(prevFilters, filters)
    ) {
      resetFromRef.current = pageIndex
      table.setPageIndex(0)
      return
    }
    clamp()
  })
  // The starting filters, so the first change is compared against them.
  React.useEffect(() => {
    prevFiltersRef.current ??= getFilters(table)
  }, [table])
  // New data arrives with a render of the component holding the table.
  React.useEffect(clamp)
}
