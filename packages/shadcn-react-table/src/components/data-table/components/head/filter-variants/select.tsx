"use client"
"use no memo"

import type { RowData } from "@tanstack/react-table"

import { Button } from "@workspace/ui/components/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import { cn } from "@workspace/ui/lib/utils"

import { getColumnLabel } from "../../../helpers/column-label"
import { FIELD_CLASS, useSelectOptions, type FilterFieldProps } from "./shared"
import { dt } from "../../../core/internal"
import { SELECT_LIST_PROPS } from "../../../helpers/select-list-props"

export function SelectFilterField<TData extends RowData, TValue>({
  column,
  table,
}: FilterFieldProps<TData, TValue>) {
  const { localization, icons } = dt(table)
  const value = String(column.getFilterValue() ?? "")
  const { options } = useSelectOptions(column, value)
  return (
    <div className="flex items-center gap-1">
      <Select
        // Always controlled: "" shows the placeholder in both Radix and Base
        // UI, while `undefined` would flip to uncontrolled and go stale.
        value={value}
        onValueChange={(next) => column.setFilterValue(next || undefined)}
      >
        <SelectTrigger
          className={cn(FIELD_CLASS, "w-full min-w-0 flex-1")}
          aria-label={localization.filterByColumn(getColumnLabel(column))}
        >
          <SelectValue
            placeholder={localization.filterPlaceholder(getColumnLabel(column))}
          />
        </SelectTrigger>
        <SelectContent {...SELECT_LIST_PROPS}>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {value && (
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={localization.clearFilter}
          onClick={(event) => {
            column.setFilterValue(undefined)
            // The button goes with the value: keep focus on the select.
            event.currentTarget.parentElement
              ?.querySelector<HTMLElement>('[role="combobox"]')
              ?.focus()
          }}
        >
          <icons.clear />
        </Button>
      )}
    </div>
  )
}
