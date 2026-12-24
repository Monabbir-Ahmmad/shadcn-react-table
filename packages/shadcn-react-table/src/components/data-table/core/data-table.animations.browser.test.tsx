import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { cdp } from "vitest/browser"

import { dragPointer, nextFrame } from "../../../../test/browser/pointer"
import { DataTable } from "./data-table"
import { MOTION_DEFAULTS } from "./motion"
import type { DataTableColumnDef } from "./table-types"
import type { DataTableInstance, UseDataTableOptions } from "./types"
import { useDataTable } from "./use-data-table"

afterEach(cleanup)

type Row = { id: string; name: string; n: number }

const rows = (count: number): Row[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `r${i}`,
    name: `Name ${i}`,
    // Out of order either way: 0, 5, 2, 7, 4, 1, 6, 3, …
    n: (i * 5) % count,
  }))

function Harness({
  data = rows(8),
  onTable,
  ...options
}: Partial<UseDataTableOptions<Row>> & {
  data?: Row[]
  onTable?: (table: DataTableInstance<Row>) => void
}) {
  const table = useDataTable<Row>({
    data,
    columns: [
      { accessorKey: "name", header: "Name" },
      { accessorKey: "n", header: "N" },
    ],
    getRowId: (row) => row.id,
    enablePagination: false,
    ...options,
  })
  onTable?.(table)
  return <DataTable table={table} />
}

/** Data rows of the table (never the leave copies in the motion layer). */
const bodyRows = () => [
  ...document.querySelectorAll<HTMLTableRowElement>(
    '[data-slot="table-container"] > table > tbody > tr[data-row-id]'
  ),
]

const running = () =>
  bodyRows().filter((tr) => tr.getAnimations().length > 0).length

const layer = () =>
  document.querySelector<HTMLElement>('[data-slot="data-table-motion-layer"]')

const surface = () =>
  document.querySelector<HTMLElement>('[data-slot="data-table-surface"]')!

/** Lets every running animation on the page finish. */
const settle = () =>
  Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {})))

const findRow = (key: string) =>
  bodyRows().find((tr) => tr.dataset.rowId === key)

const expandButton = (key: string) =>
  findRow(key)!.querySelector<HTMLElement>("button[aria-expanded]")!

/** An 80px tall detail panel. */
const detailPanel = ({ row }: { row: { id: string } }) => (
  <div style={{ height: 80 }}>Detail {row.id}</div>
)

/** The element's animations that animate `prop`. */
const animating = (el: Element, prop: string) =>
  el
    .getAnimations()
    .filter((a) =>
      (a.effect as KeyframeEffect).getKeyframes().some((k) => prop in k)
    )

const timing = (a: Animation) => a.effect!.getTiming()

