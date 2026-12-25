"use client"
"use no memo"

import * as React from "react"
import type { RowData } from "@tanstack/react-table"

import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
} from "@workspace/ui/components/input-group"

import { dt } from "../../../core/internal"
import type {
  DataTableFilterOption,
  DataTableInstance,
} from "../../../core/types"
import type { DataTableColumn } from "../../../core/table-types"
import { getModeFn, type FilterMode } from "../../../fns/filter-fns"
import { asNumber } from "../../../fns/filter-modes"
import { getColumnLabel } from "../../../helpers/column-label"
import {
  getEffectiveMode,
  setFieldFilterValue,
} from "../../../helpers/effective-filter-mode"
import { isModeFilterFn } from "../../../hooks/use-column-filter-modes"
import {
  MANUAL_FILTER_DELAY,
  useFilterDraft,
} from "../../../hooks/use-filter-draft"
import { DataTableFilterModeMenuContent } from "../../menus/data-table-filter-mode-menu"

export interface FilterFieldProps<TData extends RowData, TValue> {
  column: DataTableColumn<TData, TValue>
  table: DataTableInstance<TData>
}

/**
 * A filter field sits in a header cell, whose medium weight would carry into
 * it; this puts back the field's own normal weight. Everything else about the
 * field is the installed shadcn component's.
 */
export const FIELD_CLASS = "font-normal"

/** The control inside a `FilterInputGroup`. */
export const GROUP_CONTROL_CLASS = FIELD_CLASS

/**
 * Each bound's group in a min–max pair. The groups size from their content
 * and split the spare room evenly, so the mode menu inside the first one
 * doesn't come out of that bound's room for its value.
 */
export const RANGE_GROUP_CLASS = "w-auto flex-auto"

const GREGORIAN = "gregory"

/**
 * A formatter per language, built once. A malformed tag ("en_US", "") falls
 * back to English and the fallback is cached under that tag, so a bad tag does
 * not throw on every render.
 */
function memoizeByLanguage<T>(
  build: (language: string) => T
): (language: string) => T {
  const cache = new Map<string, T>()
  return (language) => {
    let value = cache.get(language)
    if (value === undefined) {
      try {
        value = build(language)
      } catch {
        // A malformed tag must not take the table down.
        value = build("en")
      }
      cache.set(language, value)
    }
    return value
  }
}

const getDateFormatter = memoizeByLanguage(
  (language) =>
    new Intl.DateTimeFormat(language, {
      dateStyle: "medium",
      calendar: GREGORIAN,
    })
)

/** A filter date in the localization's language (date-fns "PP" equivalent).
 *  Always Gregorian, like the picker. Falls back to English when the language
 *  tag is malformed. */
export function formatDate(value: Date, language: string): string {
  return getDateFormatter(language).format(value)
}

/** react-day-picker formatters that render the calendar in `language`. */
export type CalendarFormatters = Record<
  | "formatCaption"
  | "formatMonthDropdown"
  | "formatYearDropdown"
  | "formatWeekdayName"
  | "formatDay",
  (date: Date) => string
>

export const calendarFormatters = memoizeByLanguage(
  (language): CalendarFormatters => {
    const format = (options: Intl.DateTimeFormatOptions) => {
      const formatter = new Intl.DateTimeFormat(language, {
        ...options,
        calendar: GREGORIAN,
      })
      return (date: Date) => formatter.format(date)
    }
    return {
      formatCaption: format({ month: "long", year: "numeric" }),
      formatMonthDropdown: format({ month: "short" }),
      formatYearDropdown: format({ year: "numeric" }),
      formatWeekdayName: format({ weekday: "short" }),
      formatDay: format({ day: "numeric" }),
    }
  }
)

export const BETWEEN_MODES = new Set(["between", "betweenInclusive"])

/**
 * Shared Calendar props so the month/year dropdowns are usable regardless of
 * which base Calendar component the consumer ships. The year dropdown derives
 * its options from the startMonth/endMonth range.
 */
