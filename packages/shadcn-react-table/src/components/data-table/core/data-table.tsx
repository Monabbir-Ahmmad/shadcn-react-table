"use client"
"use no memo"

import { DndContext } from "@dnd-kit/core"
import { type RowData } from "@tanstack/react-table"
import * as React from "react"

import { Card } from "@workspace/ui/components/card"
import { Table, TableCaption } from "@workspace/ui/components/table"
import { cn } from "@workspace/ui/lib/utils"

import { getSlotProps, mergeProps } from "../helpers/slot-props"
import { toStableInstance } from "../helpers/stable-instance"

import { DataTableBody } from "../components/body/data-table-body"
import { ColumnSizing } from "../components/body/column-sizing"
import { getHasColumnSpans } from "../helpers/column-spans"
import { usesRowDragMode } from "../helpers/uses-row-drag-mode"
import { DataTableRowMotion } from "../components/body/row-motion"
import {
  DraggedRowTracker,
  RowDragPreview,
  RowDragDescription,
  RowDragDescriptionContext,
  RowDraggingFlag,
} from "../components/body/dnd"
import {
  DataTableFooter,
  hasFooter,
} from "../components/body/data-table-footer"
import { DataTableEditModal } from "../components/editing/data-table-edit-modal"
import { DataTableHeader } from "../components/head/data-table-header"
import {
  DataTableAlertBannerContent,
  DataTableHeadOverlayBanner,
} from "../components/toolbar/data-table-alert-banner"
import { DataTableBottomToolbarContent } from "../components/toolbar/data-table-bottom-toolbar"
import {
  DataTableDropToGroupZoneContent,
  PlacedGroupZoneTargets,
} from "../components/toolbar/data-table-grouping"
import { DataTablePaginationContent } from "../components/toolbar/data-table-pagination"
import { DataTableToolbarContent } from "../components/toolbar/data-table-toolbar"
import { EDITING_STATE, region } from "../components/region"
import {
  GridSyncContext,
  useGridNavigation,
} from "../hooks/use-grid-navigation"
import { useDragAnnouncements } from "../hooks/use-drag-announcements"
import { useInfiniteScroll } from "../hooks/use-infinite-scroll"
import { useTableDnd } from "../hooks/use-table-dnd"
import {
  DndKeyContext,
  TableDropTarget,
  useDndScope,
  useIsDropTarget,
} from "./dnd-scope"
import { useTableVirtualizers } from "../hooks/use-table-virtualizers"
import { useTableState } from "../hooks/use-table-state"
import { useFullscreenModal } from "../hooks/use-fullscreen-modal"
import { useRowPinningDisplay } from "../hooks/use-row-pinning-display"
import { getDataRowCount, getHeaderRowCount } from "../helpers/grid-rows"
import { getColumnSizeVars, TABLE_GROW_VAR } from "../utils/column-styles"
import { useColumnGrow } from "../hooks/use-column-grow"
import { usePinnedOffsets } from "../hooks/use-pinned-offsets"
import { type DataTableInstance } from "./types"
import { dt } from "./internal"
import { DataTableProvider, useFollowTableOptions } from "./table-context"
import { DENSITY_PADDING_VARS, EDGE_CELL_PADDING } from "./constants"
import {
  isEditingOrCreating,
  MOTION_ROOT_CLASS,
  useAnimationsActive,
} from "./motion"
import { usePresence } from "../hooks/use-presence"

/**
 * The app's own top toolbar (`renderTopToolbar`). A part of its own, so that
 * it is drawn in a region like the toolbar it replaces, and again for the
 * same state.
 */
function CustomTopToolbar<TData extends RowData>({
  table,
}: {
  table: DataTableInstance<TData>
}) {
  return <>{dt(table).renderTopToolbar?.({ table })}</>
}

/**
 * The table's caption (`renderCaption`). A part of its own, so that it is
 * drawn in a region: again for the state that the toolbars follow, the row
 * selection included, and not each time the table itself renders.
 */
