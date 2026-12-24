import type { RowData } from "@tanstack/react-table"

import { GLOBAL_FILTER_MODES, type GlobalFilterMode } from "../fns/filter-fns"
import type { UseDataTableOptions } from "./types"

const DEFAULT_PAGE_SIZE_OPTIONS = [5, 10, 25, 50, 100]
const NO_FILTER_FNS = {}

// The options that `useDataTable` hands on to the table's parts as they are
// given: those with a default here, the others in `OPTIONAL_OPTION_KEYS`. Both
// lists also make up the type of what the parts read (`DataTableConfig`), so a
// new option needs its type in `UseDataTableOptions` and a line in one of them.

/** The options that have a value when they are not given. */
export const OPTION_DEFAULTS = {
  isLoading: false,
  isSaving: false,
  enableFacetedValues: true,
  enableColumnActions: true,
  enableColumnFilterModes: true,
  enableFilterMatchHighlighting: true,
  enableGlobalFilter: true,
  enableGlobalFilterModes: true,
  filterFns: NO_FILTER_FNS,
  globalFilterModeOptions: GLOBAL_FILTER_MODES as GlobalFilterMode[],
  enableBatchRowSelection: true,
  pageSizeOptions: DEFAULT_PAGE_SIZE_OPTIONS,
  enableAdvancedFilter: false,
  enableColumnOrdering: false,
  enableColumnPinning: false,
  enableColumnResizing: false,
  layoutMode: "semantic",
  rowDragMode: "handle",
  enableRowPinning: false,
  enableRowNumbers: false,
  rowNumberMode: "static",
  enableRowDragging: false,
  enableGrouping: false,
  enableStickyFooter: false,
  rowPinningDisplayMode: "top-and-bottom",
  enableTableHead: true,
  enableTableFooter: true,
  enableExpandAll: true,
  editDisplayMode: "cell",
  createDisplayMode: "modal",
  enableClickToCopy: false,
  enableCellActions: false,
  positionCreatingRow: "top",
  enableRowVirtualization: false,
  enableColumnVirtualization: false,
  estimateRowHeight: 52,
  virtualOverscan: 8,
  enableStickyHeader: true,
  enablePagination: true,
  enableInfiniteScroll: false,
  hasNextPage: false,
  isFetchingNextPage: false,
  infiniteScrollThreshold: 200,
  positionPagination: "bottom",
  paginationDisplayMode: "default",
  columnFilterDisplayMode: "subheader",
  positionGlobalFilter: "right",
  positionToolbarAlertBanner: "top",
  positionToolbarDropZone: "top",
  enableTreeGuides: false,
  selectAllMode: "page",
  enableSelectAll: true,
  enableTopToolbar: true,
  enableBottomToolbar: true,
  enableDensityToggle: true,
  enableFullscreenToggle: true,
  enableToolbarInternalActions: true,
  enableKeyboardNavigation: true,
  enableAnimations: true,
} as const

/** The options that stay `undefined` when they are not given. */
export const OPTIONAL_OPTION_KEYS = [
  "columnFilterModeOptions",
  "displayColumnDefOptions",
  "defaultDisplayColumn",
  "slotProps",
  "onRowDragEnd",
  "onRowOrderChange",
  "canDropRow",
  "onRowDropRefused",
  "renderDetailPanel",
  "onEditingCellSave",
  "onEditingRowSave",
  "onCreatingRowSave",
  "onEditingRowCancel",
  "onCreatingRowCancel",
  "renderEditRowDialogContent",
  "renderCreateRowDialogContent",
  "renderRowActions",
  "renderCellActionMenuItems",
  "renderRowActionMenuItems",
  "renderColumnActionsMenuItems",
  "renderColumnFilterModeMenuItems",
  "renderGlobalFilterModeMenuItems",
  "onRowClick",
  "onRowDoubleClick",
  "onCellClick",
  "onCellDoubleClick",
  "rowHeight",
  "getRowHeight",
  "rowVirtualizerOptions",
  "columnVirtualizerOptions",
  "rowVirtualizerInstanceRef",
  "columnVirtualizerInstanceRef",
  "onLoadMore",
  "title",
  "renderTopToolbarCustomActions",
  "renderTopToolbar",
  "renderBottomToolbar",
  "renderToolbarInternalActions",
  "renderBottomToolbarCustomActions",
  "renderCaption",
  "renderEmpty",
] as const

type DefaultedOptionKey = keyof typeof OPTION_DEFAULTS
type OptionalOptionKey = (typeof OPTIONAL_OPTION_KEYS)[number]

/** The options the table's parts read as they are given, defaults filled in. */
export type PassedOptions<TData extends RowData> = Required<
  Pick<UseDataTableOptions<TData>, DefaultedOptionKey>
> &
  Pick<UseDataTableOptions<TData>, OptionalOptionKey>

const PASSED_OPTION_KEYS: readonly string[] = [
  ...Object.keys(OPTION_DEFAULTS),
  ...OPTIONAL_OPTION_KEYS,
]

/**
 * Splits the options into those handed on as they are, with their defaults
 * (`undefined` counts as not given), and those that `useDataTable` works with
 * itself or gives to TanStack.
 */
export function splitOptions<TData extends RowData>(
  options: UseDataTableOptions<TData>
) {
  const defaults: Partial<UseDataTableOptions<TData>> = OPTION_DEFAULTS
  const passedOptions: Record<string, unknown> = {}
  const otherOptions: Record<string, unknown> = {}
  for (const key of PASSED_OPTION_KEYS) {
    const name = key as DefaultedOptionKey | OptionalOptionKey
    passedOptions[key] =
      options[name] === undefined ? defaults[name] : options[name]
  }
  for (const [key, value] of Object.entries(options)) {
    if (!(key in passedOptions)) otherOptions[key] = value
  }
  return {
    passedOptions: passedOptions as unknown as Required<
      Pick<UseDataTableOptions<TData>, DefaultedOptionKey>
    > & {
      // Every key is there, holding `undefined` when it is not given.
      [K in OptionalOptionKey]: UseDataTableOptions<TData>[K]
    },
    otherOptions: otherOptions as unknown as Omit<
      UseDataTableOptions<TData>,
      DefaultedOptionKey | OptionalOptionKey
    >,
  }
}
