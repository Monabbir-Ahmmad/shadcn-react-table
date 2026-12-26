import {
  constructRow,
  createFilteredRowModel,
  type ColumnFiltersState,
  type RowData,
} from "@tanstack/react-table"

import type {
  AdvancedFilterGroup,
  AdvancedFilterOperator,
  AdvancedFilterRule,
  FilterVariant,
} from "../core/types"
import type {
  DataTableCoreTable,
  DataTableFeatures,
  DataTableRow,
  DataTableRowModel,
  DataTableRowModelFactory,
} from "../core/table-types"
import { parseDate } from "../helpers/parse-date"
import {
  asNumber,
  VARIANT_MODE_FNS,
  type BuiltInFilterMode,
} from "./filter-modes"

/** A value that contributes nothing to a filter (no cell value / no input). */
function isEmptyValue(value: unknown): boolean {
  return (
    value == null ||
    value === "" ||
    (Array.isArray(value) && value.length === 0)
  )
}

/** Parse an epoch time from a Date or date-ish string, or null. */
function asTime(value: unknown): number | null {
  if (!(value instanceof Date) && typeof value !== "string") return null
  return parseDate(value)?.getTime() ?? null
}

/** Order two cell-ish values: numeric first, then date, then string. */
function compareValues(a: unknown, b: unknown): number {
  const na = asNumber(a)
  const nb = asNumber(b)
  if (na != null && nb != null) return na - nb
  const ta = asTime(a)
  const tb = asTime(b)
  if (ta != null && tb != null) return ta - tb
  return String(a).localeCompare(String(b))
}

/** Loose equality: numeric when both sides parse as numbers, else case- and
 *  whitespace-insensitive string compare (so "Active" matches a "active" rule). */
function looseEquals(cell: unknown, value: unknown): boolean {
  const nc = asNumber(cell)
  const nv = asNumber(value)
  if (nc != null && nv != null) return nc === nv
  if (typeof cell === "boolean" || typeof value === "boolean") {
    return String(cell) === String(value)
  }
  return (
    String(cell).trim().toLowerCase() === String(value).trim().toLowerCase()
  )
}

const VALUELESS_OPERATORS: ReadonlySet<AdvancedFilterOperator> = new Set([
  "isEmpty",
  "isNotEmpty",
])

/** The column filter mode that does an operator's comparison on dates and
 *  times. */
const DATE_MODES: Partial<Record<AdvancedFilterOperator, BuiltInFilterMode>> = {
  equals: "equals",
  notEquals: "notEquals",
  greaterThan: "after",
  greaterThanOrEqual: "betweenDates",
  lessThan: "before",
  lessThanOrEqual: "betweenDates",
  between: "betweenDates",
}

/** A date mode's value for a rule. The inclusive operators are ranges with
 *  one open end. */
function dateModeValue(
  operator: AdvancedFilterOperator,
  value: unknown,
  value2: unknown
): unknown {
  if (operator === "between") return [value, value2]
  if (operator === "greaterThanOrEqual") return [value, undefined]
  if (operator === "lessThanOrEqual") return [undefined, value]
  return value
}

/** Whether a rule has every value its operator needs. A half-typed rule does
 *  not filter. */
export function isActiveRule(
  rule: Pick<AdvancedFilterRule, "operator" | "value" | "value2">
): boolean {
  if (VALUELESS_OPERATORS.has(rule.operator)) return true
  if (isEmptyValue(rule.value)) return false
  return rule.operator !== "between" || !isEmptyValue(rule.value2)
}

/**
 * Evaluate one operator against a cell value. An empty cell only matches
 * `isEmpty` / `notEquals` / `notContains`; every other operator needs a value
 * to compare against. On a date or time `variant` the comparison is the column
 * filter's: by day, to the minute, or by time of day.
 */
