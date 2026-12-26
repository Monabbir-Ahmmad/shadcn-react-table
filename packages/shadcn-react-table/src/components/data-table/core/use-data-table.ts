"use client"
"use no memo"

// The memos here are for TanStack and the table's parts, not for React
// Compiler: it could not keep them, since they flow into TanStack's mutable
// instance.
/* eslint-disable react-hooks/preserve-manual-memoization */

import {
  setStateSlice,
  useTable,
  type RowData,
  type TableState,
  type Updater,
} from "@tanstack/react-table"
import * as React from "react"

import { VALUELESS_MODES, type FilterMode } from "../fns/filter-fns"
import { flattenLeafColumns } from "../helpers/flatten-leaf-columns"
import { mapPinningUpdater, toCorePinning } from "../helpers/column-pinning"
import { getEffectiveMode } from "../helpers/effective-filter-mode"
import type { HeaderControlsOptions } from "../helpers/header-controls"
import { getColumnDefId } from "../helpers/first-data-column"
import { toCallerHandle } from "../helpers/stable-instance"
import { toDataTableState } from "../helpers/table-state"
import {
  withOptionDefaults,
  withoutUndefined,
} from "../helpers/undefined-values"
import { useAdvancedFilter } from "../hooks/use-advanced-filter"
import { useColumnAutosize } from "../hooks/use-column-autosize"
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
import { useResolvedColumns } from "../hooks/use-resolved-columns"
import { useSizedColumns } from "../hooks/use-sized-columns"
import { useDataTableConfigContext } from "./config-context"
import {
  createDataTableFeatures,
  DATA_TABLE_METHODS,
  type DataTableFeatures,
  type RowModelGates,
} from "./features"
import { resolveIcons } from "./icons"
import { defaultLocalization, mergeLocalization } from "./localization"
import { splitOptions } from "./passed-options"
import {
  changeHandlerKey,
  getUiState,
  makeUiStateHandler,
  withLiveUiState,
  UI_STATE_DEFAULTS,
  UI_STATE_KEYS,
  type DataTableUiState,
  type DataTableUiStateKey,
  type UiStateCallbacks,
} from "./ui-state"
import type {
  DataTableConfig,
  DataTableInstance,
  UseDataTableOptions,
} from "./types"
import type { DataTableRow } from "./table-types"

type CoreTableState = Partial<TableState<DataTableFeatures>>
type CoreStoreState = TableState<DataTableFeatures>

/** The default `useTable` selector: the calling component re-renders on no
 *  table state change. */
const selectNothing = () => null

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
 * `use-resolved-columns`, `use-sized-columns`, `use-column-autosize`,
 * `use-page-index-sync`); this hook wires them together and assembles the
 * config behind `table.dataTable`. Options the table's parts read as they are
 * given pass through `splitOptions` and are not named here.
 */
