import { mergeDefined } from "../helpers/undefined-values"

/**
 * Localization string table for the data table. Every user-facing string
 * (labels, aria text, pagination range) flows through here so the table can be
 * fully translated. Function-valued entries handle interpolation/plurals.
 *
 * Default is English. Override per instance via `useDataTable({ localization })`.
 */
export interface DataTableLocalization {
  // Language
  /**
   * BCP 47 tag used to format dates (e.g. "en", "de"). Numbers are formatted
   * by the function keys of each localization, with that file's own tag.
   */
  language: string

  // Selection
  selectAll: string
  selectRow: string
  clearSelection: string
  rowsSelected: (selected: number, total: number) => string

  // Sorting
  sortByColumnAsc: (column: string) => string
  sortByColumnDesc: (column: string) => string
  sortAscending: string
  sortDescending: string
  clearSort: string

  // Column actions
  columnActions: string
  hideColumn: string
  showAllColumns: string
  pinToLeft: string
  pinToRight: string
  unpin: string
  reorderColumn: string
  reorderRow: string
  pinRow: string
  unpinRow: string
  resizeColumn: string

  // Grouping / expansion
  groupByColumn: (column: string) => string
  ungroupByColumn: (column: string) => string
  dropToGroupBy: string
  expandAll: string
  collapseAll: string
  toggleRowExpanded: string

  // Column visibility
  columnVisibility: string

  // Filtering
  filterByColumn: (column: string) => string
  clearFilter: string
  filterMode: string
  changeFilterMode: string
  filterPlaceholder: (column: string) => string
  /** The choice that clears a toolbar facet filter. */
  facetFilterAny: string
  /** The toolbar button that clears every column filter. */
  resetFilters: string
  showColumnFilters: string
  hideColumnFilters: string
  min: string
  max: string
  pickDate: string
  pickDateRange: string
  true: string
  false: string
  /** Labels for each filter mode, keyed by the `FilterMode` string. */
  filterModes: Record<string, string>

  // Advanced filter panel
  advancedFilters: string
  /** The "Match All/Any of the following rules" sentence; `logic` marks where
   *  the All/Any picker goes, so each language can order the words. */
  advancedFiltersMatch: (logic: string) => string
  advancedFiltersMatchAll: string
  advancedFiltersMatchAny: string
  advancedFiltersAddRule: string
  advancedFiltersApply: string
  advancedFiltersClearAll: string
  advancedFiltersColumn: string
  advancedFiltersOperator: string
  advancedFiltersValue: string
  advancedFiltersEmpty: string
  removeFilterRule: string
  /** Operator labels, keyed by `AdvancedFilterOperator`. */
  advancedFilterOperators: Record<string, string>

  // Global search
  search: string
  searchPlaceholder: string
  clearSearch: string
  globalFilterMode: string

  // Density
  toggleDensity: string
  densityComfortable: string
  densityCompact: string
  densitySpacious: string

  // Full screen
  enterFullscreen: string
  exitFullscreen: string

  // Pagination
  rowsPerPage: string
  paginationRange: (start: number, end: number, total: number) => string
  goToFirstPage: string
  goToPreviousPage: string
  goToNextPage: string
  goToLastPage: string
  goToPage: (page: number) => string

  // Editing / actions
  rowActions: string
  edit: string
  save: string
  cancel: string
  createNewRow: string
  editRow: string
  copy: string
  copied: string
  cellActions: string

  // Empty / loading
  noRecordsToDisplay: string
  /** Shown instead of `noRecordsToDisplay` when filters or the search hide
   *  every row. */
  noResultsFound: string
  /** Labels for aggregation function names, shown when a column lists several
   *  (`aggregationFn: ["sum", "mean"]`). Merged with the English defaults by
   *  key; unknown names show as written. */
  aggregationFns?: Record<string, string>
  loading: string
  loadingMore: string

  // Drag and drop (screen readers)
  dragStart: (label: string) => string
  dragOver: (label: string, over: string) => string
  /** A row over a row it cannot be dropped on (see `canDropRow`). */
  dragOverRefused: (label: string, over: string) => string
  dragEnd: (label: string, over: string) => string
  dragCancel: (label: string) => string
  dragInstructions: string
  /** The instructions of a table whose rows are dragged by themselves
   *  (`rowDragMode: "row"`), where Enter does not pick a row up. */
  dragInstructionsRow: string
  dragRowLabel: (position: number) => string

