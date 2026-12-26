"use client"
"use no memo"

import * as React from "react"

/**
 * The id of this table's own screen-reader instructions for rows dragged by
 * themselves (`rowDragMode: "row"`), or null outside row mode. The cells of a
 * draggable row point at it, since the focus is on a cell, never on the row.
 * It is the table's own, so a table in row mode next to a table with handles
 * in one `DataTableDndProvider` still describes its own keys (the handles use
 * the drag context's shared instructions).
 */
export const RowDragDescriptionContext = React.createContext<string | null>(
  null
)

/** The hidden text that {@link RowDragDescriptionContext} points at. */
export function RowDragDescription({ id, text }: { id: string; text: string }) {
  return (
    <span id={id} hidden>
      {text}
    </span>
  )
}
