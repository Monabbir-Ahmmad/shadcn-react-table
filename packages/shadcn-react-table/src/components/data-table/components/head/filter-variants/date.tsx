"use client"

import type { RowData } from "@tanstack/react-table"

import { Calendar } from "@workspace/ui/components/calendar"
import { InputGroupButton } from "@workspace/ui/components/input-group"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/popover"
import { cn } from "@workspace/ui/lib/utils"

import { getModeFn, isInactive, VALUELESS_MODES } from "../../../fns/filter-fns"
import { getColumnLabel } from "../../../helpers/column-label"
import { getEffectiveMode } from "../../../helpers/effective-filter-mode"
import { parseDate } from "../../../helpers/parse-date"
import { DateRangeFilterField } from "./date-range"
import {
  calendarFormatters,
  CALENDAR_NAV_PROPS,
  FilterInputGroup,
  formatDate,
  GROUP_CONTROL_CLASS,
  ValuelessLabel,
  type FilterFieldProps,
} from "./shared"
import { dt } from "../../../core/internal"

export function DateFilterField<TData extends RowData, TValue>({
  column,
  table,
}: FilterFieldProps<TData, TValue>) {
  const { localization, icons } = dt(table)
  const mode = getEffectiveMode(column, table)

  if (VALUELESS_MODES.has(mode)) {
    return (
      <ValuelessLabel
        column={column}
        table={table}
        label={localization.filterModes[mode] ?? mode}
      />
    )
  }

  // The `betweenDates` mode selects a range. So does a date-range column whose
  // rows are filtered by a function of the consumer (a custom mode, or the
  // column's own `filterFn`), which expects a range.
  const { filterFn, meta } = column.columnDef
  const isCustomFn =
    !getModeFn(mode) || filterFn !== table.options.defaultColumn?.filterFn
  if (
    mode === "betweenDates" ||
    (meta?.filterVariant === "date-range" && isCustomFn)
  ) {
    return <DateRangeFilterField column={column} table={table} />
  }

  // Stored state brings a date back as a string.
  const filterValue = column.getFilterValue()
  const value = parseDate(filterValue) ?? undefined
  const shown = value
    ? formatDate(value, localization.language)
    : localization.pickDate
  return (
    <FilterInputGroup
      column={column}
      table={table}
      onClear={
        isInactive(filterValue)
          ? undefined
          : () => column.setFilterValue(undefined)
      }
    >
      <Popover>
        <PopoverTrigger asChild>
          <InputGroupButton
            size="sm"
            className={cn(GROUP_CONTROL_CLASS, "min-w-0 flex-1 justify-start")}
            // The visible text is part of the name (WCAG 2.5.3).
            aria-label={`${localization.filterByColumn(getColumnLabel(column))}: ${shown}`}
          >
            <icons.calendar />
            {value ? (
              <span className="truncate">
                {formatDate(value, localization.language)}
              </span>
            ) : (
              <span className="truncate text-muted-foreground">
                {localization.pickDate}
              </span>
            )}
          </InputGroupButton>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            selected={value}
            // Open on the picked date's month, not today's.
            defaultMonth={value}
            onSelect={(date) => column.setFilterValue(date ?? undefined)}
            autoFocus
            formatters={calendarFormatters(localization.language)}
            {...CALENDAR_NAV_PROPS}
          />
        </PopoverContent>
      </Popover>
    </FilterInputGroup>
  )
}
