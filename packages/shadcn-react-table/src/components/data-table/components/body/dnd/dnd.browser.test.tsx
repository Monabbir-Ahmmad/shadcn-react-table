import { act, cleanup, render, screen, within } from "@testing-library/react"
import * as React from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { cdp, userEvent } from "vitest/browser"

import { dragPointer, nextFrame } from "../../../../../../test/browser/pointer"
import { DataTable } from "../../../core/data-table"
import { DataTableDndProvider } from "../../../core/dnd-scope"
import type { DataTableColumnDef } from "../../../core/table-types"
import type {
  DataTableInstance,
  UseDataTableOptions,
} from "../../../core/types"
import { useDataTable } from "../../../core/use-data-table"

afterEach(cleanup)

type Row = { id: string; a: string; b: string; c: string }

const columns: DataTableColumnDef<Row>[] = [
  { accessorKey: "a", header: "Alpha", size: 160 },
  { accessorKey: "b", header: "Bravo", size: 160 },
  { accessorKey: "c", header: "Charlie", size: 160 },
]

const data: Row[] = Array.from({ length: 5 }, (_, i) => ({
  id: `row-${i + 1}`,
  a: `a${i + 1}`,
  b: `b${i + 1}`,
  c: `c${i + 1}`,
}))

let instance: DataTableInstance<Row>
function Table(options: Partial<UseDataTableOptions<Row>>) {
  const table = useDataTable<Row>({
    columns,
    data,
    getRowId: (row) => row.id,
    enablePagination: false,
    ...options,
  })
  // Read by the tests only, never while rendering.
  React.useEffect(() => {
    instance = table
  })
  return <DataTable table={table} />
}

/** A layout that turns right-to-left while the app runs. The table is one of
 *  its children, so React does not render the table again. */
let turnRightToLeft: () => void
function SwitchingLayout({ children }: { children: React.ReactNode }) {
  const [dir, setDir] = React.useState<"ltr" | "rtl">("ltr")
  React.useEffect(() => {
    turnRightToLeft = () => setDir("rtl")
  }, [])
  return (
    <div dir={dir} style={{ width: 700 }}>
      {children}
    </div>
  )
}

const headOf = (label: string) => screen.getByText(label).closest("th")!
const columnGrip = (label: string) =>
  within(headOf(label)).getByRole("button", { name: /reorder column/i })
const groupZones = () => [
  ...document.querySelectorAll<HTMLElement>(
    '[data-slot="data-table-group-zone"]'
  ),
]
const settled = () => new Promise((resolve) => setTimeout(resolve, 300))
/** Long enough for a held drag to scroll the surface to its end, and on. */
const held = () => new Promise((resolve) => setTimeout(resolve, 1200))
const surfaceOf = () =>
  document.querySelector<HTMLElement>('[data-slot="data-table-surface"]')!

const POINTER = {
  bubbles: true,
  cancelable: true,
  pointerId: 1,
  isPrimary: true,
  pointerType: "mouse",
  button: 0,
}

/** Drags the centre of an element to a point of the page and holds it there.
 *  Returns the release. */
async function holdAt(handle: Element, to: { x: number; y: number }) {
  const rect = handle.getBoundingClientRect()
  const x = rect.left + rect.width / 2
  const y = rect.top + rect.height / 2
  handle.dispatchEvent(
    new PointerEvent("pointerdown", {
      ...POINTER,
      buttons: 1,
      clientX: x,
      clientY: y,
    })
  )
  await nextFrame()
  for (let i = 1; i <= 8; i++) {
    document.dispatchEvent(
      new PointerEvent("pointermove", {
        ...POINTER,
        buttons: 1,
        clientX: x + ((to.x - x) * i) / 8,
        clientY: y + ((to.y - y) * i) / 8,
      })
    )
    await nextFrame()
  }
  // Let the other headers finish sliding aside.
  await settled()
  return async () => {
    document.dispatchEvent(
      new PointerEvent("pointerup", {
        ...POINTER,
        clientX: to.x,
        clientY: to.y,
      })
    )
    await nextFrame()
    await nextFrame()
  }
}

const centerOf = (el: Element) => {
  const rect = el.getBoundingClientRect()
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
}

/** Six columns, wider together than the page: the surface scrolls. */
const WIDE = ["Alpha", "Bravo", "Charlie", "Delta", "Echo", "Foxtrot"]
/** The sign of `scrollLeft` at the end of a table. */
const towardsEnd = (dir: "ltr" | "rtl") => (dir === "rtl" ? -1 : 1)
/** Scrolls a surface towards the end of its table as far as it goes, as a
 *  wheel turned during a drag can. */
async function wheelToEnd(surface: HTMLElement, dir: "ltr" | "rtl") {
  surface.scrollBy(towardsEnd(dir) * 5000, 0)
  await nextFrame()
  await nextFrame()
}

/** Header labels of the data columns, in rendered order. */
const headerOrder = (labels = ["Alpha", "Bravo", "Charlie"]) =>
  labels
    .map((label) => ({
      label,
      left: screen.getByText(label).getBoundingClientRect().left,
    }))
    .sort((x, y) => x.left - y.left)
    .map((h) => h.label)

