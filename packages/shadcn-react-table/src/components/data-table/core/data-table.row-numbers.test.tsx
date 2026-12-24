import { act, cleanup, render } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { DataTable } from "./data-table"
import type { DataTableInstance, UseDataTableOptions } from "./types"
import { useDataTable } from "./use-data-table"

// Vitest globals are off, so Testing Library does not auto-unmount.
afterEach(cleanup)

type Person = { id: string; name: string }

const people: Person[] = Array.from({ length: 30 }, (_, i) => ({
  id: String(i + 1),
  name: `P${i + 1}`,
}))

function Harness({
  onTable,
  ...options
}: Partial<UseDataTableOptions<Person>> & {
  onTable?: (table: DataTableInstance<Person>) => void
}) {
  const table = useDataTable<Person>({
    columns: [
      { accessorKey: "name", header: "Name", meta: { filterMode: "contains" } },
    ],
    data: people,
    getRowId: (row) => row.id,
    enableRowNumbers: true,
    enableRowPinning: true,
    enableAnimations: false,
    ...options,
  })
  onTable?.(table)
  return <DataTable table={table} />
}

const numbers = () =>
  [...document.querySelectorAll('td[data-column-id="cn-row-number"]')].map(
    (td) => td.textContent
  )

describe("static row numbers of pinned rows", () => {
  it("are the row's own position when it is from another page", () => {
    render(
      <Harness
        initialState={{
          rowPinning: { top: ["15"], bottom: ["1"] },
          pagination: { pageIndex: 1, pageSize: 5 },
        }}
      />
    )
    expect(numbers()).toEqual(["15", "6", "7", "8", "9", "10", "1"])
  })

  it("follow the sorting", () => {
    render(
      <Harness
        columns={[{ accessorFn: (row) => Number(row.id), id: "n" }]}
        initialState={{
          rowPinning: { top: ["1"], bottom: [] },
          sorting: [{ id: "n", desc: true }],
          pagination: { pageIndex: 0, pageSize: 3 },
        }}
      />
    )
    expect(numbers()).toEqual(["30", "1", "2", "3"])
  })

  it("are left out for a row the filters leave out", () => {
    let table!: DataTableInstance<Person>
    render(
      <Harness
        onTable={(t) => (table = t)}
        initialState={{
          rowPinning: { top: ["4"], bottom: [] },
          pagination: { pageIndex: 0, pageSize: 5 },
        }}
      />
    )
    act(() => table.getColumn("name")!.setFilterValue("P2"))
    expect(numbers()).toEqual(["", "1", "2", "3", "4", "5"])
  })
})

describe("static row numbers with pagination off", () => {
  it.each([{ enablePagination: false }, { enableInfiniteScroll: true }])(
    "start at 1 after pagination was turned off on a later page: %o",
    (options) => {
      const paged = {
        initialState: { pagination: { pageIndex: 2, pageSize: 10 } },
        enableRowPinning: false,
      }
      const { rerender } = render(<Harness {...paged} />)
      expect(numbers()[0]).toBe("21")

      rerender(<Harness {...paged} {...options} />)
      expect(numbers()).toHaveLength(people.length)
      expect(numbers().slice(0, 3)).toEqual(["1", "2", "3"])
    }
  )
})
