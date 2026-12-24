"use client"

import {
  SortableContext,
  verticalListSortingStrategy,
  type SortingStrategy,
} from "@dnd-kit/sortable"
import { type RowData } from "@tanstack/react-table"
import type { Virtualizer } from "@tanstack/react-virtual"
import * as React from "react"

import { TableBody, TableCell, TableRow } from "@workspace/ui/components/table"
import { cn } from "@workspace/ui/lib/utils"

import {
  ALIGN_CELL,
  BODY_CELL_CLASS,
  CELL_PADDING_Y,
} from "../../core/constants"
import type { DataTableInstance } from "../../core/types"
import { getPinSide } from "../../helpers/column-pinning"
import { getHasColumnSpans, getRowColSpans } from "../../helpers/column-spans"
import { getFirstDataColumnId } from "../../helpers/first-data-column"
import { usesRowDragMode } from "../../helpers/uses-row-drag-mode"
import { canDropRowOn } from "../../helpers/can-drop-row"
import { getHeaderRowCount } from "../../helpers/grid-rows"
import { resolveRowHeight } from "../../helpers/resolve-row-height"
import type {
  VirtualHeaderLayout,
  VirtualRowItem,
  WithColumnSpacers,
  WithHeaderSpacers,
} from "../../hooks/use-table-virtualizers"
import {
  getColumnDragStyle,
  getColumnPinningClass,
  getColumnPinningStyle,
  getRowPinningClass,
  getWidthStyle,
} from "../../utils/column-styles"
import { DataTableCreateRow } from "../editing/data-table-create-row"
import { DataTableBodyRow, RowDragDescriptionContext } from "./dnd"
import { MemoRow } from "./memo-row"
import { getSlotProps, mergeProps } from "../../helpers/slot-props"
import { RowStateHubContext, useRowStateHub } from "./row-state-hub"
import { getUiState } from "../../core/ui-state"
import { getCellRenderState, renderBodyCell } from "./render-body-cell"
import { SkeletonBar, SkeletonRows } from "./skeleton-rows"
import { TreeCellContent } from "./tree-cell-content"
import type {
  DataTableCell,
  DataTableColumn,
  DataTableRow,
} from "../../core/table-types"
import { dt } from "../../core/internal"
import { useDndId } from "../../core/dnd-scope"

/**
 * A body cell that spans several columns (TanStack's cell spanning, set with
 * a column's `spanColumns`).
 */
interface CellSpan<TData extends RowData> {
  /** How many columns the cell spans. */
  columns: number
  /** The last column the cell spans. */
  lastColumn: DataTableColumn<TData, unknown>
  /** How many of those columns are rendered. Fewer than `columns` when
   *  column virtualization cuts the span. */
  rendered: number
  /** The width of the rendered part. Set only when the span is cut. */
  widthStyle?: React.CSSProperties
  /** The key for the second part of a span that a custom range extractor
   *  split in two. The first part keeps the key of the cell. */
  key?: string
}

// In row mode a row is dropped onto another row, not between two rows. The
// default sorting strategy would slide the rows between the dragged row and
// the target out of the way, but the drop target is found from where the
// rows really are.
const keepRowsInPlace: SortingStrategy = () => null

// Table-instance members scoped to single rows (handled by `rowDeps`), event
// handlers (read through a ref), and the refs object (new every render).
const ROW_SCOPED_KEYS = new Set([
  "editingCell",
  "editingRowId",
  "rowDraft",
  "isCreating",
  "onRowClick",
  "onRowDoubleClick",
  "onCellClick",
  "onCellDoubleClick",
  // Read live while a row is dragged, so a new function does not draw the
  // rows again.
  "canDropRow",
  // Drop callbacks, read by the drag handlers outside the rows.
  "onRowOrderChange",
  "onRowDropRefused",
  "onRowDragEnd",
  "refs",
  // Rows take their padding from a CSS variable on the table root.
  "density",
  "setDensity",
])

// State scoped to single rows (selection) or not rendered by rows at all
// (the in-progress resize, during which the body is frozen anyway).
const ROW_SCOPED_STATE = new Set([
  "density",
  "rowSelection",
  "columnSizingInfo",
  "editingCell",
  "editingRowId",
  "rowDraft",
  "isCreating",
])

