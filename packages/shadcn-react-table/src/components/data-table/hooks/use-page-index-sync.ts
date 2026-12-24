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

const filtersKey = <TData extends RowData>(table: DataTableInstance<TData>) => {
  const { columnFilters, globalFilter, advancedFilter } = table.getState()
  return JSON.stringify([columnFilters, globalFilter, advancedFilter])
}

/**
 * Keeps `pageIndex` on a page that fits the rows. Skipped under manual
 * pagination (the server owns the page).
 *
 * - Goes back to the first page when the filters change (column filters,
 *   global search or the advanced filter; MRT behaviour), replacing TanStack's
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
  const prevKeyRef = React.useRef<string | null>(null)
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
    const key = filtersKey(table)
    const prevKey = prevKeyRef.current
    prevKeyRef.current = key
    const { pageIndex } = table.getState().pagination
    if (
      isActive &&
      autoResetPageIndex == null &&
      prevKey !== null &&
      prevKey !== key &&
      pageIndex !== 0
    ) {
      resetFromRef.current = pageIndex
      table.setPageIndex(0)
      return
    }
    clamp()
  })
  // The starting filters, so the first change is compared against them.
  React.useEffect(() => {
    if (prevKeyRef.current === null) prevKeyRef.current = filtersKey(table)
  }, [table])
  // New data arrives with a render of the component holding the table.
  React.useEffect(clamp)
}
