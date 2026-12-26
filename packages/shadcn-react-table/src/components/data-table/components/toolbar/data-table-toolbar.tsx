"use client"
"use no memo"

import type { RowData } from "@tanstack/react-table"
import * as React from "react"

import type { DataTableInstance } from "../../core/types"
import { DataTableFilterPanelContent } from "../menus/data-table-filter-panel"
import {
  DataTableAdvancedFilterToggleContent,
  DataTableDensityToggleContent,
  DataTableFilterToggleContent,
  DataTableFullscreenToggleContent,
} from "./controls"
import { DataTableGlobalFilterContent } from "./data-table-global-filter"
import { DataTableViewOptionsContent } from "./data-table-view-options"
import { dt } from "../../core/internal"
import {
  isEditingOrCreating,
  MOTION_TIMING_CLASS,
  useAnimationsActive,
} from "../../core/motion"
import { hasFilterableColumn } from "../../helpers/grid-rows"
import { getSlotProps, mergeProps } from "../../helpers/slot-props"
import { useLayoutGlide } from "../../hooks/use-layout-glide"
import { ownLayoutPart } from "../region"

/**
 * Glides the toolbar's two item groups. Renders nothing; it sits before the
 * toolbar so its insertion effect reads the items before React updates them
 * (see `useLayoutGlide`).
 */
function ToolbarGlide({
  start,
  actions,
  active,
  signal,
}: {
  start: React.RefObject<HTMLDivElement | null>
  actions: React.RefObject<HTMLDivElement | null>
  active: boolean
  signal: unknown[]
}) {
  useLayoutGlide(start, active, signal)
  useLayoutGlide(actions, active, signal)
  return null
}

interface DataTableToolbarProps<TData extends RowData> {
  table: DataTableInstance<TData>
  /** Optional ref forwarded to the toolbar root. Defaults to the instance's
   *  `topToolbarRef` when rendered by `DataTable`. */
  toolbarRef?: React.Ref<HTMLDivElement>
  /** Optional ref forwarded to the global-search input. Defaults to the
   *  instance's `searchInputRef` when rendered by `DataTable`. */
  searchInputRef?: React.RefObject<HTMLInputElement | null>
}

/**
 * Top toolbar. Left region: title slot + consumer toolbar actions. Right
 * region: the MRT-ordered icon cluster (global search → filters funnel →
 * column visibility → density → full screen). `DataTable` draws it inside a
 * region, which follows the table state for it.
 */
export function DataTableToolbarContent<TData extends RowData>({
  table,
  toolbarRef,
  searchInputRef,
}: DataTableToolbarProps<TData>) {
  const {
    title,
    renderTopToolbarCustomActions,
    renderToolbarInternalActions,
    enableToolbarInternalActions,
    enableGlobalFilter,
    positionGlobalFilter,
    enableColumnFilters,
    columnFilterDisplayMode,
    enableAdvancedFilter,
    enableColumnActions,
    enableDensityToggle,
    enableFullscreenToggle,
    enableAnimations,
  } = dt(table)
  const startRef = React.useRef<HTMLDivElement>(null)
  const actionsRef = React.useRef<HTMLDivElement>(null)
  // Still while a cell or row is edited or created, as the rows are.
  const active =
    useAnimationsActive(enableAnimations) &&
    !isEditingOrCreating(table.getState())

  const showGlobalFilter = enableGlobalFilter && positionGlobalFilter !== "none"
  const showFilterToggle =
    enableColumnFilters &&
    hasFilterableColumn(table) &&
    columnFilterDisplayMode === "subheader"

  return (
    <>
      <ToolbarGlide
        start={startRef}
        actions={actionsRef}
        active={active}
        // What adds or removes an item: the buttons slide when an item comes
        // or goes. Not the search box: its own slide pushes them aside.
        signal={[
          showGlobalFilter,
          positionGlobalFilter,
          title != null,
          showFilterToggle,
          enableAdvancedFilter,
          enableColumnActions,
          enableDensityToggle,
          enableFullscreenToggle,
          enableToolbarInternalActions,
          renderToolbarInternalActions != null,
        ]}
      />
      <div
        {...mergeProps(
          {
            ref: toolbarRef,
            "data-slot": "data-table-toolbar",
            className: `flex items-start justify-between gap-3 p-(--dt-toolbar-p) transition-[padding] ${MOTION_TIMING_CLASS}`,
          } as React.ComponentProps<"div">,
          getSlotProps(table, "topToolbar", {})
        )}
      >
        <div
          ref={startRef}
          className="relative flex min-h-9 flex-1 flex-wrap items-center gap-2"
        >
          {showGlobalFilter && positionGlobalFilter === "left" && (
            <DataTableGlobalFilterContent
              table={table}
              searchInputRef={searchInputRef}
            />
          )}
          {title != null && (
            <div className="text-sm font-semibold">{title}</div>
          )}
          {renderTopToolbarCustomActions?.({ table })}
        </div>

        {enableToolbarInternalActions && (
          <div
            ref={actionsRef}
            data-slot="data-table-toolbar-actions"
            className="relative flex shrink-0 items-center gap-1.5"
          >
            {renderToolbarInternalActions ? (
              renderToolbarInternalActions({ table })
            ) : (
              <>
                {showGlobalFilter && positionGlobalFilter === "right" && (
                  <DataTableGlobalFilterContent
                    table={table}
                    searchInputRef={searchInputRef}
                  />
                )}
                {showFilterToggle && (
                  <DataTableFilterToggleContent table={table} />
                )}
                {enableAdvancedFilter && (
                  <DataTableAdvancedFilterToggleContent table={table} />
                )}
                {enableColumnActions && (
                  <DataTableViewOptionsContent table={table} />
                )}
                {enableDensityToggle && (
                  <DataTableDensityToggleContent table={table} />
                )}
                {enableFullscreenToggle && (
                  <DataTableFullscreenToggleContent table={table} />
                )}
              </>
            )}
          </div>
        )}
      </div>
      {enableAdvancedFilter && <DataTableFilterPanelContent table={table} />}
    </>
  )
}

/**
 * The top toolbar for your own layout. It follows the table state by itself,
 * as it does inside `DataTable` (see `ownLayoutPart`).
 */
export const DataTableToolbar = ownLayoutPart(DataTableToolbarContent)
