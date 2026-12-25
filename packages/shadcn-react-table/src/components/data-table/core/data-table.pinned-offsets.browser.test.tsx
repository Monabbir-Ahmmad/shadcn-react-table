import { act, cleanup, render } from "@testing-library/react"
import * as React from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { userEvent } from "vitest/browser"

import {
  dragMouse,
  dragPointer,
  nextFrame,
} from "../../../../test/browser/pointer"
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

  // One column of the first group is pinned to the left and one of the last
  // group to the right, so each sits right next to the rest of its group.
  const partlyPinnedColumns = (): DataTableColumnDef<Row>[] => {
    const [a, b, c, ...rest] = columns
    const [x, y, z] = rest.slice(-3)
    const [m0, ...middle] = rest.slice(0, -3)
    return [
      { id: "g1", header: "G1", footer: "F1", columns: [a!, b!] },
      // A group that scrolls under the pinned column.
      { id: "g3", header: "G3", footer: "F3", columns: [c!, m0!] },
      ...middle,
      y!,
      { id: "g2", header: "G2", footer: "F2", columns: [x!, z!] },
    ]
  }
  const groupOf: Record<string, string> = {
    a: "g1",
    b: "g1",
    c: "g3",
    m0: "g3",
    x: "g2",
    z: "g2",
  }
  /** The header rows and the footer rows, each from the groups to the
   *  columns. */
  const groupAndLeafRows = () => [
    [...document.querySelectorAll("thead tr")],
    [...document.querySelectorAll("tfoot tr")].reverse(),
  ]
  const cellAt = (x: number, row: Element) => {
    const { top, height } = row.getBoundingClientRect()
    return document
      .elementFromPoint(x, top + height / 2)
      ?.closest<HTMLTableCellElement>("th, td")
  }
  const boxOf = (row: Element, id: string) =>
    row.querySelector(`[data-column-id="${id}"]`)!.getBoundingClientRect()
  /** The cells of a row that draw the divider of the pinned columns. */
  const dividers = (row: Element, pseudo: "::before" | "::after") =>
    [...row.children].filter(
      (cell) => getComputedStyle(cell, pseudo).content !== "none"
    )

  /**
   * Asserts that, where the table is scrolled now, the header and the footer
   * cell above and below each column in view are those of its own group
   * (`groups` gives the group of a column that has one), and that the pinned
   * columns `left` and `right` have their part of the group to themselves,
   * with the divider of the pinned columns on their edge.
   */
  function expectGroupsOverOwnColumns(
    groups: Record<string, string>,
    left: string,
    right: string
  ) {
    const view = surface().getBoundingClientRect()
    // The side of the columns pinned left, and of those pinned right, that
    // faces the columns between them.
    const [leftEdge, rightEdge] = isRtl()
      ? (["left", "right"] as const)
      : (["right", "left"] as const)
    for (const [groupRow, leafRow] of groupAndLeafRows()) {
      for (let x = view.left + 10; x < view.right; x += 40) {
        const id = cellAt(x, leafRow!)?.dataset.columnId
        if (!id) continue
        expect(cellAt(x, groupRow!)!.dataset.columnId).toBe(groups[id] ?? id)
      }
      for (const id of [left, right]) {
        const leaf = boxOf(leafRow!, id)
        const cell = cellAt(leaf.left + leaf.width / 2, groupRow!)!
        expect(cell.dataset.columnId).toBe(groups[id])
        const box = cell.getBoundingClientRect()
        expect(Math.abs(box.left - leaf.left)).toBeLessThanOrEqual(1)
        expect(Math.abs(box.right - leaf.right)).toBeLessThanOrEqual(1)
      }
      for (const row of [groupRow!, leafRow!]) {
        for (const [pseudo, id, edge] of [
          ["::after", left, leftEdge],
          ["::before", right, rightEdge],
        ] as const) {
          const cells = dividers(row, pseudo)
          expect(cells).toHaveLength(1)
          expect(
            Math.abs(
              cells[0]!.getBoundingClientRect()[edge] -
                boxOf(leafRow!, id)[edge]
            )
          ).toBeLessThanOrEqual(1)
        }
      }
    }
  }

  it.each<Partial<UseDataTableOptions<Row>> & { dir?: "rtl" }>([
    {},
    { enableColumnResizing: true },
    { layoutMode: "grid" },
    { enableColumnVirtualization: true },
    { dir: "rtl" },
  ])("split a group at the pinned edge (%j)", async (options) => {
    render(
      <Table
        {...options}
        columns={partlyPinnedColumns()}
        initialState={{
          columnPinning: { left: ["a"], right: ["z"] },
          showColumnFilters: true,
        }}
      />
    )
    await settle()
    await expectStacked(["a"], ["z"])
    const el = surface()
    const reach = el.scrollWidth - el.clientWidth
    for (const at of [0, 350, reach / 2, reach]) {
      el.scrollLeft = isRtl() ? -at : at
      await settle()
      expectGroupsOverOwnColumns(groupOf, "a", "z")
    }
    const pinned = [...document.querySelectorAll("thead tr:first-child th")]
      .filter((th) => th.hasAttribute("data-pinned"))
      .map((th) => th.getAttribute("data-pinned"))
    expect(pinned).toEqual(["left", "right"])
  })

  it("split a group at the pinned edge when only some columns are drawn", async () => {
    const narrow = Array.from({ length: 40 }, (_, i) => ({
      accessorKey: `n${i}`,
      header: `n${i}`,
      footer: `n${i} total`,
      size: 120,
    }))
    const first = narrow.slice(0, 5)
    const last = narrow.slice(-5)
    render(
      <Table
        enableColumnVirtualization
        columns={[
          { id: "g1", header: "G1", footer: "F1", columns: first },
          ...narrow.slice(5, -5),
          { id: "g2", header: "G2", footer: "F2", columns: last },
        ]}
        initialState={{ columnPinning: { left: ["n0"], right: ["n39"] } }}
      />
    )
    await settle()
    const groups = Object.fromEntries([
      ...first.map((column) => [column.accessorKey, "g1"]),
      ...last.map((column) => [column.accessorKey, "g2"]),
    ])
    const el = surface()
    const reach = el.scrollWidth - el.clientWidth
    for (const at of [0, 300, reach / 2, reach - 300, reach]) {
      el.scrollLeft = at
      await settle()
      // A spacer stands in for the columns that are left out.
      expect(document.querySelector("thead td[aria-hidden]")).not.toBeNull()
      expectGroupsOverOwnColumns(groups, "n0", "n39")
    }
  })

  it("let a column be dragged past the next one beside its group's pinned column", async () => {
    render(
      <Table
        enableColumnOrdering
        columns={partlyPinnedColumns()}
        initialState={{ columnPinning: { left: ["a"] } }}
      />
    )
    await settle()
    const grips = (cells: string) =>
      document.querySelectorAll<HTMLElement>(
        `thead ${cells} button[aria-label="Reorder column"]`
      )
    expect(
      document.querySelectorAll('thead tr:first-child [data-column-id="g1"]')
    ).toHaveLength(2)
    // Neither part of the group has a grip: one of its columns is pinned.
    expect(grips('tr:first-child [data-column-id="g1"]')).toHaveLength(0)
    const head = (id: string) =>
      document.querySelector<HTMLElement>(
        `thead tr:last-child [data-column-id="${id}"]`
      )!
    await dragPointer(grips('tr:last-child [data-column-id="b"]')[0]!, {
      dx: head("b").offsetWidth * 0.7,
    })
    await settle()
    expect(table.getState().columnOrder.slice(0, 3)).toEqual(["a", "c", "b"])
    expect(head("c").getBoundingClientRect().left).toBeLessThan(
      head("b").getBoundingClientRect().left
    )
  })

  it("split and join a group as its columns are pinned and unpinned", async () => {
    const errors = vi.spyOn(console, "error")
    render(
      <Table
        columns={partlyPinnedColumns()}
        initialState={{ columnPinning: {} }}
      />
    )
    await settle()
    // The spans of a group's header cells, then of its footer cells.
    const spans = (id: string) =>
      [
        ...document.querySelectorAll<HTMLTableCellElement>(
          `thead [data-column-id="${id}"], tfoot [data-column-id="${id}"]`
        ),
      ].map((cell) => cell.colSpan)
    const header = (id: string) =>
      document.querySelector(`thead [data-column-id="${id}"]`)
    const own = header("a")
    expect(spans("g1")).toEqual([2, 2])

    act(() => table.getColumn("a")!.pin("start"))
    await settle()
    expect(spans("g1")).toEqual([1, 1, 1, 1])
    // The column keeps the header it had.
    expect(header("a")).toBe(own)

    // With the whole group pinned, one cell sticks over both columns.
    act(() => table.getColumn("b")!.pin("start"))
    await settle()
    expect(spans("g1")).toEqual([2, 2])
    await expectStacked(["a", "b"])
    surface().scrollLeft = 350
    await settle()
    for (const [groups, leaves] of groupAndLeafRows()) {
      const group = boxOf(groups!, "g1")
      const [first, last] = [boxOf(leaves!, "a"), boxOf(leaves!, "b")]
      expect(Math.abs(group.left - first.left)).toBeLessThanOrEqual(1)
      expect(Math.abs(group.right - last.right)).toBeLessThanOrEqual(1)
    }

    act(() => table.getColumn("g1")!.pin(false))
    await settle()
    expect(spans("g1")).toEqual([2, 2])
    expect(header("a")).toBe(own)
    // No two cells of a row had the same key.
    const keys = errors.mock.calls.filter(([message]) =>
      String(message).includes("same key")
    )
    errors.mockRestore()
    expect(keys).toEqual([])
  })

  it.each([
    [0, "Unpin"],
    [-1, "Unpin"],
    [0, "Pin to right"],
  ] as const)(
    "keep the focus in the header when the menu of part %i picks %s",
    async (index, label) => {
      render(
        <Table
          columns={partlyPinnedColumns()}
          initialState={{ columnPinning: { left: ["a"] } }}
        />
      )
      await settle()
      const buttons = () =>
        document.querySelectorAll<HTMLElement>(
          'thead tr:first-child [data-column-id="g1"] button[aria-label="Column actions"]'
        )
      ;[...buttons()].at(index)!.focus()
      await userEvent.keyboard("{Enter}")
      await settle()
      const item = [
        ...document.querySelectorAll<HTMLElement>('[role="menuitem"]'),
      ].find((el) => el.textContent?.trim() === label)!
      item.focus()
      await userEvent.keyboard("{Enter}")
      await settle()
      await settle()
      // The group has one header cell again.
      expect(buttons()).toHaveLength(1)
      expect(document.activeElement).toBe(buttons()[0])
    }
  )

  it("resize the pinned part of a group by itself", async () => {
    render(
      <Table
        enableColumnResizing
        columns={partlyPinnedColumns()}
        initialState={{ columnPinning: { left: ["a"], right: ["z"] } }}
      />
    )
    await settle()
    const handles = () =>
      [
        ...document.querySelectorAll(
          'thead tr:first-child [data-column-id="g1"]'
        ),
      ].map((cell) => cell.querySelector<HTMLElement>('[role="separator"]')!)
    const sizes = () => ["a", "b"].map((id) => table.getColumn(id)!.getSize())
    const [a, b] = sizes() as [number, number]
    expect(
      handles().map((handle) => handle.getAttribute("aria-valuenow"))
    ).toEqual([String(Math.round(a)), String(Math.round(b))])

    await dragMouse(handles()[0]!, { dx: 40 })
    await settle()
    expect(sizes()[0]).toBeCloseTo(a + 40, 0)
    expect(sizes()[1]).toBe(b)

    handles()[1]!.focus()
    await userEvent.keyboard("{ArrowRight}")
    await settle()
    expect(sizes()[0]).toBeCloseTo(a + 40, 0)
    expect(sizes()[1]).toBe(b + 10)
    await expectStacked(["a"], ["z"])
  })

  it.each<Partial<UseDataTableOptions<Row>>>([
    {},
    { enableColumnVirtualization: true },
  ])("keep the columns of a group at their sizes (%j)", async (options) => {
    const [, b, c, ...rest] = columns
    const sized = (column: DataTableColumnDef<Row>) => ({ ...column, size: 80 })
    render(
      <Table
        {...options}
        columns={[
          {
            id: "g1",
            header: "G1",
            footer: "F1",
            columns: [sized(b!), sized(c!)],
          },
          // A group of one column.
          { id: "g2", header: "G2", columns: [sized(rest.at(-1)!)] },
          ...rest.slice(0, -1),
        ]}
        initialState={{ columnPinning: {} }}
      />
    )
    await settle()
    const widths = () =>
      ["b", "c", "z"].map((id) =>
        Math.round(
          document
            .querySelector(`thead [data-column-id="${id}"]`)!
            .getBoundingClientRect().width
        )
      )
    expect(widths()).toEqual([80, 80, 80])
    // Each of the group's two cells is now over one column.
    act(() => table.getColumn("b")!.pin("start"))
    await settle()
    expect(widths()).toEqual([80, 80, 80])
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
