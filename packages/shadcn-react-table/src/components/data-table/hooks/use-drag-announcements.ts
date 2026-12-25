"use client"
"use no memo"

import type { Announcements, ScreenReaderInstructions } from "@dnd-kit/core"
import type { RowData } from "@tanstack/react-table"
import * as React from "react"

import { NON_DATA_COLUMN_IDS } from "../core/constants"
import { rowPreview, useDndScope } from "../core/dnd-scope"
import type { DataTableLocalization } from "../core/localization"
import type { DataTableInstance } from "../core/types"
import { canDropRowOn, takeRowDrop } from "../helpers/can-drop-row"
import { getColumnLabel } from "../helpers/column-label"
import { dt } from "../core/internal"
import {
  EXPAND_COLUMN_ID,
  ROW_DRAG_COLUMN_ID,
  ROW_PIN_COLUMN_ID,
} from "../injected-columns/injected-columns"
import { ROW_ACTIONS_COLUMN_ID } from "../injected-columns/data-table-row-actions"
import { SELECTION_COLUMN_ID } from "../injected-columns/selection-column"

type DragData = {
  type?: string
  tableKey?: string | null
  rowId?: string
  columnId?: string
  zoneId?: string
  label?: string
}
type Item = { id: string | number; data: { current?: unknown } }
const dataOf = (item: Item) => (item.data.current ?? {}) as DragData

/** The injected columns have no label of their own (the row numbers do). A
 *  dragged column can be dropped on one, which is named by what it does. */
const INJECTED_COLUMN_LABELS = new Map<string, keyof DataTableLocalization>([
  [SELECTION_COLUMN_ID, "selectRow"],
  [EXPAND_COLUMN_ID, "toggleRowExpanded"],
  [ROW_DRAG_COLUMN_ID, "reorderRow"],
  [ROW_PIN_COLUMN_ID, "pinRow"],
  [ROW_ACTIONS_COLUMN_ID, "rowActions"],
])

/** A row's position in its own table, counting earlier pages, or undefined
 *  when the page does not hold it. */
function getRowPosition(table: DataTableInstance<never>, rowId: string) {
  const index = table.getRowModel().rows.findIndex((r) => r.id === rowId)
  if (index < 0) return undefined
  const { pageIndex, pageSize } = table.getState().pagination
  return (dt(table).enablePagination ? pageIndex * pageSize : 0) + index + 1
}

/** Whether a column has a label of its own, `meta.label` or a string
 *  `header`: what `getColumnLabel` reads before the column id. The label is
 *  not compared with the id, which can be the same text (a column without an
 *  id or accessor key takes its string header as its id). */
function hasOwnLabel(
  column: ReturnType<DataTableInstance<never>["getAllLeafColumns"]>[number]
) {
  const { meta, header } = column.columnDef
  return !!meta?.label || (typeof header === "string" && header.length > 0)
}

/** What the page calls a table: the accessible name of its `<table>`, or its
 *  `title`. A table with neither goes by the labels of its columns, which is
 *  all it says about itself, so a row over it or dropped on it is still
 *  announced. A column without a label of its own could only be read by its
 *  id, so it is left out; when no column has a label, the ids are all there
 *  is to read. A table with no data column has no name. */
function getTableName(table: DataTableInstance<never>) {
  const { refs, title } = dt(table)
  const element = refs.tableContainerRef.current?.querySelector("table")
  const headings = (columns: ReturnType<typeof table.getAllLeafColumns>) => {
    const data = columns.filter((column) => !NON_DATA_COLUMN_IDS.has(column.id))
    const labelled = data.filter(hasOwnLabel)
    return (labelled.length ? labelled : data).map(getColumnLabel).join(", ")
  }
  return (
    element?.getAttribute("aria-label") ||
    element?.caption?.textContent ||
    (typeof title === "string" && title) ||
    headings(table.getVisibleLeafColumns()) ||
    // Every column is hidden.
    headings(table.getAllLeafColumns()) ||
    undefined
  )
}

/** dnd-kit screen-reader text in the table's language, naming columns by
 *  their label, rows by their position in their own table (counting earlier
 *  pages), the group drop zone by the grouping it would make and other drop
 *  zones by their label, instead of raw drag ids. */
export function useDragAnnouncements<TData extends RowData>(
  table: DataTableInstance<TData>
): {
  announcements: Announcements
  screenReaderInstructions: ScreenReaderInstructions
} {
  const { localization } = dt(table)
  // Set inside a DataTableDndProvider, where a row can go to other tables.
  const getTable = useDndScope()?.getTable
  const lastOver = React.useRef<{ id: string | number; outcome: string }>(
    undefined
  )
  return React.useMemo(() => {
    const name = (item: Item): string => {
      const data = dataOf(item)
      if (data.type === "column") {
        const id = data.columnId ?? String(item.id)
        const column = table.getColumn(id)
        if (!column) return id
        const label = getColumnLabel(column)
        const injected = INJECTED_COLUMN_LABELS.get(id)
        return label === id && injected ? String(localization[injected]) : label
      }
      if (data.type === "row") {
        const id = data.rowId ?? String(item.id)
        // Tables may share row ids, so ask the table the row is in.
        const rowTable =
          (data.tableKey && getTable?.(data.tableKey)) ||
          (table as unknown as DataTableInstance<never>)
        const position = getRowPosition(rowTable, id)
        if (position != null) return localization.dragRowLabel(position)
        // A pinned row stays shown on the other pages, where it has no
        // position.
        const row = rowTable.getCoreRowModel().rowsById[id]
        return row ? rowPreview(row) : id
      }
      return String(item.id)
    }
    // The drop target, phrased for the item being dragged.
    const target = (active: Item, over: Item): string | undefined => {
      const to = dataOf(over)
      switch (to.type) {
        case "group-zone":
          return localization.groupByColumn(name(active))
        case "zone":
          return to.label ?? to.zoneId
        case "table": {
          const other = to.tableKey && getTable?.(to.tableKey)
          return other ? getTableName(other) : undefined
        }
        default:
          return name(over)
      }
    }
    // A row dropped in its own table on another row it may not go on, or on
    // the table's drop target, ends without a change, like a cancelled drag.
    // Over a refused row it is said that the row cannot be dropped there; over
    // the table's drop target nothing is said. A drop on the row itself is a
    // drop in place.
    const dropOutcome = (active: Item, over: Item) => {
      const from = dataOf(active)
      const to = dataOf(over)
      if (from.type !== "row" || from.tableKey !== to.tableKey) return "drop"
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
          return localization.dragStart(name(active))
        },
        onDragOver: ({ active, over }) => {
          if (!over) return undefined
          switch (outcomeOver(active, over)) {
            case "refused":
              return localization.dragOverRefused(name(active), name(over))
            case "table":
              return undefined
            default: {
              const to = target(active, over)
              return to && localization.dragOver(name(active), to)
            }
          }
        },
        onDragEnd: ({ active, over }) => {
          if (!over) return localization.dragCancel(name(active))
          const from = dataOf(active)
          const to = dataOf(over)
          const recorded =
            from.type === "row" && to.type === "row"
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
          if (outcome !== "drop") return localization.dragCancel(name(active))
          const dropped = target(active, over)
          return dropped && localization.dragEnd(name(active), dropped)
        },
        onDragCancel: ({ active }) => localization.dragCancel(name(active)),
      },
      // The drag context's shared instructions describe the handles. Rows
      // dragged by themselves carry their own (see RowDragDescription).
      screenReaderInstructions: {
        draggable: localization.dragInstructions,
      },
    }
  }, [table, localization, getTable])
}