export function applyOperator(
  cellValue: unknown,
  operator: AdvancedFilterOperator,
  value: unknown,
  value2: unknown,
  variant?: FilterVariant
): boolean {
  if (operator === "isEmpty") return isEmptyValue(cellValue)
  if (operator === "isNotEmpty") return !isEmptyValue(cellValue)

  // Numbers have their own way for some operators only; the rest compare below.
  const dateMode = DATE_MODES[operator]
  const compare =
    dateMode && variant && Object.hasOwn(VARIANT_MODE_FNS, variant)
      ? VARIANT_MODE_FNS[variant]![dateMode]
      : undefined
  if (compare) {
    return compare(cellValue, dateModeValue(operator, value, value2))
  }

  const cellEmpty = isEmptyValue(cellValue)

  if (operator === "between") {
    if (cellEmpty) return false
    const lo = compareValues(cellValue, value)
    const hi = compareValues(cellValue, value2)
    return lo >= 0 && hi <= 0
  }

  if (operator === "notEquals")
    return cellEmpty || !looseEquals(cellValue, value)
  if (operator === "notContains") {
    return (
      cellEmpty ||
      !String(cellValue).toLowerCase().includes(String(value).toLowerCase())
    )
  }

  // Remaining operators can't match an empty cell.
  if (cellEmpty) return false

  switch (operator) {
    case "equals":
      return looseEquals(cellValue, value)
    case "contains":
      return String(cellValue)
        .toLowerCase()
        .includes(String(value).toLowerCase())
    case "startsWith":
      return String(cellValue)
        .toLowerCase()
        .startsWith(String(value).toLowerCase())
    case "endsWith":
      return String(cellValue)
        .toLowerCase()
        .endsWith(String(value).toLowerCase())
    case "greaterThan":
      return compareValues(cellValue, value) > 0
    case "greaterThanOrEqual":
      return compareValues(cellValue, value) >= 0
    case "lessThan":
      return compareValues(cellValue, value) < 0
    case "lessThanOrEqual":
      return compareValues(cellValue, value) <= 0
    default:
      return true
  }
}

/** Whether a row passes the rules, which must all be active (AND/OR). */
function passesRules<TData extends RowData>(
  row: DataTableRow<TData>,
  logic: AdvancedFilterGroup["logic"],
  rules: { rule: AdvancedFilterRule; variant: FilterVariant | undefined }[]
): boolean {
  const passes = ({ rule, variant }: (typeof rules)[number]) =>
    applyOperator(
      row.getValue(rule.columnId),
      rule.operator,
      rule.value,
      rule.value2,
      variant
    )
  return logic === "and" ? rules.every(passes) : rules.some(passes)
}

/** Operators offered for a column, by its filter variant. */
export function getOperatorsForVariant(
  variant: FilterVariant
): AdvancedFilterOperator[] {
  switch (variant) {
    case "select":
    case "multi-select":
      return ["equals", "notEquals", "isEmpty", "isNotEmpty"]
    case "range":
    case "range-slider":
      return [
        "equals",
        "notEquals",
        "greaterThan",
        "greaterThanOrEqual",
        "lessThan",
        "lessThanOrEqual",
        "between",
        "isEmpty",
        "isNotEmpty",
      ]
    case "date":
    case "date-range":
    case "datetime":
    case "datetime-range":
    case "time":
    case "time-range":
      return [
        "equals",
        "notEquals",
        "greaterThan",
        "lessThan",
        "between",
        "isEmpty",
        "isNotEmpty",
      ]
    case "checkbox":
      return ["equals"]
    default:
      return [
        "contains",
        "notContains",
        "startsWith",
        "endsWith",
        "equals",
        "notEquals",
        "isEmpty",
        "isNotEmpty",
      ]
  }
}

/** Whether an operator hides its value input(s). */
export function isValuelessOperator(operator: AdvancedFilterOperator): boolean {
  return VALUELESS_OPERATORS.has(operator)
}

/**
 * TanStack's own row filtering (`filterRows`, which it does not export), so a
 * rule keeps the same rows of a tree as a column filter would. A row must pass
 * before its sub-rows are tested; with `filterFromLeafRows` a row also stays
 * for the sub-rows that pass. Rows deeper than `maxLeafRowFilterDepth` go with
 * their parent. A row whose sub-rows are filtered is a new row, since the
 * unfiltered model still uses the old one.
 */