  // Kept so that a translation written with them still compiles.
  /** Not used by the table. @deprecated */
  sortedAscending?: string
  /** Not used by the table. @deprecated */
  sortedDescending?: string
  /** Not used by the table. @deprecated */
  groupedBy?: string
  /** Not used by the table. @deprecated */
  expand?: string
  /** Not used by the table. @deprecated */
  collapse?: string
  /** Not used by the table. @deprecated */
  toggleColumnVisibility?: string
  /** Not used by the table. @deprecated */
  delete?: string
  /** Not used by the table. @deprecated */
  create?: string
  /** Not used by the table. @deprecated */
  required?: string
}

/** The labels a table works with. The defaults fill in every key, also the
 *  deprecated ones that a translation can leave out. */
export type ResolvedLocalization = DataTableLocalization &
  Required<
    Pick<
      DataTableLocalization,
      | "sortedAscending"
      | "sortedDescending"
      | "groupedBy"
      | "expand"
      | "collapse"
      | "toggleColumnVisibility"
      | "delete"
      | "create"
      | "required"
    >
  >

export const defaultLocalization: ResolvedLocalization = {
  language: "en",

  selectAll: "Select all",
  selectRow: "Select row",
  clearSelection: "Clear selection",
  rowsSelected: (selected, total) =>
    `${selected.toLocaleString("en")} of ${total.toLocaleString("en")} row${total === 1 ? "" : "s"} selected`,

  sortByColumnAsc: (column) => `Sort by ${column} ascending`,
  sortByColumnDesc: (column) => `Sort by ${column} descending`,
  sortAscending: "Sort ascending",
  sortDescending: "Sort descending",
  clearSort: "Clear sort",
  sortedAscending: "Sorted ascending",
  sortedDescending: "Sorted descending",

  columnActions: "Column actions",
  hideColumn: "Hide column",
  showAllColumns: "Show all columns",
  pinToLeft: "Pin to left",
  pinToRight: "Pin to right",
  unpin: "Unpin",
  reorderColumn: "Reorder column",
  reorderRow: "Reorder row",
  pinRow: "Pin row",
  unpinRow: "Unpin row",
  resizeColumn: "Resize column",

  groupByColumn: (column) => `Group by ${column}`,
  ungroupByColumn: (column) => `Ungroup by ${column}`,
  groupedBy: "Grouped by",
  dropToGroupBy: "Drag a column here to group by it",
  expand: "Expand",
  collapse: "Collapse",
  expandAll: "Expand all",
  collapseAll: "Collapse all",
  toggleRowExpanded: "Toggle row expanded",

  columnVisibility: "Column visibility",
  toggleColumnVisibility: "Toggle column visibility",

  filterByColumn: (column) => `Filter by ${column}`,
  clearFilter: "Clear filter",
  filterMode: "Filter mode",
  changeFilterMode: "Change filter mode",
  filterPlaceholder: (column) => `Filter ${column}…`,
  facetFilterAny: "Any",
  resetFilters: "Reset",
  showColumnFilters: "Show filters",
  hideColumnFilters: "Hide filters",
  min: "Min",
  max: "Max",
  pickDate: "Pick a date",
  pickDateRange: "Pick a date range",
  true: "True",
  false: "False",
  filterModes: {
    fuzzy: "Fuzzy",
    contains: "Contains",
    startsWith: "Starts with",
    endsWith: "Ends with",
    equals: "Equals",
    notEquals: "Not equals",
    empty: "Empty",
    notEmpty: "Not empty",
    between: "Between (exclusive)",
    betweenInclusive: "Between (inclusive)",
    greaterThan: "Greater than",
    greaterThanOrEqualTo: "Greater than or equal to",
    lessThan: "Less than",
    lessThanOrEqualTo: "Less than or equal to",
    before: "Before",
    after: "After",
    betweenDates: "Between",
    equalsString: "Equals",
    arrIncludesSome: "Includes",
    equalsBool: "Equals",
  },

  advancedFilters: "Advanced filters",
  advancedFiltersMatch: (logic) => `Match ${logic} of the following rules`,
  advancedFiltersMatchAll: "All",
  advancedFiltersMatchAny: "Any",
  advancedFiltersAddRule: "Add filter",
  advancedFiltersApply: "Apply",
  advancedFiltersClearAll: "Clear all",
  advancedFiltersColumn: "Column",
  advancedFiltersOperator: "Operator",
  advancedFiltersValue: "Value",
  advancedFiltersEmpty: "No filters yet. Add one to get started.",
  removeFilterRule: "Remove filter",
  advancedFilterOperators: {
    contains: "contains",
    notContains: "does not contain",
    startsWith: "starts with",
    endsWith: "ends with",
    equals: "equals",
    notEquals: "does not equal",
    isEmpty: "is empty",
    isNotEmpty: "is not empty",
    greaterThan: "greater than",
    greaterThanOrEqual: "greater than or equal",
    lessThan: "less than",
    lessThanOrEqual: "less than or equal",
    between: "is between",
  },

  search: "Search",
  searchPlaceholder: "Search…",
  clearSearch: "Clear search",
  globalFilterMode: "Search mode",

  toggleDensity: "Toggle density",
  densityComfortable: "Comfortable",
  densityCompact: "Compact",
  densitySpacious: "Spacious",

  enterFullscreen: "Enter full screen",
  exitFullscreen: "Exit full screen",

  rowsPerPage: "Rows per page",
  paginationRange: (start, end, total) =>
    `${start.toLocaleString("en")}–${end.toLocaleString("en")} of ${total.toLocaleString("en")}`,
  goToFirstPage: "Go to first page",
  goToPreviousPage: "Go to previous page",
  goToNextPage: "Go to next page",
  goToLastPage: "Go to last page",
  goToPage: (page) => `Go to page ${page.toLocaleString("en")}`,

  rowActions: "Row actions",
  edit: "Edit",
  save: "Save",
  cancel: "Cancel",
  delete: "Delete",
  create: "Create",
  createNewRow: "Create new row",
  editRow: "Edit row",
  required: "Required",
  copy: "Copy",
  copied: "Copied",
  cellActions: "Cell actions",

  noRecordsToDisplay: "No records to display",
  noResultsFound: "No results found",
  aggregationFns: {
    sum: "Sum",
    mean: "Mean",
    median: "Median",
    min: "Min",
    max: "Max",
    count: "Count",
    unique: "Unique",
    uniqueCount: "Unique count",
    extent: "Range",
    first: "First",
    last: "Last",
  },
  loading: "Loading…",
  loadingMore: "Loading more…",

  dragStart: (label) => `Picked up ${label}.`,
  dragOver: (label, over) => `${label} is over ${over}.`,
  dragOverRefused: (label, over) => `${label} cannot be dropped on ${over}.`,
  dragEnd: (label, over) => `${label} was dropped on ${over}.`,
  dragCancel: (label) => `Dragging was cancelled. ${label} was dropped.`,
  dragInstructions:
    "To pick up an item, press space or enter. While dragging, use the arrow keys to move it. Press space or enter again to drop it, or press escape to cancel.",
  dragInstructionsRow:
    "To pick up a row, focus one of its cells and press space. While dragging, use the up and down arrow keys to move it. Press space again to drop it, or press escape to cancel.",
  dragRowLabel: (position) => `Row ${position.toLocaleString("en")}`,
}

/**
 * Merges localization layers over `base`, later ones winning. The label maps
 * are merged by key, so labelling a custom filter function keeps the other
 * labels.
 */
export function mergeLocalization<T extends Partial<DataTableLocalization>>(
  base: T,
  ...layers: (Partial<DataTableLocalization> | undefined)[]
): T {
  const mergeMap = (key: "filterModes" | "aggregationFns") =>
    mergeDefined<Record<string, string>>(
      base[key] ?? {},
      ...layers.map((layer) => layer?.[key])
    )
  return {
    ...mergeDefined<Partial<DataTableLocalization>>(base, ...layers),
    filterModes: mergeMap("filterModes"),
    aggregationFns: mergeMap("aggregationFns"),
  } as T
}
