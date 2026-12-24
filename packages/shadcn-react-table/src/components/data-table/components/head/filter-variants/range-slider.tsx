"use client"

import type { RowData } from "@tanstack/react-table"

import { Slider } from "@workspace/ui/components/slider"

import { VALUELESS_MODES } from "../../../fns/filter-fns"
import { getColumnLabel } from "../../../helpers/column-label"
import {
  getEffectiveMode,
  setFieldFilterValue,
} from "../../../helpers/effective-filter-mode"
import { NumberFilterField } from "./number"
import {
  BETWEEN_MODES,
  usesCustomFilterFn,
  type FilterFieldProps,
} from "./shared"

type Bound = string | number | null | undefined

/** A slider picks a range, so the modes that compare with one number (and the
 *  valueless ones) show the number field. */
export function RangeSliderFilterField<TData extends RowData, TValue>({
  column,
  table,
}: FilterFieldProps<TData, TValue>) {
  const mode = getEffectiveMode(column, table)
  if (
    !VALUELESS_MODES.has(mode) &&
    (BETWEEN_MODES.has(mode) || usesCustomFilterFn(column, table, mode))
  ) {
    return <RangeSlider column={column} table={table} />
  }
  // The mode menu is beside every field of this variant.
  return <NumberFilterField column={column} table={table} modeMenu={false} />
}

function RangeSlider<TData extends RowData, TValue>({
  column,
  table,
}: FilterFieldProps<TData, TValue>) {
  const facetedMinMax = column.getFacetedMinMaxValues()
  const min = Math.floor(facetedMinMax?.[0] ?? 0)
  const max = Math.ceil(facetedMinMax?.[1] ?? 100)
  const filterValue = column.getFilterValue()
  const [from, to] = (Array.isArray(filterValue) ? filterValue : []) as Bound[]
  const current: [number, number] = [
    from == null || from === "" ? min : Number(from),
    to == null || to === "" ? max : Number(to),
  ]
  // Other filters can leave a picked end outside the slider.
  const thumbs = current.map((n) => Math.min(Math.max(n, min), max))
  return (
    <div className="flex flex-col gap-1.5 px-1 pt-1">
      <Slider
        min={min}
        max={max}
        step={1}
        value={thumbs}
        onValueChange={(next) => {
          // Radix always emits `number[]`; Base UI emits `number` for a
          // single-thumb slider. Normalize to a pair so both flavors index
          // safely.
          const pair = Array.isArray(next) ? next : [next, next]
          // The thumb that did not move keeps its value. One at the end of the
          // slider sets no limit: the ends move with the data and the other
          // filters, and would hide the rows that appear past them.
          const start =
            pair[0] === thumbs[0] ? from : pair[0] === min ? "" : pair[0]
          const end =
            pair[1] === thumbs[1] ? to : pair[1] === max ? "" : pair[1]
          const range = [start ?? "", end ?? ""]
          setFieldFilterValue(
            column,
            table,
            range[0] === "" && range[1] === "" ? undefined : range
          )
        }}
        aria-label={getColumnLabel(column)}
      />
      <div className="flex justify-between text-[10px] text-muted-foreground tabular-nums">
        <span>{current[0]}</span>
        <span>{current[1]}</span>
      </div>
    </div>
  )
}
