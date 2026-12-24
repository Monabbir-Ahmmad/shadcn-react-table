"use client"
"use no memo"

import type { RowData } from "@tanstack/react-table"
import * as React from "react"

import type { DataTableColumnDef } from "../core/table-types"
import type { DataTableInstance } from "../core/types"
import {
  findFirstDataColumnId,
  getColumnDefId,
} from "../helpers/first-data-column"
import { flattenLeafColumns } from "../helpers/flatten-leaf-columns"
import {
  getColumnDefMinWidth,
  getColumnDefPreferredWidth,
  getInlineExpandAllWidth,
  isDataColumnDef,
  type HeaderControlsOptions,
} from "../helpers/header-controls"
import { useTreeColumnId } from "./use-tree-column-id"

interface UseSizedColumnsParams<TData extends RowData> {
  /** The table, once it is built. */
  tableRef: React.RefObject<DataTableInstance<TData> | null>
  columns: readonly DataTableColumnDef<TData, unknown>[]
  headerControlsOptions: HeaderControlsOptions
  /** `defaultColumn.size` / `defaultColumn.minSize`. */
  defaultSize: number
  defaultMinSize: number
  /** The column visibility that the first render starts with. */
  initialVisibility: Record<string, boolean> | undefined
  /** Whether the columns keep their sizes, instead of the browser laying them
   *  out by their content. */
  hasFixedWidths: boolean
}

/**
 * The column defs, with each data column sized so its header controls are never
 * clipped. Under `table-layout: fixed` a `<th>` is pinned to `getSize()` and
 * clips overflow, and CSS `min-width` is ignored, so the drag grip / actions /
 * filter button (all shrink-0) would be hidden behind a long label or a small
 * size.
 *  - minSize: a hard floor (controls + a sliver of label) that raises
 *    `getSize()` and stops the resize drag; the label truncates past it.
 *  - size: the at-rest default, widened to fit the full header so nothing is
 *    truncated until the user drags narrower; only when no size was pinned.
 * The defs are changed before the table is built, not the built columns after,
 * so the server and the browser start from the same size vars.
 */
export function useSizedColumns<TData extends RowData>({
  tableRef,
  columns,
  headerControlsOptions,
  defaultSize,
  defaultMinSize,
  initialVisibility,
  hasFixedWidths,
}: UseSizedColumnsParams<TData>): DataTableColumnDef<TData, unknown>[] {
  // With the inline chevron, the tree column is the first visible data column
  // of the column order, and its header holds the expand-all button. The defs
  // below give that one column the room of the button, in its `minSize` and
  // its default `size`. It follows the table when the order, the visibility
  // or the grouping make another column the first one. The table is built
  // from these defs, so its first render starts from the first column of the
  // defs that is not hidden, and React checks the table's own answer once it
  // is committed and whenever the table changes (a column order or a grouping
  // that moves another column first is found then). A table without the inline
  // chevron has no use for it.
  // Pinning does not move it: a pinned column is drawn first, but the tree
  // stays in the column that is first in the order.
  const [firstRenderTreeColumnId] = React.useState(() =>
    findFirstDataColumnId(
      flattenLeafColumns(columns)
        .map(getColumnDefId)
        .filter(
          (id): id is string => id != null && initialVisibility?.[id] !== false
        )
    )
  )
  const treeColumnId = useTreeColumnId(
    tableRef,
    headerControlsOptions.isExpanderInline,
    firstRenderTreeColumnId
  )

  return React.useMemo(() => {
    const sizeDef = (
      def: DataTableColumnDef<TData, unknown>,
      isGrouped = false
    ): DataTableColumnDef<TData, unknown> => {
      const group = (def as { columns?: DataTableColumnDef<TData, unknown>[] })
        .columns
      if (Array.isArray(group)) {
        // A header group keeps its def unless a column inside it is sized.
        const children = group.map((child) => sizeDef(child, true))
        return children.some((child, i) => child !== group[i])
          ? { ...def, columns: children }
          : def
      }
      const isTreeColumn =
        treeColumnId !== undefined && getColumnDefId(def) === treeColumnId
      if (
        !isTreeColumn &&
        // Where the browser lays the columns out by their content, it never
        // clips a header, so the columns of a header group are left alone.
        ((isGrouped && !hasFixedWidths) || !isDataColumnDef(def))
      ) {
        return def
      }
      const expandAll = isTreeColumn
        ? getInlineExpandAllWidth(headerControlsOptions)
        : 0
      // The own `minSize` of a def wins over the one of `defaultColumn`, and
      // every def sized here gets one, so read that one here.
      const minSize = Math.max(
        def.minSize ?? defaultMinSize,
        getColumnDefMinWidth(def, headerControlsOptions) + expandAll
      )
      // A column with no data accessor keeps its own default size.
      if (!isDataColumnDef(def)) return { ...def, minSize }
      const size =
        def.size != null
          ? def.size
          : Math.max(
              defaultSize,
              getColumnDefPreferredWidth(def, headerControlsOptions) + expandAll
            )
      return { ...def, minSize, size }
    }
    return columns.map((def) => sizeDef(def))
  }, [
    columns,
    headerControlsOptions,
    defaultSize,
    defaultMinSize,
    treeColumnId,
    hasFixedWidths,
  ])
}
