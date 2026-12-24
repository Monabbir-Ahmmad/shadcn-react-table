import { act, cleanup, render } from "@testing-library/react"
import * as React from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { nextFrame } from "../../../../test/browser/pointer"
import { DataTable } from "./data-table"
import type { DataTableColumnDef } from "./table-types"
import type { DataTableInstance, UseDataTableOptions } from "./types"
import { useDataTable } from "./use-data-table"

afterEach(cleanup)

type Row = Record<string, string>

const LONG = "a text that makes its column a good deal wider than its size"

// The text of "a" and "y" is wider than their size, that of "b" narrower.
const text = (id: string, row: number) =>
  id === "a" || id === "y" ? LONG : id === "b" ? "x" : `${id}-${row}`

const makeColumns = (): DataTableColumnDef<Row>[] => [
  ...["a", "b", "c"].map((id) => ({
    accessorKey: id,
    header: id,
    footer: `${id} total`,
  })),
  ...Array.from({ length: 8 }, (_, i) => ({
    accessorKey: `m${i}`,
    header: `m${i}`,
    size: 300,
  })),
  ...["x", "y", "z"].map((id) => ({ accessorKey: id, header: id })),
]
const columns = makeColumns()
const ids = columns.map((column) => String(column.header))
const makeRows = (count: number): Row[] =>
  Array.from({ length: count }, (_, row) =>
    Object.fromEntries([
      ["id", String(row)],
      ...ids.map((id) => [id, text(id, row)]),
    ])
  )
const data = makeRows(5)

let table!: DataTableInstance<Row>

function Table({
  dir,
  ...options
}: Partial<UseDataTableOptions<Row>> & { dir?: "rtl" }) {
  const instance = useDataTable<Row>({
    columns,
    data,
    getRowId: (row) => row.id!,
    enablePagination: false,
    enableColumnPinning: true,
    enableAnimations: false,
    initialState: {
      columnPinning: { left: ["a", "b", "c"], right: ["x", "y", "z"] },
    },
    slotProps: { surface: { className: "max-h-[400px]" } },
    ...options,
  })
  React.useLayoutEffect(() => {
    table = instance
  })
  return (
    <div dir={dir} style={{ width: 1200 }}>
      <DataTable table={instance} />
    </div>
  )
}

const surface = () =>
  document.querySelector<HTMLElement>('[data-slot="data-table-surface"]')!

async function settle() {
  for (let i = 0; i < 4; i++) await nextFrame()
}

const isRtl = () => getComputedStyle(surface()).direction === "rtl"

/** Every row's cells of the given columns, in the order they are drawn. */
function cellsPerRow(pinned: string[]) {
  return [...document.querySelectorAll("table tr")].flatMap((row) => {
    const boxes = pinned.flatMap((id) => {
      const cell = row.querySelector(`[data-column-id="${id}"]`)
      return cell ? [cell.getBoundingClientRect()] : []
    })
    return boxes.length === pinned.length ? [boxes] : []
  })
}

/** Asserts that pinned columns sit side by side at their edge, wherever the
 *  table is scrolled sideways. */
async function expectStacked(left: string[], right: string[] = []) {
  const el = surface()
  const reach = el.scrollWidth - el.clientWidth
  expect(reach).toBeGreaterThan(300)
  const box = el.getBoundingClientRect()
  for (const at of [0, reach / 2, reach]) {
    el.scrollLeft = isRtl() ? -at : at
    await settle()
    for (const [pinned, side] of [
      [left, isRtl() ? "right" : "left"],
      // Read from the edge inwards.
      [[...right].reverse(), isRtl() ? "left" : "right"],
    ] as const) {
      if (pinned.length === 0) continue
      const rows = cellsPerRow([...pinned])
      expect(rows.length).toBeGreaterThan(0)
      for (const cells of rows) {
        expect(Math.abs(cells[0]![side] - box[side])).toBeLessThanOrEqual(1)
        cells.slice(1).forEach((cell, i) => {
          const before = cells[i]![side === "left" ? "right" : "left"]
          expect(Math.abs(cell[side] - before)).toBeLessThanOrEqual(1)
        })
      }
    }
  }
  el.scrollLeft = 0
  await settle()
}