describe("column reordering", () => {
  it("moves a column with a pointer drag", async () => {
    render(<Table enableColumnOrdering />)
    expect(headerOrder()).toEqual(["Alpha", "Bravo", "Charlie"])

    const grip = screen.getAllByRole("button", { name: /reorder column/i })[0]!
    const width = screen.getByText("Alpha").closest("th")!.offsetWidth
    await dragPointer(grip, { dx: width * 1.25 })
    await nextFrame()

    expect(headerOrder()).toEqual(["Bravo", "Alpha", "Charlie"])
  })

  it("moves the whole column with the header while dragging", async () => {
    render(<Table enableColumnOrdering enableStickyFooter />)
    const grip = screen.getAllByRole("button", { name: /reorder column/i })[0]!
    const head = screen.getByText("Alpha").closest("th")!
    const cell = screen.getByText("a3").closest("td")!
    const neighbour = screen.getByText("b3").closest("td")!
    const startCell = cell.getBoundingClientRect().left
    const startNeighbour = neighbour.getBoundingClientRect().left

    const rect = grip.getBoundingClientRect()
    const x = rect.left + rect.width / 2
    const y = rect.top + rect.height / 2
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
        clientX: x,
        clientY: y,
      })
    )
    await nextFrame()
    for (let i = 1; i <= 8; i++) {
      document.dispatchEvent(
        new PointerEvent("pointermove", {
          ...base,
          buttons: 1,
          clientX: x + (head.offsetWidth * 1.25 * i) / 8,
          clientY: y,
        })
      )
      await nextFrame()
    }
    // Let the neighbour's shift animation finish.
    await new Promise((resolve) => setTimeout(resolve, 300))

    // Mid-drag: the body cell moved as far as its header did, and the
    // neighbouring column moved aside.
    const headNow = screen.getByText("Alpha").closest("th")!
    const cellNow = screen.getByText("a3").closest("td")!
    expect(
      Math.abs(
        cellNow.getBoundingClientRect().left -
          headNow.getBoundingClientRect().left
      )
    ).toBeLessThan(2)
    expect(cellNow.getBoundingClientRect().left - startCell).toBeGreaterThan(50)
    expect(neighbour.getBoundingClientRect().left).toBeLessThan(startNeighbour)

    document.dispatchEvent(
      new PointerEvent("pointerup", {
        ...base,
        buttons: 0,
        clientX: x + head.offsetWidth * 1.25,
        clientY: y,
      })
    )
    await nextFrame()
    await nextFrame()
    // After the drop the cells sit in their new places with no offset left.
    expect(headerOrder()).toEqual(["Bravo", "Alpha", "Charlie"])
    expect(
      Math.abs(
        screen.getByText("a3").closest("td")!.getBoundingClientRect().left -
          screen.getByText("Alpha").closest("th")!.getBoundingClientRect().left
      )
    ).toBeLessThan(2)
  })

  it("moves a column with the keyboard", async () => {
    render(<Table enableColumnOrdering />)
    const grip = screen.getAllByRole("button", { name: /reorder column/i })[0]!
    grip.focus()
    await userEvent.keyboard("[Space]")
    await userEvent.keyboard("[ArrowRight]")
    await userEvent.keyboard("[Space]")
    await nextFrame()

    expect(headerOrder()).toEqual(["Bravo", "Alpha", "Charlie"])
  })

  it("keeps a pinned header above the headers scrolling under it", () => {
    render(
      <Table
        enableColumnOrdering
        enableColumnPinning
        initialState={{ columnPinning: { left: ["a"] } }}
      />
    )
    const pinned = screen.getByText("Alpha").closest("th")!
    const other = screen.getByText("Bravo").closest("th")!
    expect(getComputedStyle(pinned).position).toBe("sticky")
    expect(Number(getComputedStyle(pinned).zIndex)).toBeGreaterThan(
      Number(getComputedStyle(other).zIndex) || 0
    )
  })

  it("moves a column missing from the column order", async () => {
    render(
      <Table enableColumnOrdering initialState={{ columnOrder: ["a", "b"] }} />
    )
    await dragPointer(columnGrip("Charlie"), {
      dx: -headOf("Charlie").offsetWidth,
    })
    await nextFrame()
    expect(headerOrder()).toEqual(["Alpha", "Charlie", "Bravo"])
  })

  it.each([false, true])(
    "keeps a pinned column in place while others are sorted (virtualized: %s)",
    async (enableColumnVirtualization) => {
      render(
        <Table
          enableColumnOrdering
          enableColumnPinning
          enableColumnVirtualization={enableColumnVirtualization}
          initialState={{ columnPinning: { left: ["b"] } }}
        />
      )
      await nextFrame()
      expect(headerOrder()).toEqual(["Bravo", "Alpha", "Charlie"])
      const left = (label: string) => headOf(label).getBoundingClientRect().left
      const pinned = left("Bravo")
      const neighbour = left("Charlie")
      const width = headOf("Alpha").offsetWidth
      const grip = centerOf(columnGrip("Alpha"))
      const release = await holdAt(columnGrip("Alpha"), {
        x: grip.x + width,
        y: grip.y,
      })
      expect(left("Bravo")).toBeCloseTo(pinned, 0)
      expect(left("Charlie")).toBeCloseTo(neighbour - width, 0)
      await release()
      expect(headerOrder()).toEqual(["Bravo", "Charlie", "Alpha"])
    }
  )

  it("leaves the order alone after a drop on a pinned column", async () => {
    render(
      <Table
        enableColumnOrdering
        enableColumnPinning
        initialState={{ columnPinning: { left: ["b"] } }}
      />
    )
    await nextFrame()
    const alpha = headOf("Alpha").getBoundingClientRect().left
    const from = headOf("Charlie").getBoundingClientRect().left
    const release = await holdAt(
      columnGrip("Charlie"),
      centerOf(headOf("Bravo"))
    )
    // The dragged header still follows the pointer; the others stay.
    expect(headOf("Charlie").getBoundingClientRect().left).toBeLessThan(
      from - 100
    )
    expect(headOf("Alpha").getBoundingClientRect().left).toBeCloseTo(alpha, 0)
    await release()
    expect(headerOrder()).toEqual(["Bravo", "Alpha", "Charlie"])
    expect(instance.getState().columnOrder).toEqual([])
  })

  // The middle of the dragged header is then past the pinned column, off the
  // table: held by the grip on its inner side, or wider than the pinned one.
  it.each<{ side: "left" | "right"; order: string[]; at: number }>([
    { side: "left", order: ["Alpha", "Bravo", "Charlie", "Delta"], at: 0.2 },
    { side: "right", order: ["Delta", "Bravo", "Charlie", "Alpha"], at: 0.8 },
  ])(
    "leaves the order alone after a drop on the outer end of a column pinned to the $side",
    async ({ side, order, at }) => {
      const byLabel: Record<string, DataTableColumnDef<Row>> = {
        Alpha: { ...columns[0]!, size: 150 },
        Bravo: columns[1]!,
        Charlie: columns[2]!,
        Delta: {
          id: "d",
          accessorFn: (row) => row.c,
          header: "Delta",
          size: 350,
          // The grip is on the side of the table's middle.
          meta: { align: side === "left" ? "right" : "left" },
        },
      }
      render(
        <Table
          columns={order.map((label) => byLabel[label]!)}
          enableColumnOrdering
          enableColumnPinning
          initialState={{ columnPinning: { [side]: ["a"] } }}
        />
      )
      await nextFrame()
      const pinned = headOf("Alpha").getBoundingClientRect()
      const release = await holdAt(columnGrip("Delta"), {
        x: pinned.left + pinned.width * at,
        y: centerOf(headOf("Alpha")).y,
      })
      const middle = centerOf(headOf("Delta")).x
      if (side === "left") expect(middle).toBeLessThan(pinned.left)
      else expect(middle).toBeGreaterThan(pinned.right)
      await release()
      expect(headerOrder(order)).toEqual(order)
    }
  )

  // The drag scrolls the surface while the pointer is near its edge, and a
  // header dragged past the end of the table widens what the surface can
  // scroll to. The table must stay: its end carries the columns pinned there.
  it.each<{ dir: "ltr" | "rtl"; side: "left" | "right" }>([
    { dir: "ltr", side: "right" },
    { dir: "ltr", side: "left" },
    { dir: "rtl", side: "right" },
    { dir: "rtl", side: "left" },
  ])(
    "holds a column over one pinned to the $side for as long as the pointer stays, in a table that scrolls ($dir)",
    async ({ dir, side }) => {
      render(
        <div dir={dir}>
          <Table
            columns={WIDE.map((header, index) => ({
              id: header[0]!.toLowerCase(),
              accessorFn: (row) => row.a,
              header,
              size: index === 0 ? 160 : 300,
            }))}
            enableColumnOrdering
            enableColumnPinning
            initialState={{ columnPinning: { [side]: ["a"] } }}
          />
        </div>
      )
      await nextFrame()
      const surface = surfaceOf()
      const end = (surface.scrollWidth - surface.clientWidth) * towardsEnd(dir)
      expect(Math.abs(end)).toBeGreaterThan(300)
      // The drag scrolls the surface towards the pinned column: to the end of
      // the table, or back to its start from there.
      const atEnd = side === "right"
      if (!atEnd) {
        surface.scrollLeft = end
        await nextFrame()
      }
      const pinnedLeft = () => headOf("Alpha").getBoundingClientRect().left
      const before = pinnedLeft()
      const release = await holdAt(
        columnGrip(atEnd ? "Bravo" : "Foxtrot"),
        centerOf(headOf("Alpha"))
      )
      await held()
      expect(pinnedLeft()).toBeCloseTo(before, 0)
      if (atEnd) {
        // Left-to-right, the drag has scrolled the surface to the end of the
        // table by now (dnd-kit does not scroll a right-to-left one that way).
        // A wheel takes it there too, and no further.
        if (dir === "ltr") expect(surface.scrollLeft).toBeCloseTo(end, 0)
        await wheelToEnd(surface, dir)
        expect(pinnedLeft()).toBeCloseTo(before, 0)
      }
      expect(surface.scrollLeft).toBeCloseTo(atEnd ? end : 0, 0)
      await release()
      expect(instance.getState().columnOrder).toEqual([])
      const drawn = atEnd ? [...WIDE.slice(1), "Alpha"] : WIDE
      expect(headerOrder(WIDE)).toEqual(
        dir === "rtl" ? [...drawn].reverse() : drawn
      )
    }
  )

  it.each(["ltr", "rtl"] as const)(
    "holds a column over one pinned to the end of a table that fits its surface (%s)",
    async (dir) => {
      render(
        <div dir={dir}>
          <Table
            enableColumnOrdering
            enableColumnPinning
            initialState={{ columnPinning: { right: ["a"] } }}
          />
        </div>
      )
      await nextFrame()
      const surface = surfaceOf()
      expect(surface.scrollWidth).toBe(surface.clientWidth)
      const pinned = headOf("Alpha").getBoundingClientRect()
      const release = await holdAt(
        columnGrip("Bravo"),
        centerOf(headOf("Alpha"))
      )
      // The dragged header hangs over the end of the table.
      const dragged = headOf("Bravo").getBoundingClientRect()
      expect(
        dir === "rtl"
          ? pinned.left - dragged.left
          : dragged.right - pinned.right
      ).toBeGreaterThan(0)
      await held()
      expect(headOf("Alpha").getBoundingClientRect().left).toBeCloseTo(
        pinned.left,
        0
      )
      await wheelToEnd(surface, dir)
      expect(headOf("Alpha").getBoundingClientRect().left).toBeCloseTo(
        pinned.left,
        0
      )
      expect(surface.scrollLeft).toBe(0)
      await release()
      expect(instance.getState().columnOrder).toEqual([])
      expect(headerOrder()).toEqual(
        dir === "rtl"
          ? ["Alpha", "Charlie", "Bravo"]
          : ["Bravo", "Charlie", "Alpha"]
      )
    }
  )

  it.each(["ltr", "rtl"] as const)(
    "scrolls the surface to the end of the table, and no further, under a column held at an edge with no pinned column (%s)",
    async (dir) => {
      render(
        <div dir={dir}>
          <Table
            columns={WIDE.map((header) => ({
              id: header[0]!.toLowerCase(),
              accessorFn: (row) => row.a,
              header,
              size: 300,
            }))}
            enableColumnOrdering
          />
        </div>
      )
      await nextFrame()
      const surface = surfaceOf()
      const end = (surface.scrollWidth - surface.clientWidth) * towardsEnd(dir)
      expect(Math.abs(end)).toBeGreaterThan(300)
      const { left, right } = surface.getBoundingClientRect()
      const release = await holdAt(columnGrip("Alpha"), {
        x: dir === "rtl" ? left + 40 : right - 40,
        y: centerOf(columnGrip("Alpha")).y,
      })
      await held()
      // Left-to-right, the drag has scrolled the surface there by itself
      // (dnd-kit does not scroll a right-to-left one towards its end).
      if (dir === "ltr") expect(surface.scrollLeft).toBeCloseTo(end, 0)
      await wheelToEnd(surface, dir)
      expect(surface.scrollLeft).toBeCloseTo(end, 0)
      await release()
      expect(instance.getState().columnOrder).toEqual([
        "b",
        "c",
        "d",
        "e",
        "f",
        "a",
      ])
    }
  )

  it("keeps a column drawn past the end of a table narrower than its surface", async () => {
    render(<Table enableColumnOrdering layoutMode="grid-no-grow" />)
    await nextFrame()
    const surface = surfaceOf()
    const end = headOf("Charlie").getBoundingClientRect().right
    const grip = centerOf(columnGrip("Alpha"))
    const release = await holdAt(columnGrip("Alpha"), {
      x: end + 200,
      y: grip.y,
    })
    const dragged = headOf("Alpha")
    expect(dragged.getBoundingClientRect().left).toBeGreaterThan(end)
    const { x, y } = centerOf(dragged)
    expect(document.elementFromPoint(x, y)?.closest("th")).toBe(dragged)
    expect(surface.scrollWidth).toBe(surface.clientWidth)
    await release()
    expect(headerOrder()).toEqual(["Bravo", "Charlie", "Alpha"])
  })

  // The grip follows the label, so a wide column is held far from its centre:
  // the pointer is over the pinned column while the header is still beside it.
  it.each<{
    side: "left" | "right"
    order: string[]
    dropped: string[]
  }>([
    {
      side: "left",
      order: ["Alpha", "Bravo", "Charlie", "Delta"],
      dropped: ["Alpha", "Delta", "Bravo", "Charlie"],
    },
    {
      side: "right",
      order: ["Delta", "Bravo", "Charlie", "Alpha"],
      dropped: ["Bravo", "Charlie", "Delta", "Alpha"],
    },
  ])(
    "drops a wide column next to a column pinned to the $side",
    async ({ side, order, dropped }) => {
      const byLabel: Record<string, DataTableColumnDef<Row>> = {
        Alpha: { ...columns[0]!, size: 180 },
        Bravo: { ...columns[1]!, size: 100 },
        Charlie: { ...columns[2]!, size: 100 },
        Delta: {
          id: "d",
          accessorFn: (row) => row.c,
          header: "Delta",
          size: 480,
          meta: { align: side },
        },
      }
      render(
        <Table
          columns={order.map((label) => byLabel[label]!)}
          enableColumnOrdering
          enableColumnPinning
          initialState={{ columnPinning: { [side]: ["a"] } }}
        />
      )
      await nextFrame()
      expect(headerOrder(order)).toEqual(order)

      // Drag the wide header until it is centred over the column next to the
      // pinned one.
      const neighbour = side === "left" ? "Bravo" : "Charlie"
      const dx = centerOf(headOf(neighbour)).x - centerOf(headOf("Delta")).x
      const pointer = centerOf(columnGrip("Delta")).x + dx
      const pinned = headOf("Alpha").getBoundingClientRect()
      expect(pointer).toBeGreaterThan(pinned.left)
      expect(pointer).toBeLessThan(pinned.right)

      await dragPointer(columnGrip("Delta"), { dx })
      await nextFrame()
      expect(headerOrder(order)).toEqual(dropped)
    }
  )

  it.each<{
    side: "left" | "right"
    order: string[]
    dropped: string[]
  }>([
    {
      side: "left",
      order: ["Alpha", "Bravo", "Charlie", "Delta"],
      dropped: ["Alpha", "Delta", "Bravo", "Charlie"],
    },
    {
      side: "right",
      order: ["Delta", "Bravo", "Charlie", "Alpha"],
      dropped: ["Bravo", "Charlie", "Delta", "Alpha"],
    },
  ])(
    "drops a wide column held by its far end on the column next to one pinned to the $side",
    async ({ side, order, dropped }) => {
      const byLabel: Record<string, DataTableColumnDef<Row>> = {
        Alpha: { ...columns[0]!, size: 180 },
        Bravo: { ...columns[1]!, size: 100 },
        Charlie: { ...columns[2]!, size: 100 },
        Delta: {
          id: "d",
          accessorFn: (row) => row.c,
          header: "Delta",
          size: 480,
          // The label and the grip are at the end away from the pinned column.
          meta: { align: side === "left" ? "right" : "left" },
        },
      }
      render(
        <Table
          columns={order.map((label) => byLabel[label]!)}
          enableColumnOrdering
          enableColumnPinning
          initialState={{ columnPinning: { [side]: ["a"] } }}
        />
      )
      await nextFrame()
      expect(headerOrder(order)).toEqual(order)

      // Let go with the pointer in the middle of the column next to the
      // pinned one.
      const neighbour = side === "left" ? "Bravo" : "Charlie"
      const dx = centerOf(headOf(neighbour)).x - centerOf(columnGrip("Delta")).x
      await dragPointer(columnGrip("Delta"), { dx })
      await nextFrame()
      expect(headerOrder(order)).toEqual(dropped)
    }
  )

  // A table that does not grow can end before the middle of its surface: the
  // column pinned to its end is then nearer the surface's other edge.
  it.each<{
    dir: "ltr" | "rtl"
    middle: "beside" | "past"
    align: "left" | "right"
    at: number
    dropped: string[]
  }>([
    {
      dir: "ltr",
      middle: "beside",
      align: "right",
      at: 0.25,
      dropped: ["Bravo", "Delta", "Alpha"],
    },
    {
      dir: "ltr",
      middle: "past",
      align: "left",
      at: 0.75,
      dropped: ["Delta", "Bravo", "Alpha"],
    },
    {
      dir: "rtl",
      middle: "beside",
      align: "right",
      at: 0.75,
      dropped: ["Alpha", "Delta", "Bravo"],
    },
    {
      dir: "rtl",
      middle: "past",
      align: "left",
      at: 0.25,
      dropped: ["Alpha", "Bravo", "Delta"],
    },
  ])(
    "goes by the middle of a header $middle the pinned column in a table narrower than its surface ($dir)",
    async ({ dir, middle, align, at, dropped }) => {
      const order = ["Delta", "Bravo", "Alpha"]
      render(
        <div dir={dir} style={{ width: 1250 }}>
          <Table
            columns={[
              {
                id: "d",
                accessorFn: (row) => row.c,
                header: "Delta",
                size: 300,
                // The label and the grip are at the end of the header that is
                // near the pinned column, or at the one away from it.
                meta: { align },
              },
              { ...columns[1]!, size: 100 },
              { ...columns[0]!, size: 100 },
            ]}
            enableColumnOrdering
            enableColumnPinning
            layoutMode="grid-no-grow"
            initialState={{ columnPinning: { right: ["a"] } }}
          />
        </div>
      )
      await nextFrame()
      const rtl = dir === "rtl"
      const surface = document
        .querySelector('[data-slot="data-table-surface"]')!
        .getBoundingClientRect()
      const pinned = headOf("Alpha").getBoundingClientRect()
      const toStart = rtl
        ? surface.right - pinned.right
        : pinned.left - surface.left
      const toEnd = rtl
        ? pinned.left - surface.left
        : surface.right - pinned.right
      expect(toStart).toBeLessThan(toEnd)

      const release = await holdAt(columnGrip("Delta"), {
        x: pinned.left + pinned.width * at,
        y: centerOf(headOf("Alpha")).y,
      })
      // Towards the end of the table: past the pinned column when positive.
      const { x } = centerOf(headOf("Delta"))
      if (middle === "past") {
        expect(rtl ? pinned.left - x : x - pinned.right).toBeGreaterThan(0)
      } else {
        expect(rtl ? x - pinned.right : pinned.left - x).toBeGreaterThan(0)
      }
      await release()
      expect(headerOrder(order)).toEqual(dropped)
    }
  )

  it.each<{
    middle: "beside" | "past"
    align: "left" | "right"
    at: number
    dropped: string[]
  }>([
    {
      middle: "beside",
      align: "right",
      at: 0.75,
      dropped: ["Alpha", "Delta", "Bravo"],
    },
    {
      middle: "past",
      align: "left",
      at: 0.25,
      dropped: ["Alpha", "Bravo", "Delta"],
    },
  ])(
    "goes by the middle of a header $middle the pinned column once the page has turned right-to-left",
    async ({ middle, align, at, dropped }) => {
      const order = ["Delta", "Bravo", "Alpha"]
      render(
        <SwitchingLayout>
          <Table
            columns={[
              {
                id: "d",
                accessorFn: (row) => row.c,
                header: "Delta",
                size: 300,
                meta: { align },
              },
              { ...columns[1]!, size: 100 },
              { ...columns[0]!, size: 100 },
            ]}
            enableColumnOrdering
            enableColumnPinning
            layoutMode="grid-no-grow"
            initialState={{ columnPinning: { right: ["a"] } }}
          />
        </SwitchingLayout>
      )
      await nextFrame()
      expect(headerOrder(order)).toEqual(order)
      act(() => turnRightToLeft())
      await nextFrame()
      // The column pinned to the end is on the left now.
      expect(headerOrder(order)).toEqual(["Alpha", "Bravo", "Delta"])

      const pinned = headOf("Alpha").getBoundingClientRect()
      const release = await holdAt(columnGrip("Delta"), {
        x: pinned.left + pinned.width * at,
        y: centerOf(headOf("Alpha")).y,
      })
      const { x } = centerOf(headOf("Delta"))
      if (middle === "past") expect(x).toBeLessThan(pinned.left)
      else expect(x).toBeGreaterThan(pinned.right)
      await release()
      expect(headerOrder(order)).toEqual(dropped)
    }
  )

  it("does not move a column onto a pinned one with the keyboard", async () => {
    render(
      <Table
        enableColumnOrdering
        enableColumnPinning
        initialState={{ columnPinning: { left: ["b"] } }}
      />
    )
    await nextFrame()
    columnGrip("Alpha").focus()
    await userEvent.keyboard("[Space]")
    await userEvent.keyboard("[ArrowLeft]")
    await userEvent.keyboard("[Space]")
    await nextFrame()
    expect(instance.getState().columnOrder).toEqual([])

    // One press to the right still takes it to the next column.
    columnGrip("Alpha").focus()
    await userEvent.keyboard("[Space]")
    await userEvent.keyboard("[ArrowLeft]")
    await userEvent.keyboard("[ArrowRight]")
    await userEvent.keyboard("[Space]")
    await nextFrame()
    expect(headerOrder()).toEqual(["Bravo", "Charlie", "Alpha"])
  })

  it("sorts the columns under group headers next to a pinned one", async () => {
    render(
      <Table
        columns={[
          { id: "group", header: "Group", columns: columns.slice(0, 2) },
          columns[2]!,
        ]}
        enableColumnOrdering
        enableColumnPinning
        initialState={{ columnPinning: { left: ["c"] } }}
      />
    )
    await nextFrame()
    expect(headerOrder()).toEqual(["Charlie", "Alpha", "Bravo"])
    const width = headOf("Alpha").offsetWidth
    await dragPointer(columnGrip("Alpha"), { dx: width * 0.7 })
    await nextFrame()
    expect(headerOrder()).toEqual(["Charlie", "Bravo", "Alpha"])
  })
})

