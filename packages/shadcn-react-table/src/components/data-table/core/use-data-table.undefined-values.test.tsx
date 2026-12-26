import { act, renderHook } from "@testing-library/react"
import * as React from "react"
import { describe, expect, it, vi } from "vitest"

import type { UseDataTableOptions } from "./types"
import { useDataTable } from "./use-data-table"

type Person = { id: string; name: string }
type Options = Partial<UseDataTableOptions<Person>>

const people: Person[] = ["Ada", "Bob", "Cid"].map((name, i) => ({
  id: String(i + 1),
  name,
}))
const columns: UseDataTableOptions<Person>["columns"] = [
  { accessorKey: "name" },
]

const setup = (initialProps: Options) =>
  renderHook(
    (options: Options) =>
      useDataTable<Person>({
        columns,
        data: people,
        getRowId: (row) => row.id,
        enableColumnPinning: true,
        ...options,
      }),
    { initialProps, wrapper: React.StrictMode }
  )

const byName = [{ id: "name", desc: true }]

describe("undefined state slices", () => {
  it("are left to the table", () => {
    const onDensityChange = vi.fn()
    const { result, rerender } = setup({
      state: {
        columnPinning: undefined,
        sorting: undefined,
        density: undefined,
      },
      onDensityChange,
    })
    act(() => {
      result.current.getColumn("name")!.pin("start")
      result.current.setSorting(byName)
      result.current.setDensity("compact")
    })
    const check = () => {
      const { columnPinning, sorting, density } = result.current.getState()
      expect(columnPinning.left).toEqual(["name"])
      expect(sorting).toEqual(byName)
      expect(density).toBe("compact")
    }
    check()
    expect(onDensityChange).toHaveBeenCalledWith("compact")
    // Also once the holder renders again.
    rerender({ state: { columnPinning: undefined, sorting: undefined } })
    check()
  })

  it("go back to their initial value when the owner clears them", () => {
    const { result, rerender } = setup({
      state: { globalFilter: "Ada", columnVisibility: { name: false } },
    })
    expect(result.current.getRowModel().rows).toHaveLength(1)

    const cleared = {
      state: { globalFilter: undefined, columnVisibility: undefined },
    }
    rerender(cleared)
    expect(result.current.getRowModel().rows).toHaveLength(3)
    expect(result.current.getColumn("name")!.getIsVisible()).toBe(true)

    // The table owns them from here, also through renders with the same state.
    act(() => result.current.getColumn("name")!.toggleVisibility(false))
    expect(result.current.getColumn("name")!.getIsVisible()).toBe(false)
    rerender({ ...cleared })
    expect(result.current.getColumn("name")!.getIsVisible()).toBe(false)
  })

  it("can be a controlled search box that starts out and ends empty", () => {
    const { result } = renderHook(() => {
      const [globalFilter, onGlobalFilterChange] = React.useState<string>()
      const table = useDataTable<Person>({
        columns,
        data: people,
        getRowId: (row) => row.id,
        state: { globalFilter },
        onGlobalFilterChange,
      })
      return { table, globalFilter, count: table.getRowModel().rows.length }
    })
    act(() => result.current.table.setGlobalFilter("Ada"))
    expect(result.current).toMatchObject({ globalFilter: "Ada", count: 1 })
    act(() => result.current.table.setGlobalFilter(undefined))
    expect(result.current).toMatchObject({ globalFilter: undefined, count: 3 })
  })
})

it("starts from the defaults for undefined initialState slices", () => {
  const { result } = setup({
    initialState: {
      columnPinning: undefined,
      sorting: undefined,
      pagination: undefined,
      density: undefined,
    },
  })
  expect(result.current.getState()).toMatchObject({
    columnPinning: { left: [], right: [] },
    sorting: [],
    pagination: { pageIndex: 0, pageSize: 10 },
    density: "comfortable",
  })
})

describe("undefined options", () => {
  it("keep the table's own change handling", () => {
    const { result } = setup({
      onSortingChange: undefined,
      onColumnPinningChange: undefined,
    })
    act(() => {
      result.current.setSorting(byName)
      result.current.getColumn("name")!.pin("start")
    })
    expect(result.current.getState().sorting).toEqual(byName)
    expect(result.current.getState().columnPinning.left).toEqual(["name"])
  })

  it("take a handler away that was given before", () => {
    const onSortingChange = vi.fn()
    const { result, rerender } = setup({ onSortingChange })
    rerender({ onSortingChange: undefined })
    act(() => result.current.setSorting(byName))
    expect(onSortingChange).not.toHaveBeenCalled()
    expect(result.current.getState().sorting).toEqual(byName)
  })

  it("switch an option off that has no default", () => {
    const { result, rerender } = setup({
      manualSorting: true,
      state: { sorting: byName },
    })
    const first = () => result.current.getRowModel().rows[0]!.id
    expect(first()).toBe("1")
    rerender({ manualSorting: undefined, state: { sorting: byName } })
    expect(first()).toBe("3")
  })

  it("keep the defaults of defaultColumn", () => {
    const { result } = setup({ defaultColumn: { filterFn: undefined } })
    act(() => result.current.getColumn("name")!.setFilterValue("d"))
    expect(result.current.getFilteredRowModel().rows).toHaveLength(2)
  })
})
