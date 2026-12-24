"use client"

import {
  setStateSlice,
  useTable,
  type RowData,
  type TableState,
  type Updater,
} from "@tanstack/react-table"
import * as React from "react"

import {
  GLOBAL_FILTER_MODES,
  VALUELESS_MODES,
  type FilterMode,
  type GlobalFilterMode,
} from "../fns/filter-fns"
import { flattenLeafColumns } from "../helpers/flatten-leaf-columns"
import { mapPinningUpdater, toCorePinning } from "../helpers/column-pinning"
import { getColumnLabel } from "../helpers/column-label"
import { getEffectiveMode } from "../helpers/effective-filter-mode"
import {
  getColumnDefMinWidth,
  getColumnDefPreferredWidth,
  getHeaderControlsWidth,
  getInlineExpandAllWidth,
  isDataColumnDef,
  type HeaderControlsOptions,
} from "../helpers/header-controls"
import { measureColumnWidth } from "../helpers/measure-column-width"
import { getUnspannedCellTest } from "../helpers/column-spans"
import {
  findFirstDataColumnId,
  getColumnDefId,
  getFirstDataColumnId,
  rowHasInlineExpander,
} from "../helpers/first-data-column"
import { getTreeCellInsetRem } from "../helpers/tree-inset"
import { toCallerHandle } from "../helpers/stable-instance"
import { toDataTableState } from "../helpers/table-state"
import {
  withOptionDefaults,
  withoutUndefined,
} from "../helpers/undefined-values"
import { useAdvancedFilter } from "../hooks/use-advanced-filter"
import { useColumnFilterModes } from "../hooks/use-column-filter-modes"
import { DefaultAggregatedCell } from "../components/body/render-body-cell"
import { createEditingActions } from "../hooks/use-editing-state"
import {
  useControlledState,
  useReleasedState,
} from "../hooks/use-controlled-state"
import { createFilterChangeHandlers } from "../hooks/use-filter-draft"
import { useGlobalFilterMode } from "../hooks/use-global-filter-mode"
import { usePageIndexSync } from "../hooks/use-page-index-sync"
import { useTableStateListener } from "../hooks/use-table-state"
import { useTreeColumnId } from "../hooks/use-tree-column-id"
import { useResolvedColumns } from "../hooks/use-resolved-columns"
import { useDataTableConfigContext } from "./config-context"
import {
  createDataTableFeatures,
  DATA_TABLE_METHODS,
  type DataTableFeatures,
  type RowModelGates,
} from "./features"
import { resolveIcons } from "./icons"
import { defaultLocalization, mergeLocalization } from "./localization"
import { dt } from "./internal"
import { NOT_IN_LEAVE_COPY } from "./motion"
import {
  changeHandlerKey,
  EMPTY_ADVANCED_FILTER,
  getUiState,
  makeUiStateHandler,
  withLiveUiState,
  UI_STATE_KEYS,
  type DataTableUiState,
  type DataTableUiStateKey,
} from "./ui-state"
import type {
  DataTableConfig,
  DataTableInstance,
  UseDataTableOptions,
} from "./types"
import type { DataTableColumnDef, DataTableRow } from "./table-types"

type CoreTableState = Partial<TableState<DataTableFeatures>>
type CoreStoreState = TableState<DataTableFeatures>

/** The default `useTable` selector: the calling component re-renders on no
 *  table state change. */
const selectNothing = () => null

const DEFAULT_PAGE_SIZE_OPTIONS = [5, 10, 25, 50, 100]
const NO_FILTER_FNS = {}
// An empty visibility state: every column is shown.
const NO_VISIBILITY: Record<string, boolean> = {}
// Lets every row of a detail-panel table expand.
const EVERY_ROW_CAN_EXPAND = () => true

/**
 * Core hook. Wraps `useTable` with MRT-flavoured defaults (row models,
 * auto-injected selection column, localization) and attaches our presentation
 * feature flags to the instance as `table.dataTable` (with the UI state in
 * `table.getState()` and its setters on `table`). Returns the
 * enriched instance to hand to `<DataTable table={table} />`.
 *
 * Controlled data state (sorting/filtering/pagination/selection/visibility),
 * `manual*` server-side flags, and `getRowId` all pass straight through to
 * TanStack via the spread options. The presentation state is split into focused
 * hooks (`use-editing-state`, `use-column-filter-modes`, `use-global-filter-mode`,
 * `use-resolved-columns`, `use-page-index-sync`); this hook wires
 * them together and assembles the `tableInstance` config.
 */