describe("column groups", () => {
  it.each([0.6, 0.7])(
    "moves a column as soon as in a table without groups (%f of its width)",
    async (fraction) => {
      const leaves = columns.slice(0, 2)
      for (const shown of [
        leaves,
        [{ id: "group", header: "Group", columns: leaves }],
      ]) {
        const { unmount } = render(
          <div style={{ width: 700 }}>
            <Table columns={shown} enableColumnOrdering />
          </div>
        )
        await nextFrame()
        await dragPointer(columnGrip("Alpha"), {
          dx: headOf("Alpha").offsetWidth * fraction,
        })
        await nextFrame()
        expect(instance.getState().columnOrder).toEqual(["b", "a"])
        unmount()
      }
    }
  )
})

describe("a row with the id of a column", () => {
  const sameIds = data.map((row, i) => ({
    ...row,
    id: ["a", "b"][i] ?? row.id,
  }))
  const dragged = () =>
    [...document.querySelectorAll("[data-dragging]")].map((el) => el.tagName)

  it.each([false, true])(
    "is left alone while the column is dragged (in a provider: %s)",
    async (inProvider) => {
      const table = (
        <Table data={sameIds} enableColumnOrdering enableRowOrdering />
      )
      render(
        inProvider ? (
          <DataTableDndProvider>{table}</DataTableDndProvider>
        ) : (
          table
        )
      )
      const release = await holdAt(
        columnGrip("Alpha"),
        centerOf(headOf("Bravo"))
      )
      expect(dragged()).toEqual(["TH"])
      await release()
      expect(headerOrder()).toEqual(["Bravo", "Alpha", "Charlie"])
    }
  )

  it("is dragged without the column", async () => {
    const onRowOrderChange = vi.fn()
    render(
      <Table
        data={sameIds}
        enableColumnOrdering
        enableRowOrdering
        onRowOrderChange={onRowOrderChange}
      />
    )
    const rowOf = (id: string) =>
      document.querySelector(`tr[data-row-id="${id}"]`)!
    const release = await holdAt(
      within(rowOf("a") as HTMLElement).getByRole("button", {
        name: /reorder row/i,
      }),
      centerOf(rowOf("b"))
    )
    expect(dragged()).toEqual(["TR"])
    await release()
    expect(onRowOrderChange.mock.calls).toEqual([["a", "b"]])
  })
})

