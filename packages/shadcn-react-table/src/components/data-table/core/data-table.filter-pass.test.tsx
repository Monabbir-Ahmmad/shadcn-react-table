import { act, cleanup, render } from "@testing-library/react"
import * as React from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { FilterMode } from "../fns/filter-fns"
import type { DataTableColumnDef } from "./table-types"
import type { DataTableInstance, UseDataTableOptions } from "./types"
import { useDataTable } from "./use-data-table"

// Vitest globals are off, so Testing Library does not auto-unmount.
afterEach(cleanup)

type Row = { id: string; name: string; city: string }

const ROWS = 200

const data: Row[] = Array.from({ length: ROWS }, (_, i) => ({
  id: String(i),
  name: `name ${i}`,
  city: `city ${i % 10}`,
}))

const columns: DataTableColumnDef<Row>[] = [
  { accessorKey: "name", header: "Name" },
  { accessorKey: "city", header: "City" },
]

/** The hook alone, so nothing but the test asks for the filtered rows. */
function mount(options: Partial<UseDataTableOptions<Row>> = {}) {
  let instance!: DataTableInstance<Row>
  function Holder(props: Partial<UseDataTableOptions<Row>>) {
    const table = useDataTable<Row>({
      columns,
      data,
      getRowId: (row) => row.id,
      ...props,
    })
    React.useLayoutEffect(() => {
      instance = table
    })
    return null
  }
  const view = render(<Holder {...options} />)
  return {
    table: () => instance,
    update: (next: Partial<UseDataTableOptions<Row>>) =>
      view.rerender(<Holder {...options} {...next} />),
  }
}

const countRows = (table: DataTableInstance<Row>) =>
  table.getFilteredRowModel().rows.length

/** Counts reads of the whole state: each one asks every slice, `density`
 *  among them, which filtering has no use for. */
const spyOnStateReads = (table: DataTableInstance<Row>) =>
  vi.spyOn(table.atoms.density!, "get")

describe("filtering reads the filter modes once per pass", () => {
  it("for a column filter", () => {
    const { table } = mount()
    act(() => table().getColumn("name")!.setFilterValue("name 1"))
    const reads = spyOnStateReads(table())
    expect(countRows(table())).toBe(111)
    expect(reads.mock.calls.length).toBeLessThanOrEqual(2)
  })

  it("for the global search over every column", () => {
    const { table } = mount({ initialState: { globalFilterMode: "contains" } })
    act(() => table().setGlobalFilter("city 3"))
    const reads = spyOnStateReads(table())
    expect(countRows(table())).toBe(20)
    expect(reads.mock.calls.length).toBeLessThanOrEqual(2)
  })
})

describe("the filter mode of a pass", () => {
  it("is the current one after the mode changes", () => {
    const { table } = mount()
    act(() => table().getColumn("name")!.setFilterValue("name 1"))
    expect(countRows(table())).toBe(111)
    act(() => {
      table().setColumnFilterMode("name", "equals")
      table().getColumn("name")!.setFilterValue("name 1")
    })
    expect(countRows(table())).toBe(1)

    act(() => table().resetColumnFilters())
    act(() => table().setGlobalFilter("city 3"))
    act(() => table().setGlobalFilterMode("equals"))
    expect(countRows(table())).toBe(20)
    act(() => table().setGlobalFilterMode("endsWith"))
    act(() => table().setGlobalFilter("9"))
    // Names and cities that end in 9.
    expect(countRows(table())).toBe(20)
  })

  it("follows a controlled mode", () => {
    const state = (mode: FilterMode, value: string) => ({
      columnFilterModes: { name: mode },
      columnFilters: [{ id: "name", value }],
    })
    const { table, update } = mount({ state: state("equals", "name 1") })
    expect(countRows(table())).toBe(1)
    update({ state: state("endsWith", "name 11") })
    expect(countRows(table())).toBe(1)
    update({ state: state("startsWith", "name 11") })
    expect(countRows(table())).toBe(11)
  })

  it("filters again when only the mode changes", () => {
    const columnFilters = [{ id: "name", value: "ame 1" }]
    const { table, update } = mount({
      state: { columnFilterModes: { name: "contains" }, columnFilters },
    })
    expect(countRows(table())).toBe(111)
    update({
      state: { columnFilterModes: { name: "startsWith" }, columnFilters },
    })
    expect(countRows(table())).toBe(0)
  })

  it("filters again when the mode of the column's meta changes", () => {
    const withMode = (filterMode: FilterMode) =>
      columns.map((column) => ({ ...column, meta: { filterMode } }))
    const { table, update } = mount({ columns: withMode("contains") })
    act(() => table().getColumn("name")!.setFilterValue("ame 1"))
    expect(countRows(table())).toBe(111)
    update({ columns: withMode("endsWith") })
    expect(countRows(table())).toBe(1)
  })

  it("keeps the rows when the modes are the same in a new object", () => {
    const columnFilters = [{ id: "name", value: "name 1" }]
    const state = () => ({
      columnFilterModes: { name: "contains" as const },
      columnFilters,
    })
    const { table, update } = mount({ state: state() })
    const model = table().getFilteredRowModel()
    update({ state: state() })
    expect(table().getFilteredRowModel()).toBe(model)
    // A chosen mode of a column without a filter changes no rows.
    update({
      state: {
        columnFilters,
        columnFilterModes: { name: "contains", city: "equals" },
      },
    })
    expect(table().getFilteredRowModel()).toBe(model)
  })

  it("is read live when a filter function runs outside a pass", () => {
    const { table } = mount()
    act(() => table().getColumn("name")!.setFilterValue("name 1"))
    countRows(table())
    const passes = (value: string) =>
      table().getColumn("name")!.getFilterFn()!(
        table().getRow("12") as never,
        "name",
        value,
        () => {}
      )
    expect(passes("ame 1")).toBe(true)
    act(() => table().setColumnFilterMode("name", "startsWith"))
    expect(passes("ame 1")).toBe(false)
    expect(passes("name 1")).toBe(true)
  })

  it("calls the latest version of a custom function", () => {
    const matching = (text: string) => ({
      custom: (row: { getValue: (id: string) => unknown }, columnId: string) =>
        row.getValue(columnId) === text,
    })
    const { table, update } = mount({
      filterFns: matching("name 5"),
      initialState: { columnFilterModes: { name: "custom" } },
    })
    act(() => table().getColumn("name")!.setFilterValue("a"))
    expect(table().getFilteredRowModel().rows[0]!.id).toBe("5")
    update({ filterFns: matching("name 7") })
    act(() => table().getColumn("name")!.setFilterValue("b"))
    expect(table().getFilteredRowModel().rows[0]!.id).toBe("7")
  })

  it("is not kept from a pass in which a custom function threw", () => {
    const { table } = mount({
      filterFns: {
        broken: () => {
          throw new Error("broken filter")
        },
      },
      initialState: { columnFilterModes: { name: "broken" } },
    })
    act(() => table().getColumn("name")!.setFilterValue("name 1"))
    expect(() => countRows(table())).toThrow("broken filter")
    act(() => {
      table().setColumnFilterMode("name", "equals")
      table().getColumn("name")!.setFilterValue("name 1")
    })
    expect(countRows(table())).toBe(1)
  })
})
