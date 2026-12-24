import { act, cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { nextFrame } from "../../../../test/browser/pointer"
import { DataTable } from "./data-table"
import type { DataTableColumnDef } from "./table-types"
import type { DataTableInstance, Density, UseDataTableOptions } from "./types"
import { useDataTable } from "./use-data-table"

afterEach(cleanup)

type Row = { id: string; a: string; b: string; c: string }

const LONG = "a value that is wider than its header"
const LONG_HEADER = "A header with a long label"

const data: Row[] = [
  { id: "1", a: LONG, b: LONG, c: "c" },
  { id: "2", a: "a2", b: "b2", c: "c2" },
]

const columns: DataTableColumnDef<Row>[] = [
  { accessorKey: "a", header: "A" },
  { accessorKey: "b", header: "B" },
  { accessorKey: "c", header: LONG_HEADER },
]

function mount(options: Partial<UseDataTableOptions<Row>> = {}) {
  let instance!: DataTableInstance<Row>
  function Table() {
    const table = useDataTable<Row>({
      columns,
      data,
      getRowId: (row) => row.id,
      enableColumnResizing: true,
      // Draws every column at its size.
      layoutMode: "grid-no-grow",
      // The new widths are there at once, to be measured.
      enableAnimations: false,
      ...options,
    })
    instance = table
    return <DataTable table={table} />
  }
  render(<Table />)
  return instance
}

async function fit(table: DataTableInstance<Row>) {
  await nextFrame()
  act(() => table.autoSizeAllColumns())
  await nextFrame()
}

/** The width of a cell that just fits its text. */
function neededWidth(cell: HTMLElement) {
  const text = new Range()
  text.selectNodeContents(cell)
  const style = getComputedStyle(cell)
  return (
    text.getBoundingClientRect().width +
    parseFloat(style.paddingLeft) +
    parseFloat(style.paddingRight)
  )
}

const longCell = (columnId: string) =>
  document.querySelector<HTMLElement>(
    `tbody tr:first-child td[data-column-id="${columnId}"]`
  )!

describe("fitting a column to its values", () => {
  it("leaves no room beside them for the header's controls", async () => {
    const table = mount({
      enableColumnOrdering: true,
      columnFilterDisplayMode: "popover",
    })
    await fit(table)
    for (const id of ["a", "b"]) {
      const needed = neededWidth(longCell(id))
      const size = table.getColumn(id)!.getSize()
      expect(size).toBeGreaterThanOrEqual(Math.floor(needed))
      expect(size).toBeLessThanOrEqual(Math.ceil(needed) + 1)
    }
  })

  it("still fits its values when a search marks them", async () => {
    const table = mount()
    await fit(table)
    act(() => table.setGlobalFilterMode("contains"))
    act(() => table.setGlobalFilter("a value"))
    await nextFrame()
    const marks = document.querySelectorAll("tbody mark")
    expect(marks).toHaveLength(2)
    for (const mark of marks) {
      const cell = mark.closest("td")!
      expect(cell.scrollWidth).toBeLessThanOrEqual(cell.clientWidth)
    }
  })

  it.each(["uppercase", "capitalize", "tracking-widest"])(
    "fits values and a header that are drawn %s",
    async (className) => {
      const table = mount({
        slotProps: { bodyCell: { className }, headCell: { className } },
      })
      await fit(table)
      const cell = longCell("a")
      expect(cell.scrollWidth).toBeLessThanOrEqual(cell.clientWidth)
      // It still leaves no room to spare.
      expect(cell.clientWidth - neededWidth(cell)).toBeLessThanOrEqual(3)
      const label = screen.getByText(LONG_HEADER)
      expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth)
    }
  )

  it("fits a footer that is wider than the values", async () => {
    const table = mount({
      data: [{ id: "1", a: "7", b: "7", c: "7" }],
      columns: [
        { accessorKey: "a", header: "A", footer: "Total: 777,777,777.75" },
        { accessorKey: "b", header: "B", footer: () => <div>1</div> },
      ],
    })
    await fit(table)
    const footer = document.querySelector<HTMLElement>(
      'tfoot td[data-column-id="a"]'
    )!
    expect(footer.scrollWidth).toBeLessThanOrEqual(footer.clientWidth)
    // A block in the footer is as wide as the column, and must not hold it.
    expect(table.getColumn("b")!.getSize()).toBeLessThan(120)
  })

  it.each<Density>(["compact", "comfortable", "spacious"])(
    "never clips a header that is wider than the values: %s",
    async (density) => {
      const table = mount({
        // Every column has a long header, so the first and the last are too.
        columns: columns.map((def) => ({ ...def, header: LONG_HEADER })),
        data: [{ id: "1", a: "a", b: "b", c: "c" }],
        enableColumnOrdering: true,
        columnFilterDisplayMode: "popover",
        initialState: { density },
      })
      await fit(table)
      const labels = screen
        .getAllByText(LONG_HEADER)
        .filter((element) => element.closest("th"))
      expect(labels).toHaveLength(3)
      for (const label of labels) {
        expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth)
        const head = label.closest("th")!
        expect(head.scrollWidth).toBeLessThanOrEqual(head.clientWidth)
      }
    }
  )

  it("keeps some room for a custom cell, which shows more than the value", async () => {
    const withCell = (cell?: DataTableColumnDef<Row>["cell"]) => [
      { ...columns[0]!, ...(cell && { cell }) } as DataTableColumnDef<Row>,
    ]
    const plain = mount({ columns: withCell() })
    await fit(plain)
    const plainSize = plain.getColumn("a")!.getSize()
    cleanup()

    const custom = mount({
      columns: withCell(({ getValue }) => (
        <span className="rounded-full border px-2">{String(getValue())}</span>
      )),
    })
    await fit(custom)
    const size = custom.getColumn("a")!.getSize()
    expect(size).toBeGreaterThan(plainSize)
    expect(size).toBeGreaterThanOrEqual(Math.floor(neededWidth(longCell("a"))))
  })
})
