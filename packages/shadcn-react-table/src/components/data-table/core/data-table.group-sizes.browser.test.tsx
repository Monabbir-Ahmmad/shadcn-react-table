import { act, cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { nextFrame } from "../../../../test/browser/pointer"
import { DataTable } from "./data-table"
import type { DataTableColumnDef } from "./table-types"
import type { DataTableInstance, UseDataTableOptions } from "./types"
import { useDataTable } from "./use-data-table"

afterEach(cleanup)

type Row = { id: string; a: string; b: string; c: string }

const data: Row[] = [{ id: "1", a: "a1", b: "b1", c: "c1" }]

const LONG_HEADER = "A rather long header label"

const leaves: DataTableColumnDef<Row>[] = [
  { accessorKey: "a", header: LONG_HEADER },
  { accessorKey: "b", header: "Bravo" },
]
const grouped: DataTableColumnDef<Row>[] = [
  { id: "group", header: "Group", columns: leaves },
  { accessorKey: "c", header: "Charlie" },
]

async function mount(options: Partial<UseDataTableOptions<Row>>) {
  let instance!: DataTableInstance<Row>
  function Table() {
    const table = useDataTable<Row>({
      columns: grouped,
      data,
      getRowId: (row) => row.id,
      ...options,
    })
    instance = table
    return (
      <div style={{ width: 500 }}>
        <DataTable table={table} />
      </div>
    )
  }
  render(<Table />)
  await nextFrame()
  await nextFrame()
  return instance
}

const drawn = (text: string) =>
  screen.getByText(text).closest("td")!.getBoundingClientRect().width

const sizes = (table: DataTableInstance<Row>) =>
  Object.fromEntries(
    table
      .getAllLeafColumns()
      .map((column) => [
        column.id,
        [column.getSize(), column.columnDef.minSize],
      ])
  )

describe("columns inside a header group", () => {
  it.each<Partial<UseDataTableOptions<Row>>>([
    { enableColumnResizing: true },
    { layoutMode: "grid" },
    { layoutMode: "grid-no-grow" },
  ])(
    "are sized for their headers like any other column: %o",
    async (options) => {
      const table = await mount(options)
      const label = screen.getByText(LONG_HEADER)
      expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth)
      const inGroup = sizes(table)
      cleanup()

      const flat = await mount({
        ...options,
        columns: [...leaves, grouped[1]!],
      })
      expect(inGroup).toEqual(sizes(flat))
    }
  )

  it.each<Partial<UseDataTableOptions<Row>>>([
    {},
    { layoutMode: "grid-no-grow" },
    { enableColumnVirtualization: true },
  ])("are drawn at their own widths: %o", async (options) => {
    const table = await mount({ enableColumnResizing: true, ...options })
    act(() => table.setColumnSizing({ a: 200, b: 400, c: 300 }))
    await nextFrame()
    expect(drawn("a1")).toBeCloseTo(200, 0)
    expect(drawn("b1")).toBeCloseTo(400, 0)
    expect(drawn("c1")).toBeCloseTo(300, 0)
    // The headers follow, and no column gets narrower than its controls.
    act(() => table.setColumnSizing({ a: 20, b: 600, c: 300 }))
    await nextFrame()
    expect(drawn("a1")).toBeCloseTo(table.getColumn("a")!.columnDef.minSize!, 0)
    const label = screen.getByText(LONG_HEADER).closest("th")!
    expect(label.getBoundingClientRect().width).toBeCloseTo(drawn("a1"), 0)
  })

  it("never clip their headers where the browser lays the columns out", async () => {
    const table = await mount({ columns: [grouped[0]!], data: [] })
    const label = screen.getByText(LONG_HEADER)
    const surface = table.dataTable.refs.tableContainerRef.current!
    surface.style.width = "100px"
    await nextFrame()
    expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth)
  })
})