describe("dragging without animations", () => {
  const reduceMotion = (value: string) =>
    cdp().send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value }],
    })

  const expectNoSlide = async (options: Partial<UseDataTableOptions<Row>>) => {
    render(<Table enableColumnOrdering enableRowOrdering {...options} />)
    await nextFrame()
    const row = screen.getByText("b2").closest("tr")!
    const top = row.getBoundingClientRect().top
    let release = await holdAt(columnGrip("Alpha"), centerOf(headOf("Bravo")))
    const head = headOf("Bravo")
    expect(head.style.transform).not.toBe("")
    expect(head.style.transition).toBe("")
    expect(getComputedStyle(row.cells[2]!).transitionDuration).toBe("0s")
    await release()

    const handles = screen.getAllByRole("button", { name: /reorder row/i })
    release = await holdAt(handles[0]!, centerOf(row))
    expect(row.getBoundingClientRect().top).toBeLessThan(top)
    expect(row.style.transition).toBe("")
    await release()
  }

  it("moves the other columns and rows at once with animations off", () =>
    expectNoSlide({ enableAnimations: false }))

  it("moves the other columns and rows at once under reduced motion", async () => {
    await reduceMotion("reduce")
    try {
      await expectNoSlide({})
    } finally {
      await reduceMotion("")
    }
  })
})

