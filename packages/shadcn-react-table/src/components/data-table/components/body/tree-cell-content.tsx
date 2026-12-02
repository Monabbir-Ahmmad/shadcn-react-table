"use client"

import type { RowData } from "@tanstack/react-table"
import * as React from "react"

import { cn } from "@workspace/ui/lib/utils"

import { dt } from "../../core/internal"
import type { DataTableRow } from "../../core/table-types"
import type { DataTableInstance } from "../../core/types"
import {
  rowHasInlineExpander,
  rowHoldsAriaExpanded,
} from "../../helpers/first-data-column"
import {
  INLINE_LEVEL_WIDTH_REM,
  PLAIN_LEVEL_WIDTH_REM,
} from "../../helpers/tree-inset"
import { RowExpandButton } from "../../injected-columns/expand-column"

type TreeCellContentProps<TData extends RowData> = {
  row: DataTableRow<TData>
  table: DataTableInstance<TData>
  children: React.ReactNode
}

/**
 * Content of the tree column (the first data column) of a tree row: the
 * indentation by depth, a guide line per depth level (`enableTreeGuides`,
 * full row height, drawn in the cell) and the chevron inside the cell
 * (`positionExpandColumn: "inline"`). On a leaf the chevron slot stays
 * empty, so the names line up.
 */
export function TreeCellContent<TData extends RowData>({
  row,
  table,
  children,
}: TreeCellContentProps<TData>) {
  const { enableTreeGuides, icons, localization } = dt(table)
  // A group row has its own chevron, so it is indented as in a plain tree.
  const isExpanderInline = rowHasInlineExpander(table, row)
  if (row.depth === 0 && !isExpanderInline) return children
  const levelWidth = isExpanderInline
    ? INLINE_LEVEL_WIDTH_REM
    : PLAIN_LEVEL_WIDTH_REM

  return (
    <>
      {enableTreeGuides && row.depth > 0 && (
        // Positioned absolutely with no left offset, the guides stay where
        // the content starts (after the cell padding, whatever it is) and
        // span the height of the cell.
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 flex"
        >
          {Array.from({ length: row.depth }, (_, level) => (
            <span
              key={level}
              className="h-full border-s border-border"
              style={{ width: `${levelWidth}rem` }}
            />
          ))}
        </span>
      )}
      <span
        className={cn("flex items-center", isExpanderInline && "gap-2")}
        style={{ paddingInlineStart: `${row.depth * levelWidth}rem` }}
      >
        {isExpanderInline && (
          <span className="flex size-6 shrink-0 items-center justify-center">
            <RowExpandButton
              row={row}
              localization={localization}
              icons={icons}
              isTreeToggle
              ariaExpandedOnRow={rowHoldsAriaExpanded(table, row)}
            />
          </span>
        )}
        {children}
      </span>
    </>
  )
}
