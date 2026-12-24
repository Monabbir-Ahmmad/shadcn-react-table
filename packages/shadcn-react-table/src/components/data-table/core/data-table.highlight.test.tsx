import { act, cleanup, render } from "@testing-library/react"
import * as React from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { DataTable } from "./data-table"
import type { DataTableColumnDef } from "./table-types"
import type { DataTableInstance, UseDataTableOptions } from "./types"
import { useDataTable } from "./use-data-table"

// Vitest globals are off, so Testing Library does not auto-unmount.
afterEach(cleanup)

type Person = { id: string; name: string }

const people: Person[] = [
  { id: "1", name: "Mason" },
  { id: "2", name: "Lily" },
]

const columns: DataTableColumnDef<Person>[] = [
  { accessorKey: "name", header: "Name" },
]

function Table(options: Partial<UseDataTableOptions<Person>>) {
  const table = useDataTable<Person>({
    columns,
    data: people,
    getRowId: (row) => row.id,
    ...options,
  })
  return <DataTable table={table} />
}

const marks = (container: HTMLElement) =>
  Array.from(container.querySelectorAll("tbody mark")).map((m) => m.textContent)

describe("filter match highlighting", () => {
  it("marks global search matches", () => {
    const { container } = render(
      <Table initialState={{ globalFilter: "ma" }} />
    )
    expect(marks(container)).toEqual(["Ma"])
  })

  it("marks column filter matches", () => {
    const { container } = render(
      <Table initialState={{ columnFilters: [{ id: "name", value: "il" }] }} />
    )
    expect(marks(container)).toEqual(["il"])
  })

  it("marks nothing when filtering is switched off", () => {
    const { container } = render(
      <Table
        enableFilters={false}
        initialState={{
          globalFilter: "ma",
          columnFilters: [{ id: "name", value: "il" }],
        }}
      />
    )
    expect(marks(container)).toEqual([])
  })
})

describe("search matches in a column that the search leaves out", () => {
  type Pair = { id: string; name: string; city: string }
  const pairs: Pair[] = Array.from({ length: 5 }, (_, i) => ({
    id: String(i + 1),
    name: `Mason ${i}`,
    city: `Mainz ${i}`,
  }))

  function Pairs({
    leaveOut,
    ...options
  }: Partial<UseDataTableOptions<Pair>> & { leaveOut?: boolean }) {
    const pairColumns = React.useMemo<DataTableColumnDef<Pair>[]>(
      () => [
        { accessorKey: "name", header: "Name" },
        {
          accessorKey: "city",
          header: "City",
          enableGlobalFilter: !leaveOut,
        },
      ],
      [leaveOut]
    )
    const table = useDataTable<Pair>({
      columns: pairColumns,
      data: pairs,
      getRowId: (row) => row.id,
      initialState: { globalFilter: "ma" },
      ...options,
    })
    return <DataTable table={table} />
  }

  it("are not marked", () => {
    const { container, rerender } = render(<Pairs leaveOut />)
    expect(marks(container)).toHaveLength(pairs.length)
    rerender(<Pairs />)
    expect(marks(container)).toHaveLength(pairs.length * 2)
  })

  it("are marked where a filter of the column finds them", () => {
    const { container } = render(
      <Pairs
        leaveOut
        initialState={{
          globalFilter: "ma",
          columnFilters: [{ id: "city", value: "inz" }],
        }}
      />
    )
    expect(marks(container)).toHaveLength(pairs.length * 2)
    expect(marks(container)).toContain("inz")
  })

  it("follow the answer of getColumnCanGlobalFilter, asked per column", () => {
    const only = (id: string) =>
      vi.fn((column: { id: string }) => column.id === id)
    const { container, rerender } = render(
      <Pairs getColumnCanGlobalFilter={only("name")} />
    )
    expect(marks(container)).toEqual(pairs.map(() => "Ma"))
    const city = only("city")
    rerender(<Pairs getColumnCanGlobalFilter={city} />)
    expect(
      [...container.querySelectorAll("tbody mark")].every((mark) =>
        mark.closest("td")!.textContent!.startsWith("Mainz")
      )
    ).toBe(true)
    // Not once for every cell.
    city.mockClear()
    rerender(<Pairs getColumnCanGlobalFilter={city} rowHeight={40} />)
    expect(city.mock.calls.length).toBeLessThan(pairs.length * 2)
  })

  it("go away when the search is switched off", () => {
    const { container, rerender } = render(<Pairs />)
    expect(marks(container)).toHaveLength(pairs.length * 2)
    rerender(<Pairs enableGlobalFilter={false} />)
    expect(marks(container)).toEqual([])
  })
})

describe("renderedCellValue", () => {
  it("hands a custom cell its value with the matches marked", () => {
    const custom: DataTableColumnDef<Person>[] = [
      {
        accessorKey: "name",
        header: "Name",
        cell: ({ renderedCellValue }) => <b>{renderedCellValue}</b>,
      },
    ]
    const { container } = render(
      <Table columns={custom} initialState={{ globalFilter: "ma" }} />
    )
    expect(marks(container)).toEqual(["Ma"])
    expect(container.querySelector("tbody b mark")).not.toBeNull()
  })

  it("hands it the plain value when nothing matches", () => {
    const custom: DataTableColumnDef<Person>[] = [
      {
        accessorKey: "name",
        header: "Name",
        cell: ({ renderedCellValue }) => <b>{renderedCellValue}</b>,
      },
    ]
    const { container } = render(<Table columns={custom} />)
    expect(
      Array.from(container.querySelectorAll("tbody b")).map(
        (b) => b.textContent
      )
    ).toEqual(["Mason", "Lily"])
  })

  // Asking a column whether the search covers it can look through every row.
  it("does not ask the columns again when only the body draws again", () => {
    let table!: DataTableInstance<Person>
    const onTable = (instance: DataTableInstance<Person>) => {
      table = instance
    }
    function Searched() {
      const instance = useDataTable<Person>({
        columns,
        data: people,
        getRowId: (row) => row.id,
        enableRowSelection: true,
        initialState: { globalFilter: "ma" },
      })
      onTable(instance)
      return <DataTable table={instance} />
    }
    const { container } = render(<Searched />)
    const columnPrototype = Object.getPrototypeOf(table.getColumn("name"))
    const asked = vi.spyOn(columnPrototype, "getCanGlobalFilter")
    act(() => table.setDensity("compact"))
    expect(asked).not.toHaveBeenCalled()

    expect(marks(container)).toEqual(["Ma"])
    asked.mockRestore()
  })
})
