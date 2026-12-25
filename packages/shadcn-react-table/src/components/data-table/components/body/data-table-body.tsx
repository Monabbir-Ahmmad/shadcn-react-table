"use client"
"use no memo"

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
import type { DataTableConfig, DataTableInstance } from "../../core/types"
import { getPinSide } from "../../helpers/column-pinning"
import { getHasColumnSpans, getRowColSpans } from "../../helpers/column-spans"
import { getFirstDataColumnId } from "../../helpers/first-data-column"
import { usesRowDragMode } from "../../helpers/uses-row-drag-mode"
import { canDropRowOn } from "../../helpers/can-drop-row"
import { getHeaderRowCount } from "../../helpers/grid-rows"
import { resolveRowHeight } from "../../helpers/resolve-row-height"
import type { DataTableState } from "../../helpers/table-state"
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
import {
  DataTableBodyRow,
  RowDragDescriptionContext,
  useRowsWereSortable,
} from "./dnd"
import { MemoRow } from "./memo-row"
import { getSlotProps, mergeProps } from "../../helpers/slot-props"
import { RowStateHubContext, useRowStateHub } from "./row-state-hub"
import { getUiState } from "../../core/ui-state"
import {
  DefaultAggregatedCell,
  useCellRenderState,
  renderBodyCell,
} from "./render-body-cell"
import { SkeletonBar, SkeletonRows } from "./skeleton-rows"
import { TreeCellContent } from "./tree-cell-content"
import type {
  DataTableCell,
  DataTableColumn,
  DataTableColumnDef,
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

// The options (`dt(table)`) and the state that a change of does not redraw the
// rows for. Everything else is an input of every row, so a new option redraws
// them until it is listed here. Add one only when nothing inside a row reads
// it while drawing: not the cells, the injected columns, the editors, the cell
// and row menus, the detail panel or the drag parts. One that a row reads later,
// in an event handler and through the live table, may be here too.
const OPTIONS_ROWS_SKIP: ReadonlySet<string> = new Set<
  keyof DataTableConfig<RowData>
>([
  // Of single rows: each row compares its own part (see `rowState`).
  "editingCell",
  "editingRowId",
  "rowDraft",
  "isCreating",
  // Read when an event comes, so a new function (often written inline) is
  // called without drawing the rows again.
  "onRowClick",
  "onRowDoubleClick",
  "onCellClick",
  "onCellDoubleClick",
  "canDropRow",
  "onRowOrderChange",
  "onRowDropRefused",
  "onRowDragEnd",
  "onEditingRowSave",
  "onEditingRowCancel",
  // A new object on every render, of elements around the rows.
  "refs",
  // Rows take their padding from a CSS variable on the table root.
  "density",
  "setDensity",
  // The create form and the edit dialog, which are not in a row.
  "onCreatingRowSave",
  "onCreatingRowCancel",
  "renderEditRowDialogContent",
  "renderCreateRowDialogContent",
  "createDisplayMode",
  "positionCreatingRow",
  // Full screen.
  "isFullscreen",
  "setIsFullscreen",
  // The toolbars, the search box, the filter fields and the header menus. The
  // filter modes are not here: a cell reads them to mark its matches. The row
  // numbers count the filter row (see `NumberedBodyRow`).
  "showColumnFilters",
  "setShowColumnFilters",
  "showGlobalFilter",
  "setShowGlobalFilter",
  "showAdvancedFilterPanel",
  "setShowAdvancedFilterPanel",
  "columnFilterDisplayMode",
  "columnFilterModeOptions",
  "globalFilterModeOptions",
  "enableColumnFilterModes",
  "enableGlobalFilter",
  "enableGlobalFilterModes",
  "enableAdvancedFilter",
  "enableTopToolbar",
  "enableBottomToolbar",
  "enableDensityToggle",
  "enableFullscreenToggle",
  "enableToolbarInternalActions",
  "positionGlobalFilter",
  "positionToolbarAlertBanner",
  "positionToolbarDropZone",
  "title",
  "renderTopToolbar",
  "renderTopToolbarCustomActions",
  "renderToolbarInternalActions",
  "renderBottomToolbar",
  "renderBottomToolbarCustomActions",
  "renderColumnActionsMenuItems",
  "renderColumnFilterModeMenuItems",
  "renderGlobalFilterModeMenuItems",
  // The pager. The page itself is state, which rows do follow.
  "enablePagination",
  "positionPagination",
  "paginationDisplayMode",
  "pageSizeOptions",
  // Loading. Rows compare whether skeletons cover them, and the row being
  // edited compares `isSaving`, which turns its Save button off.
  "isLoading",
  "isSaving",
  "showProgressBars",
  "showSkeletons",
  "showSkeletonsOverRows",
  "showLoadingOverlay",
  // Infinite scroll.
  "enableInfiniteScroll",
  "onLoadMore",
  "hasNextPage",
  "isFetchingNextPage",
  "infiniteScrollThreshold",
  // How the virtualizers work. Rows compare what comes out: the columns and
  // the position they are drawn at.
  "estimateRowHeight",
  "virtualOverscan",
  "rowVirtualizerOptions",
  "columnVirtualizerOptions",
  "rowVirtualizerInstanceRef",
  "columnVirtualizerInstanceRef",
  // Drawn by the body or the table instead of the rows.
  "renderCaption",
  "renderEmpty",
])

// A cell of the consumer may read the state too, so a slice of TanStack's own
// is only here when each row compares its part of it: `rowSelection` (see
// `rowState`) and `expanded`, which redraws every row when a function of the
// consumer can show it for other rows (see `canShowOtherRows`).
const STATE_ROWS_SKIP: ReadonlySet<string> = new Set<keyof DataTableState>([
  "rowSelection",
  "expanded",
  // The resize in progress, during which the body does not draw at all.
  "columnSizingInfo",
  "editingCell",
  "editingRowId",
  "rowDraft",
  "isCreating",
  "density",
  "isFullscreen",
  "showColumnFilters",
  "showGlobalFilter",
  "showAdvancedFilterPanel",
])

const isFunction = (value: unknown) => typeof value === "function"

/** Whether a column draws its cells with a function of the consumer. Any
 *  function in its `meta` counts: one that rows never call only costs a few
 *  extra draws. */
function hasCellFunction<TData extends RowData>(
  def: Partial<DataTableColumnDef<TData, unknown>> | undefined
) {
  const { slotProps, ...meta } = def?.meta ?? {}
  return (
    Object.values(meta).some(isFunction) ||
    isFunction(slotProps?.bodyCell) ||
    isFunction(slotProps?.editField)
  )
}

/**
 * Whether a function of the consumer runs while a row is drawn. It gets the
 * table or a row, so it can show which other rows are expanded: how many
 * children of a tree row are open, or a row dimmed while another one is open.
 * The detail panel has its own rule (see `rowAnswers`).
 */
function canShowOtherRows<TData extends RowData>(
  table: DataTableInstance<TData>
): boolean {
  const config = dt(table)
  const { slotProps, defaultDisplayColumn, displayColumnDefOptions } = config
  return (
    config.columnsWithCustomCell.size > 0 ||
    [
      slotProps?.bodyRow,
      slotProps?.bodyCell,
      slotProps?.editField,
      slotProps?.selectCheckbox,
      slotProps?.skeleton,
      config.renderRowActions,
      config.renderRowActionMenuItems,
      config.renderCellActionMenuItems,
      config.enableCellActions,
      config.enableClickToCopy,
      config.getRowHeight,
      config.getRowCanDrag,
    ].some(isFunction) ||
    // Overrides of the columns the table adds, whose own cells do not count.
    [
      defaultDisplayColumn,
      ...Object.values(displayColumnDefOptions ?? {}),
    ].some((def) => def?.cell != null || hasCellFunction(def)) ||
    table.getAllLeafColumns().some(({ columnDef }) => {
      const { aggregatedCell } = columnDef
      return (
        hasCellFunction(columnDef) ||
        (aggregatedCell != null && aggregatedCell !== DefaultAggregatedCell)
      )
    })
  )
}

/**
 * Whether an event comes from inside the element in the page. React also sends
 * up the events of a dialog or menu that a cell opens elsewhere in the page (a
 * portal), and a click there is no click on the row. The path is the one of
 * the moment of the click, so it holds when the click removed its target.
 */
const isFromInside = (event: React.MouseEvent) =>
  event.nativeEvent.composedPath().includes(event.currentTarget)

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (typeof value !== "object" || value === null) return false
  const prototype = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

/**
 * Whether two `meta` options hold the same values, so that one written inline
 * redraws nothing: its entries and, one level down, the items of the arrays and
 * plain objects among them. Any two functions count as the same: a cell calls
 * them from an event handler through `table.options.meta`, which is live.
 */
function isSameMeta(a: unknown, b: unknown, levels = 2): boolean {
  if (Object.is(a, b)) return true
  if (typeof a === "function") return typeof b === "function"
  if (levels === 0) return false
  if (Array.isArray(a) && Array.isArray(b)) {
    return (
      a.length === b.length &&
      a.every((item, index) => isSameMeta(item, b[index], levels - 1))
    )
  }
  if (!isPlainObject(a) || !isPlainObject(b)) return false
  const keys = Object.keys(a)
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => key in b && isSameMeta(a[key], b[key], levels - 1))
  )
}

