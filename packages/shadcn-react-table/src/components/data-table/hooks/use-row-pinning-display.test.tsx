import { cleanup, render } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { DataTableInstance } from "../core/types"
import { useRowPinningDisplay } from "./use-row-pinning-display"

afterEach(cleanup)

type Selection = Record<string, boolean>

/** The table as far as the hook reads it, with a selection that counts how
 *  often its rows are read. */
function makeTable(ids: string[]) {
  const reads = { count: 0 }
  const selection = (selected: string[]): Selection =>
    Object.defineProperties(
      {},
      Object.fromEntries(
        selected.map((id) => [
          id,
          {
            enumerable: true,
            get: () => {
              reads.count++
              return true
            },
          },
        ])
      )
    )
  const listeners = new Set<() => void>()
  const state = {
    rowSelection: selection(ids),
    rowPinning: { top: [] as string[], bottom: [] as string[] },
  }
  const notify = () => listeners.forEach((listener) => listener())
  const setRowPinning = vi.fn((next: typeof state.rowPinning) => {
    state.rowPinning = next
    notify()
  })
  const table = {
    dataTable: {
      rowPinningDisplayMode: "select-top",
      refs: { tableHeadRef: {}, tableFooterRef: {} },
    },
    getState: () => state,
    setRowPinning,
    store: {
      subscribe: (listener: () => void) => {
        listeners.add(listener)
        return { unsubscribe: () => listeners.delete(listener) }
      },
    },
  }
  const select = (selected: string[]) => {
    state.rowSelection = selection(selected)
    notify()
  }
  return { table, state, reads, notify, select, setRowPinning }
}

function Hook({ table }: { table: unknown }) {
  useRowPinningDisplay({
    table: table as DataTableInstance,
    surfaceRef: { current: null },
    stickyHeader: false,
    stickyFooter: false,
  })
  return null
}

describe("the pinned rows of the select modes", () => {
  it("read the selection only when it or the pinning changes", () => {
    const ids = Array.from({ length: 50 }, (_, i) => `row-${i}`)
    const { table, state, reads, notify, select, setRowPinning } =
      makeTable(ids)
    render(<Hook table={table} />)
    expect(state.rowPinning).toEqual({ top: ids, bottom: [] })

    // Settled on the pinning it set. Then anything else in the table changes.
    notify()
    reads.count = 0
    notify()
    notify()
    expect(reads.count).toBe(0)

    // The rows already pinned stay first, in their order.
    select(["new", "row-3", "row-1"])
    expect(state.rowPinning.top).toEqual(["row-1", "row-3", "new"])

    // The other side, once the mode asks for it and something changes.
    table.dataTable.rowPinningDisplayMode = "select-bottom"
    notify()
    expect(state.rowPinning).toEqual({
      top: [],
      bottom: ["row-1", "row-3", "new"],
    })
    expect(setRowPinning).toHaveBeenCalledTimes(3)
  })

  it("does not search the whole selection for each row", () => {
    const ids = Array.from({ length: 200 }, (_, i) => `row-${i}`)
    const { table, select } = makeTable(ids)
    render(<Hook table={table} />)
    const includes = vi.spyOn(Array.prototype, "includes")
    select(ids.slice(1))
    const searches = includes.mock.calls.length
    includes.mockRestore()
    expect(searches).toBeLessThan(ids.length)
  })
})