describe("turning row ordering on while a row has the focus", () => {
  const cellOf = (text: string) => screen.getByText(text).closest("td")!

  it.each([true, false])(
    "keeps it on the same control (keyboard navigation: %s)",
    async (enableKeyboardNavigation) => {
      const options = { enableEditing: true, enableKeyboardNavigation }
      const { rerender } = render(<Table {...options} />, {
        reactStrictMode: true,
      })
      screen.getByText("b3").closest("button")!.focus()
      rerender(<Table {...options} enableRowOrdering />)
      await nextFrame()
      expect(document.activeElement).toBe(
        screen.getByText("b3").closest("button")
      )
    }
  )

  it("keeps it on the same cell, from where the keys go on", async () => {
    const { rerender } = render(<Table />)
    cellOf("b3").focus()
    rerender(<Table enableRowOrdering />)
    await nextFrame()
    expect(document.activeElement).toBe(cellOf("b3"))
    await userEvent.keyboard("[ArrowRight]")
    expect(document.activeElement).toBe(cellOf("c3"))
  })

  it("leaves a focus outside the rows alone", async () => {
    const ui = (options: Partial<UseDataTableOptions<Row>>) => (
      <>
        <button type="button">Outside</button>
        <Table {...options} />
      </>
    )
    const { rerender } = render(ui({}))
    const outside = screen.getByRole("button", { name: "Outside" })
    outside.focus()
    rerender(ui({ enableRowOrdering: true }))
    await nextFrame()
    expect(document.activeElement).toBe(outside)
  })
})

