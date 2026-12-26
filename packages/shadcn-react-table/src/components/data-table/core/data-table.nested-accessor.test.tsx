import { act, cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { DataTable } from "./data-table"
import type { DataTableColumnDef } from "./table-types"
import type { DataTableInstance } from "./types"
import { useDataTable } from "./use-data-table"

// Vitest globals are off, so Testing Library does not auto-unmount.
afterEach(cleanup)

type Person = { id: string; address: { city: string; zip: number } }

const people: Person[] = [
  { id: "1", address: { city: "Oslo", zip: 5 } },
  { id: "2", address: { city: "Oslo East", zip: 15 } },
  { id: "3", address: { city: "Rome", zip: 51 } },
]

let table!: DataTableInstance<Person>
const onTable = (instance: DataTableInstance<Person>) => {
  table = instance
}

function Harness({ columns }: { columns: DataTableColumnDef<Person>[] }) {
  const instance = useDataTable<Person>({
    columns,
    data: people,
    getRowId: (row) => row.id,
  })
  onTable(instance)
  return <DataTable table={instance} />
}

const rowIds = () => table.getRowModel().rows.map((row) => row.id)

// TanStack derives these columns' ids: "address_zip" from the dotted key, and
// the header text when there is no key.
describe("columns whose id TanStack derives", () => {
  it.each<[string, DataTableColumnDef<Person>, string]>([
    [
      "a dotted accessorKey",
      { accessorKey: "address.zip", header: "Zip" },
      "address_zip",
    ],
    [
      "an accessorFn and a string header",
      { accessorFn: (row) => row.address.zip, header: "Zip" },
      "Zip",
    ],
  ])("%s uses its filter variant", (_, def, id) => {
    render(
      <Harness
        columns={[{ ...def, meta: { filterVariant: "range" } } as typeof def]}
      />
    )
    act(() => table.getColumn(id)!.setFilterValue([1, 20]))
    expect(rowIds()).toEqual(["1", "2"])
  })

  it("uses the filterMode of a dotted accessorKey", () => {
    render(
      <Harness
        columns={[
          {
            accessorKey: "address.city",
            header: "City",
            meta: { filterMode: "equals" },
          },
        ]}
      />
    )
    act(() => table.getColumn("address_city")!.setFilterValue("Oslo"))
    expect(rowIds()).toEqual(["1"])
  })

  it("keeps the custom cell of a dotted accessorKey during a search", () => {
    render(
      <Harness
        columns={[
          {
            accessorKey: "address.city",
            header: "City",
            cell: ({ getValue }) => (
              <b data-testid="city">{String(getValue())}</b>
            ),
          },
        ]}
      />
    )
    act(() => {
      table.setGlobalFilterMode("contains")
      table.setGlobalFilter("rome")
    })
    expect(rowIds()).toEqual(["3"])
    expect(screen.getByTestId("city").textContent).toBe("Rome")
  })
})
