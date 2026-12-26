"use client"

import type { RowData } from "@tanstack/react-table"
import {
  defaultRangeExtractor,
  useVirtualizer,
  type Range,
} from "@tanstack/react-virtual"
import * as React from "react"

import type { DataTableInstance } from "../core/types"
import { getPinSide } from "../helpers/column-pinning"
import {
  pinnedRangeExtractor,
  withKeptIndexes,
} from "../helpers/pinned-range-extractor"
import { resolveRowHeight } from "../helpers/resolve-row-height"
import { useRowListOffsets } from "./use-row-list-offsets"
import { getVirtualHeaderRuns } from "../helpers/virtual-header-runs"
import type { DataTableRow } from "../core/table-types"
import { dt } from "../core/internal"

export interface VirtualRowItem<TData extends RowData> {
  row: DataTableRow<TData>
  /** The row's index among the center rows. */
  index: number
  detail: boolean
}

/** Lays out one cell per virtual column with spacers for the skipped columns. */
export type WithColumnSpacers = (
  cells: React.ReactNode[],
  keyPrefix: string
) => React.ReactNode

/** Where a header cell lands under column virtualization. */
export interface VirtualHeaderLayout {
  key: string
  /** Rendered columns the cell spans (fewer than `colSpan` when cut off). */
  colSpan: number
  /** Width override when the cell spans only part of its columns. */
  widthStyle?: React.CSSProperties
}

/** Lays out one header/footer row (any depth) with spacers. */
export type WithHeaderSpacers = <H extends { id: string; colSpan: number }>(
  headers: H[],
  render: (header: H, layout: VirtualHeaderLayout) => React.ReactNode,
  keyPrefix: string
) => React.ReactNode

/**
 * Where a virtualizer starts. One that is switched on while the table is shown
 * starts from the surface as it is: it would otherwise take it for an empty
 * one at the top, draw no rows and scroll there. In the first render there is
 * no surface yet, and the consumer's own values apply (or the defaults).
 */
function startFromSurface<GetOffset extends (...args: never[]) => number>(
  surfaceRef: React.RefObject<HTMLElement | null>,
  axis: "x" | "y",
  own: {
    initialOffset?: number | GetOffset
    initialRect?: { width: number; height: number }
  } = {}
) {
  const { initialOffset = 0, initialRect } = own
  return {
    // Newer versions of the virtualizer pass themselves in.
    initialOffset: (...args: Parameters<GetOffset>) => {
      const surface = surfaceRef.current
      // Right-to-left scroll offsets run negative; the virtualizer's do not.
      if (surface)
        return axis === "x" ? Math.abs(surface.scrollLeft) : surface.scrollTop
      return typeof initialOffset === "function"
        ? initialOffset(...args)
        : initialOffset
    },
    // Read only until the virtualizer observes the surface.
    initialRect: {
      get width() {
        return surfaceRef.current?.clientWidth || (initialRect?.width ?? 0)
      },
      get height() {
        return surfaceRef.current?.clientHeight || (initialRect?.height ?? 0)
      },
    },
  }
}

/**
 * Row + column virtualization for {@link DataTable}. Builds the flattened
 * virtualization list (center rows + their expanded detail panels), wires both
 * `@tanstack/react-virtual` instances, exposes them via the optional instance
 * refs, and returns the helpers the header/body/footer need to render only the
 * visible window with left/right column spacers. `draggedRowId` is the row
 * being dragged, if any, which is kept rendered outside the window.
 */