describe("grouping by dragging a column", () => {
  it.each([0, 1])(
    "takes the drop in each of two zones and highlights only that one (%i)",
    async (index) => {
      render(<Table enableGrouping positionToolbarDropZone="both" />)
      await nextFrame()
      expect(groupZones()).toHaveLength(2)
      const release = await holdAt(
        columnGrip("Bravo"),
        centerOf(groupZones()[index]!)
      )
      expect(
        groupZones().map((zone) => zone.classList.contains("border-primary"))
      ).toEqual([index === 0, index === 1])
      await release()
      expect(instance.getState().grouping).toEqual(["b"])
    }
  )

  it("ignores a column that cannot be grouped", async () => {
    render(
      <Table
        columns={[
          columns[0]!,
          { ...columns[1]!, enableGrouping: false },
          columns[2]!,
        ]}
        enableGrouping
        enableColumnOrdering
      />
    )
    await nextFrame()
    const release = await holdAt(
      columnGrip("Bravo"),
      centerOf(groupZones()[0]!)
    )
    const live = document.querySelector("[id^=DndLiveRegion]")!
    expect(groupZones()[0]!.className).not.toContain("border-primary")
    expect(live.textContent).not.toMatch(/group/i)
    await release()
    expect(live.textContent).not.toMatch(/group/i)
    expect(instance.getState().grouping).toEqual([])
  })
})