function Caption<TData extends RowData>({
  table,
}: {
  table: DataTableInstance<TData>
}) {
  const { renderCaption } = dt(table)
  if (!renderCaption) return null
  return <TableCaption>{renderCaption({ table })}</TableCaption>
}

// The parts around the body re-render on their own state, not on every change
// to the table (see components/region.tsx). The edit modal shows the edit
// draft, so it is not one of them.
const ToolbarRegion = region(DataTableToolbarContent)
const CustomTopToolbarRegion = region(CustomTopToolbar)
const CaptionRegion = region(Caption)
const AlertBannerRegion = region(DataTableAlertBannerContent)
const HeadOverlayBannerRegion = region(DataTableHeadOverlayBanner)
const PaginationRegion = region(DataTablePaginationContent)
const BottomToolbarRegion = region(DataTableBottomToolbarContent)
const DropToGroupZoneRegion = region(DataTableDropToGroupZoneContent)
const HeaderRegion = region(DataTableHeader, EDITING_STATE)
const FooterRegion = region(DataTableFooter)

// State that rows (and the editors) subscribe to themselves: the table
// around them does not re-render for it.
const ROW_STATE = new Set([
  "rowSelection",
  "rowDraft",
  "editingCell",
  "editingRowId",
])

/**
 * Body wrapper that freezes during an active column resize. With
 * `columnResizeMode: "onChange"` the table re-renders on every mousemove;
 * skipping the body's re-render keeps drags smooth, since column widths come
 * from the CSS size vars on `<table>` and update without React. Outside of a
 * resize the comparator returns false, so normal re-rendering is unchanged.
 */
const MemoizedDataTableBody = React.memo(
  DataTableBody,
  (_prev, next) =>
    next.table.getState().columnSizingInfo.isResizingColumn !== false
) as typeof DataTableBody

/**
 * The card around the table, which shows that a row from another table is over
 * it (see DataTableDndProvider); style it with `data-[drop-target]:…`. It
 * reads that by itself, so the table inside does not render again for it.
 */
function DropTargetCard({
  tableKey,
  ...props
}: React.ComponentProps<typeof Card> & { tableKey: string | null }) {
  const isDropTarget = useIsDropTarget(tableKey)
  return <Card data-drop-target={isDropTarget || undefined} {...props} />
}

export interface DataTableProps<
  TData extends RowData,
> extends React.ComponentProps<"div"> {
  /** The instance returned by `useDataTable`. */
  table: DataTableInstance<TData>
}

/**
 * Points a callback or object ref at `el`. Returns the callback's return value
 * (a React 19 ref cleanup) when `ref` is a function.
 */
function assignRef<T>(ref: React.Ref<T> | undefined, el: T | null) {
  if (typeof ref === "function") return ref(el)
  if (ref) ref.current = el
}

/**
 * Renders a data table from an instance produced by {@link useDataTable}.
 * A card (the app's own shadcn `Card`, so it takes the app's radius, border
 * and color) holding a vertical stack: top toolbar → alert banner →
 * drop-to-group zone → scroll surface (sticky header, optional filter row,
 * body, optional sticky footer) → pagination. Wires DnD column/row ordering, pinning, resizing, grouping,
 * expansion, and detail panels.
 */
export function DataTable<TData extends RowData>({
  table,
  ...props
}: DataTableProps<TData>) {
  useFollowTableOptions()
  // The caller's handle is new on every render; the table works on the
  // long-lived instance behind it, so its subscriptions and memos hold.
  return <DataTableRoot table={toStableInstance(table)} {...props} />
}

