import { act, cleanup, render, renderHook } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { DataTable } from "./data-table"
import type { UseDataTableOptions } from "./types"
import { useDataTable } from "./use-data-table"

// Vitest globals are off, so Testing Library does not auto-unmount.
afterEach(cleanup)

type Person = { id: string; name: string }

const people: Person[] = Array.from({ length: 12 }, (_, i) => ({
  id: String(i + 1),
  name: `P${i + 1}`,
}))
const columns: UseDataTableOptions<Person>["columns"] = [
  { accessorKey: "name", header: "Name" },
]

const setup = (options: Partial<UseDataTableOptions<Person>>) =>
  renderHook(() =>
    useDataTable<Person>({
      columns,
      data: people,
      getRowId: (row) => row.id,
      ...options,
    })
  ).result

describe("defaultColumn", () => {
  it("gives the filter its meta.filterMode", () => {
    const table = setup({ defaultColumn: { meta: { filterMode: "equals" } } })
    act(() => table.current.getColumn("name")!.setFilterValue("P1"))
    expect(table.current.getFilteredRowModel().rows).toHaveLength(1)
  })

  it("gives way to a column's own meta as a whole, as in the filter UI", () => {
    const table = setup({
      columns: [{ accessorKey: "name", meta: { label: "Name" } }],
      defaultColumn: { meta: { filterMode: "equals" } },
    })
    expect(table.current.getColumn("name")!.columnDef.meta?.filterMode).toBe(
      undefined
    )
    act(() => table.current.getColumn("name")!.setFilterValue("P1"))
    expect(table.current.getFilteredRowModel().rows).toHaveLength(4)
  })

  it("keeps its custom cell while a search is highlighted", () => {
    function Table() {
      const table = useDataTable<Person>({
        columns,
        data: people.slice(0, 3),
        getRowId: (row) => row.id,
        defaultColumn: { cell: ({ renderedCellValue: v }) => <b>{v}</b> },
        initialState: { globalFilter: "P", globalFilterMode: "contains" },
      })
      return <DataTable table={table} />
    }
    render(<Table />)
    expect(document.querySelectorAll("td b")).toHaveLength(3)
    expect(document.querySelectorAll("td b mark")).toHaveLength(3)
  })

  it("sets the smallest width of the columns with none of their own", () => {
    const table = setup({
      columns: [
        { accessorKey: "name", size: 100 },
        { accessorKey: "id", size: 100, minSize: 150 },
      ],
      defaultColumn: { minSize: 200 },
    })
    expect(table.current.getColumn("name")!.getSize()).toBe(200)
    expect(table.current.getColumn("id")!.getSize()).toBe(150)
  })
})