describe("row animations", () => {
  it("marks rows and detail panels with their keys", () => {
    render(
      <Harness
        renderDetailPanel={({ row }) => <span>detail {row.id}</span>}
        initialState={{ expanded: { r1: true } }}
      />
    )
    expect(bodyRows().map((tr) => tr.dataset.rowId)).toEqual([
      "r0",
      "r1",
      "r1:detail",
      "r2",
      "r3",
      "r4",
      "r5",
      "r6",
      "r7",
    ])
    const detail = bodyRows()[2]!
    expect(detail.dataset.rowKind).toBe("detail")
  })

  it("glides rows when sorting", async () => {
    render(<Harness />)
    await nextFrame()
    const sortN = document.querySelectorAll<HTMLElement>(
      "th button[data-sorted]"
    )[1]!
    const order = () => bodyRows().map((tr) => tr.dataset.rowId)
    const before = order()
    fireEvent.click(sortN)
    expect(order()).not.toEqual(before)
    // Every moved row glides from where it was.
    const moved = bodyRows().filter((tr, i) => tr.dataset.rowId !== before[i])
    expect(moved.length).toBeGreaterThan(0)
    expect(running()).toBe(moved.length)
    const anim = moved[0]!.getAnimations()[0]!
    const first = (anim.effect as KeyframeEffect).getKeyframes()[0]!
    expect(String(first.transform)).toMatch(/translateY\(\d+(\.\d+)?px\)/)
  })

  it("keeps a gliding row's bottom border", async () => {
    render(<Harness />)
    await nextFrame()
    const before = bodyRows().map((tr) => tr.dataset.rowId)
    const color = getComputedStyle(bodyRows()[0]!).borderBottomColor
    fireEvent.click(
      document.querySelectorAll<HTMLElement>("th button[data-sorted]")[1]!
    )
    // The table draws the row borders where the rows are laid out, under the
    // cells, so a moving row draws its own while it glides.
    const moved = bodyRows().filter(
      (tr, i) =>
        tr.dataset.rowId !== before[i] &&
        getComputedStyle(tr).borderBottomWidth !== "0px"
    )
    expect(moved.length).toBeGreaterThan(0)
    for (const tr of moved) {
      for (const cell of tr.cells) {
        const line = animating(cell, "boxShadow")
        expect(line.length).toBe(1)
        const frame = (line[0]!.effect as KeyframeEffect).getKeyframes()[0]!
        expect(String(frame.boxShadow)).toContain(color)
        expect(getComputedStyle(cell).boxShadow).toMatch(
          /0px -1px 0px 0px inset/
        )
      }
      // The table's own border stays where the row is laid out: cleared.
      expect(getComputedStyle(tr).borderBottomColor).toBe("rgba(0, 0, 0, 0)")
    }
    await settle()
    const [tr] = moved
    expect(getComputedStyle(tr!).borderBottomColor).toBe(color)
    for (const cell of tr!.cells) {
      expect(getComputedStyle(cell).boxShadow).toBe("none")
    }
  })

  it("reads every border before it starts any animation", async () => {
    render(<Harness />)
    await nextFrame()
    // A read after a write forces another style pass: all reads of the
    // rows and cells come first. (The root's once-per-commit direction check
    // on the surface is not the hook's.)
    const calls: string[] = []
    const realRead = window.getComputedStyle.bind(window)
    const realAnimate = Element.prototype.animate
    const spyRead = vi
      .spyOn(window, "getComputedStyle")
      .mockImplementation((el, pseudo) => {
        if (el.closest("table")) calls.push("read")
        return realRead(el, pseudo)
      })
    const spyAnimate = vi
      .spyOn(Element.prototype, "animate")
      .mockImplementation(function (this: Element, ...args) {
        calls.push("write")
        return realAnimate.apply(this, args)
      })
    try {
      fireEvent.click(
        document.querySelectorAll<HTMLElement>("th button[data-sorted]")[1]!
      )
    } finally {
      spyRead.mockRestore()
      spyAnimate.mockRestore()
    }
    const firstWrite = calls.indexOf("write")
    expect(firstWrite).toBeGreaterThan(0)
    expect(calls.lastIndexOf("read")).toBeLessThan(firstWrite)
  })

  it("draws no per-cell lines when very many rows glide", async () => {
    const data = Array.from({ length: 150 }, (_, i) => ({
      id: `r${i}`,
      name: `Name ${i}`,
      n: i,
    }))
    let table!: DataTableInstance<Row>
    render(<Harness data={data} onTable={(t) => (table = t)} />)
    await nextFrame()
    act(() => table.setSorting([{ id: "n", desc: true }]))
    const moved = bodyRows().filter((tr) => animating(tr, "transform").length)
    expect(moved.length).toBeGreaterThan(100)
    for (const tr of moved) {
      // The table's border is still cleared, so no stray line crosses rows.
      expect(animating(tr, "borderBottomColor").length).toBe(1)
      for (const cell of tr.cells) {
        expect(animating(cell, "boxShadow").length).toBe(0)
      }
    }
  })

  it("drops the previous change's leave copies when a new change starts", async () => {
    let table!: DataTableInstance<Row>
    render(<Harness onTable={(t) => (table = t)} />)
    await nextFrame()
    act(() => table.setGlobalFilter("Name 1"))
    expect(layer()!.children.length).toBe(7)
    act(() => table.setGlobalFilter(""))
    // The copies would fade over the new layout: gone at once.
    expect(layer()!.children.length).toBe(0)
  })

  it("does nothing when turned off", async () => {
    render(<Harness enableAnimations={false} />)
    await nextFrame()
    expect(layer()).toBeNull()
    fireEvent.click(
      document.querySelectorAll<HTMLElement>("th button[data-sorted]")[1]!
    )
    expect(running()).toBe(0)
  })

  it("does not animate rows that scroll into view", async () => {
    let table!: DataTableInstance<Row>
    render(
      <Harness
        data={rows(2000)}
        enableRowVirtualization
        renderDetailPanel={({ row }) => <span>detail {row.id}</span>}
        onTable={(t) => (table = t)}
      />
    )
    await nextFrame()
    // Per-row work: listing the row keys checks every row's expansion.
    const rowPrototype = Object.getPrototypeOf(table.getRowModel().rows[0])
    const getIsExpanded = vi.spyOn(rowPrototype, "getIsExpanded")
    const before = bodyRows()[0]!.dataset.rowId
    for (const top of [4000, 8000, 12000]) {
      surface().scrollTop = top
      await nextFrame()
      await nextFrame()
    }
    expect(bodyRows()[0]!.dataset.rowId).not.toBe(before)
    expect(running()).toBe(0)
    expect(layer()!.children.length).toBe(0)
    // Scrolling never lists the 2,000 rows.
    expect(getIsExpanded.mock.calls.length).toBeLessThan(500)
    getIsExpanded.mockRestore()
  })

  it("glides only the drawn rows of a virtualized table", async () => {
    let table!: DataTableInstance<Row>
    render(
      <Harness
        data={rows(2000)}
        enableRowVirtualization
        onTable={(t) => (table = t)}
      />
    )
    await nextFrame()
    act(() => table.setSorting([{ id: "n", desc: false }]))
    const drawn = bodyRows().length
    expect(drawn).toBeLessThan(100)
    // Rows drawn before and after glide (r1 moves from index 1 to 5); rows
    // new to the window fade in (see below).
    expect(running()).toBeGreaterThan(0)
    expect(running()).toBeLessThanOrEqual(drawn)
    const r1 = bodyRows().find((tr) => tr.dataset.rowId === "r1")!
    expect(animating(r1, "transform").length).toBe(1)
  })

  it("fades in rows that a sort brings into a virtual window", async () => {
    let table!: DataTableInstance<Row>
    render(
      <Harness
        data={rows(2000)}
        enableRowVirtualization
        onTable={(t) => (table = t)}
      />
    )
    await nextFrame()
    const before = new Set(bodyRows().map((tr) => tr.dataset.rowId))
    act(() => table.setSorting([{ id: "n", desc: false }]))
    const arrived = bodyRows().filter((tr) => !before.has(tr.dataset.rowId))
    expect(arrived.length).toBeGreaterThan(0)
    for (const tr of arrived) {
      const fade = animating(tr, "opacity")
      expect(fade).toHaveLength(1)
      const first = (fade[0]!.effect as KeyframeEffect).getKeyframes()[0]!
      expect(Number(first.opacity)).toBe(0)
      // The rows they replace are gone at once (still in the data, so no
      // copies to wait for): no delay, or the window shows a gap.
      expect(timing(fade[0]!).delay).toBe(0)
    }
    // Nothing left the data, so no copies.
    expect(layer()!.children.length).toBe(0)
  })

  it("glides a row into the top pinned group and back", async () => {
    let table!: DataTableInstance<Row>
    render(<Harness onTable={(t) => (table = t)} enableRowPinning />)
    await nextFrame()
    const row = () => bodyRows().find((tr) => tr.dataset.rowId === "r5")!
    act(() => table.getRow("r5").pin("top"))
    expect(row().closest("tbody")!.dataset.pinnedRows).toBe("top")
    expect(animating(row(), "transform").length).toBe(1)
    // The rows above it make room by gliding down (the rows below may
    // shift by the pinned group's border too).
    expect(running()).toBeGreaterThanOrEqual(6)
    await settle()
    expect(running()).toBe(0)

    act(() => table.getRow("r5").pin(false))
    expect(row().closest("tbody")!.dataset.pinnedRows).toBeUndefined()
    expect(animating(row(), "transform").length).toBe(1)
    await settle()
    expect(running()).toBe(0)
    expect(layer()!.children.length).toBe(0)
  })

  it("just updates when far too many rows are drawn", async () => {
    let table!: DataTableInstance<Row>
    render(<Harness data={rows(1000)} onTable={(t) => (table = t)} />)
    await nextFrame()
    act(() => table.setSorting([{ id: "n", desc: false }]))
    expect(running()).toBe(0)
  })

  it("drops the motion in flight when animations turn off", async () => {
    let table!: DataTableInstance<Row>
    const { rerender } = render(<Harness onTable={(t) => (table = t)} />)
    await nextFrame()
    act(() => table.setGlobalFilter("Name 1"))
    expect(layer()!.children.length).toBeGreaterThan(0)
    act(() => table.setGlobalFilter(""))
    expect(running()).toBeGreaterThan(0)
    rerender(<Harness onTable={(t) => (table = t)} enableAnimations={false} />)
    expect(running()).toBe(0)
    expect(document.querySelector('[data-slot="data-table-leave-copy"]')).toBe(
      null
    )
  })

  it("fades out rows that leave and removes the copies", async () => {
    let table!: DataTableInstance<Row>
    render(<Harness onTable={(t) => (table = t)} />)
    await nextFrame()
    act(() => table.setGlobalFilter("Name 1"))
    expect(bodyRows().map((tr) => tr.dataset.rowId)).toEqual(["r1"])
    const ghosts = layer()!.children
    expect(ghosts.length).toBe(7)
    // The copies are inert, and carry no cell or row keys that grid
    // navigation or the planner could pick up.
    const ghost = ghosts[0] as HTMLElement
    expect(ghost.inert).toBe(true)
    expect(ghost.querySelector("[data-cell-row], [data-row-id]")).toBeNull()
    expect(screen.queryAllByRole("row").length).toBe(2)
    await waitFor(() => expect(layer()!.children.length).toBe(0), {
      timeout: 2000,
    })
  })

  // An app may build its controlled state again on every render.
  describe.each([
    ["expanded", () => ({ expanded: { r1: true } })],
    ["rowPinning", () => ({ rowPinning: { top: ["r1"], bottom: [] } })],
  ])("with a new %s state object of the same value", (_, state) => {
    it("measures no row when the table renders again", async () => {
      const data = rows(8)
      const { rerender } = render(<Harness data={data} state={state()} />)
      await nextFrame()
      const reads = vi.spyOn(Element.prototype, "getBoundingClientRect")
      rerender(<Harness data={data} state={state()} />)
      const rowReads = reads.mock.contexts.filter((el) =>
        (el as Element).matches("tr")
      )
      reads.mockRestore()
      expect(rowReads).toHaveLength(0)
    })

    it("lets the leaving rows fade out when the table renders again", async () => {
      const data = rows(8)
      const { rerender } = render(<Harness data={data} state={state()} />)
      await nextFrame()
      const kept = data.slice(0, 5)
      rerender(<Harness data={kept} state={state()} />)
      const copies = [...layer()!.children]
      expect(copies).toHaveLength(3)
      rerender(<Harness data={kept} state={state()} />)
      expect([...layer()!.children]).toEqual(copies)
    })
  })

  it("glides rows when the expanded state gets a new value", async () => {
    const data = rows(8)
    const panel = { data, renderDetailPanel: detailPanel }
    const { rerender } = render(<Harness {...panel} state={{ expanded: {} }} />)
    await nextFrame()
    rerender(<Harness {...panel} state={{ expanded: { r1: true } }} />)
    // The panel comes in, and the six rows below it glide down.
    expect(running()).toBeGreaterThanOrEqual(6)
  })

  it("draws a leave copy where the row was, in a scrolled surface", async () => {
    const data = rows(60)
    const slotProps = { surface: { style: { maxHeight: 240 } } }
    const { rerender } = render(<Harness data={data} slotProps={slotProps} />)
    await nextFrame()
    surface().scrollTop = 300
    await nextFrame()
    const leaving = bodyRows().find((tr) => tr.dataset.rowId === "r9")!
    const was = leaving.getBoundingClientRect()
    rerender(
      <Harness
        data={data.filter((row) => row.id !== "r9")}
        slotProps={slotProps}
      />
    )
    expect(surface().scrollTop).toBe(300)
    const ghost = [...layer()!.querySelectorAll("tr")].find((tr) =>
      tr.textContent?.startsWith("Name 9")
    )!
    const now = ghost.getBoundingClientRect()
    expect(Math.abs(now.top - was.top)).toBeLessThan(1)
    expect(Math.abs(now.left - was.left)).toBeLessThan(1)
    expect(Math.abs(now.height - was.height)).toBeLessThan(1)
  })

  it("does not jump the scroll when the copies are removed", async () => {
    const data = rows(60)
    const slotProps = { surface: { style: { maxHeight: 240 } } }
    const { rerender } = render(<Harness data={data} slotProps={slotProps} />)
    await nextFrame()
    // Scrolled to the bottom, the last 20 rows leave: the content shrinks.
    surface().scrollTop = surface().scrollHeight
    await nextFrame()
    rerender(<Harness data={data.slice(0, 40)} slotProps={slotProps} />)
    expect(layer()!.children.length).toBeGreaterThan(0)
    // The copies never extend the scroll area, so the browser clamps the
    // scroll with the change, not when the copies go 160 ms later.
    const table = document.querySelector('[data-slot="table-container"]')!
    expect(surface().scrollHeight).toBeLessThanOrEqual(
      Math.ceil(table.getBoundingClientRect().height) + 1
    )
    const after = surface().scrollTop
    await settle()
    await nextFrame()
    expect(layer()!.children.length).toBe(0)
    expect(surface().scrollTop).toBe(after)
  })

  it("fades in rows that enter the data", async () => {
    let table!: DataTableInstance<Row>
    render(
      <Harness
        onTable={(t) => (table = t)}
        initialState={{ globalFilter: "Name 1" }}
      />
    )
    await nextFrame()
    act(() => table.setGlobalFilter(""))
    const entered = bodyRows().find((tr) => tr.dataset.rowId === "r3")!
    const anim = entered.getAnimations()[0]!
    const first = (anim.effect as KeyframeEffect).getKeyframes()[0]!
    expect(Number(first.opacity)).toBe(0)
  })

  it("fades entering rows in at once when no row leaves", async () => {
    let table!: DataTableInstance<Row>
    render(
      <Harness
        onTable={(t) => (table = t)}
        initialState={{ globalFilter: "Name 1" }}
      />
    )
    await nextFrame()
    // Rows only come in (as group rows do when grouping turns on): nothing
    // to wait for, or the rows glide away from blank gaps.
    act(() => table.setGlobalFilter(""))
    const entered = bodyRows().find((tr) => tr.dataset.rowId === "r3")!
    const [fade] = animating(entered, "opacity")
    expect(timing(fade!).delay).toBe(0)
  })

  it("fades entering rows in as the leaving ones fade out", async () => {
    let table!: DataTableInstance<Row>
    render(
      <Harness
        onTable={(t) => (table = t)}
        initialState={{ globalFilter: "Name 1" }}
      />
    )
    await nextFrame()
    // Name 1 leaves, Name 2 comes in: it waits for the copy to start fading.
    act(() => table.setGlobalFilter("Name 2"))
    const entered = bodyRows().find((tr) => tr.dataset.rowId === "r2")!
    const [fade] = animating(entered, "opacity")
    expect(timing(fade!).delay).toBe(MOTION_DEFAULTS.durationFast / 2)
  })

  it("raises gliding rows over the rows they cross, farthest on top", async () => {
    let table!: DataTableInstance<Row>
    render(<Harness data={rows(12)} onTable={(t) => (table = t)} />)
    await nextFrame()
    act(() => table.setSorting([{ id: "n", desc: false }]))
    const moved = bodyRows().filter((tr) => animating(tr, "transform").length)
    expect(moved.length).toBeGreaterThan(2)
    // How far it glides: the start offset of its glide.
    const distance = (tr: HTMLTableRowElement) => {
      const glide = animating(tr, "transform")[0]!
      const from = (glide.effect as KeyframeEffect).getKeyframes()[0]!
      return Math.abs(parseFloat(String(from.transform).slice(11)))
    }
    const z = (tr: HTMLTableRowElement) => Number(getComputedStyle(tr).zIndex)
    for (const tr of moved) {
      expect(getComputedStyle(tr).position).toBe("relative")
      // Above pinned cells (z 2) of the rows it crosses, under the pinned
      // row groups (z 10) and the sticky header (z 20).
      expect(z(tr)).toBeGreaterThanOrEqual(3)
      expect(z(tr)).toBeLessThan(10)
    }
    const byDistance = [...moved].sort((a, b) => distance(a) - distance(b))
    for (let i = 1; i < byDistance.length; i++) {
      expect(z(byDistance[i]!)).toBeGreaterThanOrEqual(z(byDistance[i - 1]!))
    }
    expect(z(byDistance.at(-1)!)).toBeGreaterThan(z(byDistance[0]!))
    await settle()
    for (const tr of moved) {
      expect(getComputedStyle(tr).position).toBe("static")
      expect(getComputedStyle(tr).zIndex).toBe("auto")
    }
  })

  it("keeps pinned columns and rows in place while rows glide", async () => {
    let table!: DataTableInstance<Row>
    render(
      <div style={{ width: 300 }}>
        <Harness
          data={rows(40)}
          onTable={(t) => (table = t)}
          enableColumnPinning
          enableColumnResizing
          enableRowPinning
          initialState={{
            columnPinning: { left: ["name"] },
            rowPinning: { top: ["r0"], bottom: [] },
          }}
          defaultColumn={{ size: 400 }}
          slotProps={{ surface: { style: { maxHeight: 240 } } }}
        />
      </div>
    )
    await nextFrame()
    surface().scrollLeft = 200
    surface().scrollTop = 300
    await nextFrame()
    // Stuck under the header (scrolled past its place in the table).
    const stuck = findRow("r0")!.getBoundingClientRect().top
    act(() => table.setSorting([{ id: "n", desc: true }]))
    expect(surface().scrollTop).toBe(300)
    // Halfway through the glide.
    for (const a of document.getAnimations()) {
      a.pause()
      a.currentTime = MOTION_DEFAULTS.duration / 2
    }
    expect(running()).toBeGreaterThan(0)
    const nameCell = (tr: HTMLTableRowElement) =>
      [...tr.cells].find((td) => td.textContent?.startsWith("Name"))!
    const pinned = findRow("r0")!
    const pinnedLeft = nameCell(pinned).getBoundingClientRect().left
    // The surface is scrolled sideways, yet the pinned column stays on screen.
    expect(pinnedLeft).toBeLessThan(surface().getBoundingClientRect().left + 80)
    // Pinned column: every gliding row's name cell stays in it.
    const gliding = bodyRows().filter((tr) => animating(tr, "transform").length)
    expect(gliding.length).toBeGreaterThan(0)
    for (const tr of gliding) {
      const left = nameCell(tr).getBoundingClientRect().left
      expect(Math.abs(left - pinnedLeft)).toBeLessThan(2)
    }
    // Pinned row: still stuck in place, and painted over the rows gliding
    // beneath it.
    const rect = pinned.getBoundingClientRect()
    expect(Math.abs(rect.top - stuck)).toBeLessThan(1)
    // Over the unpinned part of the row (the surface is 300px wide).
    const hit = document.elementFromPoint(
      surface().getBoundingClientRect().left + 250,
      rect.top + rect.height / 2
    )
    expect(pinned.contains(hit)).toBe(true)
    for (const a of document.getAnimations()) a.finish()
  })

  it("keeps pinned cells sticky once the glide finishes", async () => {
    let table!: DataTableInstance<Row>
    render(
      <div style={{ width: 300 }}>
        <Harness
          onTable={(t) => (table = t)}
          enableColumnPinning
          enableColumnResizing
          initialState={{ columnPinning: { left: ["name"] } }}
          defaultColumn={{ size: 400 }}
        />
      </div>
    )
    await nextFrame()
    act(() => table.setSorting([{ id: "n", desc: false }]))
    expect(running()).toBeGreaterThan(0)
    await settle()
    expect(running()).toBe(0)
    surface().scrollLeft = 200
    await nextFrame()
    const cell = screen.getByText("Name 7").closest("td")!
    expect(
      Math.abs(
        cell.getBoundingClientRect().left -
          surface().getBoundingClientRect().left
      )
    ).toBeLessThan(2)
  })

  it("animates nothing while a row is being edited", async () => {
    let table!: DataTableInstance<Row>
    render(
      <Harness
        onTable={(t) => (table = t)}
        enableEditing
        editDisplayMode="cell"
      />
    )
    await nextFrame()
    act(() => table.setEditingCell({ rowId: "r0", columnId: "name" }))
    act(() => table.setSorting([{ id: "n", desc: false }]))
    expect(running()).toBe(0)
  })

  it("animates nothing while a new row is being created", async () => {
    let table!: DataTableInstance<Row>
    render(
      <Harness
        onTable={(t) => (table = t)}
        enableEditing
        createDisplayMode="row"
      />
    )
    await nextFrame()
    act(() => table.beginCreate())
    act(() => table.setSorting([{ id: "n", desc: false }]))
    act(() => table.setGlobalFilter("Name 1"))
    expect(running()).toBe(0)
    expect(layer()!.children.length).toBe(0)
  })

  it("stops the motion in flight when an edit starts", async () => {
    let table!: DataTableInstance<Row>
    render(
      <Harness
        onTable={(t) => (table = t)}
        enableEditing
        editDisplayMode="cell"
      />
    )
    await nextFrame()
    act(() => table.setGlobalFilter("Name 1"))
    act(() => table.setGlobalFilter(""))
    expect(running()).toBeGreaterThan(0)
    act(() => table.setEditingCell({ rowId: "r0", columnId: "name" }))
    expect(running()).toBe(0)
    expect(layer()!.children.length).toBe(0)
  })

  it("animates nothing while a row is being dragged", async () => {
    let table!: DataTableInstance<Row>
    render(<Harness onTable={(t) => (table = t)} enableRowOrdering />)
    await nextFrame()
    const grip = screen.getAllByRole("button", { name: /reorder row/i })[0]!
    const { left, top, width, height } = grip.getBoundingClientRect()
    const at = { x: left + width / 2, y: top + height / 2 }
    const base = {
      bubbles: true,
      cancelable: true,
      pointerId: 1,
      isPrimary: true,
      pointerType: "mouse",
      button: 0,
    }
    grip.dispatchEvent(
      new PointerEvent("pointerdown", {
        ...base,
        buttons: 1,
        clientX: at.x,
        clientY: at.y,
      })
    )
    await nextFrame()
    for (let i = 1; i <= 5; i++) {
      document.dispatchEvent(
        new PointerEvent("pointermove", {
          ...base,
          buttons: 1,
          clientX: at.x,
          clientY: at.y + i * 8,
        })
      )
      await nextFrame()
    }
    expect(document.querySelector("tr[data-dragging]")).not.toBeNull()
    act(() => table.setGlobalFilter("Name 1"))
    expect(running()).toBe(0)
    expect(layer()!.children.length).toBe(0)
    document.dispatchEvent(
      new PointerEvent("pointerup", { ...base, buttons: 0 })
    )
    // End the drag as a browser does: the click that follows pointerup,
    // which dnd-kit swallows. Its click-swallowing listener stays on the
    // document until 50 ms after the drag ends, so wait that out too, or it
    // eats the next test's first click.
    grip.dispatchEvent(new MouseEvent("click", base))
    await new Promise((resolve) => setTimeout(resolve, 60))
  })

  it("reveals a detail panel as the rows below glide down", async () => {
    render(<Harness renderDetailPanel={detailPanel} />)
    await nextFrame()
    const was = findRow("r2")!.getBoundingClientRect().top
    fireEvent.click(expandButton("r1"))
    const detail = findRow("r1:detail")!
    const reveal = [...detail.cells].flatMap((td) => animating(td, "clipPath"))
    expect(reveal.length).toBeGreaterThan(0)
    // The row below glides down with the panel's bottom edge: same timing,
    // and it starts where it was (no jump).
    const next = findRow("r2")!
    const glide = animating(next, "transform")
    expect(glide.length).toBe(1)
    expect(timing(reveal[0]!).duration).toBe(timing(glide[0]!).duration)
    expect(timing(reveal[0]!).easing).toBe(timing(glide[0]!).easing)
    expect(timing(reveal[0]!).delay).toBe(0)
    expect(Math.abs(next.getBoundingClientRect().top - was)).toBeLessThan(2)
    // The table draws the row's (collapsed) bottom border, which no clip
    // hides: it stays transparent until the panel's bottom edge arrives.
    const border = animating(detail, "borderBottomColor")
    expect(border.length).toBe(1)
    expect(timing(border[0]!).duration).toBe(timing(glide[0]!).duration)
    const transparent = "rgba(0, 0, 0, 0)"
    expect(getComputedStyle(detail).borderBottomColor).toBe(transparent)
    await nextFrame()
    await settle()
    expect(Math.abs(next.getBoundingClientRect().top - was)).toBeGreaterThan(50)
    expect(getComputedStyle(detail).borderBottomColor).not.toBe(transparent)
  })

  it("clips a detail panel while it opens", async () => {
    render(<Harness renderDetailPanel={detailPanel} />)
    await nextFrame()
    // The last row: nothing below covers its panel.
    fireEvent.click(expandButton("r7"))
    const detail = findRow("r7:detail")!
    const { left, top, width, height } = detail.getBoundingClientRect()
    const hit = () =>
      document.elementFromPoint(left + width / 2, top + height / 2)
    // Fully clipped at the start: the panel is not under its own centre.
    expect(detail.contains(hit())).toBe(false)
    await settle()
    expect(detail.contains(hit())).toBe(true)
  })

  it("hides a detail panel as the rows below glide up", async () => {
    render(
      <Harness
        renderDetailPanel={detailPanel}
        initialState={{ expanded: { r1: true } }}
      />
    )
    await nextFrame()
    fireEvent.click(expandButton("r1"))
    expect(findRow("r1:detail")).toBeUndefined()
    const ghost = layer()!
      .querySelector('tr[data-row-kind="detail"]')!
      .closest<HTMLElement>('[data-slot="data-table-leave-copy"]')!
    const hide = animating(ghost, "clipPath")
    expect(hide.length).toBe(1)
    const next = findRow("r2")!
    const glide = animating(next, "transform")
    expect(glide.length).toBe(1)
    // From below: a positive offset.
    const from = (glide[0]!.effect as KeyframeEffect).getKeyframes()[0]!
    expect(String(from.transform)).toMatch(/translateY\(\d+(\.\d+)?px\)/)
    expect(timing(hide[0]!).duration).toBe(timing(glide[0]!).duration)
    expect(timing(hide[0]!).easing).toBe(timing(glide[0]!).easing)
    await waitFor(() => expect(ghost.isConnected).toBe(false), {
      timeout: MOTION_DEFAULTS.duration + 150,
      interval: 20,
    })
  })

  it("expands without motion when animations are off", async () => {
    render(<Harness renderDetailPanel={detailPanel} enableAnimations={false} />)
    await nextFrame()
    fireEvent.click(expandButton("r1"))
    expect(findRow("r1:detail")).toBeDefined()
    expect(running()).toBe(0)
    expect(document.querySelectorAll("td").length).toBeGreaterThan(0)
    expect(
      [...document.querySelectorAll("td")].some(
        (td) => td.getAnimations().length > 0
      )
    ).toBe(false)
    fireEvent.click(expandButton("r1"))
    expect(findRow("r1:detail")).toBeUndefined()
    expect(running()).toBe(0)
  })

  it("expands without motion under reduced motion", async () => {
    const session = cdp()
    await session.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    })
    try {
      render(<Harness renderDetailPanel={detailPanel} />)
      await nextFrame()
      fireEvent.click(expandButton("r1"))
      expect(findRow("r1:detail")).toBeDefined()
      expect(running()).toBe(0)
      expect(
        [...document.querySelectorAll("td")].some(
          (td) => td.getAnimations().length > 0
        )
      ).toBe(false)
      fireEvent.click(expandButton("r1"))
      expect(layer()).toBeNull()
    } finally {
      await session.send("Emulation.setEmulatedMedia", { features: [] })
    }
  })

  it("animates nothing under reduced motion", async () => {
    const session = cdp()
    await session.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    })
    try {
      let table!: DataTableInstance<Row>
      render(<Harness onTable={(t) => (table = t)} />)
      await nextFrame()
      expect(layer()).toBeNull()
      act(() => table.setSorting([{ id: "n", desc: false }]))
      act(() => table.setGlobalFilter("Name 1"))
      expect(running()).toBe(0)
    } finally {
      await session.send("Emulation.setEmulatedMedia", { features: [] })
    }
  })
})

