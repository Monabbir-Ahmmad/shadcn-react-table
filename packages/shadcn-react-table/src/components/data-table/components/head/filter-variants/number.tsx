"use client"
"use no memo"

import type { RowData } from "@tanstack/react-table"

import { InputGroupInput } from "@workspace/ui/components/input-group"

import { VALUELESS_MODES, type FilterMode } from "../../../fns/filter-fns"
import { getColumnLabel } from "../../../helpers/column-label"
import { getEffectiveMode } from "../../../helpers/effective-filter-mode"
import {
  BETWEEN_MODES,
  ClearableInput,
  FilterInputGroup,
  GROUP_CONTROL_CLASS,
  RANGE_GROUP_CLASS,
  useColumnFilterDraft,
  ValuelessLabel,
  type FilterFieldProps,
} from "./shared"
import { dt } from "../../../core/internal"

interface NumberFilterFieldProps<
  TData extends RowData,
  TValue,
> extends FilterFieldProps<TData, TValue> {
  /** Off when the mode menu sits beside the field. */
  modeMenu?: boolean
}

export function NumberFilterField<TData extends RowData, TValue>({
  column,
  table,
  modeMenu,
}: NumberFilterFieldProps<TData, TValue>) {
  const { localization } = dt(table)
  const mode = getEffectiveMode(column, table)
  const props = { column, table, modeMenu }

  if (VALUELESS_MODES.has(mode)) {
    return (
      <ValuelessLabel
        {...props}
        label={localization.filterModes[mode] ?? mode}
      />
    )
  }
  if (BETWEEN_MODES.has(mode))
    return <NumberRangeInputs {...props} mode={mode} />
  return <ClearableInput {...props} mode={mode} type="number" />
}

type Bound = string | number

function NumberRangeInputs<TData extends RowData, TValue>({
  column,
  table,
  mode,
  modeMenu,
}: NumberFilterFieldProps<TData, TValue> & { mode: FilterMode }) {
  const { localization } = dt(table)
  // One draft for both bounds, so a late or delayed commit of one keeps what
  // was typed in the other.
  const { draft, change, commitNow, flush } = useColumnFilterDraft<
    TData,
    TValue,
    readonly [Bound, Bound]
  >({
    column,
    table,
    mode,
    fromFilterValue: (stored) => {
      const [min, max] = (Array.isArray(stored) ? stored : []) as Bound[]
      return [min ?? "", max ?? ""]
    },
    toFilterValue: (next) =>
      next[0] === "" && next[1] === "" ? undefined : next,
  })

  const input = (index: 0 | 1) => {
    const label = index === 0 ? localization.min : localization.max
    const field = localization.filterByColumn(getColumnLabel(column))
    const withBound = (bound: Bound): readonly [Bound, Bound] =>
      index === 0 ? [bound, draft[1]] : [draft[0], bound]
    return (
      <FilterInputGroup
        column={column}
        table={table}
        modeMenu={index === 0 && modeMenu}
        onClear={
          draft[index] !== "" ? () => commitNow(withBound("")) : undefined
        }
        clearLabel={`${localization.clearFilter} (${label})`}
        className={RANGE_GROUP_CLASS}
      >
        <InputGroupInput
          type="number"
          inputMode="decimal"
          value={String(draft[index])}
          onChange={(e) => change(withBound(e.target.value))}
          placeholder={label}
          aria-label={`${field} (${label})`}
          className={GROUP_CONTROL_CLASS}
        />
      </FilterInputGroup>
    )
  }

  return (
    <div
      className="flex items-center gap-1"
      // Leaving the pair ends the wait (see `ClearableInput`); moving from one
      // bound to the other does not.
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) flush()
      }}
    >
      {input(0)}
      <span className="text-muted-foreground">–</span>
      {input(1)}
    </div>
  )
}
