import type { OnChangeFn, RowData } from "@tanstack/react-table"

import type {
  DataTableColumn,
  DataTableCoreTable,
  DataTableHeader,
} from "../core/table-types"

// Column pinning speaks physical left/right in our API. TanStack v9 speaks
// logical start/end; this module is the only place that translates, so the
// rest of the table never sees TanStack's pinning vocabulary.

export type PinSide = "left" | "right"

/** Column pinning state as consumers pass it (`initialState`, `state`). */
export interface DataTableColumnPinningState {
  left?: string[]
  right?: string[]
}

/** TanStack v9's column pinning state shape. */
export interface CoreColumnPinningState {
  start: string[]
  end: string[]
}

export function getPinSide<TData extends RowData, TValue>(
  column: DataTableColumn<TData, TValue>
): PinSide | false {
  const pinned = column.getIsPinned()
  return pinned === "start" ? "left" : pinned === "end" ? "right" : false
}

export function pinColumn<TData extends RowData, TValue>(
  column: DataTableColumn<TData, TValue>,
  side: PinSide | false
): void {
  column.pin(side === "left" ? "start" : side === "right" ? "end" : false)
}

/** Sticky offset of a leaf column from the pinned edge, so stacked pinned
 *  columns line up. */
export function getPinOffset<TData extends RowData, TValue>(
  column: DataTableColumn<TData, TValue>,
  side: PinSide
): number {
  return side === "left" ? column.getStart("start") : column.getAfter("end")
}

/** Whether a leaf column is the boundary of the columns pinned to its side:
 *  the last on the left, the first on the right. */
export function isPinnedEdgeColumn<TData extends RowData, TValue>(
  column: DataTableColumn<TData, TValue>,
  side: PinSide
): boolean {
  return side === "left"
    ? column.getIsLastColumn("start")
    : column.getIsFirstColumn("end")
}

/** The leaf columns under a header or footer cell, in the order they are
 *  drawn. */
export function getHeaderLeafColumns<TData extends RowData, TValue>(
  header: DataTableHeader<TData, TValue>
): DataTableColumn<TData, unknown>[] {
  return header
    .getLeafHeaders()
    .filter((leaf) => leaf.subHeaders.length === 0)
    .map((leaf) => leaf.column as DataTableColumn<TData, unknown>)
}

/**
 * The header cells of each header row as they are drawn, the top row first
 * (the footer draws the same rows from the last one). They are the table's
 * own headers, but for one that would cross the edge of the pinned columns.
 * TanStack orders the columns left | unpinned | right and gives neighbours
 * with the same parent one header, so the header of a group whose pinned
 * column sits right next to an unpinned one covers both: it could only stick
 * over a column that scrolls, or scroll away from the pinned one. That header
 * is replaced by the ones TanStack builds for each side on its own, which end
 * at the pinned edge: one cell sticks with the pinned columns of the group,
 * the other scrolls with the rest.
 */
export function getHeaderRows<TData extends RowData>(
  table: DataTableCoreTable<TData>
): DataTableHeader<TData, unknown>[][] {
  // The header groups of each side, built only when a header needs them.
  let sides: ReturnType<typeof table.getHeaderGroups>[] | undefined
  return table.getHeaderGroups().map(({ headers }, depth) =>
    headers.flatMap((header) => {
      // Only a header over several columns can cross the edge. The columns of
      // a side are drawn together, so it does when its ends differ.
      if (header.colSpan < 2) return [header]
      const leaves = getHeaderLeafColumns(header)
      if (getPinSide(leaves[0]!) === getPinSide(leaves.at(-1)!)) return [header]
      sides ??= [
        table.getStartHeaderGroups(),
        table.getCenterHeaderGroups(),
        table.getEndHeaderGroups(),
      ]
      // A side's header of the same column that starts under this one.
      const ids = new Set(leaves.map((leaf) => leaf.id))
      return sides.flatMap((side) =>
        (side[depth]?.headers ?? []).filter(
          (part) =>
            part.column === header.column &&
            ids.has(part.getLeafHeaders()[0]!.column.id)
        )
      )
    })
  )
}

export function toCorePinning(
  state: DataTableColumnPinningState
): CoreColumnPinningState {
  return { start: state.left ?? [], end: state.right ?? [] }
}

export function fromCorePinning(
  state: Partial<CoreColumnPinningState>
): Required<DataTableColumnPinningState> {
  return { left: state.start ?? [], right: state.end ?? [] }
}

/** Adapts a consumer's left/right change handler to TanStack's start/end one.
 *  Always hands the consumer a functional updater (TanStack's convention). */
export function mapPinningUpdater(
  onChange: OnChangeFn<DataTableColumnPinningState>
): OnChangeFn<CoreColumnPinningState> {
  return (updater) =>
    onChange((prev) =>
      fromCorePinning(
        typeof updater === "function" ? updater(toCorePinning(prev)) : updater
      )
    )
}
