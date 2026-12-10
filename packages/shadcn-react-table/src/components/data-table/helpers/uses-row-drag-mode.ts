import type { RowData } from "@tanstack/react-table"

import { dt } from "../core/internal"
import type { DataTableInstance } from "../core/types"

/** Whether a press on a row starts its drag (`rowDragMode: "row"`). This
 *  needs row ordering or row dragging to be on. */
export function usesRowDragMode<TData extends RowData>(
  table: DataTableInstance<TData>
) {
  const options = dt(table)
  return (
    options.rowDragMode === "row" &&
    (options.enableRowOrdering || options.enableRowDragging)
  )
}
