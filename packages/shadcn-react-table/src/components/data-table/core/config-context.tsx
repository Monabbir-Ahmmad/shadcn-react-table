"use client"
"use no memo"

import * as React from "react"

import { mergeDefined } from "../helpers/undefined-values"
import type { DataTableIcons } from "./icons"
import { mergeLocalization, type DataTableLocalization } from "./localization"

/**
 * App-wide defaults for every table below it. `useDataTable` merges these
 * between the built-in defaults and per-call options:
 *   defaults  <  provider  <  useDataTable({ icons, localization })
 * A provider inside another one adds to the outer one's settings.
 * Handy for setting one icon library or locale across a whole app without
 * passing it to each table.
 */
export interface DataTableConfigContextValue {
  icons?: Partial<DataTableIcons>
  localization?: Partial<DataTableLocalization>
}

const DataTableConfigContext = React.createContext<DataTableConfigContextValue>(
  {}
)

export function DataTableConfigProvider({
  icons,
  localization,
  children,
}: DataTableConfigContextValue & { children: React.ReactNode }) {
  const outer = React.useContext(DataTableConfigContext)
  // Merged apart: a change of the icons must not give the tables a new
  // localization, which rebuilds their columns.
  const mergedIcons = React.useMemo(
    () => (outer.icons ? mergeDefined(outer.icons, icons) : icons),
    [outer.icons, icons]
  )
  const mergedLocalization = React.useMemo(
    () =>
      outer.localization
        ? mergeLocalization(outer.localization, localization)
        : localization,
    [outer.localization, localization]
  )
  const value = React.useMemo(
    () => ({ icons: mergedIcons, localization: mergedLocalization }),
    [mergedIcons, mergedLocalization]
  )
  return (
    <DataTableConfigContext.Provider value={value}>
      {children}
    </DataTableConfigContext.Provider>
  )
}

export function useDataTableConfigContext(): DataTableConfigContextValue {
  return React.useContext(DataTableConfigContext)
}
