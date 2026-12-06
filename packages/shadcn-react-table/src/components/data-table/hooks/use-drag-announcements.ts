"use client"

import type { Announcements, ScreenReaderInstructions } from "@dnd-kit/core"
import type { RowData } from "@tanstack/react-table"
import * as React from "react"

import type { DataTableInstance } from "../core/types"
import { canDropRowOn } from "../helpers/can-drop-row"
import { getColumnLabel } from "../helpers/column-label"
import { dt } from "../core/internal"
import { usesRowDragMode } from "../helpers/uses-row-drag-mode"

type RowDragData = { type?: string; tableKey?: string | null; rowId?: string }

/** dnd-kit screen-reader text in the table's language, naming columns by
 *  their label, rows by their position (counting earlier pages) and the group
 *  drop zone by the grouping it would make, instead of raw ids. */
export function useDragAnnouncements<TData extends RowData>(
  table: DataTableInstance<TData>
): {
  announcements: Announcements
  screenReaderInstructions: ScreenReaderInstructions
} {
  const { localization } = dt(table)
  const isRowDragMode = usesRowDragMode(table)
  return React.useMemo(() => {
    const label = (
      id: string | number,
      data: Record<string, unknown> | undefined
    ): string => {
      const key = String(
        data?.type === "column"
          ? (data.columnId ?? id)
          : data?.type === "row"
            ? (data.rowId ?? id)
            : id
      )
      if (data?.type === "column") {
        const column = table.getColumn(key)
        if (column) return getColumnLabel(column)
      }
      if (data?.type === "row") {
        const index = table.getRowModel().rows.findIndex((r) => r.id === key)
        if (index >= 0) {
          const { pageIndex, pageSize } = table.getState().pagination
          const offset = dt(table).enablePagination ? pageIndex * pageSize : 0
          return localization.dragRowLabel(offset + index + 1)
        }
      }
      return key
    }
    type Item = { id: string | number; data: { current?: unknown } }
    const name = (item: Item) =>
      label(item.id, item.data.current as Record<string, unknown> | undefined)
    // The drop target, phrased for the item being dragged.
    const target = (active: Item, over: Item) =>
      (over.data.current as { type?: string } | undefined)?.type ===
      "group-zone"
        ? localization.groupByColumn(name(active))
        : name(over)
    // A row dropped in its own table on another row it may not go on, or on
    // the table's drop target, ends without a change, like a cancelled drag.
    // Over a refused row it is said that the row cannot be dropped there; over
    // the table's drop target nothing is said. A drop on the row itself is a
    // drop in place.
    const dropOutcome = (active: Item, over: Item) => {
      const from = active.data.current as RowDragData | undefined
      const to = (over.data.current ?? {}) as RowDragData
      if (from?.type !== "row" || from.tableKey !== to.tableKey) return "drop"
      if (to.type === "table") return "table"
      return to.type === "row" &&
        from.rowId !== to.rowId &&
        !canDropRowOn(table, from.rowId!, to.rowId!)
        ? "refused"
        : "drop"
    }
    return {
      announcements: {
        onDragStart: ({ active }) =>
          localization.dragStart(label(active.id, active.data.current)),
        onDragOver: ({ active, over }) => {
          if (!over) return undefined
          switch (dropOutcome(active, over)) {
            case "refused":
              return localization.dragOverRefused(name(active), name(over))
            case "table":
              return undefined
            default:
              return localization.dragOver(name(active), target(active, over))
          }
        },
        onDragEnd: ({ active, over }) =>
          over && dropOutcome(active, over) === "drop"
            ? localization.dragEnd(name(active), target(active, over))
            : localization.dragCancel(name(active)),
        onDragCancel: ({ active }) =>
          localization.dragCancel(label(active.id, active.data.current)),
      },
      screenReaderInstructions: {
        draggable: isRowDragMode
          ? localization.dragInstructionsRow
          : localization.dragInstructions,
      },
    }
  }, [table, localization, isRowDragMode])
}