export function useTableVirtualizers<TData extends RowData>(
  table: DataTableInstance<TData>,
  gridRef: React.RefObject<HTMLDivElement | null>,
  tableRef: React.RefObject<HTMLTableElement | null>,
  draggedRowId: string | null = null
) {
  const {
    enableRowVirtualization,
    enableColumnVirtualization,
    renderDetailPanel,
    estimateRowHeight,
    rowHeight,
    getRowHeight,
    virtualOverscan,
    rowVirtualizerOptions,
    columnVirtualizerOptions,
    rowVirtualizerInstanceRef,
    columnVirtualizerInstanceRef,
    enableStickyHeader,
    enableStickyFooter,
    direction,
  } = dt(table)

  // Flatten center rows (+ expanded detail panels) into a virtualization list.
  // It walks every row, so it is rebuilt only when the rows or their expansion
  // change, not on each scroll frame.
  const centerRows = table.getCenterRows()
  const expanded = table.getState().expanded
  const getIsRowExpanded = table.options.getIsRowExpanded
  const hasDetailPanel = !!renderDetailPanel
  const virtualItems = React.useMemo(() => {
    const items: VirtualRowItem<TData>[] = []
    if (!enableRowVirtualization) return items
    centerRows.forEach((row, index) => {
      items.push({ row, index, detail: false })
      if (hasDetailPanel && row.getIsExpanded() && !row.getIsGrouped()) {
        items.push({ row, index, detail: true })
      }
    })
    return items
    // Read through `row.getIsExpanded()`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    enableRowVirtualization,
    hasDetailPanel,
    centerRows,
    expanded,
    getIsRowExpanded,
  ])

  // User-supplied passthrough options, resolved from their value-or-function form.
  const { rangeExtractor: userRowRangeExtractor, ...rowVOptions } =
    (typeof rowVirtualizerOptions === "function"
      ? rowVirtualizerOptions({ table })
      : rowVirtualizerOptions) ?? {}
  const { rangeExtractor: userColumnRangeExtractor, ...columnVOptions } =
    (typeof columnVirtualizerOptions === "function"
      ? columnVirtualizerOptions({ table })
      : columnVirtualizerOptions) ?? {}

  // The row being dragged stays rendered while the drag scrolls it out of the
  // window: unmounting it would end the drag. Added on top of the window from
  // the consumer's `rangeExtractor` (or the default one).
  const draggedIndex = React.useMemo(
    () =>
      draggedRowId == null
        ? -1
        : virtualItems.findIndex(
            (item) => !item.detail && item.row.id === draggedRowId
          ),
    [draggedRowId, virtualItems]
  )
  const rowRangeExtractor = React.useCallback(
    (range: Range) =>
      withKeptIndexes(
        (userRowRangeExtractor ?? defaultRangeExtractor)(range),
        [draggedIndex],
        range.count
      ),
    [userRowRangeExtractor, draggedIndex]
  )

  const offsets = useRowListOffsets({
    enabled: !!enableRowVirtualization,
    surfaceRef: gridRef,
    tableRef,
    stickyHeader: enableStickyHeader,
    stickyFooter: enableStickyFooter,
  })

  // The React Compiler bails on TanStack Virtual's mutable instance; expected.
  // eslint-disable-next-line react-hooks/incompatible-library
  const rowVirtualizer = useVirtualizer({
    count: virtualItems.length,
    getScrollElement: () => gridRef.current,
    // Per-row estimate: an exact px number pins the row; "auto" (or no override)
    // uses the flat estimate and lets `measureElement` correct to the real
    // height. Detail-panel rows always fall back to the flat estimate.
    estimateSize: (index) => {
      const item = virtualItems[index]
      if (!item || item.detail) return estimateRowHeight
      const resolved = resolveRowHeight(item.row, { rowHeight, getRowHeight })
      return typeof resolved === "number" ? resolved : estimateRowHeight
    },
    overscan: virtualOverscan,
    measureElement:
      typeof window !== "undefined"
        ? (el) => el?.getBoundingClientRect().height ?? 0
        : undefined,
    ...rowVOptions,
    scrollMargin: rowVOptions.scrollMargin ?? offsets.scrollMargin,
    scrollPaddingStart:
      rowVOptions.scrollPaddingStart ?? offsets.scrollPaddingStart,
    scrollPaddingEnd: rowVOptions.scrollPaddingEnd ?? offsets.scrollPaddingEnd,
    rangeExtractor: rowRangeExtractor,
    ...startFromSurface(gridRef, "y", rowVOptions),
    // Off, it does not listen to the surface, so a scroll renders nothing.
    enabled: enableRowVirtualization && rowVOptions.enabled !== false,
  })

  // With `align: "center"` the virtualizer centers a row in the whole
  // surface and moves it down by the start padding only, which can put it
  // behind a sticky footer. Center it in the part the paddings leave free.
  React.useLayoutEffect(() => {
    const getOffsetForAlignment = rowVirtualizer.getOffsetForAlignment
    // The instance's own method, which `scrollToIndex` asks for its target. It
    // gets a row's size only for a row, and its start less the start padding.
    rowVirtualizer.getOffsetForAlignment = (toOffset, align, rowSize) => {
      const { scrollPaddingStart, scrollPaddingEnd } = rowVirtualizer.options
      const shift =
        align === "center" && rowSize !== undefined
          ? (scrollPaddingStart + scrollPaddingEnd) / 2
          : 0
      return getOffsetForAlignment(toOffset + shift, align, rowSize)
    }
    return () => {
      rowVirtualizer.getOffsetForAlignment = getOffsetForAlignment
    }
  }, [rowVirtualizer])

  // Horizontal virtualizer for wide tables. When off, it has no items and the
  // helpers below fall through to rendering all columns. Leaf columns are taken
  // in render order (pinned columns moved to the edges, as cells and headers
  // are); `getVisibleLeafColumns` ignores pinning.
  const leafColumns = (table.getHeaderGroups().at(-1)?.headers ?? []).map(
    (header) => header.column
  )
  const pinnedIndexes = leafColumns.flatMap((column, index) =>
    getPinSide(column) ? [index] : []
  )
  const columnVirtualizer = useVirtualizer({
    horizontal: true,
    count: enableColumnVirtualization ? leafColumns.length : 0,
    getScrollElement: () => gridRef.current,
    estimateSize: (index) => leafColumns[index]?.getSize() ?? 150,
    getItemKey: (index) => leafColumns[index]?.id ?? index,
    // Right-to-left scroll offsets run negative.
    isRtl: direction === "rtl",
    overscan: virtualOverscan,
    ...columnVOptions,
    // Pinned columns are sticky, so they must render even when scrolled out:
    // they are added to the columns that the consumer's extractor picks.
    rangeExtractor: (range) =>
      pinnedRangeExtractor(range, pinnedIndexes, userColumnRangeExtractor),
    ...startFromSurface(gridRef, "x", columnVOptions),
    enabled: enableColumnVirtualization && columnVOptions.enabled !== false,
  })

  // Sizes are estimates, which the virtualizer caches; re-measure when a
  // column is resized, reordered, hidden or pinned.
  const columnLayoutKey = leafColumns
    .map((column) => `${column.id}:${column.getSize()}`)
    .join()
  React.useEffect(() => {
    if (enableColumnVirtualization) columnVirtualizer.measure()
  }, [columnLayoutKey, enableColumnVirtualization, columnVirtualizer])

  // Expose the virtualizer instances for imperative control (e.g. scrollToIndex).
  React.useEffect(() => {
    if (rowVirtualizerInstanceRef)
      rowVirtualizerInstanceRef.current = rowVirtualizer
  })
  React.useEffect(() => {
    if (columnVirtualizerInstanceRef)
      columnVirtualizerInstanceRef.current = columnVirtualizer
  })

  const virtualColumns = enableColumnVirtualization
    ? columnVirtualizer.getVirtualItems()
    : []
  const totalColumnWidth = columnVirtualizer.getTotalSize()

  /**
   * Lays out a row's cells (one per virtual column, in the same order) with a
   * spacer wherever columns are skipped: before the window, after it, and
   * between the window and any pinned columns rendered outside it.
   */
  const withColumnSpacers = (
    cells: React.ReactNode[],
    keyPrefix: string
  ): React.ReactNode => {
    if (!enableColumnVirtualization) return cells
    // An empty cell collapses under auto table layout unless it has a min width.
    const spacer = (key: string, width: number) => (
      <td
        key={`${keyPrefix}-${key}`}
        aria-hidden
        style={{ width, minWidth: width, padding: 0 }}
      />
    )
    const out: React.ReactNode[] = []
    let end = 0
    virtualColumns.forEach((vc, i) => {
      if (vc.start > end) out.push(spacer(`gap-${vc.index}`, vc.start - end))
      out.push(cells[i])
      end = vc.end
    })
    if (totalColumnWidth > end)
      out.push(spacer("gap-end", totalColumnWidth - end))
    return out
  }

  /**
   * Header and footer rows hold group headers spanning several columns, so
   * each rendered column maps to the header covering it, and adjacent columns
   * under one header share a cell.
   */
  const withHeaderSpacers: WithHeaderSpacers = (headers, render, keyPrefix) => {
    const cells: React.ReactNode[] = virtualColumns.map(() => null)
    const runs = getVirtualHeaderRuns(
      headers,
      virtualColumns.map((vc) => vc.index)
    )
    for (const { header, start, span } of runs) {
      const covered = virtualColumns.slice(start, start + span)
      const width = covered.reduce((sum, vc) => sum + vc.size, 0)
      cells[start] = render(header, {
        key: `${header.id}-${covered[0]!.index}`,
        colSpan: span,
        widthStyle:
          span < header.colSpan ? { width, minWidth: width } : undefined,
      })
    }
    return withColumnSpacers(cells, keyPrefix)
  }

  // Kept stable while the rendered column window is unchanged, so the
  // (memoized) header and footer skip renders that do not move it.
  const columnWindowKey = [
    enableColumnVirtualization,
    totalColumnWidth,
    ...virtualColumns.map((vc) => `${vc.index}:${vc.start}:${vc.size}`),
  ].join()
  const stableHeaderSpacers = React.useMemo(
    () => withHeaderSpacers,
    // The key captures everything the function reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [columnWindowKey]
  )

  return {
    rowVirtualizer,
    columnVirtualizer,
    virtualItems,
    virtualColumns,
    withColumnSpacers,
    withHeaderSpacers: stableHeaderSpacers,
  }
}