export const CALENDAR_NAV_PROPS = {
  captionLayout: "dropdown",
  startMonth: new Date(new Date().getFullYear() - 100, 0),
  endMonth: new Date(new Date().getFullYear() + 10, 11),
} as const

/**
 * The input group a text-like filter renders in: the filter-mode menu leads
 * (unless `modeMenu` is off), the control fills the middle, and a clear button
 * trails when `onClear` is given (pass it only while there is a value).
 */
export function FilterInputGroup<TData extends RowData, TValue>({
  column,
  table,
  modeMenu = true,
  onClear,
  clearLabel,
  className,
  children,
}: FilterFieldProps<TData, TValue> & {
  modeMenu?: boolean
  onClear?: () => void
  /** Defaults to `localization.clearFilter`. */
  clearLabel?: string
  className?: string
  children: React.ReactNode
}) {
  const { localization, icons } = dt(table)
  const groupRef = React.useRef<HTMLDivElement>(null)
  return (
    <InputGroup ref={groupRef} className={className}>
      {modeMenu && (
        <DataTableFilterModeMenuContent column={column} table={table} addon />
      )}
      {children}
      {onClear && (
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            size="icon-xs"
            aria-label={clearLabel ?? localization.clearFilter}
            onClick={() => {
              onClear()
              // The button goes with the value: keep focus in the field (its
              // input, or a date filter's picker button).
              groupRef.current
                ?.querySelector<HTMLElement>('input, [aria-haspopup="dialog"]')
                ?.focus()
            }}
          >
            <icons.clear />
          </InputGroupButton>
        </InputGroupAddon>
      )}
    </InputGroup>
  )
}

/** A field showing the mode's name for valueless modes (empty / not empty),
 *  with the mode menu inside (unless it sits beside the field) so the mode can
 *  be changed back. */
export function ValuelessLabel<TData extends RowData, TValue>({
  column,
  table,
  label,
  modeMenu,
}: FilterFieldProps<TData, TValue> & { label: string; modeMenu?: boolean }) {
  return (
    <FilterInputGroup column={column} table={table} modeMenu={modeMenu}>
      <InputGroupText className="min-w-0">
        <span className="truncate">{label}</span>
      </InputGroupText>
    </FilterInputGroup>
  )
}

/**
 * Whether a function of the consumer filters the column's rows (a custom mode,
 * or a `filterFn` on the column or in `defaultColumn`). A range variant gives it a range, whatever
 * the mode.
 */
export function usesCustomFilterFn<TData extends RowData, TValue>(
  column: DataTableColumn<TData, TValue>,
  mode: FilterMode
): boolean {
  return !getModeFn(mode) || !isModeFilterFn(column.columnDef.filterFn)
}

const collator = new Intl.Collator(undefined, { numeric: true })

/** Numbers by value first, then text, where "Item 2" goes before "Item 10". */
function compareOptions(a: string, b: string): number {
  const numberA = asNumber(a)
  const numberB = asNumber(b)
  if (numberA !== null && numberB !== null) return numberA - numberB
  if (numberA !== null) return -1
  if (numberB !== null) return 1
  return collator.compare(a, b)
}

/**
 * Options for select-style variants: explicit `meta.filterSelectOptions` or
 * faceted values. A `picked` value the list has lost (another filter left no
 * such row) stays in it, so it can be seen and unpicked.
 */