describe("filter row and density glide", () => {
  /** The head's filter row (never a leave copy's). */
  const filterRow = () =>
    document.querySelector<HTMLTableRowElement>(
      '[data-slot="table-container"] > table > thead > tr[data-filter-row]'
    )

  /** Each drawn row's top on screen, by key. */
  const tops = () =>
    new Map(
      bodyRows().map((tr) => [
        tr.dataset.rowId!,
        tr.getBoundingClientRect().top,
      ])
    )

  /** Where a glide starts: its first keyframe's offset, in px. */
  const fromY = (el: Element) => {
    const [glide] = animating(el, "transform")
    const first = (glide!.effect as KeyframeEffect).getKeyframes()[0]!
    return parseFloat(
      /translateY\((-?[\d.]+)px\)/.exec(String(first.transform))![1]!
    )
  }

  /** Pauses every animation on the page at `time` ms. */
  const pauseAt = (time: number) => {
    for (const a of document.getAnimations()) {
      a.pause()
      a.currentTime = time
    }
  }

  it("glides the rows down as the filter row appears", async () => {
    let table!: DataTableInstance<Row>
    render(<Harness onTable={(t) => (table = t)} />)
    await nextFrame()
    const was = tops()
    act(() => table.setShowColumnFilters(true))
    const height = filterRow()!.getBoundingClientRect().height
    expect(height).toBeGreaterThan(0)
    expect(running()).toBe(bodyRows().length)
    for (const tr of bodyRows()) {
      // From where it was: no jump.
      expect(fromY(tr)).toBeCloseTo(-height, 0)
      const top = tr.getBoundingClientRect().top
      expect(Math.abs(top - was.get(tr.dataset.rowId!)!)).toBeLessThan(1)
    }
    await settle()
    expect(running()).toBe(0)
    // Exactly where the static layout puts it.
    for (const tr of bodyRows()) {
      const top = tr.getBoundingClientRect().top
      expect(top - was.get(tr.dataset.rowId!)!).toBeCloseTo(height, 0)
    }
  })

  it("fades the filter inputs in as the filter row appears", async () => {
    let table!: DataTableInstance<Row>
    render(<Harness onTable={(t) => (table = t)} />)
    await nextFrame()
    act(() => table.setShowColumnFilters(true))
    const cells = [...filterRow()!.cells]
    expect(cells.length).toBe(2)
    for (const cell of cells) {
      // The cell (and its background) shows at once: the rows glide out
      // from under it. Only its content fades in and drops.
      expect(animating(cell, "opacity")).toHaveLength(0)
      const fades = [...cell.children].flatMap((el) => animating(el, "opacity"))
      expect(fades).toHaveLength(1)
      const [first] = (fades[0]!.effect as KeyframeEffect).getKeyframes()
      expect(Number(first!.opacity)).toBe(0)
      expect(String(first!.transform)).toBe("translateY(-4px)")
      // Timed like a row that enters.
      expect(timing(fades[0]!).duration).toBe(MOTION_DEFAULTS.durationFast)
      expect(timing(fades[0]!).delay).toBe(MOTION_DEFAULTS.durationFast / 2)
      expect(timing(fades[0]!).fill).toBe("backwards")
    }
    await settle()
    for (const cell of cells) {
      for (const el of cell.children) {
        expect(getComputedStyle(el).opacity).toBe("1")
      }
    }
  })

  it("fades a copy of the filter row out as the rows glide up", async () => {
    let table!: DataTableInstance<Row>
    render(
      <Harness
        onTable={(t) => (table = t)}
        initialState={{ showColumnFilters: true }}
      />
    )
    await nextFrame()
    const was = filterRow()!.getBoundingClientRect()
    const rowsWere = tops()
    act(() => table.setShowColumnFilters(false))
    expect(filterRow()).toBeNull()
    const ghost = layer()!.querySelector<HTMLElement>(
      '[data-slot="data-table-leave-copy"]'
    )!
    expect(ghost.inert).toBe(true)
    // No ids or names a live control could clash with.
    expect(ghost.querySelector("[id], [name]")).toBeNull()
    // Where the filter row was.
    const copy = ghost.querySelector("tr")!.getBoundingClientRect()
    expect(Math.abs(copy.top - was.top)).toBeLessThan(1)
    expect(Math.abs(copy.left - was.left)).toBeLessThan(1)
    expect(Math.abs(copy.height - was.height)).toBeLessThan(1)
    const fade = animating(ghost, "opacity")
    expect(fade).toHaveLength(1)
    expect(timing(fade[0]!).duration).toBe(MOTION_DEFAULTS.durationFast)
    // The rows glide up from where they were.
    expect(running()).toBe(bodyRows().length)
    for (const tr of bodyRows()) {
      expect(fromY(tr)).toBeCloseTo(was.height, 0)
      const top = tr.getBoundingClientRect().top
      expect(Math.abs(top - rowsWere.get(tr.dataset.rowId!)!)).toBeLessThan(1)
    }
    await waitFor(() => expect(layer()!.children.length).toBe(0), {
      timeout: 2000,
    })
    await settle()
    for (const tr of bodyRows()) {
      const top = tr.getBoundingClientRect().top
      expect(rowsWere.get(tr.dataset.rowId!)! - top).toBeCloseTo(was.height, 0)
    }
  })

  it("glides the rows when the density changes", async () => {
    let table!: DataTableInstance<Row>
    render(<Harness onTable={(t) => (table = t)} />)
    await nextFrame()
    const head = document.querySelector("thead")!
    const headWas = head.getBoundingClientRect().height
    const was = tops()
    act(() => table.setDensity("compact"))
    // Every row moved (the header and each row above it got shorter; the
    // first row only when the header did), and starts where it was.
    const headShrank = head.getBoundingClientRect().height < headWas - 0.1
    expect(running()).toBe(bodyRows().length - (headShrank ? 0 : 1))
    for (const tr of bodyRows()) {
      const top = tr.getBoundingClientRect().top
      expect(Math.abs(top - was.get(tr.dataset.rowId!)!)).toBeLessThan(1)
    }
    await settle()
    expect(running()).toBe(0)
    // Back to the static layout: each row sits right under the one above.
    const drawn = bodyRows()
    for (let i = 1; i < drawn.length; i++) {
      const above = drawn[i - 1]!.getBoundingClientRect().bottom
      expect(drawn[i]!.getBoundingClientRect().top).toBeCloseTo(above, 0)
    }
    const last = drawn.at(-1)!
    expect(last.getBoundingClientRect().top).toBeLessThan(
      was.get(last.dataset.rowId!)! - 1
    )
  })

  it("shows no scrollbar while the rows glide past a table that fits", async () => {
    let table!: DataTableInstance<Row>
    render(<Harness onTable={(t) => (table = t)} />)
    await nextFrame()
    const el = surface()
    expect(el.scrollHeight).toBeLessThanOrEqual(el.clientHeight)
    act(() => table.setDensity("compact"))
    // The rows start where they were, below the shorter table's bottom: the
    // surface hides that overflow rather than flash a scrollbar.
    expect(running()).toBeGreaterThan(0)
    expect(getComputedStyle(el).overflowY).toBe("hidden")
    expect(el.offsetWidth - el.clientWidth).toBe(
      parseFloat(getComputedStyle(el).borderLeftWidth) +
        parseFloat(getComputedStyle(el).borderRightWidth)
    )
    await settle()
    expect(el.style.overflowY).toBe("")
    expect(getComputedStyle(el).overflowY).toBe("auto")
  })

  it("keeps a scrolling surface scrollable while the rows glide", async () => {
    let table!: DataTableInstance<Row>
    render(
      <Harness
        onTable={(t) => (table = t)}
        slotProps={{ surface: { style: { maxHeight: 120 } } }}
      />
    )
    await nextFrame()
    const el = surface()
    expect(el.scrollHeight).toBeGreaterThan(el.clientHeight)
    act(() => table.setDensity("compact"))
    expect(running()).toBeGreaterThan(0)
    expect(getComputedStyle(el).overflowY).toBe("auto")
    await settle()
  })

  it.each([
    [
      "the density changes",
      true,
      (t: DataTableInstance<Row>) => t.setDensity("compact"),
    ],
    [
      "the filter row appears",
      false,
      (t: DataTableInstance<Row>) => t.setShowColumnFilters(true),
    ],
    [
      "the filter row hides",
      true,
      (t: DataTableInstance<Row>) => t.setShowColumnFilters(false),
    ],
  ])(
    "keeps the pinned groups' dividers on their edge rows when %s",
    async (_, filters, change) => {
      let table!: DataTableInstance<Row>
      render(
        <Harness
          onTable={(t) => (table = t)}
          enableRowPinning
          initialState={{
            rowPinning: { top: ["r0", "r1"], bottom: ["r7"] },
            showColumnFilters: filters,
          }}
        />
      )
      await nextFrame()
      const group = (side: string) =>
        document.querySelector<HTMLElement>(
          `tbody[data-pinned-rows="${side}"]`
        )!
      const was = tops()
      act(() => change(table))
      // A frame for the sticky offsets to catch up, then the glide's start:
      // the pinned rows are still where they were (no jump).
      await nextFrame()
      pauseAt(0)
      for (const key of ["r0", "r1", "r7"]) {
        const top = findRow(key)!.getBoundingClientRect().top
        expect(Math.abs(top - was.get(key)!)).toBeLessThan(1)
      }
      for (const time of [0, MOTION_DEFAULTS.duration / 2]) {
        pauseAt(time)
        // Each group's divider (its ::after) moves with the row on its edge.
        const shift = (el: Element, pseudo?: string) =>
          new DOMMatrix(getComputedStyle(el, pseudo).transform).m42
        const top = group("top")
        const edge = findRow("r1")!
        expect(shift(top, "::after")).toBeCloseTo(shift(edge), 0)
        expect(
          top.getBoundingClientRect().bottom + shift(top, "::after")
        ).toBeCloseTo(edge.getBoundingClientRect().bottom, 0)
        const bottom = group("bottom")
        const first = findRow("r7")!
        expect(shift(bottom, "::after")).toBeCloseTo(shift(first), 0)
        expect(
          bottom.getBoundingClientRect().top + shift(bottom, "::after")
        ).toBeCloseTo(first.getBoundingClientRect().top, 0)
      }
      for (const a of document.getAnimations()) a.finish()
      expect(getComputedStyle(group("top"), "::after").transform).toBe("none")
    }
  )

  it("just updates when far too many rows are drawn", async () => {
    let table!: DataTableInstance<Row>
    render(<Harness data={rows(1000)} onTable={(t) => (table = t)} />)
    await nextFrame()
    act(() => table.setDensity("compact"))
    act(() => table.setShowColumnFilters(true))
    expect(running()).toBe(0)
    // No script animation anywhere (the toolbar's CSS transitions aside).
    const scripted = document
      .getAnimations()
      .filter((a) => !(a instanceof CSSTransition))
    expect(scripted).toHaveLength(0)
  })

  it("glides only the drawn rows of a virtualized table", async () => {
    let table!: DataTableInstance<Row>
    render(
      <Harness
        data={rows(2000)}
        enableRowVirtualization
        onTable={(t) => (table = t)}
      />
    )
    await nextFrame()
    act(() => table.setShowColumnFilters(true))
    const drawn = bodyRows().length
    expect(drawn).toBeLessThan(100)
    expect(running()).toBeGreaterThan(0)
    expect(running()).toBeLessThanOrEqual(drawn)
    await settle()
    act(() => table.setDensity("compact"))
    expect(running()).toBeGreaterThan(0)
    expect(running()).toBeLessThanOrEqual(bodyRows().length)
    // Shorter rows: a few more drawn, still a window of the 2,000.
    expect(bodyRows().length).toBeLessThan(200)
  })

  it("snaps a density change on a virtualized table scrolled away from the top", async () => {
    // The virtualizer re-measures the rows and moves its window (and the
    // scroll) after the change, so a glide would jump mid-way.
    let table!: DataTableInstance<Row>
    render(
      <Harness
        data={rows(2000)}
        enableRowVirtualization
        onTable={(t) => (table = t)}
      />
    )
    await settle()
    const surface = document.querySelector<HTMLElement>(
      '[data-slot="data-table-surface"]'
    )!
    surface.scrollTop = 3000
    await settle()
    expect(surface.scrollTop).toBeGreaterThan(0)
    act(() => table.setDensity("compact"))
    expect(running()).toBe(0)
    // Other changes still glide there.
    await settle()
    act(() => table.setShowColumnFilters(true))
    expect(running()).toBeGreaterThan(0)
  })

  it("changes the filter row and density at once when animations are off", async () => {
    let table!: DataTableInstance<Row>
    render(<Harness onTable={(t) => (table = t)} enableAnimations={false} />)
    await nextFrame()
    act(() => table.setShowColumnFilters(true))
    act(() => table.setDensity("compact"))
    act(() => table.setShowColumnFilters(false))
    expect(document.getAnimations()).toHaveLength(0)
    expect(layer()).toBeNull()
  })

  it("changes the filter row and density at once under reduced motion", async () => {
    const session = cdp()
    await session.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    })
    try {
      let table!: DataTableInstance<Row>
      render(<Harness onTable={(t) => (table = t)} />)
      await nextFrame()
      act(() => table.setShowColumnFilters(true))
      act(() => table.setDensity("compact"))
      act(() => table.setShowColumnFilters(false))
      expect(document.getAnimations()).toHaveLength(0)
      expect(layer()).toBeNull()
    } finally {
      await session.send("Emulation.setEmulatedMedia", { features: [] })
    }
  })
})