describe("row reordering", () => {
  it("reports the moved row after a pointer drag", async () => {
    const onRowOrderChange = vi.fn()
    render(<Table enableRowOrdering onRowOrderChange={onRowOrderChange} />)
    const handle = screen.getAllByRole("button", { name: /reorder row/i })[0]!
    const height = handle.closest("tr")!.offsetHeight
    await dragPointer(handle, { dx: 0, dy: height * 2.5 })

    expect(onRowOrderChange).toHaveBeenCalledTimes(1)
    expect(onRowOrderChange.mock.calls[0]![0]).toBe("row-1")
    expect(onRowOrderChange.mock.calls[0]![1]).toBe("row-3")
  })

  it("gives no handle to a row the function refuses, which stays a drop target", async () => {
    const onRowOrderChange = vi.fn()
    render(
      <Table
        enableRowOrdering={(row) => row.id !== "row-4"}
        onRowOrderChange={onRowOrderChange}
      />
    )
    const handles = screen.getAllByRole("button", { name: /reorder row/i })
    expect(handles).toHaveLength(4)

    const height = handles[0]!.closest("tr")!.offsetHeight
    await dragPointer(handles[0]!, { dx: 0, dy: height * 3 })

    expect(onRowOrderChange).toHaveBeenCalledWith("row-1", "row-4")
  })

  it("reports the moved row after a keyboard move", async () => {
    const onRowOrderChange = vi.fn()
    render(<Table enableRowOrdering onRowOrderChange={onRowOrderChange} />)
    const handle = screen.getAllByRole("button", { name: /reorder row/i })[0]!
    handle.focus()
    await userEvent.keyboard("[Space]")
    await userEvent.keyboard("[ArrowDown]")
    await userEvent.keyboard("[Space]")
    await nextFrame()

    expect(onRowOrderChange).toHaveBeenCalledTimes(1)
    expect(onRowOrderChange.mock.calls[0]![0]).toBe("row-1")
    expect(onRowOrderChange.mock.calls[0]![1]).toBe("row-2")
  })

  describe("with grouped rows", () => {
    // Two groups: a1 with rows 1 and 2, a2 with rows 3 and 4.
    const grouped = ["a1", "a1", "a2", "a2"].map((a, i) => ({
      ...data[i]!,
      a,
    }))
    const setup = () => {
      const onRowOrderChange = vi.fn()
      render(
        <Table
          data={grouped}
          enableGrouping
          enableRowOrdering
          onRowOrderChange={onRowOrderChange}
          initialState={{ grouping: ["a"], expanded: true }}
        />
      )
      return onRowOrderChange
    }
    const rowEl = (id: string) =>
      document.querySelector<HTMLElement>(`tr[data-row-id="${id}"]`)!
    const rowGrip = (id: string) =>
      within(rowEl(id)).getByRole("button", { name: /reorder row/i })
    const dragOnto = async (id: string, target: string) => {
      const distance =
        rowEl(target).getBoundingClientRect().top -
        rowEl(id).getBoundingClientRect().top
      await dragPointer(rowGrip(id), { dx: 0, dy: distance })
      await nextFrame()
    }

    it("reports a row of the data when dropped on a group header", async () => {
      const onRowOrderChange = setup()
      await nextFrame()
      await dragOnto("row-1", "a:a2")
      expect(onRowOrderChange).toHaveBeenCalledTimes(1)
      expect(["row-2", "row-3"]).toContain(onRowOrderChange.mock.calls[0]![1])
    })

    it("moves a row past a group header with the pointer", async () => {
      const onRowOrderChange = setup()
      await nextFrame()
      await dragOnto("row-1", "row-4")
      expect(onRowOrderChange.mock.calls).toEqual([["row-1", "row-4"]])
    })

    it("steps over a group header with the keyboard", async () => {
      const onRowOrderChange = setup()
      await nextFrame()
      rowGrip("row-2").focus()
      await userEvent.keyboard("[Space]")
      await userEvent.keyboard("[ArrowDown]")
      await userEvent.keyboard("[Space]")
      await nextFrame()
      expect(onRowOrderChange.mock.calls).toEqual([["row-2", "row-3"]])
    })
  })
})
