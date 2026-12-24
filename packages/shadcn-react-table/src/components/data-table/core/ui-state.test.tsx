import { act, renderHook } from "@testing-library/react"
import * as React from "react"
import { describe, expect, it, vi } from "vitest"

import type { DataTableColumnDef } from "./table-types"
import type { UseDataTableOptions } from "./types"
import { useDataTable } from "./use-data-table"

type Person = { id: string; name: string }
const data: Person[] = [{ id: "1", name: "Ann" }]
const columns: DataTableColumnDef<Person>[] = [{ accessorKey: "name" }]

const setup = (options: Partial<UseDataTableOptions<Person>> = {}) =>
  renderHook(
    (props: Partial<UseDataTableOptions<Person>>) =>
      useDataTable<Person>({
        columns,
        data,
        getRowId: (r) => r.id,
        ...props,
      }),
    { initialProps: options }
  )

describe("UI state as table state", () => {
  it("lives in the store with initial values", () => {
    const { result } = setup({
      initialState: { density: "compact", showColumnFilters: true },
    })
    const state = result.current.getState()
    expect(state.density).toBe("compact")
    expect(state.showColumnFilters).toBe(true)
    expect(state.editingCell).toBeNull()
    expect(result.current.getState().density).toBe("compact")
  })

  it("defaults to comfortable density, filters hidden, fuzzy search", () => {
    const state = setup().result.current.getState()
    expect(state.density).toBe("comfortable")
    expect(state.showColumnFilters).toBe(false)
    expect(state.globalFilterMode).toBe("fuzzy")
  })

  it("updates uncontrolled slices and reports them", () => {
    const onDensityChange = vi.fn()
    const onEditingCellChange = vi.fn()
    const { result } = setup({ onDensityChange, onEditingCellChange })
    act(() => result.current.setDensity("compact"))
    expect(result.current.getState().density).toBe("compact")
    expect(onDensityChange).toHaveBeenCalledWith("compact")

    const cell = { rowId: "1", columnId: "name" }
    act(() => result.current.setEditingCell(cell))
    expect(result.current.getState().editingCell).toEqual(cell)
    expect(onEditingCellChange).toHaveBeenCalledWith(cell)
  })

  it("follows controlled slices and only reports changes", () => {
    const onEditingCellChange = vi.fn()
    const { result, rerender } = setup({
      state: { editingCell: null },
      onEditingCellChange,
    })
    const cell = { rowId: "1", columnId: "name" }
    act(() => result.current.setEditingCell(cell))
    expect(onEditingCellChange).toHaveBeenCalledWith(cell)
    // The owner has not applied it yet.
    expect(result.current.getState().editingCell).toBeNull()

    rerender({ state: { editingCell: cell }, onEditingCellChange })
    expect(result.current.getState().editingCell).toEqual(cell)
    expect(result.current.getState().editingCell).toEqual(cell)
  })

  it("follows controlled density through state", () => {
    const { result, rerender } = setup({ state: { density: "compact" } })
    act(() => result.current.setDensity("spacious"))
    expect(result.current.getState().density).toBe("compact")
    rerender({ state: { density: "spacious" } })
    expect(result.current.getState().density).toBe("spacious")
  })

  it("resets with the rest of the table", () => {
    const { result } = setup()
    act(() => result.current.setIsFullscreen(true))
    expect(result.current.getState().isFullscreen).toBe(true)
    act(() => result.current.reset())
    expect(result.current.getState().isFullscreen).toBe(false)
  })
})

describe("two updates of a controlled slice in one event", () => {
  type Draft = Record<string, unknown>

  /** A table whose owner keeps the row draft, after `accept` had a look. */
  const setupOwner = (accept: (next: Draft, current: Draft) => Draft) =>
    renderHook(() => {
      const [rowDraft, setRowDraft] = React.useState<Draft>({})
      return useDataTable<Person>({
        columns,
        data,
        getRowId: (r) => r.id,
        state: { rowDraft },
        onRowDraftChange: (next) => setRowDraft((now) => accept(next, now)),
      })
    })

  it("keeps both draft values", () => {
    const { result } = setupOwner((next) => next)
    act(() => {
      result.current.setRowDraftValue("city", "Rome")
      result.current.setRowDraftValue("zip", "00100")
    })
    expect(result.current.getState().rowDraft).toEqual({
      city: "Rome",
      zip: "00100",
    })
  })

  it("keeps the filter modes of both columns", () => {
    const { result } = renderHook(() => {
      const [columnFilterModes, onColumnFilterModesChange] = React.useState({})
      return useDataTable<Person>({
        columns: [{ accessorKey: "name" }, { accessorKey: "id" }],
        data,
        state: { columnFilterModes },
        onColumnFilterModesChange,
      })
    })
    act(() => {
      result.current.setColumnFilterMode("name", "equals")
      result.current.setColumnFilterMode("id", "startsWith")
    })
    expect(result.current.getState().columnFilterModes).toEqual({
      name: "equals",
      id: "startsWith",
    })
  })

  it("reports a change that is taken back in the same event", () => {
    const onDensityChange = vi.fn()
    const { result } = setup({ state: { density: "compact" }, onDensityChange })
    act(() => {
      result.current.setDensity("spacious")
      result.current.setDensity("compact")
    })
    expect(onDensityChange.mock.calls).toEqual([["spacious"], ["compact"]])
  })

  it("forgets a value the owner refused without a render", async () => {
    const onRowDraftChange = vi.fn()
    const { result } = setup({ state: { rowDraft: {} }, onRowDraftChange })
    act(() => result.current.setRowDraftValue("city", "Rome"))
    // The next event.
    await Promise.resolve()
    act(() => result.current.setRowDraftValue("zip", "00100"))
    expect(onRowDraftChange).toHaveBeenLastCalledWith({ zip: "00100" })

    // Asking again for what was refused asks the owner again.
    await Promise.resolve()
    act(() => result.current.setRowDraftValue("zip", "00100"))
    expect(onRowDraftChange).toHaveBeenCalledTimes(3)
  })

  it("goes on from a value the owner changed", async () => {
    const { result } = setupOwner((next) =>
      Object.fromEntries(
        Object.entries(next).map(([k, v]) => [k, String(v).toUpperCase()])
      )
    )
    act(() => result.current.setRowDraftValue("city", "Rome"))
    expect(result.current.getState().rowDraft).toEqual({ city: "ROME" })
    act(() => {
      result.current.setRowDraftValue("zip", "a1")
      result.current.setRowDraftValue("name", "ann")
    })
    expect(result.current.getState().rowDraft).toEqual({
      city: "ROME",
      zip: "A1",
      name: "ANN",
    })
  })
})
