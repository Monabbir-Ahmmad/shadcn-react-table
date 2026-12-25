"use client"
"use no memo"

import {
  closestCenter,
  closestCorners,
  pointerWithin,
  type CollisionDetection,
  type DragEndEvent,
  type DroppableContainer,
} from "@dnd-kit/core"
import { arrayMove } from "@dnd-kit/sortable"
import type { RowData } from "@tanstack/react-table"

import type { DataTableInstance } from "../core/types"
import { dt } from "../core/internal"
import { useTableSensors } from "./use-table-sensors"
import { canDropRowOn, recordRowDrop } from "../helpers/can-drop-row"
import { usesRowDragMode } from "../helpers/uses-row-drag-mode"
import {
  pointerWithinShownRows,
  pointerWithinTableBounds,
} from "../helpers/pointer-within-shown-rows"

/**
 * Sensors + drag-end handler for the single `DndContext` that drives both
 * column and row reordering. The active item's `data.type` (set in useSortable)
 * routes to the right handler — two nested contexts can't be used: dnd-kit
 * renders an a11y `<div>` that is invalid inside `<tbody>`, and a body-wrapping
 * context would swallow header drags.
 */
type DragData = {
  type?: string
  rowId?: string
  columnId?: string
  /** A group zone that an app drew in its own layout. */
  isPlaced?: boolean
}

const dataOf = (item: { data: { current?: unknown } }) =>
  (item.data.current ?? {}) as DragData

/** From the left edge of these header cells to the right one. Measured now: a
 *  pinned header stays in place while the table scrolls under it, which the
 *  rects taken at the start of the drag do not know. */
function getExtent(containers: DroppableContainer[]) {
  const rects = containers.flatMap(
    (c) => c.node.current?.getBoundingClientRect() ?? []
  )
  return {
    left: Math.min(...rects.map((rect) => rect.left)),
    right: Math.max(...rects.map((rect) => rect.right)),
  }
}