/** How many header rows the grid counts before the body rows, or null when the
 *  table is no grid. */
const HeaderRowCountContext = React.createContext<number | null>(null)

/**
 * A body row with its number in the grid (`aria-rowindex`), which counts the
 * header rows too. The row reads their count itself, so showing the filter row
 * numbers the rows again without drawing their cells.
 */
function NumberedBodyRow<TData extends RowData>({
  rowIndex,
  ...props
}: React.ComponentProps<typeof DataTableBodyRow<TData>> & {
  rowIndex: number
}) {
  const headerRowCount = React.useContext(HeaderRowCountContext)
  return (
    <DataTableBodyRow
      aria-rowindex={
        headerRowCount == null ? undefined : headerRowCount + rowIndex + 1
      }
      {...props}
    />
  )
}

interface DataTableBodyProps<TData extends RowData> {
  table: DataTableInstance<TData>
  rowVirtualizer: Virtualizer<HTMLDivElement, HTMLTableRowElement>
  virtualItems: VirtualRowItem<TData>[]
  virtualColumns: { index: number }[]
  withColumnSpacers: WithColumnSpacers
  // Lays out the cells that span columns when columns are virtualized.
  withHeaderSpacers: WithHeaderSpacers
}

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

/**
 * The table `<tbody>`: the optional inline create-row, then either skeleton
 * rows (initial load), the virtualized window, the normal (sortable) rows, or
 * the empty-state row. Owns per-row / per-cell rendering, tree indentation, and
 * expanded detail panels.
 */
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
    isSaving,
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
  const { expanded } = table.getState()
  // Changes to it re-render the body, so rows always see the current value.
  const cellRenderState = useCellRenderState(table)

  // Event handlers read the latest options, so a row that skipped re-rendering
  // still calls the consumer's current (often inline) callback.
  const latest = React.useRef(dt(table))
  React.useLayoutEffect(() => {
    latest.current = dt(table)
  })

  const topRows = table.getTopRows()
  const bottomRows = table.getBottomRows()
  const centerRows = table.getCenterRows()
  const hasRows = topRows.length + centerRows.length + bottomRows.length > 0
  const hasPinnedRows = topRows.length + bottomRows.length > 0
  // `showSkeletons: true` covers existing rows too (e.g. while refetching).
  const rowsShowSkeletons = showSkeletons && showSkeletonsOverRows

  // App values that cells read: the first object of those that hold the same
  // values, compared once here and not by every row. Set during render, as
  // React's "storing information from previous renders" pattern does.
  const [meta, setMeta] = React.useState(table.options.meta)
  if (!isSameMeta(meta, table.options.meta)) setMeta(table.options.meta)

  // What every row reads: table options and state, except what rows never read
  // or compare for themselves. A change here re-renders every row (see
  // MemoRow).
  const tableDeps = [
    ...Object.entries(dt(table))
      .filter(([key]) => !OPTIONS_ROWS_SKIP.has(key))
      .map(([, value]) => value),
    ...Object.entries(table.getState())
      .filter(([key]) => !STATE_ROWS_SKIP.has(key))
      .map(([, value]) => value),
    !!onRowClick,
    !!onRowDoubleClick,
    !!onCellClick,
    !!onCellDoubleClick,
    rowsShowSkeletons,
    // Each row compares whether it is expanded itself (see `rowAnswers`), and a
    // row that moves gets a new index. With pinned rows a row can also move in
    // the row model, where its number comes from, and keep its index.
    (hasPinnedRows || canShowOtherRows(table)) && expanded,
    // The columns whose cells mark the search text: options that rows skip
    // decide it too.
    [...cellRenderState.searchedColumnIds].join(),
    table.options.data,
    table.options.columns,
    // Options that change which cells are spanned.
    table.options.enableCellSpanning,
    table.options.groupedColumnMode,
    table.options.keepPinnedRows,
    virtualColumns.map((vc) => vc.index).join(),
    meta,
  ]
  const { editingCell: cellInEdit, editingRowId: rowInEdit } = table.getState()
  // What the table answers for a row: it redraws when it opens or closes, and
  // when it gains or loses its chevron, its checkbox or its editing. The
  // consumer's functions behind the answers are often inline, so they are not
  // table-wide inputs. `isExpanded` is read once and handed on to the row.
  const rowAnswers = (row: DataTableRow<TData>, isExpanded: boolean) => [
    isExpanded,
    row.getCanExpand(),
    row.getCanSelect(),
    getCanEditRow(row),
    // A save running turns off the Save button of the row being edited. The
    // body does not draw when an edit starts, so this tells a row in no edit
    // apart: one opened during a save is drawn again when the save is over.
    rowInEdit === row.id || cellInEdit?.rowId === row.id ? isSaving : null,
    // An open detail panel can show which other rows are expanded.
    renderDetailPanel && isExpanded && expanded,
  ]
  // The state that only this row reads and rows subscribe to themselves (the
  // body does not re-render for it): selection and inline editing. Read live, since it runs on store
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
  const visibleColumnCount = table.getVisibleLeafColumns().length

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
    () => centerRows.map((row) => dndId("row", row.id)),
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
    const content = rowsShowSkeletons ? (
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
              ? (event: React.MouseEvent<HTMLTableCellElement>) => {
                  if (!isFromInside(event)) return
                  latest.current.onCellClick?.({ cell, row, table, event })
                }
              : undefined,
            onDoubleClick: onCellDoubleClick
              ? (event: React.MouseEvent<HTMLTableCellElement>) => {
                  if (!isFromInside(event)) return
                  latest.current.onCellDoubleClick?.({
                    cell,
                    row,
                    table,
                    event,
                  })
                }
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
        ...gridRowProps(row),
        onClick: onRowClick
          ? (event: React.MouseEvent<HTMLTableRowElement>) => {
              if (!isFromInside(event)) return
              latest.current.onRowClick?.({ row, table, event })
            }
          : undefined,
        onDoubleClick: onRowDoubleClick
          ? (event: React.MouseEvent<HTMLTableRowElement>) => {
              if (!isFromInside(event)) return
              latest.current.onRowDoubleClick?.({ row, table, event })
            }
          : undefined,
      } as React.ComponentProps<"tr"> & { "data-row-id": string },
      getSlotProps(table, "bodyRow", { row, rowIndex })
    )

  /** Keys a detail panel's row for the row animations. */
  const detailRowProps = (row: DataTableRow<TData>) => ({
    "data-row-id": `${row.id}:detail`,
    "data-row-kind": "detail",
  })

  const detailRow = (
    row: DataTableRow<TData>,
    virtualProps?: React.ComponentProps<"tr">
  ) => (
    <TableRow {...detailRowProps(row)} {...virtualProps}>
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
  const gridRowProps = (row: DataTableRow<TData>) =>
    isGrid
      ? {
          "aria-selected": enableRowSelection ? row.getIsSelected() : undefined,
        }
      : {}

  const renderRow = (row: DataTableRow<TData>, rowIndex: number) => {
    const isExpanded = row.getIsExpanded()
    return (
      <MemoRow
        key={row.id}
        stateKey={`${row.id}@${rowIndex}`}
        rowKey={[row, rowIndex, ...rowAnswers(row, isExpanded)]}
        selectRowState={() => rowState(row)}
        tableDeps={tableDeps}
        render={() => renderRowContent(row, rowIndex, isExpanded)}
      />
    )
  }

  const rowDnd = !!(enableRowOrdering || enableRowDragging)
  // Kept for the table, so the rows shown while dragging is off are not
  // mounted again when it comes back.
  const rowsWereSortable = useRowsWereSortable(table)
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

  const renderRowContent = (
    row: DataTableRow<TData>,
    rowIndex: number,
    isExpanded: boolean
  ) => {
    const isGrouped = row.getIsGrouped()
    const showDetail = !!renderDetailPanel && isExpanded && !isGrouped

    return (
      <React.Fragment>
        <NumberedBodyRow
          rowIndex={rowIndex}
          {...bodyRowProps(row, rowIndex)}
          row={row}
          isExpanded={isExpanded}
          draggable={isRowDraggable(row)}
          canDrag={canDragRow(row)}
          dragFromRow={dragFromRow}
          canDropOn={canDropOn}
          rowsWereSortable={rowsWereSortable}
        >
          {renderCells(row, rowIndex)}
        </NumberedBodyRow>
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
      <HeaderRowCountContext.Provider value={isGrid ? headerRowCount : null}>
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
                  const rowIndex = centerOffset + item.index
                  const isExpanded = item.row.getIsExpanded()
                  const memoProps = {
                    rowKey: [
                      item.row,
                      rowIndex,
                      vRow.index,
                      ...rowAnswers(item.row, isExpanded),
                    ],
                    selectRowState: () => rowState(item.row),
                    tableDeps,
                  }
                  // Lets the virtualizer find and measure the element.
                  const virtualProps = {
                    "data-index": vRow.index,
                    ref: rowVirtualizer.measureElement,
                  } as React.ComponentProps<"tr">
                  if (item.detail) {
                    nodes.push(
                      <MemoRow
                        key={`${item.row.id}-detail`}
                        stateKey={`${item.row.id}@${rowIndex}:detail`}
                        {...memoProps}
                        render={() => detailRow(item.row, virtualProps)}
                      />
                    )
                    return
                  }
                  nodes.push(
                    <MemoRow
                      key={item.row.id}
                      stateKey={`${item.row.id}@${rowIndex}`}
                      {...memoProps}
                      render={() => (
                        <NumberedBodyRow
                          rowIndex={rowIndex}
                          {...mergeProps(
                            virtualProps,
                            bodyRowProps(item.row, rowIndex)
                          )}
                          row={item.row}
                          isExpanded={isExpanded}
                          draggable={isRowDraggable(item.row)}
                          canDrag={canDragRow(item.row)}
                          dragFromRow={dragFromRow}
                          canDropOn={canDropOn}
                          rowsWereSortable={rowsWereSortable}
                        >
                          {renderCells(item.row, rowIndex)}
                        </NumberedBodyRow>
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
              <SortableContext
                items={sortableIds}
                strategy={rowSortingStrategy}
              >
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
      </HeaderRowCountContext.Provider>
    </RowStateHubContext.Provider>
  )
}