function filterRowModel<TData extends RowData>(
  table: DataTableCoreTable<TData>,
  model: DataTableRowModel<TData>,
  predicate: (row: DataTableRow<TData>) => boolean
): DataTableRowModel<TData> {
  const { filterFromLeafRows, maxLeafRowFilterDepth = 100 } = table.options
  const filter = (rows: DataTableRow<TData>[], depth = 0) => {
    const kept: DataTableRow<TData>[] = []
    for (const row of rows) {
      const passes = predicate(row)
      if (!passes && !filterFromLeafRows) continue
      if (!row.subRows.length || depth >= maxLeafRowFilterDepth) {
        if (passes) kept.push(row)
        continue
      }
      const subRows = filter(row.subRows, depth + 1)
      if (!passes && !subRows.length) continue
      const copy = constructRow(
        table,
        row.id,
        row.original,
        row.index,
        row.depth,
        subRows,
        row.parentId
      )
      copy.columnFilters = row.columnFilters
      copy.columnFiltersMeta = row.columnFiltersMeta
      kept.push(copy)
    }
    return kept
  }
  const rows = filter(model.rows)
  const flatRows: DataTableRow<TData>[] = []
  const rowsById: Record<string, DataTableRow<TData>> = Object.create(null)
  const collect = (kept: DataTableRow<TData>[]) => {
    for (const row of kept) {
      flatRows.push(row)
      rowsById[row.id] = row
      if (row.subRows.length) collect(row.subRows)
    }
  }
  collect(rows)
  return { rows, flatRows, rowsById }
}

/**
 * Wraps TanStack's filtered row model and additionally applies the advanced
 * filter group on top, so both filter systems are active simultaneously. The
 * group is read through `getGroup` at evaluation time (the factory keeps a
 * stable identity to preserve memoization), and results are cached per
 * underlying model + group so they only recompute when something changes.
 *
 * TanStack memoizes its filtered model on state only, never on the filter
 * functions, so the delegate is rebuilt whenever `options.globalFilterFn`
 * changes identity (e.g. a global filter mode switch or a consumer swapping
 * the fn); the fresh memo then recomputes with the new function. The same goes
 * for a filtered column whose mode changes while its value stays.
 *
 * A consumer `globalFilterFn` must therefore be identity-stable: a new function
 * on every render re-filters on every render.
 *
 * Each call runs inside `runFilterPass`, which lets the filter functions look
 * the filter modes up once for all rows.
 */
export function createAdvancedFilteredRowModel<TData extends RowData>(
  getGroup: () => AdvancedFilterGroup,
  getGlobalFilterMode: () => unknown = () => undefined,
  runFilterPass: <T>(filterRows: () => T) => T = (filterRows) => filterRows(),
  /** How the given column filters are applied (their modes), as a key. */
  getColumnFilterKey: (filters: ColumnFiltersState) => string = () => ""
): DataTableRowModelFactory<TData> {
  const base = createFilteredRowModel<DataTableFeatures, TData>()
  return (table) => {
    // TanStack memoizes the filtered model on state only (column filters,
    // global filter, pre-filtered rows), never on the filter functions or our
    // filter modes. Key the delegate on these and rebuild it when one of them
    // changes; the fresh memo recomputes.
    let delegate = base(table)
    let delegateFor = table.options.globalFilterFn
    let delegateMode = getGlobalFilterMode()
    let delegateFilters: ColumnFiltersState | undefined
    let delegateFilterKey = ""
    let cachedFor: DataTableRowModel<TData> | null = null
    let cachedGroup: AdvancedFilterGroup | null = null
    let cached: DataTableRowModel<TData> | null = null
    const getModel = () => {
      const mode = getGlobalFilterMode()
      const filters = table.atoms.columnFilters?.get()
      const filterKey = filters?.length ? getColumnFilterKey(filters) : ""
      if (
        table.options.globalFilterFn !== delegateFor ||
        mode !== delegateMode ||
        // New filters recompute by themselves.
        (filters === delegateFilters && filterKey !== delegateFilterKey)
      ) {
        delegate = base(table)
        delegateFor = table.options.globalFilterFn
        delegateMode = mode
      }
      delegateFilters = filters
      delegateFilterKey = filterKey
      const model = delegate()
      const group = getGroup()
      if (cached && cachedFor === model && cachedGroup === group) return cached
      const rules = group.rules.filter(isActiveRule).map((rule) => ({
        rule,
        variant: table.getColumn(rule.columnId)?.columnDef.meta?.filterVariant,
      }))
      if (rules.length === 0) return model
      cached = filterRowModel(
        table,
        model,
        // A parent kept only for its sub-rows failed the column filters or the
        // search itself, so it still needs a sub-row that passes the rules.
        (row) =>
          !Object.values(row.columnFilters).includes(false) &&
          passesRules(row, group.logic, rules)
      )
      cachedFor = model
      cachedGroup = group
      return cached
    }
    return () => runFilterPass(getModel)
  }
}
