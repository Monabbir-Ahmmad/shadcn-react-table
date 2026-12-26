"use client"
"use no memo"

import type { RowData } from "@tanstack/react-table"
import * as React from "react"

import { VALUELESS_MODES } from "../../../fns/filter-fns"
import { getEffectiveMode } from "../../../helpers/effective-filter-mode"
import {
  ClearableInput,
  useSelectOptions,
  ValuelessLabel,
  type FilterFieldProps,
} from "./shared"
import { dt } from "../../../core/internal"

/** How many values the field suggests at once. The browser shows a few of them
 *  at a time, and every one is an element on the page. */
const MAX_SUGGESTIONS = 100

/** A text filter that suggests the column's values (or its
 *  `filterSelectOptions`) through the browser's own suggestion list. */
export function AutocompleteFilterField<TData extends RowData, TValue>({
  column,
  table,
}: FilterFieldProps<TData, TValue>) {
  const { localization } = dt(table)
  const { options } = useSelectOptions(column)
  const listId = React.useId()
  const mode = getEffectiveMode(column, table)
  const text = String(column.getFilterValue() ?? "").toLowerCase()
  // Memoized, so the options are not compared again when the field renders for
  // another reason (sorting, say).
  const suggestions = React.useMemo(() => {
    // Over the limit only values with the typed text are listed, as the
    // browser shows no others: typing more brings up the values left out.
    const matching =
      options.length > MAX_SUGGESTIONS && text !== ""
        ? options.filter(
            ({ value, label }) =>
              value.toLowerCase().includes(text) ||
              label.toLowerCase().includes(text)
          )
        : options
    return matching
      .slice(0, MAX_SUGGESTIONS)
      .map((option) => (
        <option key={option.value} value={option.value} label={option.label} />
      ))
  }, [options, text])
  if (VALUELESS_MODES.has(mode)) {
    return (
      <ValuelessLabel
        column={column}
        table={table}
        label={localization.filterModes[mode] ?? mode}
      />
    )
  }
  return (
    <>
      <ClearableInput column={column} table={table} mode={mode} list={listId} />
      <datalist id={listId}>{suggestions}</datalist>
    </>
  )
}
