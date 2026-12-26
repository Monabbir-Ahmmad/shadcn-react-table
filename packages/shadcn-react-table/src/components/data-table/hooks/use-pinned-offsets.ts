"use client"

import type { RowData } from "@tanstack/react-table"
import * as React from "react"

import type { DataTableInstance } from "../core/types"
import { getPinOffsetVars, setColumnGrowVars } from "../utils/column-styles"

const COLUMN = "data-column-id"

/**
 * One drawn cell per column of `ids` whose width is the column's: the header
 * cell, or a body cell when there is no header. A cell in use stays in use
 * while it is in the table, so a scroll does not look for new ones.
 */
function findColumnCells(
  table: HTMLTableElement,
  ids: string[],
  current: ReadonlyMap<string, HTMLTableCellElement>
) {
  const measures = (cell: HTMLTableCellElement | undefined, id: string) =>
    !!cell &&
    cell.colSpan === 1 &&
    cell.getAttribute(COLUMN) === id &&
    table.contains(cell)
  const cells = new Map<string, HTMLTableCellElement>()
  const missing = new Set<string>()
  for (const id of ids) {
    const cell = current.get(id)
    if (measures(cell, id)) cells.set(id, cell!)
    else missing.add(id)
  }
  if (missing.size === 0) return cells
  // The table's own rows only, header rows first.
  for (const row of table.rows) {
    for (const cell of row.cells) {
      const id = cell.getAttribute(COLUMN)
      if (id && cell.colSpan === 1 && missing.delete(id)) cells.set(id, cell)
    }
    if (missing.size === 0) break
  }
  return cells
}

/**
 * Keeps the sticky offsets of stacked pinned columns equal to the widths the
 * columns are drawn at. Under automatic table layout a column is as wide as
 * its content and the spare room make it, whatever its size says, so the
 * widths are watched on the page and the offsets written as CSS variables on
 * the scroll surface (see `getPinOffsetVars`): a column that changes width
 * re-renders nothing. The observer reports before the browser paints, so no
 * layout is forced to read a width. Only the columns that another pinned
 * column stacks on are watched, and none when each side has at most one.
 */
export function usePinnedOffsets<TData extends RowData>(
  table: DataTableInstance<TData>,
  surfaceRef: React.RefObject<HTMLElement | null>,
  tableRef: React.RefObject<HTMLTableElement | null>,
  enabled: boolean
) {
  const observerRef = React.useRef<ResizeObserver | null>(null)
  const cellsRef = React.useRef<Map<string, HTMLTableCellElement>>(new Map())
  const widthsRef = React.useRef<Map<string, number>>(new Map())
  const written = React.useRef<Record<string, string>>({})

  const write = React.useCallback(() => {
    const surface = surfaceRef.current
    if (!surface) return
    const vars =
      cellsRef.current.size > 0
        ? getPinOffsetVars(table, widthsRef.current)
        : {}
    written.current = setColumnGrowVars(surface, vars, written.current)
  }, [table, surfaceRef])

  // Every render: which columns are pinned, shown and in what order lives in
  // table state.
  React.useLayoutEffect(() => {
    const el = tableRef.current
    if (!el || typeof ResizeObserver === "undefined") return
    const ids = enabled
      ? [
          ...table.getStartVisibleLeafColumns().slice(0, -1),
          ...table.getEndVisibleLeafColumns().slice(1),
        ].map((column) => column.id)
      : []
    if (ids.length === 0 && cellsRef.current.size === 0) return

    observerRef.current ??= new ResizeObserver((entries) => {
      for (const { target, borderBoxSize } of entries) {
        const id = target.getAttribute(COLUMN)
        const width = borderBoxSize[0]?.inlineSize ?? 0
        // A cell that left the page, or sits in a hidden tab, reports 0.
        if (id && width > 0) widthsRef.current.set(id, width)
      }
      write()
    })
    const observer = observerRef.current
    const previous = cellsRef.current
    const next = findColumnCells(el, ids, previous)
    for (const [id, cell] of previous) {
      if (next.get(id) !== cell) observer.unobserve(cell)
      if (!next.has(id)) widthsRef.current.delete(id)
    }
    for (const [id, cell] of next) {
      // The whole cell: a change of its padding alone moves the next column.
      if (previous.get(id) !== cell) {
        observer.observe(cell, { box: "border-box" })
      }
    }
    cellsRef.current = next
    write()
  })

  React.useLayoutEffect(
    () => () => {
      observerRef.current?.disconnect()
      observerRef.current = null
      cellsRef.current = new Map()
    },
    []
  )
}
