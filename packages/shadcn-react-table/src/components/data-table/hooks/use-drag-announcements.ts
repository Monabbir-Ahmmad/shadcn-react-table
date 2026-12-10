"use client"

import type { Announcements, ScreenReaderInstructions } from "@dnd-kit/core"
import type { RowData } from "@tanstack/react-table"
import * as React from "react"

import type { DataTableInstance } from "../core/types"
import { canDropRowOn, takeRowDrop } from "../helpers/can-drop-row"
import { getColumnLabel } from "../helpers/column-label"
import { dt } from "../core/internal"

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
  const lastOver = React.useRef<{ id: string | number; outcome: string }>(
    undefined
  )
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
    // dnd-kit builds the end text after the drop handler has run, when
    // `canDropRow` may answer differently (the row is already moved). The end
    // text says what the drop handler did; when it recorded nothing, it
    // reuses the answer given while the row was over its target.
    const outcomeOver = (active: Item, over: Item) => {
      const outcome = dropOutcome(active, over)
      lastOver.current = { id: over.id, outcome }
      return outcome
    }
    return {
      announcements: {
        onDragStart: ({ active }) => {
          lastOver.current = undefined
          return localization.dragStart(label(active.id, active.data.current))
        },
        onDragOver: ({ active, over }) => {
          if (!over) return undefined
          switch (outcomeOver(active, over)) {
            case "refused":
              return localization.dragOverRefused(name(active), name(over))
            case "table":
              return undefined
            default:
              return localization.dragOver(name(active), target(active, over))
          }
        },
        onDragEnd: ({ active, over }) => {
          if (!over) return localization.dragCancel(name(active))
          const from = active.data.current as RowDragData | undefined
          const to = (over.data.current ?? {}) as RowDragData
          const recorded =
            from?.type === "row" && to.type === "row"
              ? takeRowDrop(table, from.rowId!, to.rowId!)
              : undefined
          const outcome =
            recorded !== undefined
              ? recorded
                ? "drop"
                : "refused"
              : lastOver.current?.id === over.id
                ? lastOver.current.outcome
                : dropOutcome(active, over)
          return outcome === "drop"
            ? localization.dragEnd(name(active), target(active, over))
            : localization.dragCancel(name(active))
        },
        onDragCancel: ({ active }) =>
          localization.dragCancel(label(active.id, active.data.current)),
      },
      // The drag context's shared instructions describe the handles. Rows
      // dragged by themselves carry their own (see RowDragDescription).
      screenReaderInstructions: {
        draggable: localization.dragInstructions,
      },
    }
  }, [table, localization])
}