export function useDataTable<TData extends RowData>(
  options: UseDataTableOptions<TData>
): DataTableInstance<TData> {
  const {
    localization: localizationProp,
    icons: iconsProp,
    isLoading = false,
    isSaving = false,
    showProgressBars: showProgressBarsProp,
    showSkeletons: showSkeletonsProp,
    showLoadingOverlay: showLoadingOverlayProp,
    enableFacetedValues = true,
    enableColumnActions = true,
    enableStickyHeader = true,
    enablePagination: enablePaginationProp = true,
    enableInfiniteScroll = false,
    onLoadMore,
    hasNextPage = false,
    isFetchingNextPage = false,
    infiniteScrollThreshold = 200,
    positionPagination = "bottom",
    paginationDisplayMode = "default",
    pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
    slotProps,
    displayColumnDefOptions,
    defaultDisplayColumn,
    enableBatchRowSelection = true,
    onEditingRowCancel,
    onCreatingRowCancel,
    renderEditRowDialogContent,
    renderCreateRowDialogContent,
    positionCreatingRow = "top",
    columnFilterDisplayMode = "subheader",
    positionGlobalFilter = "right",
    positionToolbarAlertBanner = "top",
    positionToolbarDropZone = "top",
    positionActionsColumn = "last",
    positionExpandColumn = "first",
    selectAllMode = "page",
    enableSelectAll = true,
    enableTopToolbar = true,
    enableBottomToolbar = true,
    enableDensityToggle = true,
    enableFullscreenToggle = true,
    enableKeyboardNavigation = true,
    enableAnimations = true,
    enableColumnFilterModes = true,
    enableFilterMatchHighlighting = true,
    enableGlobalFilter = true,
    enableGlobalFilterModes = true,
    enableGlobalFilterRankedResults = false,
    filterFns: customFilterFns = NO_FILTER_FNS,
    sortFns: customSortFns,
    aggregationFns: customAggregationFns,
    columnFilterModeOptions,
    globalFilterModeOptions = GLOBAL_FILTER_MODES as GlobalFilterMode[],
    onDensityChange,
    onIsFullscreenChange,
    onShowColumnFiltersChange,
    onShowGlobalFilterChange,
    enableAdvancedFilter = false,
    onAdvancedFilterChange,
    onGlobalFilterModeChange,
    onColumnFilterModesChange,
    onShowAdvancedFilterPanelChange,
    onEditingCellChange,
    onEditingRowIdChange,
    onIsCreatingChange,
    onRowDraftChange,
    enableColumnOrdering = false,
    enableColumnPinning = false,
    enableColumnResizing = false,
    layoutMode = "semantic",
    enableColumnAutosize: enableColumnAutosizeProp,
    enableRowOrdering: enableRowOrderingOption = false,
    enableTreeGuides = false,
    rowDragMode = "handle",
    canDropRow,
    enableRowPinning = false,
    enableRowNumbers = false,
    rowNumberMode = "static",
    onRowOrderChange,
    onRowDropRefused,
    enableGrouping = false,
    enableExpanding: enableExpandingProp,
    enableStickyFooter = false,
    enableTableHead = true,
    rowPinningDisplayMode = "top-and-bottom",
    enableRowDragging = false,
    onRowDragEnd,
    enableTableFooter = true,
    enableExpandAll = true,
    renderDetailPanel,
    enableEditing: enableEditingProp = false,
    editDisplayMode = "cell",
    createDisplayMode = "modal",
    createRowDefaults,
    enableClickToCopy = false,
    enableCellActions = false,
    onEditingCellSave,
    onEditingRowSave,
    onCreatingRowSave,
    renderRowActions,
    renderCellActionMenuItems,
    renderRowActionMenuItems,
    renderColumnActionsMenuItems,
    renderColumnFilterModeMenuItems,
    renderGlobalFilterModeMenuItems,
    renderCaption,
    onRowClick,
    onRowDoubleClick,
    onCellClick,
    onCellDoubleClick,
    enableRowVirtualization = false,
    enableColumnVirtualization = false,
    estimateRowHeight = 52,
    virtualOverscan = 8,
    rowHeight,
    getRowHeight,
    rowVirtualizerOptions,
    columnVirtualizerOptions,
    rowVirtualizerInstanceRef,
    columnVirtualizerInstanceRef,
    enableToolbarInternalActions = true,
    title,
    renderTopToolbarCustomActions,
    renderTopToolbar,
    renderBottomToolbar,
    renderToolbarInternalActions,
    renderBottomToolbarCustomActions,
    renderEmpty,
    stateSelector,
    columns,
    ...tableOptions
  } = options

  // A per-row function turns editing on; it then decides row by row.
  const enableEditing = enableEditingProp !== false
  // Stable identities (rows re-render when a config member changes); they
  // read the latest options through this ref.
  const editingOptionsRef = React.useRef({
    enableEditingProp,
    onEditingRowCancel,
    onCreatingRowCancel,
  })
  // eslint-disable-next-line react-hooks/refs
  editingOptionsRef.current = {
    enableEditingProp,
    onEditingRowCancel,
    onCreatingRowCancel,
  }
  const getCanEditRow = React.useCallback((row: DataTableRow<TData>) => {
    const enabled = editingOptionsRef.current.enableEditingProp
    return typeof enabled === "function" ? enabled(row) : enabled
  }, [])

  // Infinite scroll implies a single growing page: hide the pager and drop the
  // pagination row model so every appended row renders.
  const enablePagination = enableInfiniteScroll ? false : enablePaginationProp

  // App-wide defaults from a surrounding DataTableConfigProvider (if any) sit
  // between the built-in defaults and per-call options.
  const configCtx = useDataTableConfigContext()
  const localization = React.useMemo(
    () =>
      mergeLocalization(
        defaultLocalization,
        configCtx.localization,
        localizationProp
      ),
    [configCtx.localization, localizationProp]
  )
  const icons = React.useMemo(
    () => resolveIcons(configCtx.icons, iconsProp),
    [configCtx.icons, iconsProp]
  )

  // `enableRowOrdering` can be a function that decides, row by row, which
  // rows can be dragged.
  const enableRowOrdering = !!enableRowOrderingOption
  const getRowCanDrag =
    typeof enableRowOrderingOption === "function"
      ? enableRowOrderingOption
      : undefined

  // Expansion turns on for tree data (getSubRows), detail panels, or grouping.
  const enableExpanding =
    enableExpandingProp ??
    (!!renderDetailPanel || !!tableOptions.getSubRows || enableGrouping)
  // An expand column is needed for tree sub-rows or detail panels (grouped
  // rows carry their own chevron in the grouping cell).
  // "inline" puts the chevron of a tree row in the first data column instead
  // of a column of its own. A table with a detail panel keeps its column.
  const isExpanderInline =
    positionExpandColumn === "inline" &&
    !!tableOptions.getSubRows &&
    !renderDetailPanel
  const needsExpandColumn =
    (!!renderDetailPanel || !!tableOptions.getSubRows) && !isExpanderInline

  // Loading affordances: each can be forced on/off, else derived from the
  // loading/saving flags (progress bar for either; skeletons + overlay only
  // for the initial data load).
  const showProgressBars = showProgressBarsProp ?? (isLoading || isSaving)
  const showSkeletons = showSkeletonsProp ?? isLoading
  // An explicit `showSkeletons: true` also covers rows already shown, and
  // then replaces the dimming overlay.
  const showSkeletonsOverRows = showSkeletonsProp === true
  const showLoadingOverlay =
    showLoadingOverlayProp ?? (isLoading && !showSkeletonsOverRows)

  // The hook's stable instance (assigned after `useTable` below).
  const tableRef = React.useRef<DataTableInstance<TData> | null>(null)

  // UI state (density, full screen, editing, filter modes…) is table state in
  // the store (see core/ui-state.ts). These are its defaults, under any
  // `initialState`.
  const [uiDefaults] = React.useState<DataTableUiState>(() => ({
    density: "comfortable",
    isFullscreen: false,
    showColumnFilters: false,
    showGlobalFilter: false,
    columnFilterModes: {},
    globalFilterMode: "fuzzy",
    advancedFilter: EMPTY_ADVANCED_FILTER,
    showAdvancedFilterPanel: false,
    editingCell: null,
    editingRowId: null,
    isCreating: false,
    rowDraft: {},
    direction: "ltr",
  }))
  // The live UI state, for row-model getters and actions that run outside
  // this render.
  const readUi = React.useCallback(
    () => (tableRef.current ? getUiState(tableRef.current) : uiDefaults),
    [uiDefaults]
  )
  // The state a running filter pass works with (see `runFilterPass`).
  const filterPassUiRef = React.useRef<DataTableUiState | null>(null)
  const getUi = React.useCallback(
    () => filterPassUiRef.current ?? readUi(),
    [readUi]
  )
  // Reading the store's state builds a snapshot of every slice, and the filter
  // functions ask for their mode at every row and column. The state cannot
  // change while the rows are filtered, so one pass reads it once. A filter
  // function that runs outside a pass still reads the live state.
  const runFilterPass = React.useCallback(
    <T>(filterRows: () => T): T => {
      const outerPass = filterPassUiRef.current
      filterPassUiRef.current = readUi()
      try {
        return filterRows()
      } finally {
        filterPassUiRef.current = outerPass
      }
    },
    [readUi]
  )

  // Setters and editing transitions go through each slice's change handler,
  // like TanStack's own setters. Created once: they read the table lazily.
  const createRowDefaultsRef = React.useRef(createRowDefaults)
  // eslint-disable-next-line react-hooks/refs
  createRowDefaultsRef.current = createRowDefaults
  // eslint-disable-next-line react-hooks/refs
  const [uiActions] = React.useState(() => {
    const setter =
      <K extends DataTableUiStateKey>(key: K) =>
      (updater: Updater<DataTableUiState[K]>) => {
        const table = tableRef.current
        if (table) setStateSlice(table as never, key as never, updater as never)
      }
    return {
      setDensity: setter("density"),
      setIsFullscreen: setter("isFullscreen"),
      setDirection: setter("direction"),
      setShowColumnFilters: setter("showColumnFilters"),
      setShowGlobalFilter: setter("showGlobalFilter"),
      setColumnFilterModes: setter("columnFilterModes"),
      setGlobalFilterMode: setter("globalFilterMode"),
      setAdvancedFilter: setter("advancedFilter"),
      setShowAdvancedFilterPanel: setter("showAdvancedFilterPanel"),
      ...createEditingActions<TData>(
        () => tableRef.current,
        () => createRowDefaultsRef.current
      ),
    }
  })

  const { dynamicFilterFn, getColumnFilterKey } = useColumnFilterModes<TData>(
    columns,
    () => getUi().columnFilterModes,
    () => customFilterFns,
    tableOptions.defaultColumn?.meta
  )

  // `enableFilters: false` forces manual filtering into TanStack below; the
  // ranked-sort and faceting gates must see the same switch.
  const isManualFiltering =
    !!tableOptions.manualFiltering || tableOptions.enableFilters === false

  const { dynamicGlobalFilterFn, rankedSortedRowModel } =
    useGlobalFilterMode<TData>({
      getMode: () => getUi().globalFilterMode,
      getCustomFns: () => customFilterFns,
      enableGlobalFilterRankedResults,
      manualSorting: !!tableOptions.manualSorting,
      manualFiltering: isManualFiltering,
      enableGrouping,
    })

  const advancedFilteredRowModel = useAdvancedFilter<TData>({
    enableAdvancedFilter,
    getGroup: () => getUi().advancedFilter,
    getGlobalFilterMode: () => getUi().globalFilterMode,
    getColumnFilterKey,
    runFilterPass,
  })

  // Custom functions are registered once by name; the registered entries
  // call the latest versions through this ref.
  const customFnsRef = React.useRef({
    filterFns: customFilterFns,
    sortFns: customSortFns,
    aggregationFns: customAggregationFns,
  })
  // eslint-disable-next-line react-hooks/refs
  customFnsRef.current = {
    filterFns: customFilterFns,
    sortFns: customSortFns,
    aggregationFns: customAggregationFns,
  }

  // Row-model stages our options can switch off. Read through a ref inside the
  // (cached-once) factories so toggling an option takes effect immediately.
  const gatesRef = React.useRef<RowModelGates>(null!)
  // eslint-disable-next-line react-hooks/refs
  gatesRef.current = {
    pagination: enablePagination,
    grouping: enableGrouping,
    expanding: enableExpanding,
    faceting: enableFacetedValues && !isManualFiltering,
  }
  // The getters run inside TanStack's row-model computation and render
  // contexts, not during this render.
  // eslint-disable-next-line react-hooks/refs
  const [features] = React.useState(() =>
    createDataTableFeatures({
      gates: () => gatesRef.current,
      getTableInstance: () => tableRef.current?.dataTable,
      // Typed for this hook's `TData`; the slots take TanStack's own
      // custom-row-model type, which any `TData` fits (see `features.ts`).
      filteredRowModel: advancedFilteredRowModel,
      sortedRowModel: rankedSortedRowModel,
      uiDefaults: () => uiDefaults,
      getCustomFns: () => customFnsRef.current,
    })
  )

  // The React Compiler skips this hook: the memoized values below flow into the
  // mutable TanStack instance. Expected (TanStack v8's `useReactTable` was a
  // known-incompatible library and bailed the same way); the memos are for
  // TanStack, not the compiler.
  /* eslint-disable react-hooks/preserve-manual-memoization */
  const {
    initialState,
    state: stateProp,
    onColumnPinningChange,
    ...coreOptions
  } = tableOptions
  const controlledState = useControlledState(stateProp)

  // One change handler per UI slice: stores the value unless the slice is
  // controlled, and reports it to the consumer's callback either way.
  const uiCallbacks: {
    [K in DataTableUiStateKey]?: (value: DataTableUiState[K]) => void
  } = {
    density: onDensityChange,
    isFullscreen: onIsFullscreenChange,
    showColumnFilters: onShowColumnFiltersChange,
    showGlobalFilter: onShowGlobalFilterChange,
    advancedFilter: onAdvancedFilterChange,
    globalFilterMode: onGlobalFilterModeChange,
    columnFilterModes: onColumnFilterModesChange,
    showAdvancedFilterPanel: onShowAdvancedFilterPanelChange,
    editingCell: onEditingCellChange,
    editingRowId: onEditingRowIdChange,
    isCreating: onIsCreatingChange,
    rowDraft: onRowDraftChange,
  }
  const uiHandlers = Object.fromEntries(
    // The handlers read the table when they run, not during this render.
    // eslint-disable-next-line react-hooks/refs
    UI_STATE_KEYS.map((key) => [
      changeHandlerKey(key),
      makeUiStateHandler(
        () => tableRef.current,
        key,
        controlledState.controlled?.[key] !== undefined,
        uiCallbacks[key] as never
      ),
    ])
  )
  const pinningChange = React.useMemo(
    () => onColumnPinningChange && mapPinningUpdater(onColumnPinningChange),
    [onColumnPinningChange]
  )

  const enableRowSelection =
    tableOptions.enableRowSelection != null
      ? !!tableOptions.enableRowSelection
      : false

  // Columns with a consumer-provided cell renderer are left untouched by
  // auto-highlighting (the consumer owns their markup).
  // `defaultColumn.cell` counts too, unless a def has its own `cell` key; only
  // whether it is given, so an inline one keeps the set (and the rows) stable.
  const hasDefaultCell = tableOptions.defaultColumn?.cell != null
  const columnsWithCustomCell = React.useMemo(() => {
    const set = new Set<string>()
    for (const def of flattenLeafColumns(columns)) {
      const key = getColumnDefId(def)
      const hasCell = "cell" in def ? def.cell != null : hasDefaultCell
      if (key && hasCell) set.add(key)
    }
    return set
  }, [columns, hasDefaultCell])

  const resolvedColumns = useResolvedColumns<TData>({
    columns,
    // There is no handle column when the row itself is dragged.
    enableRowOrdering:
      (enableRowOrdering || enableRowDragging) && rowDragMode !== "row",
    enableRowSelection,
    selectAllMode,
    enableSelectAll,
    needsExpandColumn,
    positionExpandColumn,
    enableRowNumbers,
    rowNumberMode,
    // Select modes pin by selection, so they show no pin buttons.
    enableRowPinning:
      enableRowPinning && !rowPinningDisplayMode.startsWith("select"),
    // Only whether they are given: the cells read the callbacks themselves, so
    // inline ones don't rebuild the columns.
    hasRowActions: !!renderRowActions || !!renderRowActionMenuItems,
    positionActionsColumn,
    enableEditing,
    editDisplayMode,
    localization,
    icons,
    displayColumnOptions: { defaultDisplayColumn, displayColumnDefOptions },
  })

  // Which header affordances render — shared by the column sizing below, the
  // autosize measurement, and the header components, so they can't diverge.
  const headerControlsOptions = React.useMemo<HeaderControlsOptions>(
    () => ({
      enableColumnActions,
      enableColumnOrdering,
      enableGrouping,
      enableColumnPinning,
      enableColumnVirtualization,
      columnFilterDisplayMode,
      // Makes room for the expand-all button in the tree column's header.
      isExpanderInline,
    }),
    [
      isExpanderInline,
      enableColumnActions,
      enableColumnOrdering,
      enableGrouping,
      enableColumnPinning,
      enableColumnVirtualization,
      columnFilterDisplayMode,
    ]
  )

  // Size each data column so its header controls are never clipped. Under
  // `table-layout: fixed` a `<th>` is pinned to `getSize()` and clips overflow,
  // and CSS `min-width` is ignored — so the drag grip / actions / filter button
  // (all shrink-0) would be hidden behind a long label or a small size.
  //  • minSize — a hard floor (controls + a sliver of label) that raises
  //    `getSize()` and stops the resize drag; the label truncates past it.
  //  • size — the at-rest default, widened to fit the full header so nothing is
  //    truncated until the user drags narrower; only when no size was pinned.
  // Done here as a pure transform (not a post-build mutation) so React Compiler
  // keeps it and the SSR and client size vars match — a mutation in a memo/effect
  // is dead-code-eliminated on the client and desyncs hydration.
  const baseColumnSize = tableOptions.defaultColumn?.size ?? 150
  const baseMinSize = tableOptions.defaultColumn?.minSize ?? 0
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
  const visibility =
    tableOptions.state?.columnVisibility ??
    initialState?.columnVisibility ??
    NO_VISIBILITY
  const [firstRenderTreeColumnId] = React.useState(() =>
    findFirstDataColumnId(
      flattenLeafColumns(resolvedColumns)
        .map(getColumnDefId)
        .filter((id): id is string => id != null && visibility[id] !== false)
    )
  )
  const treeColumnId = useTreeColumnId(
    tableRef,
    isExpanderInline,
    firstRenderTreeColumnId
  )
  // Where the browser lays the columns out by their content, it never clips a
  // header, so the columns of a header group are left alone there.
  const hasFixedWidths = enableColumnResizing || layoutMode !== "semantic"
  const sizedColumns = React.useMemo(() => {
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
        def.minSize ?? baseMinSize,
        getColumnDefMinWidth(def, headerControlsOptions) + expandAll
      )
      // A column with no data accessor keeps its own default size.
      if (!isDataColumnDef(def)) return { ...def, minSize }
      const size =
        def.size != null
          ? def.size
          : Math.max(
              baseColumnSize,
              getColumnDefPreferredWidth(def, headerControlsOptions) + expandAll
            )
      return { ...def, minSize, size }
    }
    return resolvedColumns.map((def) => sizeDef(def))
  }, [
    resolvedColumns,
    headerControlsOptions,
    baseColumnSize,
    baseMinSize,
    treeColumnId,
    hasFixedWidths,
  ])

  /* eslint-enable react-hooks/preserve-manual-memoization */

  // Subscribes the calling component to nothing by default (DataTable
  // subscribes to what it shows), or to what `stateSelector` picks.
  const selectState = stateSelector
    ? (state: CoreStoreState) => stateSelector(toDataTableState(state))
    : selectNothing
  const reactTable = useTable<DataTableFeatures, TData, unknown>(
    {
      ...withOptionDefaults(
        "onColumnPinningChange" in tableOptions
          ? { ...coreOptions, onColumnPinningChange: pinningChange }
          : coreOptions,
        // eslint-disable-next-line react-hooks/refs
        tableRef.current
      ),
      features,
      initialState:
        initialState &&
        (withoutUndefined({
          ...initialState,
          columnPinning:
            initialState.columnPinning &&
            toCorePinning(initialState.columnPinning),
        }) as CoreTableState),
      state: controlledState.state,
      ...uiHandlers,
      // The handlers read the table when they run, not during this render.
      // eslint-disable-next-line react-hooks/refs
      ...createFilterChangeHandlers(() => tableRef.current, tableOptions),
      columns: sizedColumns,
      // Default page-reset off: TanStack's auto-reset runs a state update during
      // render (warns in React 19 dev). We reset on filter changes via an effect
      // below instead. Consumers can re-enable by passing the option explicitly.
      autoResetPageIndex: tableOptions.autoResetPageIndex ?? false,
      // `enableFilters: false` is the master switch; TanStack v9 still applies
      // filters handed in through state, so hand the (no-op) filtering to us.
      // Spread conditionally: an own `undefined` key would override a consumer
      // `manualFiltering`.
      ...(tableOptions.enableFilters === false && { manualFiltering: true }),
      defaultColumn: {
        filterFn: dynamicFilterFn,
        aggregatedCell: DefaultAggregatedCell,
        ...withoutUndefined(tableOptions.defaultColumn ?? {}),
      },
      enableGlobalFilter,
      globalFilterFn: tableOptions.globalFilterFn ?? dynamicGlobalFilterFn,
      enableColumnPinning,
      enableColumnResizing,
      columnResizeMode: tableOptions.columnResizeMode ?? "onChange",
      // Dragging a right-to-left column's edge to the left widens it.
      columnResizeDirection:
        // eslint-disable-next-line react-hooks/refs
        tableOptions.columnResizeDirection ?? getUi().direction,
      enableRowPinning,
      keepPinnedRows: tableOptions.keepPinnedRows ?? true,
      enableGrouping,
      // The `grouping` state outlives `enableGrouping`: its columns are only
      // moved while they group the rows.
      groupedColumnMode: enableGrouping
        ? (tableOptions.groupedColumnMode ?? "reorder")
        : false,
      enableExpanding,
      // Detail panels expand arbitrary rows; tree data uses getSubRows' own logic.
      getRowCanExpand:
        tableOptions.getRowCanExpand ??
        (renderDetailPanel ? EVERY_ROW_CAN_EXPAND : undefined),
    },
    selectState
  )

  // v9's useTable returns a fresh wrapper every render; keep one instance for
  // the hook's lifetime (v8 semantics: consumers and our memos rely on a stable
  // `table`) and refresh its fields from the latest wrapper.
  const table = Object.assign(
    // eslint-disable-next-line react-hooks/refs
    tableRef.current ?? ({} as DataTableInstance<TData>),
    reactTable,
    { getState: () => toDataTableState(reactTable.store.state) }
  )
  // eslint-disable-next-line react-hooks/refs
  tableRef.current = table

  const ui = getUiState(table)
  const enableColumnFilters = tableOptions.enableColumnFilters !== false

  // The measured direction reaches column resizing through the options, which
  // the calling component no longer refreshes on state changes.
  const ownResizeDirection = tableOptions.columnResizeDirection
  useTableStateListener(table, () => {
    if (ownResizeDirection) return
    const { direction } = getUiState(table)
    // `table.options` holds the options of the last render, not what
    // `setOptions` stored since. The columns lead to TanStack's own table,
    // whose options are the ones that resizing reads.
    const core = table.getAllColumns()[0]?.table
    if (core && core.options.columnResizeDirection !== direction) {
      table.setOptions((prev) => ({
        ...prev,
        columnResizeDirection: direction,
      }))
    }
  })

  usePageIndexSync(table, {
    enablePagination,
    manualPagination: tableOptions.manualPagination,
    autoResetPageIndex: tableOptions.autoResetPageIndex,
    isLoading,
    showSkeletons,
  })

  useReleasedState(table, controlledState)

  // The callbacks below end up on the instance config, which gets live UI
  // getters attached (see `withLiveUiState`); the compiler cannot keep them
  // memoized across that, and skips this hook as noted above.
  /* eslint-disable react-hooks/preserve-manual-memoization */
  // Switching a column's mode resets its value so a stale value (e.g. a
  // numeric range left over from "between") can't break the new mode. Valueless
  // modes (empty/notEmpty) get a truthy sentinel so they stay active. Lives here
  // (not in useColumnFilterModes) because it needs the table instance.
  const setColumnFilterMode = React.useCallback(
    (columnId: string, mode: FilterMode) => {
      const column = table.getColumn(columnId)
      // Read before the new mode is stored.
      const isActiveMode = column && getEffectiveMode(column, table) === mode
      uiActions.setColumnFilterModes((prev) =>
        prev[columnId] === mode ? prev : { ...prev, [columnId]: mode }
      )
      // The menu also reports a pick of the ticked mode, which the value fits.
      if (!column || isActiveMode) return
      if (VALUELESS_MODES.has(mode)) {
        column.setFilterValue(mode)
      } else if (column.getFilterValue() !== undefined) {
        // Only clear when a value exists: TanStack always builds a new
        // `columnFilters` array, which would fire a consumer refetch for nothing.
        column.setFilterValue(undefined)
      }
    },
    [table, uiActions]
  )

  // Structural DOM refs, exposed on `table.dataTable.refs` and attached to the
  // corresponding elements in DataTable / toolbar / global-filter.
  const tablePaperRef = React.useRef<HTMLDivElement>(null)
  const tableContainerRef = React.useRef<HTMLDivElement>(null)
  const topToolbarRef = React.useRef<HTMLDivElement>(null)
  const bottomToolbarRef = React.useRef<HTMLDivElement>(null)
  const tableHeadRef = React.useRef<HTMLTableSectionElement>(null)
  const tableFooterRef = React.useRef<HTMLTableSectionElement>(null)
  const searchInputRef = React.useRef<HTMLInputElement>(null)

  // Double-clicking a resize handle (or calling this imperatively) fits a column
  // to its widest value. Defaults on when resizing is enabled.
  const enableColumnAutosize = enableColumnAutosizeProp ?? enableColumnResizing

  // Fits the given columns in one pass and one state change, so a consumer that
  // keeps the sizes gets one `onColumnSizingChange` however many columns there
  // are.
  const fitColumns = React.useCallback(
    (columnIds: string[]) => {
      const columns = columnIds
        // A column group is as wide as the columns under it.
        .flatMap(
          (columnId) => table.getColumn(columnId)?.getLeafColumns() ?? []
        )
        .filter((column) => column.getCanResize())
      if (columns.length === 0) return

      // Font + horizontal padding come from real rendered cells so measurement
      // matches the actual type scale and density; fall back to sane defaults.
      const containerEl = tableContainerRef.current
      const readCell = (selector: string) => {
        const cell = containerEl?.querySelector<HTMLElement>(selector)
        if (!cell) return undefined
        const cs = getComputedStyle(cell)
        return {
          font: cs.font || "14px sans-serif",
          padding: parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight),
        }
      }
      const sample = readCell(`tbody td${NOT_IN_LEAVE_COPY}`) ??
        readCell("thead th") ?? { font: "14px sans-serif", padding: 24 }

      // A column's raw values are all that its cells show, except in these
      // cases. The room for the header controls then stays beside the values
      // too, for what else is in the cells.
      const {
        columnsWithCustomCell,
        enableEditing,
        editDisplayMode,
        enableGrouping,
      } = dt(table)
      const hasFullerCells =
        // The group chevron and row count, and labelled aggregations.
        (enableGrouping && table.getState().grouping.length > 0) ||
        // Every cell holds an input.
        (enableEditing && editDisplayMode === "table")

      // Measure the full dataset (not just virtualized-visible rows) from raw
      // values.
      const allRows = table.getRowModel().rows
      // A cell that spans columns, or that a span covers, does not set the
      // width of its column.
      const isUnspanned = getUnspannedCellTest(table)
      const indentedColumnId = table.options.getSubRows
        ? getFirstDataColumnId(table)
        : undefined

      const widths: Record<string, number> = {}
      for (const column of columns) {
        const columnId = column.id
        const rows = allRows.filter((row) => isUnspanned(row, columnId))
        const values = rows.map((row) => {
          const value = row.getValue(columnId)
          return value == null ? "" : String(value)
        })
        const headerText = getColumnLabel(column)
        // The tree column holds the indentation of each row (and its inline
        // chevron) and the expand-all button.
        const isTreeColumn = columnId === indentedColumnId
        const remPx = isTreeColumn
          ? parseFloat(getComputedStyle(document.documentElement).fontSize) ||
            16
          : 0
        const valueInsets = isTreeColumn
          ? rows.map(
              (row) =>
                getTreeCellInsetRem(
                  row.depth,
                  rowHasInlineExpander(table, row)
                ) * remPx
            )
          : undefined

        // Reserve room beside the label for the header affordances that actually
        // render (sort indicator, drag grip, column-actions trigger, popover
        // filter button). Shared with the per-column minSize floor below so
        // measurement and the floor can never disagree — see helpers/header-controls.
        const headerExtraWidth =
          getHeaderControlsWidth(column, headerControlsOptions) +
          (isTreeColumn ? getInlineExpandAllWidth(headerControlsOptions) : 0)

        // The first and last columns have a wider padding than the others, so
        // it is read from the column's own cells.
        // (JSON quotes the id like a CSS string; jsdom has no `CSS.escape`.)
        const inColumn = `[data-column-id=${JSON.stringify(columnId)}]`
        const cell =
          readCell(`tbody td${inColumn}${NOT_IN_LEAVE_COPY}`) ?? sample
        const headerCell = readCell(`thead th${inColumn}`) ?? sample

        const width = measureColumnWidth(values, headerText, {
          ...cell,
          headerFont: headerCell.font,
          headerPadding: Math.max(headerCell.padding, sample.padding),
          headerExtraWidth,
          valueExtraWidth:
            hasFullerCells || columnsWithCustomCell.has(columnId)
              ? headerExtraWidth
              : 0,
          valueInsets,
        })

        // Respect any per-column size bounds from the column def.
        const { maxSize } = column.columnDef
        let clamped = Math.max(width, column.columnDef.minSize ?? 0)
        if (typeof maxSize === "number") clamped = Math.min(clamped, maxSize)
        widths[columnId] = clamped
      }

      table.setColumnSizing((prev) => ({ ...prev, ...widths }))
    },
    [table, headerControlsOptions]
  )

  const autoSizeColumn = React.useCallback(
    (columnId: string) => fitColumns([columnId]),
    [fitColumns]
  )

  const autoSizeAllColumns = React.useCallback(
    () => fitColumns(table.getVisibleLeafColumns().map((column) => column.id)),
    [table, fitColumns]
  )

  const cancelEditing = React.useCallback(() => {
    const { onCreatingRowCancel, onEditingRowCancel } =
      editingOptionsRef.current
    const { isCreating, editingRowId } = table.getState()
    if (isCreating) {
      onCreatingRowCancel?.({ table })
    } else if (editingRowId != null) {
      const row = table.getCoreRowModel().rowsById[editingRowId]
      if (row) onEditingRowCancel?.({ row, table })
    }
    uiActions.cancelEdit()
  }, [table, uiActions])

  /* eslint-enable react-hooks/preserve-manual-memoization */

  const config: DataTableConfig<TData> = {
    localization,
    icons,
    refs: {
      tablePaperRef,
      tableContainerRef,
      topToolbarRef,
      bottomToolbarRef,
      tableHeadRef,
      tableFooterRef,
      searchInputRef,
    },
    density: ui.density,
    setDensity: uiActions.setDensity,
    isFullscreen: ui.isFullscreen,
    setIsFullscreen: uiActions.setIsFullscreen,
    direction: ui.direction,
    setDirection: uiActions.setDirection,
    showColumnFilters: ui.showColumnFilters,
    setShowColumnFilters: uiActions.setShowColumnFilters,
    showGlobalFilter: ui.showGlobalFilter,
    setShowGlobalFilter: uiActions.setShowGlobalFilter,
    columnFilterModes: ui.columnFilterModes,
    setColumnFilterMode,
    globalFilterMode: ui.globalFilterMode,
    setGlobalFilterMode: uiActions.setGlobalFilterMode,
    filterFns: customFilterFns,
    columnFilterModeOptions,
    globalFilterModeOptions,
    enableGlobalFilter,
    enableGlobalFilterModes,
    enableAdvancedFilter,
    advancedFilter: ui.advancedFilter,
    setAdvancedFilter: uiActions.setAdvancedFilter,
    showAdvancedFilterPanel: ui.showAdvancedFilterPanel,
    setShowAdvancedFilterPanel: uiActions.setShowAdvancedFilterPanel,
    isLoading,
    isSaving,
    showProgressBars,
    showSkeletons,
    showSkeletonsOverRows,
    showLoadingOverlay,
    enableFacetedValues,
    enableColumnActions,
    enableColumnFilters,
    enableColumnFilterModes,
    // With filtering switched off, filter values in state match nothing.
    enableFilterMatchHighlighting:
      enableFilterMatchHighlighting && tableOptions.enableFilters !== false,
    columnsWithCustomCell,
    enableColumnOrdering,
    enableColumnPinning,
    enableColumnResizing,
    layoutMode,
    enableColumnAutosize,
    autoSizeColumn,
    autoSizeAllColumns,
    enableRowOrdering,
    rowDragMode,
    getRowCanDrag,
    enableTreeGuides,
    isExpanderInline,
    canDropRow,
    enableRowPinning,
    enableRowNumbers,
    rowNumberMode,
    onRowOrderChange,
    onRowDropRefused,
    enableGrouping,
    enableExpanding,
    enableStickyFooter,
    enableTableHead,
    rowPinningDisplayMode,
    enableRowDragging,
    onRowDragEnd,
    enableTableFooter,
    enableExpandAll,
    renderDetailPanel,
    enableEditing,
    getCanEditRow,
    displayColumnDefOptions,
    defaultDisplayColumn,
    editDisplayMode,
    createDisplayMode,
    editingCell: ui.editingCell,
    setEditingCell: uiActions.setEditingCell,
    editingRowId: ui.editingRowId,
    isCreating: ui.isCreating,
    rowDraft: ui.rowDraft,
    setRowDraftValue: uiActions.setRowDraftValue,
    beginRowEdit: uiActions.beginRowEdit,
    beginCreate: uiActions.beginCreate,
    cancelEdit: uiActions.cancelEdit,
    cancelEditing,
    onEditingRowCancel,
    onCreatingRowCancel,
    renderEditRowDialogContent,
    renderCreateRowDialogContent,
    positionCreatingRow,
    enableClickToCopy,
    enableCellActions,
    onEditingCellSave,
    onEditingRowSave,
    onCreatingRowSave,
    renderRowActions,
    renderCellActionMenuItems,
    onRowClick,
    onRowDoubleClick,
    onCellClick,
    onCellDoubleClick,
    enableRowVirtualization,
    enableColumnVirtualization,
    estimateRowHeight,
    virtualOverscan,
    rowHeight,
    getRowHeight,
    rowVirtualizerOptions,
    columnVirtualizerOptions,
    rowVirtualizerInstanceRef,
    columnVirtualizerInstanceRef,
    enableStickyHeader,
    enablePagination,
    enableInfiniteScroll,
    onLoadMore,
    hasNextPage,
    isFetchingNextPage,
    infiniteScrollThreshold,
    positionPagination,
    paginationDisplayMode,
    pageSizeOptions,
    slotProps,
    columnFilterDisplayMode,
    positionGlobalFilter,
    positionToolbarAlertBanner,
    positionToolbarDropZone,
    enableRowSelection,
    enableBatchRowSelection,
    selectAllMode,
    enableSelectAll,
    enableTopToolbar,
    enableBottomToolbar,
    enableDensityToggle,
    enableFullscreenToggle,
    enableToolbarInternalActions,
    enableKeyboardNavigation,
    enableAnimations,
    title,
    renderTopToolbarCustomActions,
    renderTopToolbar,
    renderBottomToolbar,
    renderToolbarInternalActions,
    renderBottomToolbarCustomActions,
    renderRowActionMenuItems,
    renderColumnActionsMenuItems,
    renderColumnFilterModeMenuItems,
    renderGlobalFilterModeMenuItems,
    renderCaption,
    renderEmpty,
  }

  // UI state members read the store when accessed, so they are current even
  // where the component calling this hook has not re-rendered. (The config
  // holds the DOM ref objects, which are only handed on, not read.)
  // eslint-disable-next-line react-hooks/refs
  withLiveUiState(config, reactTable.store)

  // The instance is TanStack's mutable object; attaching our config and
  // methods is the contract (`table.dataTable`, `table.setDensity`…).
  // eslint-disable-next-line react-hooks/immutability
  table.dataTable = config
  for (const key of DATA_TABLE_METHODS) {
    // eslint-disable-next-line react-hooks/immutability, react-hooks/refs
    ;(table as unknown as Record<string, unknown>)[key] = config[key]
  }

  // One instance for the hook's lifetime, but a new handle over it for the
  // caller on every render, so a caller compiled by React Compiler still
  // passes new data and options down to <DataTable>.
  // eslint-disable-next-line react-hooks/refs
  return toCallerHandle(table)
}