export function useSelectOptions<TData extends RowData, TValue>(
  column: DataTableColumn<TData, TValue>,
  picked?: unknown
): { options: DataTableFilterOption[]; counts: Map<string, number> } {
  const facets = column.getFacetedUniqueValues()
  return React.useMemo(() => {
    const counts = new Map<string, number>()
    for (const [value, count] of facets) {
      if (value == null) continue
      // 1 and "1" are one option.
      const key = String(value)
      counts.set(key, (counts.get(key) ?? 0) + count)
    }
    const kept = (Array.isArray(picked) ? picked : [picked])
      .filter((value) => value != null && value !== "")
      .map(String)
    const explicit = column.columnDef.meta?.filterSelectOptions
    if (explicit && explicit.length > 0) {
      const lost = kept.filter((v) => !explicit.some((o) => o.value === v))
      const options = lost.length
        ? [...explicit, ...lost.map((value) => ({ label: value, value }))]
        : explicit
      return { options, counts }
    }
    const options = Array.from(new Set([...counts.keys(), ...kept]))
      // Picking a blank one would only clear the filter.
      .filter((value) => value !== "")
      .sort(compareOptions)
      .map((value) => ({ label: value, value }))
    return { options, counts }
  }, [facets, column.columnDef.meta?.filterSelectOptions, picked])
}

/**
 * The text of a column's filter field (see `useFilterDraft`): committed as it
 * is typed, or after a pause under `manualFiltering`.
 */
export function useColumnFilterDraft<
  TData extends RowData,
  TValue,
  T extends Parameters<typeof useFilterDraft>[0]["value"],
>({
  column,
  table,
  fromFilterValue,
  toFilterValue,
  mode,
}: FilterFieldProps<TData, TValue> & {
  /** The text for a filter value; undefined is no filter. */
  fromFilterValue: (filterValue: unknown) => T
  /** The filter value for the text; undefined for no filter. */
  toFilterValue: (value: T) => unknown
  /** The column's filter mode: changing it drops the draft. */
  mode: FilterMode
}) {
  return useFilterDraft<T>({
    table,
    value: fromFilterValue(column.getFilterValue()),
    read: ({ columnFilters }) =>
      fromFilterValue(columnFilters.find(({ id }) => id === column.id)?.value),
    write: (state, next) => {
      const value = toFilterValue(next)
      const others = state.columnFilters.filter(({ id }) => id !== column.id)
      return {
        ...state,
        columnFilters:
          value === undefined ? others : [...others, { id: column.id, value }],
      }
    },
    commit: (next) => {
      // A mode chosen as the field unmounts has not dropped the draft yet.
      if (getEffectiveMode(column, table) !== mode) return
      setFieldFilterValue(column, table, toFilterValue(next))
    },
    delay: table.options.manualFiltering ? MANUAL_FILTER_DELAY : undefined,
    resetKey: mode,
  })
}

/** A text input bound to the column's filter, with a clear button while it has
 *  a value. */
export function ClearableInput<TData extends RowData, TValue>({
  column,
  table,
  mode,
  type,
  modeMenu,
  list,
}: FilterFieldProps<TData, TValue> & {
  mode: FilterMode
  /** `"number"` for a number input. */
  type?: "number"
  modeMenu?: boolean
  /** Id of a `<datalist>` of suggestions. */
  list?: string
}) {
  const { localization } = dt(table)
  const { draft, change, commitNow, flush } = useColumnFilterDraft({
    column,
    table,
    mode,
    fromFilterValue: (value) => (value ?? "") as string | number,
    toFilterValue: (next) => next || undefined,
  })
  return (
    <FilterInputGroup
      column={column}
      table={table}
      modeMenu={modeMenu}
      onClear={draft !== "" ? () => commitNow("") : undefined}
    >
      <InputGroupInput
        type={type}
        inputMode={type && "decimal"}
        list={list}
        value={draft}
        onChange={(e) => change(e.target.value)}
        // Leaving the field (for a button that resets the filters, say) ends
        // the wait, so nothing is committed after what comes next.
        onBlur={flush}
        placeholder={localization.filterPlaceholder(getColumnLabel(column))}
        aria-label={localization.filterByColumn(getColumnLabel(column))}
        className={GROUP_CONTROL_CLASS}
      />
    </FilterInputGroup>
  )
}
