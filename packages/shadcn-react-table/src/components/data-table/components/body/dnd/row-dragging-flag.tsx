"use client"
"use no memo"

import { useDndContext } from "@dnd-kit/core"
import * as React from "react"

/**
 * Keeps `flagRef` true while a row of this table is being dragged, and false
 * otherwise, including once it is unmounted (the row mode ended). It follows
 * the drag state of the context, not the start and end events: dnd-kit sends
 * no end event for a drag that was over before the table drew it. Renders
 * inside the drag context the rows use, like `DraggedRowTracker`.
 */
export function RowDraggingFlag({
  tableKey,
  flagRef,
}: {
  tableKey: string | null
  flagRef: React.RefObject<boolean>
}) {
  const { active } = useDndContext()
  const data = active?.data.current as
    { type?: string; tableKey?: string | null } | undefined
  const isDragging =
    data?.type === "row" && (data.tableKey ?? null) === tableKey
  React.useLayoutEffect(() => {
    flagRef.current = isDragging
    return () => {
      flagRef.current = false
    }
  }, [flagRef, isDragging])
  return null
}