describe("control animations", () => {
  const sortArrow = () =>
    document.querySelector<HTMLElement>(
      '[data-slot="data-table-sort-indicator"] [data-shown] svg'
    )!

  it("turns the sort arrow with the motion timing", async () => {
    render(<Harness />)
    const sortName = document.querySelector<HTMLElement>(
      "th button[data-sorted]"
    )!
    fireEvent.click(sortName)
    fireEvent.click(sortName)
    await settle()
    const style = getComputedStyle(sortArrow())
    expect(style.transitionDuration).toBe(`${MOTION_DEFAULTS.duration / 1000}s`)
    expect(style.transitionTimingFunction).toBe(MOTION_DEFAULTS.ease)
    expect(style.rotate).toBe("180deg")
    // Same 14px box as the single icon it replaces: no header layout shift.
    const box = document
      .querySelector('[data-slot="data-table-sort-indicator"]')!
      .getBoundingClientRect()
    expect([box.width, box.height]).toEqual([14, 14])
    cleanup()

    render(<Harness enableAnimations={false} />)
    const off = document.querySelector<HTMLElement>("th button[data-sorted]")!
    fireEvent.click(off)
    fireEvent.click(off)
    const offStyle = getComputedStyle(sortArrow())
    expect(offStyle.transitionDuration).toBe("0s")
    expect(offStyle.rotate).toBe("180deg")
  })

  it("keeps a nested table's controls on its own timing", async () => {
    render(
      <Harness
        initialState={{ expanded: { r0: true } }}
        renderDetailPanel={() => (
          <div data-testid="inner">
            <Harness enableAnimations={false} />
          </div>
        )}
      />
    )
    await nextFrame()
    const inner = screen.getByTestId("inner")
    const sortIn = (scope: ParentNode) =>
      scope.querySelector<HTMLElement>("th button[data-sorted]")!
    const arrowIn = (scope: ParentNode) =>
      scope.querySelector<HTMLElement>(
        '[data-slot="data-table-sort-indicator"] [data-shown] svg'
      )!
    // The outer table's first header (not one inside the panel).
    const outerHead = document.querySelector("thead")!
    fireEvent.click(sortIn(outerHead))
    fireEvent.click(sortIn(outerHead))
    fireEvent.click(sortIn(inner))
    fireEvent.click(sortIn(inner))
    expect(getComputedStyle(arrowIn(outerHead)).transitionDuration).toBe(
      `${MOTION_DEFAULTS.duration / 1000}s`
    )
    // The nearest table root decides: the inner one does not animate.
    expect(getComputedStyle(arrowIn(inner)).transitionDuration).toBe("0s")
    expect(arrowIn(inner).getAnimations()).toHaveLength(0)
  })

  it("leaves no transition running after a sort under reduced motion", async () => {
    const session = cdp()
    await session.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    })
    try {
      render(<Harness />)
      await nextFrame()
      // The header's colour fade to "sorted" is off too.
      fireEvent.click(
        document.querySelectorAll<HTMLElement>("th button[data-sorted]")[0]!
      )
      expect(document.getAnimations()).toHaveLength(0)
    } finally {
      await session.send("Emulation.setEmulatedMedia", { features: [] })
    }
  })

  it("leaves no transition running after a selection under reduced motion", async () => {
    const session = cdp()
    await session.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    })
    try {
      render(<Harness enableRowSelection />)
      await nextFrame()
      // The selected row's tint fade is off too.
      fireEvent.click(
        screen.getAllByRole("checkbox", { name: /select row/i })[0]!
      )
      await nextFrame()
      expect(document.getAnimations()).toHaveLength(0)
    } finally {
      await session.send("Emulation.setEmulatedMedia", { features: [] })
    }
  })

  it("crossfades the selected count in place", async () => {
    render(<Harness enableRowSelection />)
    const boxes = () => [
      ...document.querySelectorAll<HTMLElement>('tbody [role="checkbox"]'),
    ]
    fireEvent.click(boxes()[0]!)
    const count = document.querySelector<HTMLElement>(
      '[data-slot="data-table-selected-count"]'
    )!
    const was = count.textContent
    const box = count.getBoundingClientRect()
    fireEvent.click(boxes()[1]!)
    // The same element shows the new number, fading in…
    const now = document.querySelector<HTMLElement>(
      '[data-slot="data-table-selected-count"]'
    )!
    expect(now).toBe(count)
    expect(now.textContent).not.toBe(was)
    const fadeIn = animating(now, "opacity")
    expect(fadeIn).toHaveLength(1)
    expect(timing(fadeIn[0]!).duration).toBe(MOTION_DEFAULTS.durationFast)
    // …while a copy of the old one fades out over it, without moving it.
    const old = document.querySelector<HTMLElement>(
      '[data-slot="data-table-selected-count-previous"]'
    )!
    expect(old.textContent).toBe(was)
    expect(old.getAttribute("aria-hidden")).toBe("true")
    const fadeOut = animating(old, "opacity")
    expect(fadeOut).toHaveLength(1)
    const [from, to] = (fadeOut[0]!.effect as KeyframeEffect).getKeyframes()
    expect([Number(from!.opacity), Number(to!.opacity)]).toEqual([1, 0])
    expect(timing(fadeOut[0]!).duration).toBe(MOTION_DEFAULTS.durationFast)
    // The text itself (not the boxes) sits in the same place.
    const glyphs = (el: Element) => {
      const range = document.createRange()
      range.selectNodeContents(el)
      return range.getClientRects()[0]!
    }
    const at = glyphs(old)
    const live = glyphs(now)
    expect(Math.abs(at.left - live.left)).toBeLessThan(0.5)
    expect(Math.abs(at.top - live.top)).toBeLessThan(0.5)
    expect(Math.abs(now.getBoundingClientRect().top - box.top)).toBeLessThan(1)
    await settle()
    expect(old.isConnected).toBe(false)
  })
})