export function useDataTable<TData extends RowData>(
  options: UseDataTableOptions<TData>
): DataTableInstance<TData> {
  const { passedOptions, otherOptions } = splitOptions(options)
  const {
    isLoading,
    isSaving,
    enableFacetedValues,
    enableInfiniteScroll,
    enableColumnActions,
    columnFilterDisplayMode,
    filterFns: customFilterFns,
    enableGlobalFilter,
    enableAdvancedFilter,
    enableColumnOrdering,
    enableColumnPinning,
    enableColumnResizing,
    enableColumnVirtualization,
    layoutMode,
    enableRowPinning,
    rowPinningDisplayMode,
    enableRowNumbers,
    rowNumberMode,
    enableRowDragging,
    rowDragMode,
    enableGrouping,
    editDisplayMode,
    selectAllMode,
    enableSelectAll,
    displayColumnDefOptions,
    defaultDisplayColumn,
    renderDetailPanel,
    renderRowActions,
    renderRowActionMenuItems,
    onEditingRowCancel,
    onCreatingRowCancel,
  } = passedOptions
  const {
    localization: localizationProp,
    icons: iconsProp,
    showProgressBars: showProgressBarsProp,
    showSkeletons: showSkeletonsProp,
    showLoadingOverlay: showLoadingOverlayProp,
    positionActionsColumn = "last",
    positionExpandColumn = "first",
    enableGlobalFilterRankedResults = false,
    sortFns: customSortFns,
    aggregationFns: customAggregationFns,
    enableColumnAutosize: enableColumnAutosizeProp,
    enableRowOrdering: enableRowOrderingOption = false,
    enableExpanding: enableExpandingProp,
    enableEditing: enableEditingProp = false,
    createRowDefaults,
    stateSelector,
    columns,
    ...tableOptions
  } = otherOptions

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
  const enablePagination =
    passedOptions.enablePagination && !enableInfiniteScroll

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

  // The live UI state (density, full screen, editing, filter modes…), which is
  // table state in the store (see core/ui-state.ts), for row-model getters and
  // actions that run outside this render.
  const readUi = React.useCallback(
    () => (tableRef.current ? getUiState(tableRef.current) : UI_STATE_DEFAULTS),
    []
  )
  const readColumnsById = React.useCallback(
    () => tableRef.current?.getAllFlatColumnsById(),
    []
  )
  // What a running filter pass works with (see `runFilterPass`).
  const filterPassRef = React.useRef<{
    ui: DataTableUiState
    columnsById: ReturnType<typeof readColumnsById>
  } | null>(null)
  const getUi = React.useCallback(
    () => filterPassRef.current?.ui ?? readUi(),
    [readUi]
  )
  // Reading the store's state builds a snapshot of every slice, and the filter
  // functions ask for the mode and the column at every row. Neither can change
  // while the rows are filtered, so one pass reads them once. A filter function
  // that runs outside a pass still reads the live ones.
  const runFilterPass = React.useCallback(
    <T>(filterRows: () => T): T => {
      const outerPass = filterPassRef.current
      filterPassRef.current = { ui: readUi(), columnsById: readColumnsById() }
      try {
        return filterRows()
      } finally {
        filterPassRef.current = outerPass
      }
    },
    [readUi, readColumnsById]
  )

  // Setters and editing transitions go through each slice's change handler,
  // like TanStack's own setters. Created once: they read the table lazily.
  const createRowDefaultsRef = React.useRef(createRowDefaults)
  // eslint-disable-next-line react-hooks/refs
  createRowDefaultsRef.current = createRowDefaults
  // eslint-disable-next-line react-hooks/refs
  const [{ setColumnFilterModes, uiMethods }] = React.useState(() => {
    const setter =
      <K extends DataTableUiStateKey>(key: K) =>
      (updater: Updater<DataTableUiState[K]>) => {
        const table = tableRef.current
        if (table) setStateSlice(table as never, key as never, updater as never)
      }
    const uiMethods = {
      setDensity: setter("density"),
      setIsFullscreen: setter("isFullscreen"),
      setDirection: setter("direction"),
      setShowColumnFilters: setter("showColumnFilters"),
      setShowGlobalFilter: setter("showGlobalFilter"),
      setGlobalFilterMode: setter("globalFilterMode"),
      setAdvancedFilter: setter("advancedFilter"),
      setShowAdvancedFilterPanel: setter("showAdvancedFilterPanel"),
      ...createEditingActions<TData>(
        () => tableRef.current,
        () => createRowDefaultsRef.current
      ),
    }
    return { setColumnFilterModes: setter("columnFilterModes"), uiMethods }
  })

  const { dynamicFilterFn, getColumnFilterKey } = useColumnFilterModes<TData>({
    getModes: () => getUi().columnFilterModes,
    getCustomFns: () => customFilterFns,
    // From the built column, as the filter UI reads it. Not `getColumn()`,
    // which warns about a filter of a column that is gone.
    getMeta: (columnId) =>
      (filterPassRef.current?.columnsById ?? readColumnsById())?.[columnId]
        ?.columnDef.meta,
  })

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
      getCustomFns: () => customFnsRef.current,
    })
  )

  const {
    initialState,
    state: stateProp,
    onColumnPinningChange,
    ...coreOptions
  } = tableOptions
  const controlledState = useControlledState(stateProp)

  // One change handler per UI slice: stores the value unless the slice is
  // controlled, and reports it to the consumer's callback either way.
  const uiCallbacks: UiStateCallbacks = tableOptions
  const uiHandlers = Object.fromEntries(
    // The handlers read the table when they run, not during this render.
    // eslint-disable-next-line react-hooks/refs
    UI_STATE_KEYS.map((key) => [
      changeHandlerKey(key),
      makeUiStateHandler(
        () => tableRef.current,
        key,
        controlledState.controlled?.[key] !== undefined,
        uiCallbacks[changeHandlerKey(key)] as never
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

  const sizedColumns = useSizedColumns({
    tableRef,
    columns: resolvedColumns,
    headerControlsOptions,
    defaultSize: tableOptions.defaultColumn?.size ?? 150,
    defaultMinSize: tableOptions.defaultColumn?.minSize ?? 0,
    initialVisibility:
      tableOptions.state?.columnVisibility ?? initialState?.columnVisibility,
    hasFixedWidths: enableColumnResizing || layoutMode !== "semantic",
  })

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
      // The key is always passed, with your own `manualFiltering` otherwise:
      // TanStack keeps an option that is no longer passed, so filtering would
      // stay off after `enableFilters` is back on.
      manualFiltering:
        tableOptions.enableFilters === false
          ? true
          : tableOptions.manualFiltering,
      // Always passed for the same reason: left out after `false`, it would
      // keep the filter fields hidden over rows that are filtered again.
      enableFilters: tableOptions.enableFilters,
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

  // Switching a column's mode resets its value so a stale value (e.g. a
  // numeric range left over from "between") can't break the new mode. Valueless
  // modes (empty/notEmpty) get a truthy sentinel so they stay active. Lives here
  // (not in useColumnFilterModes) because it needs the table instance.
  const setColumnFilterMode = React.useCallback(
    (columnId: string, mode: FilterMode) => {
      const column = table.getColumn(columnId)
      // Read before the new mode is stored.
      const isActiveMode = column && getEffectiveMode(column, table) === mode
      setColumnFilterModes((prev) =>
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
    [table, setColumnFilterModes]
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

  const { autoSizeColumn, autoSizeAllColumns, fitColumns } = useColumnAutosize(
    table,
    headerControlsOptions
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
    uiMethods.cancelEdit()
  }, [table, uiMethods])

  const config: Omit<DataTableConfig<TData>, DataTableUiStateKey> = {
    ...passedOptions,
    ...uiMethods,
    setColumnFilterMode,
    autoSizeColumn,
    autoSizeAllColumns,
    cancelEditing,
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
    showProgressBars,
    showSkeletons,
    showSkeletonsOverRows,
    showLoadingOverlay,
    enablePagination,
    enableColumnFilters: tableOptions.enableColumnFilters !== false,
    // With filtering switched off, filter values in state match nothing.
    enableFilterMatchHighlighting:
      passedOptions.enableFilterMatchHighlighting &&
      tableOptions.enableFilters !== false,
    columnsWithCustomCell,
    fitColumns,
    enableColumnAutosize: enableColumnAutosizeProp ?? enableColumnResizing,
    enableRowOrdering,
    getRowCanDrag,
    isExpanderInline,
    enableExpanding,
    enableEditing,
    getCanEditRow,
    enableRowSelection,
  }

  // The instance is TanStack's mutable object; attaching our config and
  // methods is the contract (`table.dataTable`, `table.setDensity`…). UI state
  // members read the store when accessed, so they are current even where the
  // component calling this hook has not re-rendered. (The config holds the DOM
  // ref objects, which are only handed on, not read.)
  // eslint-disable-next-line react-hooks/immutability, react-hooks/refs
  table.dataTable = withLiveUiState(config, reactTable.store)
  for (const key of DATA_TABLE_METHODS) {
    // eslint-disable-next-line react-hooks/immutability
    ;(table as unknown as Record<string, unknown>)[key] = config[key]
  }

  // One instance for the hook's lifetime, but a new handle over it for the
  // caller on every render, so a caller compiled by React Compiler still
  // passes new data and options down to <DataTable>.
  return toCallerHandle(table)
}
