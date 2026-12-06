"use client"

import type { RowData } from "@tanstack/react-table"
import * as React from "react"

import type { DataTableInstance } from "../core/types"
import { getFirstDataColumnId } from "../helpers/first-data-column"

/**
 * The id of the first visible data column of the table behind `tableRef`: it
 * changes with the column order, the visibility and the grouping, whenever
 * they change, also in an effect that ran before this hook subscribed. The
 * table is built from the column defs that use this id, so `firstRenderId`
 * stands in until the table exists.
 */
export function useTreeColumnId<TData extends RowData>(
  tableRef: React.RefObject<DataTableInstance<TData> | null>,
  firstRenderId: string | undefined
): string | undefined {
  const subscribe = React.useCallback(
    (onChange: () => void) => {
      const subscription = tableRef.current?.store.subscribe(onChange)
      return () => subscription?.unsubscribe()
    },
    [tableRef]
  )
  const getSnapshot = () =>
    tableRef.current ? getFirstDataColumnId(tableRef.current) : firstRenderId
  return React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}
