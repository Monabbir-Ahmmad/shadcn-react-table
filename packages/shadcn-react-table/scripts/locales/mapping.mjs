// Maps every key of `defaultLocalization` to Material React Table's locale
// strings (vendored in ./mrt-3.2.1).
//
// Mapping shapes:
//   { mrt: "<mrtKey>" }          copy the MRT string as-is
//   { template: "..." }          composite; `{word}` is an MRT key when `word`
//                                exists in the MRT locale, otherwise a
//                                function parameter. `params` renames the
//                                placeholders inside the referenced MRT
//                                strings to our parameter names.
//   { object: { sub: Mapping } } for `filterModes`, `advancedFilterOperators`
//                                and `aggregationFns`
//   { fromLocaleId: true }       set from the locale id (`language`)
//   { gap: true }                translated by hand (no usable MRT equivalent)

// Our locale id -> the name MRT uses for the same language (vendored as
// mrt-3.2.1/<mrtName>.json). Nepali is `np` in MRT but `ne` in BCP 47.
export const LOCALE_TO_MRT = { ne: "np" }

const same = (key) => [key, { mrt: key }]

const SAME_NAME = [
  "clearSelection",
  "clearSort",
  "columnActions",
  "showAllColumns",
  "pinToLeft",
  "pinToRight",
  "unpin",
  "ungroupByColumn",
  "expand",
  "collapse",
  "expandAll",
  "collapseAll",
  "filterByColumn",
  "clearFilter",
  "changeFilterMode",
  "min",
  "max",
  "search",
  "clearSearch",
  "toggleDensity",
  "rowsPerPage",
  "goToFirstPage",
  "goToPreviousPage",
  "goToNextPage",
  "goToLastPage",
  "rowActions",
  "edit",
  "save",
  "cancel",
  "copy",
  "noRecordsToDisplay",
  "noResultsFound",
]

// Keys that share a name with an MRT key but not its shape: MRT's string takes
// a `{column}`/`{filterType}` placeholder while ours is a plain string, so
// copying it would leak a raw placeholder into the UI. They stay gaps.
//   hideColumn     MRT "Hide {column} column"        ours "Hide column"
//   dropToGroupBy  MRT "Drop to group by {column}"   ours "Drag a column here..."
//   filterMode     MRT "Filter Mode: {filterType}"   ours "Filter mode"

const MAPPING = {
  ...Object.fromEntries(SAME_NAME.map(same)),

  // Not from MRT: generated from the locale id (so `ne` gets "ne").
  language: { fromLocaleId: true },

  // By meaning
  selectAll: { mrt: "toggleSelectAll" },
  selectRow: { mrt: "toggleSelectRow" },
  reorderColumn: { mrt: "move" },
  reorderRow: { mrt: "move" },
  columnVisibility: { mrt: "showHideColumns" },
  toggleColumnVisibility: { mrt: "toggleVisibility" },
  globalFilterMode: { mrt: "changeSearchMode" },
  copied: { mrt: "copiedToClipboard" },

  filterModes: {
    object: {
      fuzzy: { mrt: "filterFuzzy" },
      contains: { mrt: "filterContains" },
      startsWith: { mrt: "filterStartsWith" },
      endsWith: { mrt: "filterEndsWith" },
      equals: { mrt: "filterEquals" },
      notEquals: { mrt: "filterNotEquals" },
      empty: { mrt: "filterEmpty" },
      notEmpty: { mrt: "filterNotEmpty" },
      between: { mrt: "filterBetween" },
      betweenInclusive: { mrt: "filterBetweenInclusive" },
      greaterThan: { mrt: "filterGreaterThan" },
      greaterThanOrEqualTo: { mrt: "filterGreaterThanOrEqualTo" },
      lessThan: { mrt: "filterLessThan" },
      lessThanOrEqualTo: { mrt: "filterLessThanOrEqualTo" },
      equalsString: { mrt: "filterEqualsString" },
      arrIncludesSome: { mrt: "filterArrIncludesSome" },
      equalsBool: { mrt: "filterEquals" },
      before: { gap: true },
      after: { gap: true },
      betweenDates: { gap: true },
    },
  },
  advancedFilterOperators: {
    object: {
      contains: { mrt: "filterContains" },
      startsWith: { mrt: "filterStartsWith" },
      endsWith: { mrt: "filterEndsWith" },
      equals: { mrt: "filterEquals" },
      notEquals: { mrt: "filterNotEquals" },
      isEmpty: { mrt: "filterEmpty" },
      isNotEmpty: { mrt: "filterNotEmpty" },
      greaterThan: { mrt: "filterGreaterThan" },
      greaterThanOrEqual: { mrt: "filterGreaterThanOrEqualTo" },
      lessThan: { mrt: "filterLessThan" },
      lessThanOrEqual: { mrt: "filterLessThanOrEqualTo" },
      between: { mrt: "filterBetween" },
      notContains: { gap: true },
    },
  },
  // MRT's `min` and `max` label the two inputs of a range filter ("From" and
  // "To" in Vietnamese), so they are not reused as names of a calculation.
  aggregationFns: {
    object: {
      sum: { gap: true },
      mean: { gap: true },
      median: { gap: true },
      min: { gap: true },
      max: { gap: true },
      count: { gap: true },
      unique: { gap: true },
      uniqueCount: { gap: true },
      extent: { gap: true },
      first: { gap: true },
      last: { gap: true },
    },
  },
}

// Everything else is a gap. Listed explicitly so `print-gaps.mjs` can tell a
// deliberate gap from a key that was forgotten.
const GAP_KEYS = [
  // MRT's string is wrong or unusable for these in some languages; translators
  // still read MRT's string as a reference.
  "paginationRange",
  "rowsSelected",
  "pinRow",
  "sortByColumnAsc",
  "sortByColumnDesc",
  "groupByColumn",
  "groupedBy",
  "sortAscending",
  "sortDescending",
  "sortedAscending",
  "sortedDescending",
  "hideColumn",
  "unpinRow",
  "resizeColumn",
  "dropToGroupBy",
  "toggleRowExpanded",
  "filterMode",
  "filterPlaceholder",
  "facetFilterAny",
  "resetFilters",
  "showColumnFilters",
  "hideColumnFilters",
  "pickDate",
  "pickDateRange",
  "true",
  "false",
  "advancedFilters",
  "advancedFiltersMatch",
  "advancedFiltersMatchAll",
  "advancedFiltersMatchAny",
  "advancedFiltersAddRule",
  "advancedFiltersApply",
  "advancedFiltersClearAll",
  "advancedFiltersColumn",
  "advancedFiltersOperator",
  "advancedFiltersValue",
  "advancedFiltersEmpty",
  "removeFilterRule",
  "searchPlaceholder",
  "densityComfortable",
  "densityCompact",
  "densitySpacious",
  "enterFullscreen",
  "exitFullscreen",
  "goToPage",
  "delete",
  "create",
  "createNewRow",
  "editRow",
  "required",
  "cellActions",
  "loading",
  "loadingMore",
  "dragStart",
  "dragOver",
  "dragOverRefused",
  "dragEnd",
  "dragCancel",
  "dragInstructions",
  "dragInstructionsRow",
  "dragRowLabel",
]

for (const key of GAP_KEYS) {
  if (key in MAPPING) throw new Error(`mapping: "${key}" is mapped and a gap`)
  MAPPING[key] = { gap: true }
}

export default MAPPING
