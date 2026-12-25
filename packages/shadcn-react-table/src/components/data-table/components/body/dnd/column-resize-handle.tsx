"use client"
"use no memo"

import type { RowData } from "@tanstack/react-table"
import type * as React from "react"
import { flushSync } from "react-dom"

import { cn } from "@workspace/ui/lib/utils"

import { getColumnGrowVar } from "../../../utils/column-styles"
import type { DataTableInstance } from "../../../core/types"
import type { DataTableHeader } from "../../../core/table-types"
import { dt } from "../../../core/internal"

type PressEvent = React.MouseEvent | React.TouchEvent

/** Where a mouse or touch event is, from the left of the window. */
const getPointerX = (event: PressEvent | MouseEvent | TouchEvent) =>
  ("touches" in event ? event.touches[0] : event)?.clientX

/** Drag handle to grab the resize edge of a column header, or of a group
 *  header, which resizes the columns under it. */
export function ColumnResizeHandle<TData extends RowData, TValue>({
  header,
  table,
}: {
  header: DataTableHeader<TData, TValue>
  table: DataTableInstance<TData>
}) {
  if (!header.column.getCanResize()) return null
  // The columns that this handle resizes: the header's own, or the ones under
  // a group header, whose width is theirs added up. A column with
  // `enableResizing: false` keeps its size under a group too, so the others
  // take the whole change.
  const allLeafHeaders = header
    .getLeafHeaders()
    .filter((leaf) => !leaf.subHeaders.length)
  const leafHeaders = allLeafHeaders.filter((leaf) =>
    leaf.column.getCanResize()
  )
  // No handle over columns that all keep their size, as on such a column.
  if (leafHeaders.length === 0) return null
  const leaves = leafHeaders.map((leaf) => leaf.column)
  const keptLeaves = allLeafHeaders
    .map((leaf) => leaf.column)
    .filter((leaf) => !leaf.getCanResize())
  // In grid mode a growing column is wider than its size by its share of the
  // spare width (written on the surface, see `useColumnGrow`). Read when
  // used: the shares change without re-rendering the header.
  const growOf = (columnId: string) => {
    const surface = dt(table).refs.tableContainerRef.current
    if (dt(table).layoutMode !== "grid" || !surface) return 0
    return (
      Number(surface.style.getPropertyValue(getColumnGrowVar(columnId))) || 0
    )
  }
  type Leaf = (typeof leaves)[number]
  const shownOf = (leaf: Leaf) => leaf.getSize() + growOf(leaf.id)
  const minOf = (leaf: Leaf) => leaf.columnDef.minSize ?? 0
  const maxOf = (leaf: Leaf) => leaf.columnDef.maxSize ?? Infinity
  const sum = (widthOf: (leaf: Leaf) => number) =>
    leaves.reduce((total, leaf) => total + widthOf(leaf), 0)
  const max = sum(maxOf)
  // A column without a maximum has a huge one from TanStack.
  const hasMax = max < Number.MAX_SAFE_INTEGER
  // What the columns that keep their size add to the header's width, also at
  // its narrowest and its widest.
  const kept = header.getSize() - sum((leaf) => leaf.getSize())

  const resizeTo = (widthOf: (leaf: Leaf) => number) => {
    const sizes = leaves.map((leaf) => [
      leaf.id,
      Math.min(maxOf(leaf), Math.max(minOf(leaf), widthOf(leaf))),
    ])
    // A growing column that keeps its size would take up the change in spare
    // width, and hold the group's edge back: it stays as wide as it shows.
    for (const leaf of keptLeaves) {
      if (growOf(leaf.id) > 0) sizes.push([leaf.id, shownOf(leaf)])
    }
    table.setColumnSizing((prev) => ({
      ...prev,
      ...Object.fromEntries(sizes),
    }))
  }

  // The columns under a group header share the step in proportion to their
  // widths, as they share the distance of a drag.
  const resizeBy = (step: number) => {
    const shown = sum(shownOf)
    const next = Math.max(0, Math.round(shown + step))
    resizeTo((leaf) => {
      const share = shown > 0 ? shownOf(leaf) / shown : 1 / leaves.length
      return Math.round(next * share * 100) / 100
    })
  }

  // Fits the columns to their content, or gives them their first size back.
  const fit = () => {
    if (dt(table).enableColumnAutosize) {
      // Only the columns shown under this header: not a hidden one, nor the
      // ones under the group's other header across a pinned edge. One change
      // for all of them, each measured before any width moves.
      dt(table).fitColumns(leaves.map((leaf) => leaf.id))
      return
    }
    const ids = new Set(leaves.map((leaf) => leaf.id))
    table.setColumnSizing((prev) =>
      Object.fromEntries(Object.entries(prev).filter(([id]) => !ids.has(id)))
    )
  }

  // Arrow keys resize by 10px (Shift: 50px), toward the column's far edge on
  // the right in left-to-right tables and mirrored right to left; Home / End
  // jump to the limits; Enter fits the column to its content.
  const onKeyDown = (event: React.KeyboardEvent<HTMLSpanElement>) => {
    const step = event.shiftKey ? 50 : 10
    const grow = dt(table).direction === "rtl" ? "ArrowLeft" : "ArrowRight"
    const shrink = grow === "ArrowRight" ? "ArrowLeft" : "ArrowRight"
    if (event.key === grow) resizeBy(step)
    else if (event.key === shrink) resizeBy(-step)
    else if (event.key === "Home") resizeTo(minOf)
    else if (event.key === "End" && hasMax) resizeTo(maxOf)
    else if (event.key === "Enter") fit()
    else return
    event.preventDefault()
    event.stopPropagation()
  }

  // TanStack resizes every header under the one a drag starts from, and that
  // header too, whatever `enableResizing` says. So the drag starts from this
  // header with only the headers of the columns to resize under it: they
  // share the whole distance, and a group gets no size under its own id.
  const resizeHandler = (
    Object.create(header, {
      subHeaders: { value: leafHeaders },
      getLeafHeaders: { value: () => leafHeaders },
    }) as typeof header
  ).getResizeHandler()
  // A drag starts from the width the column shows: in grid mode a growing
  // column first takes its grown width as its size (so it stops growing, and
  // the drag moves its edge from where it is), committed before TanStack
  // reads the start size.
  const startResize = (event: PressEvent) => {
    if ([...leaves, ...keptLeaves].some((leaf) => growOf(leaf.id) > 0)) {
      flushSync(() => resizeTo(shownOf))
    }
    resizeHandler(event)
  }

  // A press resizes once the pointer moves sideways. Until then nothing is
  // written, so a click leaves the sizes as they are: TanStack writes the
  // size of every column it resizes on release, also when it did not change,
  // and a column with a size of its own no longer grows.
  const onPress = (event: PressEvent) => {
    const isTouch = "touches" in event
    // The right button opens a menu, which can take the release: the column
    // would then follow the pointer with no button pressed.
    if (isTouch ? event.touches.length > 1 : event.button !== 0) return
    const startX = getPointerX(event)
    const waiting = new AbortController()
    const stopWaiting = () => waiting.abort()
    // On the window and in the capture phase, so TanStack's own listeners on
    // the document still receive this first move.
    const options = { capture: true, signal: waiting.signal }
    const onMove = (move: MouseEvent | TouchEvent) => {
      // Released where the page could not see it, such as over a menu.
      const isReleased = "buttons" in move && move.buttons === 0
      if (!isReleased && getPointerX(move) === startX) return
      stopWaiting()
      if (!isReleased) startResize(event)
    }
    if (isTouch) {
      window.addEventListener("touchmove", onMove, options)
      window.addEventListener("touchend", stopWaiting, options)
      window.addEventListener("touchcancel", stopWaiting, options)
    } else {
      window.addEventListener("mousemove", onMove, options)
      window.addEventListener("mouseup", stopWaiting, options)
    }
  }

  return (
    <span
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-valuenow={Math.round(header.getSize())}
      aria-valuemin={Math.round(kept + sum(minOf))}
      aria-valuemax={hasMax ? Math.round(kept + max) : undefined}
      onKeyDown={onKeyDown}
      aria-label={dt(table).localization.resizeColumn}
      onMouseDown={onPress}
      onTouchStart={onPress}
      onDoubleClick={fit}
      className={cn(
        // Hidden at rest; a faint divider appears while the cursor is anywhere
        // in the header row (group/th), strengthens to primary on direct hover,
        // and stays primary while actively resizing.
        "absolute end-0 top-0 z-10 h-full w-1 cursor-col-resize touch-none bg-transparent transition-colors outline-none select-none group-hover/th:bg-border/60 hover:bg-primary focus-visible:bg-primary focus-visible:ring-2 focus-visible:ring-ring/40",
        // Touch devices can't hover, so the grip would be invisible: on a coarse
        // pointer reveal it at rest and widen the hit area for a finger.
        "pointer-coarse:w-1.5",
        header.column.getIsResizing()
          ? "bg-primary"
          : "pointer-coarse:bg-border/60"
      )}
    />
  )
}