function DataTableRoot<TData extends RowData>({
  table,
  className,
  ref: refProp,
  onKeyDown: onKeyDownProp,
  ...props
}: DataTableProps<TData>) {
  const {
    density,
    isFullscreen,
    setIsFullscreen,
    isLoading,
    isSaving,
    showProgressBars,
    showLoadingOverlay,
    enableColumnResizing,
    enableGrouping,
    enableRowVirtualization,
    enableStickyHeader,
    enablePagination,
    enableInfiniteScroll,
    onLoadMore,
    hasNextPage,
    isFetchingNextPage,
    infiniteScrollThreshold,
    positionPagination,
    positionToolbarAlertBanner,
    positionToolbarDropZone,
    enableTopToolbar,
    enableKeyboardNavigation,
    enableAnimations,
    enableTableHead,
    enableTableFooter,
    direction,
    setDirection,
    enableColumnVirtualization,
    layoutMode,
    localization,
    renderCaption,
    renderTopToolbar,
    enableBottomToolbar,
    renderBottomToolbar,
    renderBottomToolbarCustomActions,
  } = dt(table)
  // The grid modes size every column from the size vars (fixed layout).
  const isGridLayout = layoutMode === "grid" || layoutMode === "grid-no-grow"
  const { refs } = table.dataTable
  const animate = useAnimationsActive(enableAnimations)
  // The drop zones slide in and fade out when grouping turns on or off;
  // still while a cell or row is edited or created, as the rows are.
  const zoneMotion = animate && !isEditingOrCreating(table.getState())
  const zoneTop = usePresence<HTMLDivElement>(
    enableGrouping &&
      (positionToolbarDropZone === "top" || positionToolbarDropZone === "both"),
    zoneMotion
  )
  const zoneBottom = usePresence<HTMLDivElement>(
    enableGrouping &&
      (positionToolbarDropZone === "bottom" ||
        positionToolbarDropZone === "both"),
    zoneMotion
  )

  // The paper div feeds `refs.tablePaperRef` and, when given, the consumer's
  // own ref; a plain `ref={refs.tablePaperRef}` would be overwritten by the
  // `{...props}` spread.
  const paperElRef = React.useRef<HTMLDivElement | null>(null)
  const paperRef = React.useCallback(
    (el: HTMLDivElement | null) => {
      assignRef(refs.tablePaperRef, el)
      paperElRef.current = el
      const consumerCleanup = assignRef(refProp, el)
      // Returning a cleanup makes React 19 call it on detach instead of
      // calling this ref with `null`, so a consumer callback ref that returned
      // its own cleanup is honored and never sees `null`.
      return () => {
        assignRef(refs.tablePaperRef, null)
        paperElRef.current = null
        if (typeof consumerCleanup === "function") consumerCleanup()
        else assignRef(refProp, null)
      }
    },
    [refs.tablePaperRef, refProp]
  )

  const gridRef = React.useRef<HTMLDivElement>(null)
  const tableElRef = React.useRef<HTMLTableElement>(null)
  // One callback for the table's lifetime: a new one each render would make
  // React detach and re-attach the surface on every commit, leaving
  // `refs.tableContainerRef` empty while child effects run.
  const setSurfaceRef = React.useCallback(
    // A callback ref runs after render: writing refs there is legal React.
    // eslint-disable-next-line react-hooks/immutability
    (node: HTMLDivElement | null) => {
      gridRef.current = node
      // The exposed container ref is a RefObject, mutable by contract; read
      // through the stable table, so this callback never changes.
      // eslint-disable-next-line react-hooks/immutability
      table.dataTable.refs.tableContainerRef.current = node
    },
    [table]
  )
  // The table re-renders itself on state changes; the component holding the
  // table does not (see `useDataTable`'s `stateSelector`).
  useTableState(table, (state) =>
    Object.fromEntries(
      Object.entries(state).filter(([key]) => !ROW_STATE.has(key))
    )
  )

  // Read the direction the table actually renders in (`dir` on it or any
  // ancestor), for the behaviour CSS cannot mirror: resizing, arrow keys and
  // column virtualization.
  React.useLayoutEffect(() => {
    const el = gridRef.current
    if (!el) return
    const measured = getComputedStyle(el).direction === "rtl" ? "rtl" : "ltr"
    if (measured !== direction) setDirection(measured)
  })
  const { sensors, collisionDetection, handleDragEnd } = useTableDnd(table)
  const accessibility = useDragAnnouncements(table)
  // Inside a DataTableDndProvider the table joins the provider's drag
  // context (rows can then move between tables) instead of having its own.
  const dndScope = useDndScope()
  const dndKey = React.useId()
  // The screen-reader instructions of rows dragged by themselves.
  const rowDragDescriptionId = React.useId()
  const dndEntry = {
    table: table as unknown as DataTableInstance<never>,
    collisionDetection,
    handleDragEnd,
    announcements: accessibility.announcements,
    screenReaderInstructions: accessibility.screenReaderInstructions,
  }
  const dndEntryRef = React.useRef(dndEntry)
  React.useLayoutEffect(() => {
    dndEntryRef.current = dndEntry
  })
  React.useEffect(() => {
    if (!dndScope) return
    // The provider reads the latest handlers through this proxy.
    const latest = dndEntryRef
    return dndScope.register(dndKey, {
      get table() {
        return latest.current.table
      },
      collisionDetection: (args) => latest.current.collisionDetection(args),
      handleDragEnd: (event) => latest.current.handleDragEnd(event),
      get announcements() {
        return latest.current.announcements
      },
      get screenReaderInstructions() {
        return latest.current.screenReaderInstructions
      },
    })
  }, [dndScope, dndKey])
  // Ask the provider for its touch hold while rows are dragged by
  // themselves.
  const isRowDragMode = usesRowDragMode(table)
  React.useEffect(() => {
    if (dndScope && isRowDragMode) return dndScope.requestTouchHold()
  }, [dndScope, isRowDragMode])
  // The row being dragged, kept rendered by the row virtualizer while the
  // drag scrolls it out of the window (see DraggedRowTracker).
  const [draggedRowId, setDraggedRowId] = React.useState<string | null>(null)
  // Whether a row is being dragged by itself: the grid keys then belong to
  // the drag (see `useGridNavigation`). A ref, as the keys read it when
  // pressed and nothing is drawn from it.
  const rowDraggingRef = React.useRef(false)
  const {
    rowVirtualizer,
    columnVirtualizer,
    virtualItems,
    virtualColumns,
    withColumnSpacers,
    withHeaderSpacers,
  } = useTableVirtualizers(table, gridRef, tableElRef, draggedRowId)

  // Keyboard navigation works on display indexes (top, center, bottom rows;
  // visible leaf columns), which it maps back to the virtualizers' indexes to
  // scroll a cell that is not rendered into view.
  const { onKeyDown, onFocus, onBlur, scheduleSync } =
    useGridNavigation<HTMLDivElement>({
      enabled: enableKeyboardNavigation,
      rtl: direction === "rtl",
      isRowDragging: () => rowDraggingRef.current,
      ref: gridRef,
      rowCount: () =>
        table.getTopRows().length +
        table.getCenterRows().length +
        table.getBottomRows().length,
      colCount: () => table.getVisibleLeafColumns().length,
      scrollToCell: ({ row, col }) => {
        if (enableRowVirtualization) {
          const center = table.getCenterRows()[row - table.getTopRows().length]
          const index = center
            ? virtualItems.findIndex(
                (item) => !item.detail && item.row.id === center.id
              )
            : -1
          if (index >= 0) rowVirtualizer.scrollToIndex(index)
        }
        if (enableColumnVirtualization) columnVirtualizer.scrollToIndex(col)
      },
    })

  // Infinite scroll: observe a bottom sentinel against the scroll surface and
  // ask the consumer to append the next chunk when it nears the viewport.
  const loadedRows = enableInfiniteScroll
    ? table.getCoreRowModel().flatRows
    : undefined
  const sentinelRef = useInfiniteScroll({
    enabled: enableInfiniteScroll,
    hasNextPage,
    isFetchingNextPage,
    onLoadMore,
    threshold: infiniteScrollThreshold,
    scrollRef: gridRef,
    // The loaded rows, not the shown ones: a chunk that a filter hides was
    // still loaded.
    rowCount: loadedRows?.length,
    lastRow: loadedRows?.at(-1)?.original,
    data: table.options.data,
  })

  const hasRows =
    table.getTopRows().length +
      table.getCenterRows().length +
      table.getBottomRows().length >
    0
  const showFooter = enableTableFooter && hasFooter(table)

  // Grid semantics (keyboard navigation makes the table a grid): the full row
  // and column counts, since virtualization and pinning render a subset.
  const isGrid = enableKeyboardNavigation
  const ariaRowCount =
    getHeaderRowCount(table) +
    getDataRowCount(table) +
    (showFooter ? table.getFooterGroups().length : 0)
  const isBusy = isLoading || isSaving

  useRowPinningDisplay({
    table,
    surfaceRef: gridRef,
    // Only while they are there, so the hook starts over when they come.
    stickyHeader: enableStickyHeader && enableTableHead,
    stickyFooter: dt(table).enableStickyFooter && showFooter,
  })

  const fullscreen = useFullscreenModal({
    paperRef: paperElRef,
    isFullscreen,
    exit: () => setIsFullscreen(false),
    isRowDragging: () => rowDraggingRef.current,
  })

  const columnSizing = table.getState().columnSizing
  const columnSizingInfo = table.getState().columnSizingInfo
  const flatHeaders = table.getFlatHeaders()
  const useSizeVars = enableColumnResizing || isGridLayout
  const columnSizeVars = React.useMemo(
    () => (useSizeVars ? getColumnSizeVars(table) : {}),
    // columnSizing/Info are intentional triggers: recompute vars on resize;
    // the headers change when columns are shown, hidden or replaced.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [useSizeVars, table, columnSizing, columnSizingInfo, flatHeaders]
  )
  useColumnGrow(table, gridRef, layoutMode === "grid")
  usePinnedOffsets(table, gridRef, tableElRef, !useSizeVars)
  const totalSize = table.getTotalSize()
  // Fixed layout makes per-column widths authoritative (auto layout would
  // stretch/redistribute them and ignore a resize). In grid mode the table is
  // its columns' sizes plus the spare width they grew by (`--table-grow`,
  // see `useColumnGrow`); without grow, just their sizes. With resizing in
  // semantic mode, `max(100%, totalSize)` keeps the table at least as wide as
  // the surface: when the columns are narrower than the surface, fixed layout
  // distributes the slack proportionally so they fill it (no trailing empty
  // space); when they outgrow the surface, the table exceeds 100% and scrolls
  // horizontally.
  const tableWidth =
    layoutMode === "grid"
      ? `calc((${totalSize} + var(${TABLE_GROW_VAR}, 0)) * 1px)`
      : layoutMode === "grid-no-grow"
        ? `${totalSize}px`
        : enableColumnResizing
          ? `max(100%, ${totalSize}px)`
          : undefined

  const dndContent = (
    <>
      {enableRowVirtualization && (
        <DraggedRowTracker
          tableKey={dndScope ? dndKey : null}
          onChange={setDraggedRowId}
        />
      )}
      {isRowDragMode && (
        <RowDraggingFlag
          tableKey={dndScope ? dndKey : null}
          flagRef={rowDraggingRef}
        />
      )}
      {isRowDragMode && (
        <RowDragDescription
          id={rowDragDescriptionId}
          text={localization.dragInstructionsRow}
        />
      )}
      {zoneTop.present && (
        <DropToGroupZoneRegion
          table={table}
          config={dt(table)}
          presenceRef={zoneTop.ref}
          leaving={zoneTop.leaving}
          flushTop={
            renderTopToolbar != null ||
            enableTopToolbar ||
            (enablePagination &&
              (positionPagination === "top" || positionPagination === "both"))
          }
        />
      )}

      <div
        {...mergeProps(
          // The callback ref runs after render, not during it.
          // eslint-disable-next-line react-hooks/refs
          {
            ref: setSurfaceRef,
            onKeyDown,
            onFocus,
            onBlur,
            // Focusable (not a Tab stop) so keyboard navigation can park
            // focus here when the focused cell scrolls out of a virtual
            // window.
            tabIndex: enableKeyboardNavigation ? -1 : undefined,
            "data-slot": "data-table-surface",
            className: cn(
              // This surface is the single scroll container for both axes, so
              // the sticky header/footer engage and the horizontal scrollbar
              // stays pinned to the visible bottom. Neutralize the shadcn
              // <Table> wrapper's own overflow so it doesn't become a second
              // (unbounded) scroll container that breaks sticky positioning.
              "relative overflow-auto bg-card text-card-foreground *:data-[slot=table-container]:overflow-visible",
              // A column dragged past the end of the table must not widen what
              // the surface scrolls to: the drag scrolls it while the pointer
              // is near an edge, and would take the table's end, with the
              // columns pinned there, away from under the pointer. The wrapper
              // clips it, as wide as the table or the surface, whichever is
              // wider, so all of the column that is in view stays drawn.
              "*:data-[slot=table-container]:has-[>table>thead>tr>th[data-dragging]]:min-w-min *:data-[slot=table-container]:has-[>table>thead>tr>th[data-dragging]]:overflow-x-clip",
              // Lines between the surface and the toolbars around it. The
              // negative margin tucks a line under the card's edge (its
              // overflow clips it) when nothing sits on that side.
              "-my-px border-y",
              // No scroll anchoring: on a sort or filter the browser would
              // follow one reordered row and scroll the table after it.
              "[overflow-anchor:none]",
              // Inside the edge: the card clips anything drawn outside it.
              "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring/50",
              // MRT-parity default bound: with a sticky header the surface
              // caps near the viewport height, so tall content (long groups,
              // trees, detail panels) scrolls internally under the pinned
              // header instead of stretching the page. A `slotProps.surface`
              // class (via tailwind-merge) or `enableStickyHeader: false` opts
              // out.
              enableStickyHeader &&
                "max-h-[clamp(350px,calc(100dvh-200px),9999px)]",
              enableRowVirtualization && "max-h-150",
              // Full screen: the surface takes the room the toolbars leave
              // and scrolls inside it, so they stay in view.
              isFullscreen && "max-h-none min-h-0 flex-1"
            ),
          } as React.ComponentProps<"div">,
          getSlotProps(table, "surface", {})
        )}
      >
        {/* First in the surface: a zero-height sticky anchor, so the banner
            over the header row takes no room and comes before the header in
            the Tab order. */}
        {positionToolbarAlertBanner === "head-overlay" && enableTableHead && (
          <HeadOverlayBannerRegion table={table} config={dt(table)} />
        )}
        {animate && (
          <div
            data-slot="data-table-motion-layer"
            aria-hidden
            // Sized and clipped to the table while it shows leave copies,
            // so they never extend the scroll area (see `layerClip`).
            className="pointer-events-none absolute top-0 left-0 h-0 w-full overflow-x-visible overflow-y-clip"
          />
        )}
        {showProgressBars && (
          // A zero-height strip stuck to the top-left of the visible area, so
          // the bar stays in view however far the rows are scrolled.
          <div
            data-slot="data-table-progress"
            className="sticky start-0 top-0 z-30 h-0"
            role="presentation"
          >
            {/* @keyframes can't go in an inline style attribute, so the rule
                    lives in this co-located <style> — keeping the table
                    self-contained (no globals.css / registry CSS needed). The
                    animation itself is applied inline; reduced motion stops it. */}
            <style>
              {
                "@keyframes data-table-progress{from{transform:translateX(-100%)}to{transform:translateX(400%)}}@media (prefers-reduced-motion:reduce){[data-slot=data-table-progress-bar]{animation:none!important}}"
              }
            </style>
            <div className="absolute inset-x-0 top-0 h-0.5 overflow-hidden bg-primary/20">
              <div
                data-slot="data-table-progress-bar"
                className="h-full w-1/3 bg-primary"
                style={{
                  animation: "data-table-progress 1.1s ease-in-out infinite",
                }}
              />
            </div>
          </div>
        )}

        {/* Before the table: it reads the rows before React updates them. */}
        <DataTableRowMotion
          table={table}
          tableRef={tableElRef}
          active={animate}
        />
        <Table
          {...mergeProps(
            // The ref is forwarded to the element, not read during render.
            // eslint-disable-next-line react-hooks/refs
            {
              ref: tableElRef,
              role: isGrid ? "grid" : undefined,
              "aria-rowcount": isGrid ? ariaRowCount : undefined,
              "aria-colcount": isGrid
                ? table.getVisibleLeafColumns().length
                : undefined,
              "aria-busy": isBusy || undefined,
              style: {
                ...columnSizeVars,
                ...(tableWidth ? { width: tableWidth } : null),
              },
              className: cn(useSizeVars && "table-fixed", EDGE_CELL_PADDING),
            } as React.ComponentProps<"table">,
            getSlotProps(table, "table", {})
          )}
        >
          {renderCaption && <CaptionRegion table={table} config={dt(table)} />}
          {/* The browser takes the widths from the first row. A cell there
              that spans columns (a header group, or a span in the first body
              row when there is no header) would lose them (see
              ColumnSizing). */}
          {useSizeVars &&
            (enableTableHead
              ? table.getHeaderGroups().length > 1
              : getHasColumnSpans(table)) && (
              <ColumnSizing
                table={table}
                virtualColumns={virtualColumns}
                totalWidth={columnVirtualizer.getTotalSize()}
              />
            )}
          {enableTableHead && (
            <HeaderRegion
              table={table}
              config={dt(table)}
              withHeaderSpacers={withHeaderSpacers}
            />
          )}
          <GridSyncContext.Provider value={scheduleSync}>
            <MemoizedDataTableBody
              table={table}
              rowVirtualizer={rowVirtualizer}
              virtualItems={virtualItems}
              virtualColumns={virtualColumns}
              withColumnSpacers={withColumnSpacers}
              withHeaderSpacers={withHeaderSpacers}
            />
          </GridSyncContext.Provider>
          {showFooter && (
            <FooterRegion
              table={table}
              config={dt(table)}
              withHeaderSpacers={withHeaderSpacers}
            />
          )}
        </Table>

        {enableInfiniteScroll && hasRows && (
          <>
            {/* Bottom sentinel: when it scrolls near the viewport (within
                    `infiniteScrollThreshold`px) the table asks for the next
                    chunk. Sits after the rendered window, so it works with or
                    without row virtualization. `sticky start-0` keeps it within
                    the horizontal viewport so a wide (horizontally scrolled)
                    table still triggers — the IntersectionObserver checks both
                    axes, and a start-anchored sentinel would otherwise scroll
                    out of the root rect. */}
            <div
              ref={sentinelRef}
              data-slot="data-table-infinite-sentinel"
              aria-hidden
              className="sticky start-0 h-px w-full"
            />
            {isFetchingNextPage && (
              <div
                data-slot="data-table-infinite-loader"
                role="status"
                className="sticky start-0 flex items-center justify-center gap-2 py-3 text-sm text-muted-foreground"
              >
                <span
                  aria-hidden
                  className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent"
                />
                {localization.loadingMore}
              </div>
            )}
          </>
        )}

        {showLoadingOverlay && hasRows && (
          <div className="absolute inset-0 z-10 bg-card/40" aria-hidden />
        )}
      </div>

      {zoneBottom.present && (
        <DropToGroupZoneRegion
          table={table}
          config={dt(table)}
          presenceRef={zoneBottom.ref}
          leaving={zoneBottom.leaving}
          flushBottom={
            renderBottomToolbar != null ||
            (enableBottomToolbar &&
              (renderBottomToolbarCustomActions != null ||
                (enablePagination &&
                  (positionPagination === "bottom" ||
                    positionPagination === "both"))))
          }
        />
      )}
      {/* Last: the table's own drop targets register before them. */}
      <PlacedGroupZoneTargets table={table} />
    </>
  )

  return (
    <DataTableProvider table={table}>
      <DropTargetCard
        tableKey={dndScope ? dndKey : null}
        {...mergeProps(
          // The ref is forwarded to the element, not read during render.
          // eslint-disable-next-line react-hooks/refs
          {
            ref: paperRef,
            "data-slot": "data-table",
            className: cn(
              // The app's card, minus its content spacing: the parts inside
              // set their own. It clips them to its corners: not every
              // style's card does that on its own, and the square header and
              // the surface's tucked-away lines rely on it.
              "relative w-full gap-0 overflow-hidden py-0",
              // The timing of this table's own controls (nearest root wins).
              MOTION_ROOT_CLASS,
              DENSITY_PADDING_VARS,
              // Edge to edge: no frame, whether the style draws it as a ring
              // or a border.
              isFullscreen &&
                "fixed inset-0 z-50 rounded-none border-0 shadow-none ring-0 outline-none"
            ),
            // Takes the focus when full screen opens (not a Tab stop).
            tabIndex: isFullscreen ? -1 : undefined,
            "data-density": density,
            "data-animations": animate ? "" : undefined,
            // Full screen covers the page, so it is a modal dialog meanwhile.
            role: isFullscreen ? "dialog" : undefined,
            "aria-modal": isFullscreen || undefined,
            onKeyDown: fullscreen.onKeyDown,
          } as React.ComponentProps<"div">,
          getSlotProps(table, "root", {}),
          { ...props, className, onKeyDown: onKeyDownProp }
        )}
      >
        {/* First, out of the flow: the drop zones' spacing keys off the
            banners right next to them. */}
        {dndScope && <TableDropTarget tableKey={dndKey} />}
        <div role="status" aria-live="polite" className="sr-only">
          {isLoading ? localization.loading : ""}
        </div>
        {renderTopToolbar ? (
          <CustomTopToolbarRegion table={table} config={dt(table)} />
        ) : (
          enableTopToolbar && (
            <ToolbarRegion
              table={table}
              config={dt(table)}
              // Forwarding the exposed ref objects as props (not reading
              // .current during render).
              toolbarRef={refs.topToolbarRef}
              searchInputRef={refs.searchInputRef}
            />
          )
        )}
        {positionToolbarAlertBanner === "top" && (
          <AlertBannerRegion table={table} config={dt(table)} />
        )}

        {enablePagination &&
          (positionPagination === "top" || positionPagination === "both") && (
            <PaginationRegion table={table} config={dt(table)} />
          )}

        <RowDragDescriptionContext.Provider
          value={isRowDragMode ? rowDragDescriptionId : null}
        >
          <DndKeyContext.Provider value={dndScope ? dndKey : null}>
            {dndScope ? (
              dndContent
            ) : (
              <DndContext
                sensors={sensors}
                accessibility={accessibility}
                collisionDetection={collisionDetection}
                onDragEnd={handleDragEnd}
              >
                {dndContent}
                {isRowDragMode && <RowDragPreview table={table} />}
              </DndContext>
            )}
          </DndKeyContext.Provider>
        </RowDragDescriptionContext.Provider>

        {positionToolbarAlertBanner === "bottom" && (
          <AlertBannerRegion table={table} config={dt(table)} />
        )}

        {/* A replaced bottom toolbar is drawn whatever `enableBottomToolbar`
            says, as a replaced top one is. */}
        {(renderBottomToolbar != null || enableBottomToolbar) && (
          <BottomToolbarRegion table={table} config={dt(table)} />
        )}

        <DataTableEditModal table={table} />
      </DropTargetCard>
    </DataTableProvider>
  )
}
