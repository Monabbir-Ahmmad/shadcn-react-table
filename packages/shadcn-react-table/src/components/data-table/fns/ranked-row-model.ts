import { createSortedRowModel, type RowData } from "@tanstack/react-table"
import { rankItem, type RankingInfo } from "@tanstack/match-sorter-utils"

import { searchText } from "./filter-factories"
import type {
  DataTableCoreTable,
  DataTableFeatures,
  DataTableRow,
  DataTableRowModel,
  DataTableRowModelFactory,
} from "../core/table-types"

/**
 * How well a row matches the fuzzy global search: its best rank over the
 * searched columns. TanStack stops at the first column that matches, so
 * `row.columnFiltersMeta` (written by the fuzzy branch of
 * `createGlobalFilterFn`) lacks the columns after it; those are ranked here. A
 * row without any rank was not searched that way and gets 0.
 */
function bestRank<TData extends RowData>(
  row: DataTableRow<TData>,
  columnIds: string[],
  search: string
): number {
  const rankOf = (columnId: string) =>
    (row.columnFiltersMeta[columnId] as RankingInfo | undefined)?.rank
  if (!columnIds.some((columnId) => rankOf(columnId) !== undefined)) return 0
  return Math.max(
    ...columnIds.map(
      (columnId) =>
        rankOf(columnId) ?? rankItem(searchText(row, columnId), search).rank
    )
  )
}

/**
 * Wraps TanStack's sorted row model. When `isActive(table)` is true (the caller
 * decides: fuzzy global search on, no user sort, no grouping/expansion), the
 * top-level rows are re-ordered by best fuzzy rank; otherwise the normal sorted
 * model passes through untouched. Re-ordering at the sorted-model layer means
 * pagination, pinning, and the body all observe the ranked order with no extra
 * wiring. The result is cached per underlying model object, so the sort only
 * re-runs when filtering/sorting/data actually change.
 */
export function createRankedSortedRowModel<TData extends RowData>(
  isActive: (table: DataTableCoreTable<TData>) => boolean
): DataTableRowModelFactory<TData> {
  const base = createSortedRowModel<DataTableFeatures, TData>()
  return (table) => {
    const delegate = base(table)
    let cachedFor: DataTableRowModel<TData> | null = null
    let cached: DataTableRowModel<TData> | null = null
    return () => {
      const model = delegate()
      if (!isActive(table)) return model
      if (cached && cachedFor === model) return cached
      const columnIds = table
        .getAllLeafColumns()
        .filter((column) => column.getCanGlobalFilter())
        .map((column) => column.id)
      const search = String(table.store.state.globalFilter ?? "")
      const ranks = new Map(
        model.rows.map((row) => [row, bestRank(row, columnIds, search)])
      )
      cached = {
        ...model,
        rows: [...model.rows].sort((a, b) => ranks.get(b)! - ranks.get(a)!),
      }
      cachedFor = model
      return cached
    }
  }
}
