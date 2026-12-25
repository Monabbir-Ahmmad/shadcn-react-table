"use client"
"use no memo"

import type * as React from "react"

import type { RowData } from "@tanstack/react-table"

import { cn } from "@workspace/ui/lib/utils"

import type { DataTableInstance } from "../../core/types"
import { DataTablePagination } from "./data-table-pagination"
import { dt } from "../../core/internal"
import { MOTION_TIMING_CLASS } from "../../core/motion"
import { getSlotProps, mergeProps } from "../../helpers/slot-props"
import { useRegionState } from "../region"

interface DataTableBottomToolbarProps<TData extends RowData> {
  table: DataTableInstance<TData>
}

/**
 * The bottom toolbar region. Honors a `renderBottomToolbar` override; otherwise
 * lays out optional custom actions alongside the bottom pagination control,
 * rendering nothing when neither is present. `DataTable` draws it inside a
 * region, which follows the table state for it.
 */
export function DataTableBottomToolbarContent<TData extends RowData>({
  table,
}: DataTableBottomToolbarProps<TData>) {
  const {
    enableBottomToolbar,
    enablePagination,
    positionPagination,
    renderBottomToolbar,
    renderBottomToolbarCustomActions,
    refs,
  } = dt(table)

  if (renderBottomToolbar) return <>{renderBottomToolbar({ table })}</>
  if (!enableBottomToolbar) return null

  const customActions = renderBottomToolbarCustomActions?.({ table })
  const showBottomPagination =
    enablePagination &&
    (positionPagination === "bottom" || positionPagination === "both")
  const pagination = showBottomPagination ? (
    <DataTablePagination table={table} />
  ) : null

  if (customActions == null && pagination == null) return null

  return (
    <div
      {...mergeProps(
        {
          // Forwarding the exposed DOM ref object as a JSX ref.
          ref: refs.bottomToolbarRef,
          "data-slot": "data-table-bottom-toolbar",
          className: cn(
            customActions != null &&
              "flex flex-wrap items-center justify-between gap-4"
          ),
        } as React.ComponentProps<"div">,
        getSlotProps(table, "bottomToolbar", {})
      )}
    >
      {customActions != null ? (
        <>
          <div
            className={cn(
              "flex items-center gap-2 py-(--dt-toolbar-p) ps-(--dt-toolbar-p) transition-[padding]",
              MOTION_TIMING_CLASS
            )}
          >
            {customActions}
          </div>
          {pagination && <div className="flex-1">{pagination}</div>}
        </>
      ) : (
        pagination
      )}
    </div>
  )
}

/**
 * The bottom toolbar for your own layout. It follows the table state by
 * itself, as it does inside `DataTable` (see `useRegionState`).
 */
export function DataTableBottomToolbar<TData extends RowData>(
  props: DataTableBottomToolbarProps<TData>
) {
  useRegionState(props.table)
  return <DataTableBottomToolbarContent {...props} />
}
