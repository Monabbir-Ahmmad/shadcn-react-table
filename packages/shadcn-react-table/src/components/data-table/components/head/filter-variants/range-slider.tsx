"use client"
"use no memo"

import type { RowData } from "@tanstack/react-table"

import { Slider } from "@workspace/ui/components/slider"

import { dt } from "../../../core/internal"
import { VALUELESS_MODES, type FilterMode } from "../../../fns/filter-fns"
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
    (BETWEEN_MODES.has(mode) || usesCustomFilterFn(column, mode))
  ) {
    return <RangeSlider column={column} table={table} mode={mode} />
  }
  // The mode menu is beside every field of this variant.
  return <NumberFilterField column={column} table={table} modeMenu={false} />
}

function RangeSlider<TData extends RowData, TValue>({
  column,
  table,
  mode,
}: FilterFieldProps<TData, TValue> & { mode: FilterMode }) {
  const facetedMinMax = column.getFacetedMinMaxValues()
  const min = Math.floor(facetedMinMax?.[0] ?? 0)
  const max = Math.ceil(facetedMinMax?.[1] ?? 100)
  const filterValue = column.getFilterValue()
  const [from, to] = (Array.isArray(filterValue) ? filterValue : []) as Bound[]
  const isOpen = [from == null || from === "", to == null || to === ""]
  const current: [number, number] = [
    isOpen[0] ? min : Number(from),
    isOpen[1] ? max : Number(to),
  ]
  // A thumb at the end of the slider sets no limit: the ends move with the
  // data and the other filters, and would hide the rows that appear past them.
  // Functions of the consumer and servers get the number there.
  const hasOpenEnds =
    !table.options.manualFiltering &&
    !usesCustomFilterFn(column, mode) &&
    // The option can also replace a built-in mode.
    !Object.hasOwn(dt(table).filterFns, mode)
  const ends = [min, max]
  const endValues = hasOpenEnds ? ["", ""] : ends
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
          const range = pair.map((n, i) => {
            // The thumb that did not move keeps its value.
            const isStill = n === thumbs[i]
            if (isStill ? isOpen[i] : n === ends[i]) return endValues[i]
            return isStill ? current[i] : n
          })
          setFieldFilterValue(
            column,
            table,
            range.every((bound, i) => bound === endValues[i])
              ? undefined
              : range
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
