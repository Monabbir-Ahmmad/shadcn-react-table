"use client"
"use no memo"

import type { RowData } from "@tanstack/react-table"
import * as React from "react"

import type { DataTableInstance } from "../core/types"
import { getFirstDataColumnId } from "../helpers/first-data-column"

/**
 * The id of the first visible data column of the table behind `tableRef`: it
 * changes with the column order, the visibility and the grouping, whenever
 * they change, also in an effect that ran before this hook subscribed. The
 * table is built from the column defs that use this id, so `firstRenderId`
 * stands in until the table exists. Only a table with a tree in its first
 * column (`enabled`) has a use for the id: any other table is not rendered
 * again when its first column changes.
 */
export function useTreeColumnId<TData extends RowData>(
  tableRef: React.RefObject<DataTableInstance<TData> | null>,
  enabled: boolean,
  firstRenderId: string | undefined
): string | undefined {
  const subscribe = React.useCallback(
    (onChange: () => void) => {
      const subscription = enabled
        ? tableRef.current?.store.subscribe(onChange)
        : undefined
      return () => subscription?.unsubscribe()
    },
    [tableRef, enabled]
  )
  const getSnapshot = () => {
    if (!enabled) return undefined
    return tableRef.current
      ? getFirstDataColumnId(tableRef.current)
      : firstRenderId
  }
  return React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}
