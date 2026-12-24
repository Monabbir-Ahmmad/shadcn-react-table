"use client"
"use no memo"

import type { RowData } from "@tanstack/react-table"

import { Calendar } from "@workspace/ui/components/calendar"
import { InputGroupButton } from "@workspace/ui/components/input-group"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/popover"
import { cn } from "@workspace/ui/lib/utils"

import { isInactive } from "../../../fns/filter-fns"
import { getColumnLabel } from "../../../helpers/column-label"
import { setFieldFilterValue } from "../../../helpers/effective-filter-mode"
import { parseDate } from "../../../helpers/parse-date"
import {
  calendarFormatters,
  CALENDAR_NAV_PROPS,
  FilterInputGroup,
  formatDate,
  GROUP_CONTROL_CLASS,
  type FilterFieldProps,
} from "./shared"
import { dt } from "../../../core/internal"

export function DateRangeFilterField<TData extends RowData, TValue>({
  column,
  table,
}: FilterFieldProps<TData, TValue>) {
  const { localization, icons } = dt(table)
  // Not always a pair of dates: stored state brings them back as strings, and
  // a controlled mode can change before its value does.
  const value = column.getFilterValue()
  const [from, to] = (Array.isArray(value) ? value : []).map(
    (bound) => parseDate(bound) ?? undefined
  )
  const shown =
    from || to
      ? `${from ? formatDate(from, localization.language) : "…"} – ${to ? formatDate(to, localization.language) : "…"}`
      : localization.pickDateRange
  return (
    <FilterInputGroup
      column={column}
      table={table}
      onClear={
        isInactive(value) ? undefined : () => column.setFilterValue(undefined)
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
            {from || to ? (
              <span className="truncate">
                {from ? formatDate(from, localization.language) : "…"} –{" "}
                {to ? formatDate(to, localization.language) : "…"}
              </span>
            ) : (
              <span className="truncate text-muted-foreground">
                {localization.pickDateRange}
              </span>
            )}
          </InputGroupButton>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="range"
            selected={{ from, to }}
            // Open on the range's month, not today's.
            defaultMonth={from ?? to}
            onSelect={(range) =>
              setFieldFilterValue(
                column,
                table,
                range?.from || range?.to ? [range?.from, range?.to] : undefined
              )
            }
            autoFocus
            formatters={calendarFormatters(localization.language)}
            {...CALENDAR_NAV_PROPS}
          />
        </PopoverContent>
      </Popover>
    </FilterInputGroup>
  )
}
