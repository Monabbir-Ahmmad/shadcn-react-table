"use client"
"use no memo"

import type { RowData } from "@tanstack/react-table"

import { VALUELESS_MODES } from "../../../fns/filter-fns"
import { getEffectiveMode } from "../../../helpers/effective-filter-mode"
import { ClearableInput, ValuelessLabel, type FilterFieldProps } from "./shared"
import { dt } from "../../../core/internal"

export function TextFilterField<TData extends RowData, TValue>({
  column,
  table,
}: FilterFieldProps<TData, TValue>) {
  const { localization } = dt(table)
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
  return <ClearableInput column={column} table={table} mode={mode} />
}
