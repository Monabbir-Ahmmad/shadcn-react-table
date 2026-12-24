"use client"
"use no memo"

import * as React from "react"
import type { RowData, TableState } from "@tanstack/react-table"

import type { DataTableFeatures } from "../core/features"
import type { DataTableInstance } from "../core/types"
import {
  toCorePinning,
  type DataTableColumnPinningState,
} from "../helpers/column-pinning"
import { withoutUndefined } from "../helpers/undefined-values"

type CoreTableState = Partial<TableState<DataTableFeatures>>

export interface ControlledState {
  /** What `useTable` gets as `state` in this render. */
  state: CoreTableState | undefined
  /** Only the slices the consumer controls. */
  controlled: CoreTableState | undefined
  controlledKeysRef: React.RefObject<string[]>
}

/**
 * The consumer's `state` for TanStack: pinning in its start/end terms, and no
 * slice holding `undefined`, which means "not controlled" (TanStack would pin
 * the slice to its initial value).
 *
 * A slice whose value just became `undefined` (its owner cleared it, or gave
 * up control) does go back to its initial value: TanStack is handed the
 * `undefined` for that one render, and `useReleasedState` takes it away once
 * the initial value is stored, so the table owns the slice from there.
 */
export function useControlledState(
  stateProp:
    | { columnPinning?: DataTableColumnPinningState; [slice: string]: unknown }
    | undefined
): ControlledState {
  // Memoized on the consumer's objects: TanStack republishes controlled state
  // on shallow change, so a fresh pinning object every render would loop.
  const controlledPinning = stateProp?.columnPinning
  const corePinning = React.useMemo(
    () => (controlledPinning ? toCorePinning(controlledPinning) : undefined),
    [controlledPinning]
  )
  const controlled = React.useMemo(
    () =>
      stateProp &&
      (withoutUndefined({
        ...stateProp,
        columnPinning: corePinning,
      }) as CoreTableState),
    [stateProp, corePinning]
  )

  const controlledKeysRef = React.useRef<string[]>([])
  // Written once a render is committed, so an abandoned render releases
  // nothing.
  // eslint-disable-next-line react-hooks/refs
  const released = controlledKeysRef.current.filter(
    (key) => stateProp && key in stateProp && stateProp[key] === undefined
  )
  const state = released.length
    ? {
        ...controlled,
        ...Object.fromEntries(released.map((key) => [key, undefined])),
      }
    : controlled
  return { state, controlled, controlledKeysRef }
}

/** The second half of `useControlledState`, called after `useTable` so its
 *  effect runs once TanStack has stored the released slices' initial values. */
export function useReleasedState<TData extends RowData>(
  table: DataTableInstance<TData>,
  { state, controlled, controlledKeysRef }: ControlledState
): void {
  React.useLayoutEffect(() => {
    controlledKeysRef.current = Object.keys(controlled ?? {})
    if (state !== controlled) {
      table.setOptions((prev) => ({ ...prev, state: controlled }))
    }
  })
}