interface DataTableBodyProps<TData extends RowData> {
  table: DataTableInstance<TData>
  rowVirtualizer: Virtualizer<HTMLDivElement, HTMLTableRowElement>
  virtualItems: VirtualRowItem<TData>[]
  virtualColumns: { index: number }[]
  withColumnSpacers: WithColumnSpacers
  // Lays out the cells that span columns when columns are virtualized.
  withHeaderSpacers: WithHeaderSpacers
}

/**
 * The table `<tbody>`: the optional inline create-row, then either skeleton
 * rows (initial load), the virtualized window, the normal (sortable) rows, or
 * the empty-state row. Owns per-row / per-cell rendering, tree indentation, and
 * expanded detail panels.
 */
/** Whether a column filter, the search or the advanced filter is active
 *  (then an empty body means "no results", not "no records"). */
function isFiltered<TData extends RowData>(table: DataTableInstance<TData>) {
  const state = table.getState()
  return (
    state.columnFilters.length > 0 ||
    !!state.globalFilter ||
    state.advancedFilter.rules.length > 0
  )
}

export function DataTableBody<TData extends RowData>({
  table,
  rowVirtualizer,
  virtualItems,
  virtualColumns,
  withColumnSpacers,
  withHeaderSpacers,
}: DataTableBodyProps<TData>) {
  const {
    enableKeyboardNavigation,
    enableFilterMatchHighlighting,
    columnsWithCustomCell,
    enableColumnResizing,
    enableColumnOrdering,
    enableColumnVirtualization,
    enableRowVirtualization,
    enableRowOrdering,
    getRowCanDrag,
    enableRowDragging,
    renderDetailPanel,
    onRowClick,
    onRowDoubleClick,
    onCellClick,
    onCellDoubleClick,
    renderEmpty,
    enablePagination,
    showSkeletons,
    showSkeletonsOverRows,
    localization,
    rowHeight,
    getRowHeight,
    enableRowSelection,
    getCanEditRow,
  } = dt(table)
  const isGrid = enableKeyboardNavigation
  // Rows dragged by themselves are described on their cells, which hold the
  // focus (see RowDragDescriptionContext).
  const rowDragDescriptionId = React.useContext(RowDragDescriptionContext)
  const rowStateHub = useRowStateHub(table.store, () => {
    const { rowSelection, rowDraft, editingCell, editingRowId } =
      table.getState()
    return [rowSelection, rowDraft, editingCell, editingRowId]
  })
  const headerRowCount = getHeaderRowCount(table)

  // Event handlers read the latest options, so a row that skipped re-rendering
  // still calls the consumer's current (often inline) callback.
  const latest = React.useRef(dt(table))
  React.useLayoutEffect(() => {
    latest.current = dt(table)
  })

  // What every row reads: table options and state, except the parts scoped to
  // single rows (selection, editing) and the click handlers read through
  // `latest`. A change here re-renders every row (see MemoRow).
  const tableDeps = [
    ...Object.entries(dt(table))
      .filter(([key]) => !ROW_SCOPED_KEYS.has(key))
      .map(([, value]) => value),
    ...Object.entries(table.getState())
      .filter(([key]) => !ROW_SCOPED_STATE.has(key))
      .map(([, value]) => value),
    !!onRowClick,
    !!onRowDoubleClick,
    !!onCellClick,
    !!onCellDoubleClick,
    table.options.data,
    table.options.columns,
    // Options that change which cells are spanned.
    table.options.enableCellSpanning,
    table.options.groupedColumnMode,
    table.options.keepPinnedRows,
    headerRowCount,
    virtualColumns.map((vc) => vc.index).join(),
    // App values that cells read. Its entries, not the object, which is often
    // written inline.
    ...Object.entries(table.options.meta ?? {}).flat(),
  ]
  // What the per-row functions answer for a row: it redraws when it gains or
  // loses its chevron, its checkbox or its editing. The functions are often
  // inline, so they are not table-wide inputs.
  const rowAnswers = (row: DataTableRow<TData>) => [
    row.getCanExpand(),
    row.getCanSelect(),
    getCanEditRow(row),
  ]
  /** What only this row reads. */
  // The state rows subscribe to themselves (the body does not re-render for
  // it): selection and inline editing. Read live, since it runs on store
  // changes; kept cheap, since it runs for every row on each change.
  const rowState = (row: DataTableRow<TData>) => {
    const { editingCell, editingRowId, rowDraft } = getUiState(table)
    const hasSubRows = row.subRows.length > 0
    return [
      row.getIsSelected(),
      hasSubRows && row.getIsSomeSelected(),
      hasSubRows && row.getIsAllSubRowsSelected(),
      editingCell?.rowId === row.id ? editingCell.columnId : null,
      editingRowId === row.id ? rowDraft : null,
    ]
  }

  const padding = CELL_PADDING_Y
  // Changes to it re-render the body, so rows always see the current value.
  const cellRenderState = getCellRenderState(table)
  const visibleColumnCount = table.getVisibleLeafColumns().length
  const topRows = table.getTopRows()
  const bottomRows = table.getBottomRows()
  const centerRows = table.getCenterRows()
  const hasRows = topRows.length + centerRows.length + bottomRows.length > 0

  // Tree data (getSubRows) indents the first real data column by row depth so
  // the hierarchy is visible (grouped rows self-indent via the group cell).
  const isTreeData = table.options.getSubRows != null
  // The header uses the same helper to place the expand-all button of the
  // inline chevron.
  const firstDataColumnId = getFirstDataColumnId(table)

  // Width, pinning and the column-drag offset (see `getColumnDragStyle`);
  // the drag style only applies while column ordering is on.
  // `pinColumn` is the column that a spanning cell sticks by. `withDrag` is
  // false for a spanning cell, which has no single column to follow when
  // columns are dragged.
  const dragStyle = (
    column: DataTableCell<TData, unknown>["column"],
    pinColumn = column,
    withDrag = true
  ) => {
    const pinning = getColumnPinningStyle(pinColumn)
    return {
      ...getWidthStyle(column, table),
      ...pinning,
      ...(withDrag &&
        enableColumnOrdering &&
        getColumnDragStyle(column.id, pinning.zIndex as number | undefined)),
    }
  }

  const dndId = useDndId()
  // The rows' drag ids, in order. A virtualized body sorts against every
  // row, rendered or not, so it is built when the rows change, not on each
  // scroll frame.
  const sortableIds = React.useMemo(
    () => centerRows.map((row) => dndId(row.id)),
    [centerRows, dndId]
  )

  // Whether the table has cells that span columns. Read once per render.
  const hasColumnSpans = getHasColumnSpans(table)

  const renderCell = (
    cell: DataTableCell<TData, unknown>,
    row: DataTableRow<TData>,
    rowIndex: number,
    colIndex: number,
    rowHeightValue: number | "auto" | undefined,
    // Set when the cell spans several columns.
    span?: CellSpan<TData>
  ) => {
    const align = cell.column.columnDef.meta?.align ?? "left"
    const isAutoHeight = rowHeightValue === "auto"
    const isFixedHeight = typeof rowHeightValue === "number"
    // `showSkeletons: true` covers existing rows too (e.g. while refetching).
    const content =
      showSkeletons && showSkeletonsOverRows ? (
        <SkeletonBar table={table} column={cell.column} rowIndex={rowIndex} />
      ) : (
        renderBodyCell(
          cell,
          table,
          enableFilterMatchHighlighting,
          columnsWithCustomCell,
          localization,
          cellRenderState
        )
      )
    // The tree cell adds the indentation, the guides and the inline chevron.
    const isTreeCell =
      isTreeData && cell.column.id === firstDataColumnId && !cell.getIsGrouped()
    const indented = isTreeCell ? (
      <TreeCellContent row={row} table={table}>
        {content}
      </TreeCellContent>
    ) : (
      content
    )
    // A pinned cell that spans columns sticks by its column on the pinned
    // edge. It draws the pinned divider when its other end is the last column
    // of the pinned group. TanStack keeps a span inside one pinned group.
    const lastColumn = span?.lastColumn ?? cell.column
    const [pinColumn, pinEdgeColumn] =
      getPinSide(cell.column) === "right"
        ? [lastColumn, cell.column]
        : [cell.column, lastColumn]
    return (
      <TableCell
        key={span?.key ?? cell.id}
        {...mergeProps(
          {
            "data-cell-row": rowIndex,
            "data-cell-col": colIndex,
            // How many columns the cell spans, used by keyboard navigation.
            // It counts every column, even when virtualization cuts the span.
            "data-cell-span": span?.columns,
            "data-column-id": cell.column.id,
            "aria-colindex": isGrid ? colIndex + 1 : undefined,
            "aria-describedby":
              isGrid &&
              rowDragDescriptionId &&
              isRowDraggable(row) &&
              canDragRow(row)
                ? rowDragDescriptionId
                : undefined,
            // The full span, also when virtualization renders only part of it.
            "aria-colspan":
              isGrid && span && span.rendered < span.columns
                ? span.columns
                : undefined,
            "data-pinned": getPinSide(cell.column) || undefined,
            // The grid navigation hook makes one rendered cell the tab stop.
            tabIndex: enableKeyboardNavigation ? -1 : undefined,
            // A spanning cell is as wide as the columns it spans, which the
            // header row sets. When columns are virtualized, it is as wide as
            // the rendered part.
            colSpan: span && span.rendered > 1 ? span.rendered : undefined,
            style: span
              ? {
                  ...dragStyle(cell.column, pinColumn, false),
                  width: undefined,
                  minWidth: undefined,
                  ...span.widthStyle,
                }
              : dragStyle(cell.column),
            onClick: onCellClick
              ? (event: React.MouseEvent<HTMLTableCellElement>) =>
                  latest.current.onCellClick?.({ cell, row, table, event })
              : undefined,
            onDoubleClick: onCellDoubleClick
              ? (event: React.MouseEvent<HTMLTableCellElement>) =>
                  latest.current.onCellDoubleClick?.({
                    cell,
                    row,
                    table,
                    event,
                  })
              : undefined,
            className: cn(
              "relative",
              BODY_CELL_CLASS,
              // A fixed height is the whole row's height, so the cell drops its
              // vertical padding and the content box below fills the row.
              isFixedHeight ? "py-0" : padding,
              ALIGN_CELL[align],
              // Fixed layout (resizing on) clips overflowing content with an
              // ellipsis instead of letting it bleed into the next column. An
              // "auto" row opts out so its content wraps and the row grows.
              enableColumnResizing &&
                !isAutoHeight &&
                "overflow-hidden text-ellipsis",
              isAutoHeight && "align-top wrap-break-word whitespace-normal",
              // A spanning cell draws the divider by its far end.
              getColumnPinningClass(pinEdgeColumn),
              enableKeyboardNavigation &&
                "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring/50"
            ),
          } as React.ComponentProps<"td">,
          getSlotProps(
            table,
            "bodyCell",
            { cell, row, column: cell.column },
            cell.column.columnDef.meta?.slotProps?.bodyCell
          )
        )}
      >
        {isFixedHeight ? (
          // Pin the row to the requested height (the row's 1px bottom border,
          // from shadcn's TableRow, counts towards it), centre the content as
          // the density padding would, and clip overflow.
          <div
            className="flex items-center overflow-hidden"
            style={{ height: rowHeightValue - 1 }}
          >
            {indented}
          </div>
        ) : (
          indented
        )}
      </TableCell>
    )
  }

  const renderCells = (
    row: DataTableRow<TData>,
    rowIndex: number
  ): React.ReactNode => {
    const rowHeightValue = resolveRowHeight(row, { rowHeight, getRowHeight })
    const cells = row.getVisibleCells()
    // A cell that another cell spans is not rendered. The spanning cell is
    // rendered at the position of its own column. Row spans (`spanRows`) are
    // not drawn: the cells they cover are rendered as usual. See
    // `getRowColSpans` for the rows and columns that keep no span.
    const colSpans = hasColumnSpans
      ? getRowColSpans(row, cells, table)
      : undefined
    if (colSpans) {
      const spanOf = (
        colIndex: number,
        rendered: number,
        widthStyle?: React.CSSProperties,
        key?: string
      ): CellSpan<TData> | undefined => {
        const columns = colSpans[colIndex]!
        return columns > 1
          ? {
              columns,
              lastColumn: cells[colIndex + columns - 1]!.column,
              rendered,
              widthStyle,
              key,
            }
          : undefined
      }
      if (!enableColumnVirtualization) {
        return cells.map((cell, colIndex) =>
          colSpans[colIndex] === 0
            ? null
            : renderCell(
                cell,
                row,
                rowIndex,
                colIndex,
                rowHeightValue,
                spanOf(colIndex, colSpans[colIndex]!)
              )
        )
      }
      // Laid out like the header lays out its group headers. A span cut by
      // the edge of the rendered columns covers only the rendered part.
      const spanCells = cells.flatMap((cell, colIndex) =>
        colSpans[colIndex] === 0
          ? []
          : [{ id: cell.id, colSpan: colSpans[colIndex]!, cell, colIndex }]
      )
      // A span keeps the key of its cell while it scrolls. When a span is
      // split in two, the second part gets the key of its layout.
      const renderedCellIds = new Set<string>()
      return withHeaderSpacers(
        spanCells,
        ({ cell, colIndex }, layout: VirtualHeaderLayout) => {
          const key = renderedCellIds.has(cell.id) ? layout.key : undefined
          renderedCellIds.add(cell.id)
          return renderCell(
            cell,
            row,
            rowIndex,
            colIndex,
            rowHeightValue,
            spanOf(colIndex, layout.colSpan, layout.widthStyle, key)
          )
        },
        `row-${row.id}`
      )
    }
    if (!enableColumnVirtualization) {
      return cells.map((cell, colIndex) =>
        renderCell(cell, row, rowIndex, colIndex, rowHeightValue)
      )
    }
    return withColumnSpacers(
      virtualColumns.map((vc) => {
        const cell = cells[vc.index]
        return cell
          ? renderCell(cell, row, rowIndex, vc.index, rowHeightValue)
          : null
      }),
      `row-${row.id}`
    )
  }

  const detailCellProps = (row: DataTableRow<TData>) =>
    mergeProps(
      {
        // Left out of the table's edge cell padding (EDGE_CELL_PADDING).
        "data-slot": "data-table-detail-cell",
        colSpan: visibleColumnCount,
        className: "bg-muted/20 p-0",
      } as React.ComponentProps<"td">,
      getSlotProps(table, "detailPanel", { row })
    )

  /** Row props from the table (grid semantics, clicks) and `slotProps`. */
  const bodyRowProps = (row: DataTableRow<TData>, rowIndex: number) =>
    mergeProps(
      {
        // The row's key for the row animations (see useRowAnimations).
        "data-row-id": row.id,
        // No tint fade (selection, hover) for people who prefer less motion.
        className: "motion-reduce:transition-none",
        ...gridRowProps(row, rowIndex),
        onClick: onRowClick
          ? (event: React.MouseEvent<HTMLTableRowElement>) =>
              latest.current.onRowClick?.({ row, table, event })
          : undefined,
        onDoubleClick: onRowDoubleClick
          ? (event: React.MouseEvent<HTMLTableRowElement>) =>
              latest.current.onRowDoubleClick?.({ row, table, event })
          : undefined,
      } as React.ComponentProps<"tr"> & { "data-row-id": string },
      getSlotProps(table, "bodyRow", { row, rowIndex })
    )

  /** Keys a detail panel's row for the row animations. */
  const detailRowProps = (row: DataTableRow<TData>) => ({
    "data-row-id": `${row.id}:detail`,
    "data-row-kind": "detail",
  })

  const detailRow = (row: DataTableRow<TData>) => (
    <TableRow {...detailRowProps(row)}>
      <TableCell {...detailCellProps(row)}>
        <div className="p-3">{renderDetailPanel?.({ row, table })}</div>
      </TableCell>
    </TableRow>
  )

  // Rows are numbered in display order (top, center, bottom) for keyboard
  // navigation; detail panels get no number.
  const centerOffset = topRows.length
  const bottomOffset = centerOffset + centerRows.length

  /** Grid semantics for a data row (keyboard navigation makes it a grid). */
  const gridRowProps = (row: DataTableRow<TData>, rowIndex: number) =>
    isGrid
      ? {
          "aria-rowindex": headerRowCount + rowIndex + 1,
          "aria-selected": enableRowSelection ? row.getIsSelected() : undefined,
        }
      : {}

  const renderRow = (row: DataTableRow<TData>, rowIndex: number) => (
    <MemoRow
      key={row.id}
      stateKey={`${row.id}@${rowIndex}`}
      rowKey={[row, rowIndex, ...rowAnswers(row)]}
      selectRowState={() => rowState(row)}
      tableDeps={tableDeps}
      render={() => renderRowContent(row, rowIndex)}
    />
  )

  const rowDnd = !!(enableRowOrdering || enableRowDragging)
  // Whether rows are dragged by themselves, with no handle column.
  const dragFromRow = usesRowDragMode(table)
  // In row mode the other rows stay in place during a drag.
  const rowSortingStrategy = dragFromRow
    ? keepRowsInPlace
    : verticalListSortingStrategy
  const isRowDraggable = (row: DataTableRow<TData>) =>
    rowDnd && !row.getIsPinned() && !row.getIsGrouped()
  // A row that the `enableRowOrdering` function refuses has no handle.
  const canDragRow = (row: DataTableRow<TData>) => getRowCanDrag?.(row) ?? true
  // Asked by the row under a dragged row, to show whether it may be dropped
  // there.
  const canDropOn = dragFromRow
    ? (draggedRowId: string, targetRowId: string) =>
        canDropRowOn(table, draggedRowId, targetRowId)
    : undefined

  const renderRowContent = (row: DataTableRow<TData>, rowIndex: number) => {
    const isGrouped = row.getIsGrouped()
    const showDetail = !!renderDetailPanel && row.getIsExpanded() && !isGrouped

    return (
      <React.Fragment>
        <DataTableBodyRow
          {...bodyRowProps(row, rowIndex)}
          row={row}
          draggable={isRowDraggable(row)}
          canDrag={canDragRow(row)}
          dragFromRow={dragFromRow}
          canDropOn={canDropOn}
        >
          {renderCells(row, rowIndex)}
        </DataTableBodyRow>
        {showDetail && detailRow(row)}
      </React.Fragment>
    )
  }

  const showCreateRow =
    dt(table).isCreating && dt(table).createDisplayMode === "row"
  // Where the create row goes: before everything, after everything, or
  // before the center row at a page index (a number past the end means the
  // bottom; virtualized bodies use the top).
  const createPosition = dt(table).positionCreatingRow
  const createIndex =
    typeof createPosition === "number"
      ? enableRowVirtualization || !hasRows
        ? 0
        : Math.max(0, Math.floor(createPosition))
      : null
  const createAtTop =
    showCreateRow && (createPosition === "top" || createIndex === 0)
  const createAtBottom =
    showCreateRow &&
    (createPosition === "bottom" ||
      (createIndex != null &&
        createIndex >= centerRows.length &&
        createIndex > 0))
  const createBefore =
    showCreateRow && createIndex != null && createIndex > 0 ? createIndex : -1
  // Every center row, for the non-virtualized body. A virtualized body
  // renders only its window and must not walk all rows on each scroll frame.
  const renderCenterRows = () => {
    const nodes = centerRows.map((row, i) => renderRow(row, centerOffset + i))
    if (createBefore > 0 && createBefore < centerRows.length) {
      nodes.splice(
        createBefore,
        0,
        <DataTableCreateRow key="cn-create-row" table={table} />
      )
    }
    return nodes
  }

  // Pinned rows in their own sticky groups (just under the header / above
  // the footer, whose heights the table publishes as CSS variables), so they
  // stay in view while the rest scroll. `"static"` lists them in the body.
  const stickyPins = dt(table).rowPinningDisplayMode !== "static" && hasRows

  return (
    <RowStateHubContext.Provider value={rowStateHub}>
      {stickyPins && topRows.length > 0 && (
        <TableBody
          data-pinned-rows="top"
          className={cn("sticky z-10", getRowPinningClass("top"))}
          style={{ top: "var(--dt-head-h, 0px)" }}
        >
          {topRows.map((row, i) => renderRow(row, i))}
        </TableBody>
      )}
      <TableBody {...getSlotProps(table, "body", {})}>
        {createAtTop && <DataTableCreateRow table={table} />}
        {showSkeletons && !hasRows ? (
          <SkeletonRows
            table={table}
            // A page's worth, at most 10, so a big page doesn't flood the body.
            rowCount={
              enablePagination
                ? Math.min(10, table.getState().pagination.pageSize)
                : 8
            }
            padding={padding}
            virtualColumns={!!enableColumnVirtualization}
          />
        ) : hasRows && enableRowVirtualization ? (
          <>
            {!stickyPins && topRows.map((row, i) => renderRow(row, i))}
            {(() => {
              const vRows = rowVirtualizer.getVirtualItems()
              // A spacer stands in for each run of skipped rows: before the
              // window, after it, and between the window and a dragged row
              // kept rendered outside it (see useTableVirtualizers).
              const spacer = (key: string, height: number) => (
                <tr key={key} aria-hidden>
                  <td
                    colSpan={visibleColumnCount}
                    style={{ height, padding: 0, border: 0 }}
                  />
                </tr>
              )
              const nodes: React.ReactNode[] = []
              // The virtualizer counts from the top of the scrolled content,
              // the spacers from where these rows start in it.
              const { scrollMargin } = rowVirtualizer.options
              let end = scrollMargin
              vRows.forEach((vRow, i) => {
                if (vRow.start > end) {
                  nodes.push(
                    spacer(
                      i === 0 ? "gap-start" : `gap-${vRow.index}`,
                      vRow.start - end
                    )
                  )
                }
                end = vRow.end
                const item = virtualItems[vRow.index]
                if (!item) return
                if (item.detail) {
                  nodes.push(
                    <TableRow
                      key={`${item.row.id}-detail`}
                      {...detailRowProps(item.row)}
                      data-index={vRow.index}
                      ref={rowVirtualizer.measureElement}
                    >
                      <TableCell {...detailCellProps(item.row)}>
                        <div className="p-3">
                          {renderDetailPanel?.({ row: item.row, table })}
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                  return
                }
                const rowIndex = centerOffset + item.index
                nodes.push(
                  <MemoRow
                    key={item.row.id}
                    stateKey={`${item.row.id}@${rowIndex}`}
                    rowKey={[
                      item.row,
                      rowIndex,
                      vRow.index,
                      ...rowAnswers(item.row),
                    ]}
                    selectRowState={() => rowState(item.row)}
                    tableDeps={tableDeps}
                    render={() => (
                      <DataTableBodyRow
                        {...mergeProps(
                          {
                            "data-index": vRow.index,
                            ref: rowVirtualizer.measureElement,
                          } as React.ComponentProps<"tr">,
                          bodyRowProps(item.row, rowIndex)
                        )}
                        row={item.row}
                        draggable={isRowDraggable(item.row)}
                        canDrag={canDragRow(item.row)}
                        dragFromRow={dragFromRow}
                        canDropOn={canDropOn}
                      >
                        {renderCells(item.row, rowIndex)}
                      </DataTableBodyRow>
                    )}
                  />
                )
              })
              const total = scrollMargin + rowVirtualizer.getTotalSize()
              if (vRows.length && total > end) {
                nodes.push(spacer("gap-end", total - end))
              }
              return (
                <SortableContext
                  items={sortableIds}
                  strategy={rowSortingStrategy}
                >
                  {nodes}
                </SortableContext>
              )
            })()}
            {!stickyPins &&
              bottomRows.map((row, i) => renderRow(row, bottomOffset + i))}
          </>
        ) : hasRows ? (
          <>
            {!stickyPins && topRows.map((row, i) => renderRow(row, i))}
            <SortableContext items={sortableIds} strategy={rowSortingStrategy}>
              {renderCenterRows()}
            </SortableContext>
            {!stickyPins &&
              bottomRows.map((row, i) => renderRow(row, bottomOffset + i))}
          </>
        ) : (
          <TableRow>
            <TableCell
              colSpan={visibleColumnCount}
              className="h-32 text-center"
            >
              {renderEmpty?.({ table }) ?? (
                <span className="text-muted-foreground">
                  {isFiltered(table)
                    ? localization.noResultsFound
                    : localization.noRecordsToDisplay}
                </span>
              )}
            </TableCell>
          </TableRow>
        )}
        {createAtBottom && <DataTableCreateRow table={table} />}
      </TableBody>
      {stickyPins && bottomRows.length > 0 && (
        <TableBody
          data-pinned-rows="bottom"
          className={cn("sticky z-10", getRowPinningClass("bottom"))}
          style={{ bottom: "var(--dt-foot-h, 0px)" }}
        >
          {bottomRows.map((row, i) => renderRow(row, bottomOffset + i))}
        </TableBody>
      )}
    </RowStateHubContext.Provider>
  )
}