const offsetVars = () =>
  [...surface().style].filter((name) => name.endsWith("-pin-offset"))

describe("stacked pinned columns in the automatic layout", () => {
  it("sit side by side in the header, body and footer", async () => {
    render(
      <Table
        initialState={{
          columnPinning: { left: ["a", "b", "c"], right: ["x", "y", "z"] },
          showColumnFilters: true,
        }}
      />
    )
    await settle()
    expect(document.querySelector("tfoot")).not.toBeNull()
    await expectStacked(["a", "b", "c"], ["x", "y", "z"])
  })

  it("sit side by side in a right-to-left table", async () => {
    render(<Table dir="rtl" />)
    await settle()
    await expectStacked(["a", "b", "c"], ["x", "y", "z"])
  })

  it("sit side by side in skeleton rows, with and without a header", async () => {
    // The placeholders have no text; the headers and footers widen the columns.
    const wide = columns.map((column) =>
      column.header === "a" || column.header === "y"
        ? { ...column, header: LONG, footer: LONG }
        : column
    )
    const { rerender } = render(<Table columns={wide} data={[]} isLoading />)
    await settle()
    await expectStacked(["a", "b", "c"], ["x", "y", "z"])
    rerender(
      <Table columns={wide} data={[]} isLoading enableTableHead={false} />
    )
    await settle()
    await expectStacked(["a", "b", "c"], ["x", "y", "z"])
  })

  it("sit side by side in virtualized rows and columns", async () => {
    const rows = makeRows(200)
    const { unmount } = render(<Table data={rows} enableRowVirtualization />)
    await settle()
    surface().scrollTop = 3000
    await settle()
    await expectStacked(["a", "b", "c"], ["x", "y", "z"])
    unmount()
    render(<Table enableColumnVirtualization />)
    await settle()
    await expectStacked(["a", "b", "c"], ["x", "y", "z"])
  })

  it("sit side by side without a header while the rows scroll away", async () => {
    render(
      <Table
        data={makeRows(200)}
        enableRowVirtualization
        enableTableHead={false}
      />
    )
    await settle()
    for (const top of [0, 3000, 6000]) {
      surface().scrollTop = top
      await settle()
      await expectStacked(["a", "b", "c"], ["x", "y", "z"])
    }
  })

  it("follow columns that are hidden, unpinned, reordered or change size", async () => {
    const { rerender } = render(<Table />)
    await settle()
    act(() => table.getColumn("a")!.toggleVisibility(false))
    await settle()
    await expectStacked(["b", "c"], ["x", "y", "z"])

    act(() => table.getColumn("a")!.toggleVisibility(true))
    act(() => table.getColumn("b")!.pin(false))
    await settle()
    await expectStacked(["a", "c"], ["x", "y", "z"])

    act(() => table.setColumnPinning({ start: ["c", "a", "b"], end: ["y"] }))
    await settle()
    await expectStacked(["c", "a", "b"], ["y"])

    // New content, so a new width.
    rerender(
      <Table
        data={data.map((row) => ({ ...row, c: LONG + LONG, a: "short" }))}
      />
    )
    await settle()
    await expectStacked(["c", "a", "b"], ["y"])
  })

  it.each([false, true])(
    "sit side by side under group headers (resizing: %s)",
    async (enableColumnResizing) => {
      const [a, b, c, ...rest] = columns
      render(
        <Table
          enableColumnResizing={enableColumnResizing}
          columns={[
            { id: "first", header: "First", columns: [a!, b!] },
            { id: "second", header: "Second", columns: [c!] },
            ...rest,
          ]}
        />
      )
      await settle()
      await expectStacked(["a", "b", "c"], ["x", "y", "z"])
      await expectStacked(["first", "second"])
    }
  )

  it.each<Partial<UseDataTableOptions<Row>>>([
    {},
    { enableColumnResizing: true },
    { layoutMode: "grid" },
    { enableColumnVirtualization: true },
  ])("leave the rest of a partly pinned group behind (%j)", async (options) => {
    const [a, b, c, ...rest] = columns
    const [x, y] = rest.slice(-3)
    const middle = rest.slice(0, -3)
    render(
      <Table
        {...options}
        columns={[
          { id: "g1", header: "G1", footer: "F1", columns: [a!, b!] },
          {
            id: "g2",
            header: "G2",
            footer: "F2",
            columns: [c!, y!, x!],
          },
          ...middle,
        ]}
        initialState={{ columnPinning: { left: ["a", "c"], right: ["x"] } }}
      />
    )
    await settle()
    await expectStacked(["a", "c"], ["x"])
    const el = surface()
    el.scrollLeft = 350
    await settle()
    const box = (row: Element, id: string) =>
      row.querySelector(`[data-column-id="${id}"]`)!.getBoundingClientRect()
    // The header and the footer above and below each pinned column are those
    // of its own group, over nothing but that column.
    for (const [groups, leaves] of [
      document.querySelectorAll("thead tr"),
      [...document.querySelectorAll("tfoot tr")].reverse(),
    ]) {
      for (const [group, id] of [
        ["g1", "a"],
        ["g2", "c"],
        ["g2", "x"],
      ] as const) {
        const leaf = box(leaves!, id)
        const cell = document
          .elementFromPoint(
            leaf.left + leaf.width / 2,
            box(groups!, group).top + 5
          )!
          .closest<HTMLTableCellElement>("th, td")!
        expect(cell.dataset.columnId).toBe(group)
        const { left, right } = cell.getBoundingClientRect()
        expect(Math.abs(left - leaf.left)).toBeLessThanOrEqual(1)
        expect(Math.abs(right - leaf.right)).toBeLessThanOrEqual(1)
      }
    }
    const pinned = [...document.querySelectorAll("thead tr:first-child th")]
      .filter((th) => th.hasAttribute("data-pinned"))
      .map((th) => th.getAttribute("data-pinned"))
    expect(pinned).toEqual(["left", "left", "right"])
  })

  it("draw no row again when a column changes width", async () => {
    const draws = vi.fn(() => "cell")
    const cols = [
      ...columns.slice(0, 3),
      { id: "count", header: "count", cell: draws },
      ...columns.slice(3),
    ]
    render(<Table columns={cols} />)
    await settle()
    draws.mockClear()
    const head = document.querySelector<HTMLElement>('th[data-column-id="a"]')!
    head.style.minWidth = "700px"
    await settle()
    await expectStacked(["a", "b", "c"])
    expect(draws).not.toHaveBeenCalled()
  })
})

describe("measured pinned offsets", () => {
  it("are written only while columns stack", async () => {
    const { rerender } = render(<Table />)
    await settle()
    expect(offsetVars()).toHaveLength(4)
    act(() => table.setColumnPinning({ start: ["a"], end: ["z"] }))
    await settle()
    expect(offsetVars()).toHaveLength(0)

    act(() => table.setColumnPinning({ start: ["a", "b"], end: [] }))
    await settle()
    expect(offsetVars()).toHaveLength(1)
    // With resizing the sizes are the widths.
    rerender(<Table enableColumnResizing />)
    await settle()
    expect(offsetVars()).toHaveLength(0)
    await expectStacked(["a", "b"])
  })

  it("work in strict mode", async () => {
    render(
      <React.StrictMode>
        <Table />
      </React.StrictMode>
    )
    await settle()
    await expectStacked(["a", "b", "c"], ["x", "y", "z"])
  })
})