export function useTableDnd<TData extends RowData>(
  table: DataTableInstance<TData>
) {
  // A row dragged by itself also starts a drag with a press and hold on a
  // touch screen.
  const sensors = useTableSensors(usesRowDragMode(table))

  // The group drop zone should accept a drop anywhere inside its bounds, not
  // only near its center. Prefer a pointer-within hit on the zone; otherwise
  // fall back to closestCenter for column/row reordering (and keyboard dnd,
  // where pointerWithin yields nothing). Only targets of the dragged item's
  // own type are considered, so a row can't land on a header and vice versa;
  // the group zone is reachable only by the columns that can be grouped.
  const collisionDetection: CollisionDetection = (args) => {
    const source = dataOf(args.active)
    if (source.type === "column") return detectColumnTarget(args, source)
    const activeType = source.type
    const sameType = args.droppableContainers.filter(
      (c) => dataOf(c).type === activeType
    )
    // In row mode, a drop with the pointer lands only on the row under the
    // pointer. closestCenter would pick a row wherever the pointer is
    // released. The keyboard has no pointer, so it moves the row over the
    // others and closestCenter finds the row it is on.
    if (
      activeType === "row" &&
      usesRowDragMode(table) &&
      args.pointerCoordinates
    ) {
      return pointerWithinShownRows({ ...args, droppableContainers: sameType })
    }
    // Rows that cannot be reordered have no closest place to go to.
    if (
      activeType === "row" &&
      !dt(table).enableRowOrdering &&
      args.pointerCoordinates
    ) {
      return pointerWithinTableBounds({
        ...args,
        droppableContainers: sameType,
      })
    }
    return closestCenter({ ...args, droppableContainers: sameType })
  }

  const detectColumnTarget = (
    args: Parameters<CollisionDetection>[0],
    source: DragData
  ): ReturnType<CollisionDetection> => {
    let zones = table.getColumn(source.columnId!)?.getCanGroup()
      ? args.droppableContainers.filter((c) => dataOf(c).type === "group-zone")
      : []
    const [zoneHit] = pointerWithin({ ...args, droppableContainers: zones })
    if (zoneHit) return [zoneHit]
    // An app draws its zone where it likes, also with its middle right above
    // the edge between two headers, where it would be nearer than both. The
    // pointer has to be on it, so that columns can still be reordered there.
    const placed = zones.filter((c) => dataOf(c).isPlaced)
    zones = zones.filter((c) => !dataOf(c).isPlaced)
    // Only the columns between the pinned ones are sorted (the items of the
    // header's sortable list), so only they can be a target: not a pinned
    // column, nor the header of a column group.
    const headers = args.droppableContainers.filter(
      (c) => dataOf(c).type === "column"
    )
    const sorted = new Set(table.getCenterVisibleLeafColumns().map((c) => c.id))
    if (args.pointerCoordinates) {
      // Over the pinned columns of a side the dragged one is over itself: it
      // keeps following the pointer, and letting go leaves it where it was.
      // The middle of its header has to be there too, or past them, off the
      // table: the pointer can hold a wide column by one end, and be over the
      // pinned columns while most of the header is still beside them.
      const { x } = args.pointerCoordinates
      const middle = args.collisionRect.left + args.collisionRect.width / 2
      // Read now, as the rectangles are: the page can change direction without
      // the table rendering again.
      const surface = dt(table).refs.tableContainerRef.current
      const isRtl =
        (surface
          ? getComputedStyle(surface).direction
          : dt(table).direction) === "rtl"
      const isHeld = [
        table.getStartVisibleLeafColumns(),
        table.getEndVisibleLeafColumns(),
      ].some((side, index) => {
        const ids = new Set(side.map((c) => c.id))
        const { left, right } = getExtent(
          headers.filter((c) => ids.has(dataOf(c).columnId!))
        )
        if (x < left || x > right) return false
        // The first side is the left one, or the right one in a right-to-left
        // table. Where it is on the surface does not tell: in a table narrower
        // than its surface both sides can be near the same edge.
        const isLeftSide = (index === 0) !== isRtl
        return isLeftSide ? middle <= right : middle >= left
      })
      if (isHeld) {
        return headers
          .filter((c) => c.id === args.active.id)
          .map((c) => ({ id: c.id, data: { droppableContainer: c } }))
      }
    }
    // The keyboard has no pointer. It moves the column along the headers, or up
    // and down off them: onto a zone that an app drew once that one is nearer
    // in height than the headers. By the middle, a wide zone could be nearer
    // than the next header, or never be the nearest.
    if (!args.pointerCoordinates) {
      const getDistance = (c: DroppableContainer) => {
        const rect = args.droppableRects.get(c.id)
        return rect ? Math.abs(rect.top - args.collisionRect.top) : Infinity
      }
      const nearest = Math.min(...[...headers, ...zones].map(getDistance))
      const [placedHit] = closestCorners({
        ...args,
        droppableContainers: placed.filter((c) => getDistance(c) < nearest),
      })
      if (placedHit) return [placedHit]
    }
    return closestCenter({
      ...args,
      droppableContainers: [
        ...headers.filter((c) => sorted.has(dataOf(c).columnId!)),
        ...zones,
      ],
    })
  }

  const { onRowOrderChange, onRowDropRefused } = dt(table)

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over) return
    // Ids may carry a provider prefix; the drag data has the plain ones.
    const from = dataOf(active)
    const to = dataOf(over)

    if (from.type === "row") {
      // Reordering applies with row ordering on (a row may be draggable only
      // to move it out of the table). A drop that `canDropRow` refuses is
      // reported apart, and moves nothing.
      if (to.type !== "row" || from.rowId === to.rowId) return
      // The screen-reader text says what was done here, before the callbacks
      // can change what `canDropRow` answers.
      const dropped = canDropRowOn(table, from.rowId!, to.rowId!)
      recordRowDrop(table, from.rowId!, to.rowId!, dropped)
      if (!dropped) {
        onRowDropRefused?.(from.rowId!, to.rowId!)
        return
      }
      onRowOrderChange?.(from.rowId!, to.rowId!)
      return
    }

    // column drag → drop on the group zone groups by that column
    if (to.type === "group-zone") {
      const column = table.getColumn(from.columnId!)
      if (column?.getCanGroup() && !column.getIsGrouped()) {
        column.toggleGrouping()
      }
      return
    }
    // Otherwise it's a reorder, which only applies when ordering is enabled
    // (a column may be draggable solely to support drag-to-group).
    if (!dt(table).enableColumnOrdering) return
    if (from.columnId === to.columnId) return
    // The order may name only some columns (one saved before a column was
    // added). The table draws the others after them, so the new order lists
    // them there too.
    const { columnOrder } = table.getState()
    const named = new Set(columnOrder)
    const base = [
      ...columnOrder,
      ...table
        .getAllLeafColumns()
        .map((c) => c.id)
        .filter((id) => !named.has(id)),
    ]
    const oldIndex = base.indexOf(from.columnId!)
    const newIndex = base.indexOf(to.columnId!)
    if (oldIndex === -1 || newIndex === -1) return
    table.setColumnOrder(arrayMove(base, oldIndex, newIndex))
  }

  return { sensors, collisionDetection, handleDragEnd }
}