describe("toolbar motion", () => {
  const searchButton = () =>
    screen.getByRole("button", { name: "Search" }) as HTMLElement
  const searchBox = () =>
    document.querySelector<HTMLElement>('[data-slot="data-table-search"]')
  /** The first and last widths, in px, of a width animation. */
  const widths = (a: Animation) =>
    (a.effect as KeyframeEffect)
      .getKeyframes()
      .map((frame) => parseFloat(String(frame.width)))
  const banner = () =>
    document.querySelector<HTMLElement>('[data-slot="data-table-alert-banner"]')
  const zone = () =>
    document.querySelector<HTMLElement>('[data-slot="data-table-group-zone"]')
  /** Web animations only (the table's own), not CSS transitions. */
  const scripted = () =>
    document
      .getAnimations()
      .filter(
        (a) => !(a instanceof CSSTransition) && !(a instanceof CSSAnimation)
      )
  const pauseAt = (time: number) => {
    for (const a of document.getAnimations()) {
      a.pause()
      a.currentTime = time
    }
  }
  const resume = () => {
    for (const a of document.getAnimations()) a.play()
  }
  const near = (a: number, b: number) => Math.abs(a - b) < 1
  const selectBoxes = () =>
    screen.getAllByRole("checkbox", { name: /select row/i })

  it("slides the search box out of the button, which stays", async () => {
    render(<Harness />)
    await nextFrame()
    const from = searchButton().getBoundingClientRect()
    fireEvent.click(searchButton())
    const box = searchBox()!
    const [slide] = animating(box, "width")
    expect(slide).toBeDefined()
    expect(timing(slide!).duration).toBe(MOTION_DEFAULTS.duration)
    // From nothing to the box's own width.
    const [start, end] = widths(slide!)
    expect(start).toBe(0)
    expect(end).toBeGreaterThan(100)
    // The button stays where it was, beside the box.
    const at = searchButton().getBoundingClientRect()
    expect(near(at.left, from.left) && near(at.top, from.top)).toBe(true)
    // Focus lands in the input at once.
    await nextFrame()
    expect(document.activeElement).toBe(box.querySelector("input"))
    await settle()
    expect(scripted()).toHaveLength(0)
    expect(near(box.getBoundingClientRect().width, end!)).toBe(true)
  })

  it("slides the search box back into the button", async () => {
    render(<Harness />)
    await nextFrame()
    fireEvent.click(searchButton())
    await settle()
    const box = searchBox()!
    const was = box.getBoundingClientRect().width
    fireEvent.click(searchButton())
    // Still there while it slides, out of reach.
    expect(box.hasAttribute("inert")).toBe(true)
    const [slide] = animating(box, "width")
    expect(timing(slide!).duration).toBe(MOTION_DEFAULTS.duration)
    const [start, end] = widths(slide!)
    expect(near(start!, was)).toBe(true)
    expect(end).toBe(0)
    await settle()
    await nextFrame()
    expect(searchBox()).toBeNull()
  })

  it("turns a half-open search box around from where it is", async () => {
    render(<Harness />)
    await nextFrame()
    fireEvent.click(searchButton())
    pauseAt(MOTION_DEFAULTS.duration / 2)
    const box = searchBox()!
    const half = box.getBoundingClientRect().width
    // Half way: neither closed nor open.
    expect(half).toBeGreaterThan(1)
    fireEvent.click(searchButton())
    const [slide] = animating(box, "width")
    expect(near(widths(slide!)[0]!, half)).toBe(true)
    resume()
    await settle()
    await nextFrame()
    expect(searchBox()).toBeNull()
  })

  it("pushes the toolbar items aside as the search box opens", async () => {
    render(<Harness positionGlobalFilter="left" title="People" />)
    await nextFrame()
    const title = screen.getByText("People")
    const from = title.getBoundingClientRect().left
    fireEvent.click(searchButton())
    // It starts where it was…
    pauseAt(0)
    expect(near(title.getBoundingClientRect().left, from)).toBe(true)
    resume()
    await settle()
    // …and ends past the open box, which opened beside the button.
    const to = title.getBoundingClientRect().left
    expect(to).toBeGreaterThan(from + 100)
    expect(searchBox()!.getBoundingClientRect().left).toBeGreaterThan(
      searchButton().getBoundingClientRect().left
    )
  })

  it("glides the toolbar items when an item appears", async () => {
    const { rerender } = render(<Harness enableDensityToggle={false} />)
    await nextFrame()
    const search = searchButton()
    const from = search.getBoundingClientRect().left
    rerender(<Harness />)
    expect(animating(search, "transform")).toHaveLength(1)
    pauseAt(0)
    expect(near(search.getBoundingClientRect().left, from)).toBe(true)
    // The new item (before the full screen toggle) fades in.
    const density = document.querySelector<HTMLElement>(
      '[data-slot="data-table-toolbar-actions"] > :nth-last-child(2)'
    )!
    expect(animating(density, "opacity")).toHaveLength(1)
    resume()
    await settle()
    expect(search.getBoundingClientRect().left).toBeLessThan(from)
  })

  it("slides the selection banner in and out as the table glides", async () => {
    render(<Harness enableRowSelection />)
    await nextFrame()
    const top = () => surface().getBoundingClientRect().top
    const before = top()
    fireEvent.click(selectBoxes()[0]!)
    const el = banner()!
    const enter = animating(el, "opacity")
    expect(enter).toHaveLength(1)
    expect(timing(enter[0]!).duration).toBe(MOTION_DEFAULTS.durationFast)
    expect(animating(el, "transform")).toHaveLength(1)
    // The table glides down from where it was.
    expect(animating(surface(), "transform")).toHaveLength(1)
    pauseAt(0)
    expect(near(top(), before)).toBe(true)
    resume()
    await settle()
    const shown = top()
    expect(shown).toBeGreaterThan(before)

    fireEvent.click(selectBoxes()[0]!)
    // Still there, fading out, while the table glides back up.
    expect(banner()).toBe(el)
    expect(animating(el, "opacity")).toHaveLength(1)
    expect(animating(surface(), "transform")).toHaveLength(1)
    pauseAt(0)
    expect(near(top(), shown)).toBe(true)
    resume()
    await settle()
    await nextFrame()
    expect(banner()).toBeNull()
    expect(top()).toBe(before)
  })

  it("slides the group drop zone in and out", async () => {
    const { rerender } = render(<Harness />)
    await nextFrame()
    const before = surface().getBoundingClientRect().top
    rerender(<Harness enableGrouping />)
    const el = zone()!
    expect(animating(el, "opacity")).toHaveLength(1)
    expect(animating(surface(), "transform")).toHaveLength(1)
    await settle()
    rerender(<Harness />)
    expect(zone()).toBe(el)
    await settle()
    await nextFrame()
    expect(zone()).toBeNull()
    expect(surface().getBoundingClientRect().top).toBe(before)
  })

  it("moves nothing under reduced motion", async () => {
    const session = cdp()
    await session.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    })
    try {
      const { rerender } = render(<Harness enableRowSelection />)
      await nextFrame()
      fireEvent.click(searchButton())
      expect(searchBox()).not.toBeNull()
      fireEvent.click(searchButton())
      expect(searchBox()).toBeNull()
      fireEvent.click(selectBoxes()[0]!)
      fireEvent.click(selectBoxes()[0]!)
      expect(banner()).toBeNull()
      rerender(<Harness enableRowSelection enableGrouping />)
      rerender(<Harness enableRowSelection />)
      expect(zone()).toBeNull()
      expect(scripted()).toHaveLength(0)
    } finally {
      await session.send("Emulation.setEmulatedMedia", { features: [] })
    }
  })
})

