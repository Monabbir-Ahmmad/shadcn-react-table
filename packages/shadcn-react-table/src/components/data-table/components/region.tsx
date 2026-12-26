"use client"
"use no memo"

import type { RowData } from "@tanstack/react-table"
import * as React from "react"

import { useFollowTableOptions } from "../core/table-context"
import type { DataTableInstance } from "../core/types"
import { useTableState } from "../hooks/use-table-state"

/** State that the parts around the body never show: an in-progress column
 *  resize (it changes on every pointer move) and the target and draft of an
 *  inline edit (they change on every keystroke). */
export const TRANSIENT_STATE = new Set([
  "columnSizingInfo",
  "rowDraft",
  "editingCell",
  "editingRowId",
])

/** Inline-edit state only: for parts that do follow a resize. */
export const EDITING_STATE = new Set([
  "rowDraft",
  "editingCell",
  "editingRowId",
])

interface RegionProps {
  /** The table instance (generic over the row type, so typed loosely here). */
  table: unknown
  /** The table's options for this render of its holder. A new object when
   *  the holder re-renders (new data, new props), so the region follows. */
  config: unknown
}

/**
 * Re-renders the calling part when table state changes, except the `skip`
 * slices it never shows. For a part that is drawn outside a region: one that
 * an app places in its own layout (see `ownLayoutPart`).
 */
export function useRegionState(
  table: unknown,
  skip: ReadonlySet<string> = TRANSIENT_STATE
): void {
  useTableState(table as DataTableInstance<RowData>, (state) =>
    Object.fromEntries(Object.entries(state).filter(([key]) => !skip.has(key)))
  )
}

/**
 * The part that an app places in its own layout: `Content` under
 * `useRegionState`, so it follows the table state by itself, except the `skip`
 * slices (those of the region that `DataTable` draws it in), and the data and
 * options also when its table comes from the context. The table's own
 * parts draw `Content`: the region around them already follows the state.
 */
export function ownLayoutPart<C extends (props: never) => React.ReactNode>(
  Content: C,
  skip: ReadonlySet<string> = TRANSIENT_STATE
): C {
  const Body = Content as unknown as React.ComponentType<{ table: unknown }>
  function Part(props: { table: unknown }) {
    useRegionState(props.table, skip)
    useFollowTableOptions()
    return <Body {...props} />
  }
  Part.displayName = (Body.displayName ?? Body.name).replace(/Content$/, "")
  // The same props as `Content`, its type parameters included.
  return Part as unknown as C
}

/**
 * Wraps a part of the table (toolbar, header, pagination…) so it re-renders
 * when its props change or when table state changes, except the `skip`
 * slices it never shows. Consumer render props inside it still see every
 * other change.
 */
export function region<P extends object>(
  Component: React.ComponentType<P>,
  skip: ReadonlySet<string> = TRANSIENT_STATE
): React.ComponentType<Omit<P, "table"> & RegionProps> {
  // `config` only makes the memo compare a new value; the wrapped parts
  // ignore it.
  function Region(props: Omit<P, "table"> & RegionProps) {
    useRegionState(props.table, skip)
    return <Component {...(props as unknown as P)} />
  }
  Region.displayName = `Region(${Component.displayName ?? Component.name})`
  return React.memo(Region)
}
