"use client"
"use no memo"

import { flexRender, type RowData } from "@tanstack/react-table"
import * as React from "react"

import { Button } from "@workspace/ui/components/button"

import { NON_DATA_COLUMN_IDS } from "../../core/constants"
import type { DataTableInstance } from "../../core/types"
import { SUBSTRING_MODES } from "../../fns/filter-fns"
import { getEffectiveMode } from "../../helpers/effective-filter-mode"
import { stopPropagation } from "../../helpers/stop-propagation"
import { DataTableBodyCellContent } from "../editing/data-table-edit-cell"
import { Highlight } from "./highlight"
import type { DataTableCell } from "../../core/table-types"
import { dt } from "../../core/internal"
import type { DataTableLocalization } from "../../core/localization"

/** Table state every cell reads, taken once per body render rather than per
 *  cell (reading the state costs a few microseconds, times every cell). */
export interface CellRenderState {
  isGrouping: boolean
  /** The search text to mark in cells, or null when none is marked. */
  searchQuery: string | null
  /** The columns the search covers. Empty when there is no `searchQuery`. */
  searchedColumnIds: ReadonlySet<string>
}

const NO_COLUMNS: ReadonlySet<string> = new Set()

export function useCellRenderState<TData extends RowData>(
  table: DataTableInstance<TData>
): CellRenderState {
  const { grouping, globalFilter } = table.getState()
  const searchQuery =
    typeof globalFilter === "string" &&
    globalFilter.length > 0 &&
    dt(table).enableFilterMatchHighlighting &&
    SUBSTRING_MODES.has(dt(table).globalFilterMode)
      ? globalFilter
      : null

  // `getCanGlobalFilter` looks through the rows for a value, all of them when
  // the column has none. So columns without data are not asked, and the answers
  // are kept while the rows scroll.
  const isSearching = searchQuery !== null
  const rows = table.getCoreRowModel()
  const columns = table.getVisibleLeafColumns()
  const { enableFilters, enableGlobalFilter, getColumnCanGlobalFilter } =
    table.options
  const searchedColumnIds = React.useMemo(
    () =>
      isSearching
        ? new Set(
            columns
              .filter(
                (column) => column.accessorFn && column.getCanGlobalFilter()
              )
              .map((column) => column.id)
          )
        : NO_COLUMNS,
    // The options and the rows are what `getCanGlobalFilter` reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      isSearching,
      columns,
      rows,
      enableFilters,
      enableGlobalFilter,
      getColumnCanGlobalFilter,
    ]
  )

  return {
    // The `grouping` state outlives `enableGrouping` (switched off, or saved
    // state restored without it), but then no row is grouped.
    isGrouping: dt(table).enableGrouping && grouping.length > 0,
    searchQuery,
    searchedColumnIds,
  }
}

/**
 * Resolves a body cell's content, handling grouped / aggregated / placeholder
 * cells and falling back to the highlight-aware value renderer.
 */
export function renderBodyCell<TData extends RowData>(
  cell: DataTableCell<TData, unknown>,
  table: DataTableInstance<TData>,
  enableHighlight: boolean,
  columnsWithCustomCell: ReadonlySet<string>,
  localization: DataTableInstance<TData>["dataTable"]["localization"],
  shared: CellRenderState
): React.ReactNode {
  const { row, column } = cell
  const icons = dt(table).icons
  const meta = column.columnDef.meta

  // Grouped/aggregated/placeholder cells are a grouping concept. Tree data
  // (getSubRows) also marks parent rows' cells as "aggregated", which would
  // bypass normal cell rendering (e.g. the expand chevron). Only take these
  // branches when grouping is actually active.
  const { isGrouping } = shared

  if (isGrouping && cell.getIsGrouped()) {
    return (
      <Button
        variant="ghost"
        size="sm"
        aria-label={localization.toggleRowExpanded}
        aria-expanded={row.getIsExpanded()}
        onClick={(event) => {
          stopPropagation(event)
          row.getToggleExpandedHandler()()
        }}
        onDoubleClick={stopPropagation}
        // Nesting indent: a margin, so the button keeps its own padding.
        style={{ marginInlineStart: `${row.depth * 1}rem` }}
      >
        {row.getIsExpanded() ? (
          <icons.expanded />
        ) : (
          <icons.collapsed className="rtl:rotate-180" />
        )}
        <span className="font-medium">
          {meta?.renderGroupedCell
            ? meta.renderGroupedCell({ cell, row, column, table })
            : flexRender(column.columnDef.cell, {
                ...cell.getContext(),
                table,
                // As in any other cell: a custom cell places the value with it.
                renderedCellValue: cell.getValue() as React.ReactNode,
              })}
        </span>
        <span className="text-xs text-muted-foreground">
          ({row.subRows.length})
        </span>
      </Button>
    )
  }

  if (isGrouping && cell.getIsAggregated()) {
    if (meta?.renderAggregatedCell) {
      return meta.renderAggregatedCell({ cell, row, column, table })
    }
    return flexRender(
      column.columnDef.aggregatedCell ?? column.columnDef.cell,
      { ...cell.getContext(), table }
    )
  }

  if (isGrouping && cell.getIsPlaceholder()) {
    return meta?.renderPlaceholderCell
      ? meta.renderPlaceholderCell({ cell, row, column, table })
      : null
  }

  // A group row is synthetic: its `original` is its first leaf's. In TanStack v9 a data column with
  // no aggregation function ("auto" finding none, or no accessor) is neither aggregated nor a
  // placeholder there, so falling through would draw that leaf's values on the group's own row.
  // The injected columns (select, expand, actions…) still render: they act on the group itself.
  if (isGrouping && row.getIsGrouped() && !NON_DATA_COLUMN_IDS.has(column.id)) {
    return meta?.renderAggregatedCell
      ? meta.renderAggregatedCell({ cell, row, column, table })
      : null
  }

  return (
    <DataTableBodyCellContent
      cell={cell}
      table={table}
      fallback={renderCellContent(
        cell,
        table,
        enableHighlight,
        columnsWithCustomCell,
        shared
      )}
    />
  )
}