describe("column glide", () => {
  type Wide = { id: string; a: string; b: string; c: string; d: string }

  const KEYS = ["a", "b", "c", "d"] as const

  const wideColumns: DataTableColumnDef<Wide>[] = KEYS.map((key) => ({
    accessorKey: key,
    header: key.toUpperCase(),
    size: 120,
  }))

  const wideRows = (count: number): Wide[] =>
    Array.from({ length: count }, (_, i) => ({
      id: `w${i}`,
      a: `a${i}`,
      b: `b${i}`,
      c: `c${i}`,
      d: `d${i}`,
    }))

  const fiveRows = wideRows(5)

  function Columns({
    data = fiveRows,
    columns = wideColumns,
    onTable,
    width,
    dir,
    ...options
  }: Partial<UseDataTableOptions<Wide>> & {
    data?: Wide[]
    columns?: DataTableColumnDef<Wide>[]
    onTable?: (table: DataTableInstance<Wide>) => void
    width?: number
    dir?: "rtl"
  }) {
    const table = useDataTable<Wide>({
      data,
      columns,
      getRowId: (row) => row.id,
      enablePagination: false,
      ...options,
    })
    onTable?.(table)
    return (
      <div dir={dir} style={{ width }}>
        <DataTable table={table} />
      </div>
    )
  }

  const OWN = '[data-slot="table-container"] > table'

  /** A column's cells in the table (never a leave copy's). */
  const cellsOf = (id: string) => [
    ...document.querySelectorAll<HTMLElement>(
      `${OWN} > * > tr > [data-column-id="${id}"]`
    ),
  ]

  const head = (id: string) =>
    document.querySelector<HTMLElement>(
      `${OWN} > thead > tr > th[data-column-id="${id}"]`
    )!

  /** Each drawn column's left edge on screen, from its header. */
  const lefts = (ids: readonly string[] = KEYS) =>
    new Map(
      ids.flatMap((id) => {
        const th = document.querySelector(
          `${OWN} > thead > tr > th[data-column-id="${id}"]`
        )
        return th ? [[id, th.getBoundingClientRect().left] as const] : []
      })
    )

  /** Where a glide starts: its first keyframe's offset, in px. */
  const fromX = (el: Element) => {
    const [glide] = animating(el, "transform")
    const first = (glide!.effect as KeyframeEffect).getKeyframes()[0]!
    return parseFloat(
      /translateX\((-?[\d.]+)px\)/.exec(String(first.transform))![1]!
    )
  }

  const copies = () =>
    document.querySelectorAll<HTMLElement>(
      '[data-slot="data-table-leave-copy"]'
    )

  /** Web animations only (the table's own), not CSS transitions. */
  const scripted = () =>
    document
      .getAnimations()
      .filter(
        (a) => !(a instanceof CSSTransition) && !(a instanceof CSSAnimation)
      )

  const pauseAt = (time: number) => {
    for (const a of document.getAnimations()) {
      a.pause()
      a.currentTime = time
    }
  }

  /** Ends every animation on the page (paused ones too). */
  const finishAll = async () => {
    for (const a of document.getAnimations()) a.finish()
    await settle()
  }

  it("marks the header and body cells with their column", () => {
    render(<Columns />)
    // The header and five rows.
    expect(cellsOf("b")).toHaveLength(6)
    expect(head("b").textContent).toContain("B")
  })

  it("glides the columns after a hidden column into its place", async () => {
    let table!: DataTableInstance<Wide>
    render(<Columns onTable={(t) => (table = t)} />)
    await nextFrame()
    const was = lefts()
    act(() => table.getColumn("b")!.toggleVisibility(false))
    expect(cellsOf("b")).toHaveLength(0)
    // The column before it stays put.
    for (const cell of cellsOf("a")) {
      expect(animating(cell, "transform")).toHaveLength(0)
    }
    const starts = new Map<string, number[]>()
    for (const id of ["c", "d"]) {
      const cells = cellsOf(id)
      expect(cells).toHaveLength(6)
      for (const cell of cells) {
        const [glide] = animating(cell, "transform")
        expect(glide).toBeDefined()
        expect(timing(glide!).duration).toBe(MOTION_DEFAULTS.duration)
      }
      starts.set(id, cells.map(fromX))
    }
    // From where it was: no jump.
    pauseAt(0)
    for (const [id, left] of lefts(["c", "d"])) {
      expect(left).toBeCloseTo(was.get(id)!, 0)
    }
    // A copy of the hidden header fades out where it was.
    const [copy] = copies()
    expect(copy).toBeDefined()
    expect(copy!.textContent).toContain("B")
    expect(copy!.inert).toBe(true)
    expect(copy!.querySelector("[data-column-id]")).toBeNull()
    const th = copy!.querySelector("th")!
    expect(th.getBoundingClientRect().left).toBeCloseTo(was.get("b")!, 0)
    expect(animating(copy!, "opacity")).toHaveLength(1)
    await finishAll()
    expect(copies()).toHaveLength(0)
    expect(scripted()).toHaveLength(0)
    // Exactly where the static layout puts them.
    const now = lefts(["c", "d"])
    for (const id of ["c", "d"]) {
      for (const start of starts.get(id)!) {
        expect(start).toBeGreaterThan(0)
        expect(start).toBeCloseTo(was.get(id)! - now.get(id)!, 0)
      }
    }
  })

  it.each([true, false])(
    "draws the hidden column's header copy under the gliding headers (sticky header: %s)",
    async (sticky) => {
      let table!: DataTableInstance<Wide>
      // Narrower than the columns: they keep their widths, so only the
      // gliding ones cross the copy.
      render(
        <Columns
          onTable={(t) => (table = t)}
          width={300}
          enableStickyHeader={sticky}
        />
      )
      await nextFrame()
      const thead = document.querySelector(`${OWN} > thead`)!
      expect(getComputedStyle(thead).position).toBe(
        sticky ? "sticky" : "static"
      )
      act(() => table.getColumn("b")!.toggleVisibility(false))
      pauseAt(MOTION_DEFAULTS.duration / 2)
      const [copy] = copies()
      // Hit-testable for the probe only (it is inert, without pointer events).
      copy!.inert = false
      copy!.style.pointerEvents = "auto"
      const from = copy!.getBoundingClientRect()
      const c = head("c").getBoundingClientRect()
      const y = from.top + from.height / 2
      // `c` glides in from the right over the copy: still on its way.
      expect(c.left - from.left).toBeGreaterThan(2)
      expect(c.left).toBeLessThan(from.right - 2)
      // Where `c` has arrived, it covers the copy…
      const over = document.elementFromPoint((c.left + from.right) / 2, y)
      expect(head("c").contains(over)).toBe(true)
      // …and where it has not yet, the copy shows: above the header's own
      // background, never hidden by it.
      const under = document.elementFromPoint((from.left + c.left) / 2, y)
      expect(copy!.contains(under)).toBe(true)
      await finishAll()
      expect(copies()).toHaveLength(0)
    }
  )

  /** Whether a computed color is fully opaque. */
  const opaque = (color: string) =>
    color !== "transparent" &&
    !/\/\s*(0?\.\d+|\d+(\.\d+)?%)\s*\)$/.test(color) &&
    !/^rgba\(.*,\s*0?(\.\d+)?\)$/.test(color)

  it("keeps gliding cells opaque, row tints included", async () => {
    let table!: DataTableInstance<Wide>
    render(
      <Columns
        onTable={(t) => (table = t)}
        enableRowSelection
        initialState={{ rowSelection: { w1: true } }}
      />
    )
    await nextFrame()
    act(() => table.getColumn("b")!.toggleVisibility(false))
    pauseAt(MOTION_DEFAULTS.duration / 2)
    const cells = [...cellsOf("c"), ...cellsOf("d")]
    expect(cells.length).toBeGreaterThan(0)
    for (const cell of cells) {
      expect(animating(cell, "transform")).toHaveLength(1)
      expect(opaque(getComputedStyle(cell).backgroundColor)).toBe(true)
    }
    await finishAll()
  })

  it("fills a translucent gliding cell with its row over the card", async () => {
    let table!: DataTableInstance<Wide>
    render(
      <Columns
        onTable={(t) => (table = t)}
        slotProps={{
          bodyCell: {
            style: { backgroundColor: "transparent", backgroundImage: "none" },
          },
        }}
      />
    )
    await nextFrame()
    const card = getComputedStyle(surface()).backgroundColor
    const cell = cellsOf("c")[1]!
    expect(cell.tagName).toBe("TD")
    expect(getComputedStyle(cell).backgroundColor).toBe("rgba(0, 0, 0, 0)")
    act(() => table.getColumn("b")!.toggleVisibility(false))
    pauseAt(MOTION_DEFAULTS.duration / 2)
    const fill = getComputedStyle(cell).backgroundColor
    expect(opaque(fill)).toBe(true)
    // The card under a clear row: the card's own color.
    const probe = document.createElement("div")
    probe.style.backgroundColor = card
    document.body.append(probe)
    const canvas = document.createElement("canvas").getContext("2d")!
    canvas.fillStyle = card
    canvas.fillRect(0, 0, 1, 1)
    const [r, g, b] = canvas.getImageData(0, 0, 1, 1).data
    probe.remove()
    expect(fill).toBe(`rgb(${r}, ${g}, ${b})`)
    // Header cells are opaque on their own: no fill.
    expect(
      animating(head("c"), "backgroundColor").length +
        (animating(head("c"), "transform")[0]!.effect as KeyframeEffect)
          .getKeyframes()
          .filter((k) => "backgroundColor" in k).length
    ).toBe(0)
    await finishAll()
    // The fill ends with the glide.
    expect(getComputedStyle(cell).backgroundColor).toBe("rgba(0, 0, 0, 0)")
  })

  it("fades a shown column in while the columns after it glide aside", async () => {
    let table!: DataTableInstance<Wide>
    render(
      <Columns
        onTable={(t) => (table = t)}
        initialState={{ columnVisibility: { b: false } }}
      />
    )
    await nextFrame()
    act(() => table.getColumn("b")!.toggleVisibility(true))
    const shown = cellsOf("b")
    expect(shown).toHaveLength(6)
    for (const cell of shown) {
      const [fade] = animating(cell, "opacity")
      expect(fade).toBeDefined()
      expect(timing(fade!).duration).toBe(MOTION_DEFAULTS.durationFast)
      expect(timing(fade!).fill).toBe("backwards")
    }
    for (const cell of [...cellsOf("c"), ...cellsOf("d")]) {
      expect(fromX(cell)).toBeLessThan(0)
    }
    for (const cell of cellsOf("a")) {
      expect(cell.getAnimations()).toHaveLength(0)
    }
    await settle()
    expect(scripted()).toHaveLength(0)
  })

  it("glides a pinned column to the pinned side and keeps it sticky", async () => {
    let table!: DataTableInstance<Wide>
    render(
      <Columns
        onTable={(t) => (table = t)}
        width={300}
        enableColumnPinning
        initialState={{ columnPinning: { left: ["a"] } }}
      />
    )
    await nextFrame()
    const was = lefts()
    act(() => table.getColumn("c")!.pin("start"))
    const starts = cellsOf("c").map(fromX)
    expect(starts).toHaveLength(6)
    // `b` moves aside, after the newly pinned `c`.
    for (const cell of cellsOf("b")) expect(fromX(cell)).toBeLessThan(0)
    // The column pinned before it stays put.
    for (const cell of cellsOf("a")) {
      expect(animating(cell, "transform")).toHaveLength(0)
    }
    // Sticky while it glides.
    pauseAt(MOTION_DEFAULTS.duration / 2)
    for (const cell of cellsOf("c")) {
      expect(getComputedStyle(cell).position).toBe("sticky")
    }
    pauseAt(0)
    expect(head("c").getBoundingClientRect().left).toBeCloseTo(was.get("c")!, 0)
    await finishAll()
    const now = lefts()
    for (const start of starts) {
      expect(start).toBeGreaterThan(0)
      expect(start).toBeCloseTo(was.get("c")! - now.get("c")!, 0)
    }
    // Still stuck after the glide: scrolling leaves the pinned columns put.
    const s = surface()
    expect(s.scrollWidth).toBeGreaterThan(s.clientWidth)
    s.scrollLeft = 100
    await nextFrame()
    expect(head("a").getBoundingClientRect().left).toBeCloseTo(now.get("a")!, 0)
    expect(head("c").getBoundingClientRect().left).toBeCloseTo(now.get("c")!, 0)
    expect(head("d").getBoundingClientRect().left).toBeCloseTo(
      now.get("d")! - 100,
      0
    )
    expect(scripted()).toHaveLength(0)
  })

  it("glides the right way in a right-to-left table", async () => {
    let table!: DataTableInstance<Wide>
    render(<Columns onTable={(t) => (table = t)} dir="rtl" />)
    await nextFrame()
    await nextFrame()
    const was = lefts()
    // Right to left: `a` is the rightmost column.
    expect(was.get("a")!).toBeGreaterThan(was.get("b")!)
    act(() => table.getColumn("b")!.toggleVisibility(false))
    const starts = cellsOf("c").map(fromX)
    pauseAt(0)
    expect(head("c").getBoundingClientRect().left).toBeCloseTo(was.get("c")!, 0)
    await finishAll()
    const now = lefts(["c"])
    for (const start of starts) {
      // The columns after it move right, into its place.
      expect(start).toBeLessThan(0)
      expect(start).toBeCloseTo(was.get("c")! - now.get("c")!, 0)
    }
  })

  it("never animates a resize", async () => {
    let table!: DataTableInstance<Wide>
    render(
      <Columns onTable={(t) => (table = t)} width={300} enableColumnResizing />
    )
    await nextFrame()
    const was = lefts()
    act(() => table.setColumnSizing({ a: 220 }))
    expect(lefts().get("b")).not.toBeCloseTo(was.get("b")!, 0)
    expect(scripted()).toHaveLength(0)
  })

  it("leaves a dropped column to the drag's own animation", async () => {
    render(<Columns enableColumnOrdering />)
    await nextFrame()
    const grip = screen.getAllByRole("button", { name: /reorder column/i })[0]!
    const width = head("a").offsetWidth
    await dragPointer(grip, { dx: width * 1.5 })
    // Dropped after `b`.
    const now = lefts()
    expect(now.get("a")!).toBeGreaterThan(now.get("b")!)
    expect(scripted()).toHaveLength(0)
    expect(copies()).toHaveLength(0)
  })

  it("only glides the drawn columns of a virtualized table", async () => {
    const many: DataTableColumnDef<Wide>[] = Array.from(
      { length: 40 },
      (_, i) => ({
        id: `x${i}`,
        accessorFn: () => `v${i}`,
        header: `X${i}`,
        size: 120,
      })
    )
    let table!: DataTableInstance<Wide>
    render(
      <Columns
        onTable={(t) => (table = t)}
        columns={many}
        width={600}
        enableColumnVirtualization
      />
    )
    await nextFrame()
    await nextFrame()
    const headers = () => [
      ...document.querySelectorAll(`${OWN} > thead > tr > th[data-column-id]`),
    ]
    const drawn = headers().length
    expect(drawn).toBeLessThan(40)
    act(() => table.getColumn("x1")!.toggleVisibility(false))
    const gliding = headers().filter(
      (th) => animating(th, "transform").length > 0
    )
    expect(gliding.length).toBeGreaterThan(0)
    expect(gliding.length).toBeLessThan(drawn)
    // Drawn cells only: the header and five rows of each gliding column.
    const glides = scripted().filter((a) =>
      (a.effect as KeyframeEffect).getKeyframes().some((k) => "transform" in k)
    )
    expect(glides).toHaveLength(gliding.length * 6)
  })

  it("skips a change that would move too many cells", async () => {
    let table!: DataTableInstance<Wide>
    render(<Columns onTable={(t) => (table = t)} data={wideRows(1200)} />)
    await nextFrame()
    act(() => table.getColumn("a")!.toggleVisibility(false))
    expect(scripted()).toHaveLength(0)
    expect(copies()).toHaveLength(0)
  })

  it("changes columns at once when animations are off", async () => {
    let table!: DataTableInstance<Wide>
    render(
      <Columns
        onTable={(t) => (table = t)}
        enableColumnPinning
        enableAnimations={false}
      />
    )
    await nextFrame()
    act(() => table.getColumn("b")!.toggleVisibility(false))
    act(() => table.getColumn("c")!.pin("start"))
    act(() => table.getColumn("b")!.toggleVisibility(true))
    expect(scripted()).toHaveLength(0)
    expect(copies()).toHaveLength(0)
  })

  it("changes columns at once under reduced motion", async () => {
    const session = cdp()
    await session.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    })
    try {
      let table!: DataTableInstance<Wide>
      render(<Columns onTable={(t) => (table = t)} enableColumnPinning />)
      await nextFrame()
      act(() => table.getColumn("b")!.toggleVisibility(false))
      act(() => table.getColumn("c")!.pin("start"))
      act(() => table.getColumn("b")!.toggleVisibility(true))
      expect(scripted()).toHaveLength(0)
      expect(copies()).toHaveLength(0)
    } finally {
      await session.send("Emulation.setEmulatedMedia", { features: [] })
    }
  })
})