/**
 * Renders a cell's value with its matches to an active string substring filter
 * or the global search marked. A column with no custom cell shows it as is; a
 * custom cell gets it as `renderedCellValue` (MRT parity) to place itself.
 */
function renderCellContent<TData extends RowData>(
  cell: DataTableCell<TData, unknown>,
  table: DataTableInstance<TData>,
  enableHighlight: boolean,
  columnsWithCustomCell: ReadonlySet<string>,
  shared: CellRenderState
): React.ReactNode {
  const { column } = cell
  const value = cell.getValue()
  const canHighlight =
    enableHighlight &&
    column.columnDef.meta?.enableFilterMatchHighlighting !== false &&
    (typeof value === "string" || typeof value === "number")
  const query = canHighlight ? resolveHighlightQuery(cell, table, shared) : null
  const highlighted = query ? (
    <Highlight text={String(value)} query={query} />
  ) : null

  if (highlighted && !columnsWithCustomCell.has(column.id)) return highlighted

  return flexRender(column.columnDef.cell, {
    ...cell.getContext(),
    table,
    renderedCellValue: highlighted ?? (value as React.ReactNode),
  })
}

/** The active highlight query for a cell: its column filter, else the global
 *  search when it covers the column. */
function resolveHighlightQuery<TData extends RowData>(
  cell: DataTableCell<TData, unknown>,
  table: DataTableInstance<TData>,
  { searchQuery, searchedColumnIds }: CellRenderState
): string | null {
  const filterValue = cell.column.getFilterValue()
  if (
    typeof filterValue === "string" &&
    filterValue.length > 0 &&
    SUBSTRING_MODES.has(getEffectiveMode(cell.column, table))
  ) {
    return filterValue
  }
  return searchQuery && searchedColumnIds.has(cell.column.id)
    ? searchQuery
    : null
}

/**
 * The table's default `aggregatedCell`: several aggregations
 * (`aggregationFn: ["sum", "mean"]`) show each result with its label;
 * a single one shows its value, as TanStack's default does.
 */
export function DefaultAggregatedCell<TData extends RowData>({
  getValue,
  column,
  table,
}: {
  getValue: () => unknown
  column: { columnDef: { aggregationFn?: unknown } }
  table: unknown
}): React.ReactNode {
  const value = getValue()
  if (Array.isArray(column.columnDef.aggregationFn)) {
    return (
      <AggregationResults
        value={value}
        localization={dt(table as DataTableInstance<TData>).localization}
      />
    )
  }
  return (value as { toString?: () => string } | null)?.toString?.() ?? null
}

/** "Sum 4,000 · Mean 2,000": each aggregation's label and value. */
function AggregationResults({
  value,
  localization,
}: {
  value: unknown
  localization: DataTableLocalization
}) {
  if (value == null || typeof value !== "object")
    return <>{String(value ?? "")}</>
  const format = (result: unknown): string =>
    typeof result === "number"
      ? result.toLocaleString(localization.language)
      : Array.isArray(result)
        ? result.map(format).join(" – ")
        : String(result ?? "")
  return (
    <span className="inline-flex flex-wrap gap-x-3">
      {Object.entries(value).map(([name, result]) => (
        <span key={name}>
          <span className="text-muted-foreground">
            {localization.aggregationFns?.[name] ?? name}
          </span>{" "}
          <span className="font-medium tabular-nums">{format(result)}</span>
        </span>
      ))}
    </span>
  )
}
