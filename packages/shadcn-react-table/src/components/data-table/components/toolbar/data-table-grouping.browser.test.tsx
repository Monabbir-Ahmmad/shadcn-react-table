import { act, cleanup, render, screen, within } from "@testing-library/react"
import * as React from "react"
import { afterEach, describe, expect, it } from "vitest"
import { userEvent } from "vitest/browser"

import { dragPointer, nextFrame } from "../../../../../test/browser/pointer"
import { DataTable } from "../../core/data-table"
import { DataTableDndProvider } from "../../core/dnd-scope"
import { DataTableProvider } from "../../core/table-context"
import type { DataTableColumnDef } from "../../core/table-types"
import type { DataTableInstance, UseDataTableOptions } from "../../core/types"
import { useDataTable } from "../../core/use-data-table"
import { DataTableDropToGroupZone } from "./data-table-grouping"
import { DataTableToolbar } from "./data-table-toolbar"

afterEach(cleanup)

type Row = { id: string; a: string; b: string; c: string }
type Options = Partial<UseDataTableOptions<Row>>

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

/** Where the app draws the zone. */
const layouts = [
  "next to the table",
  "under the table",
  "next to the table in a DataTableDndProvider",
  "in renderTopToolbar",
  "in the table's top toolbar",
  "in a DataTableToolbar that the app places",
] as const
type Layout = (typeof layouts)[number]

const instances = new Map<string, DataTableInstance<Row>>()

/** A table with a group zone that the app draws: `data-testid="placed"`
 *  holds it. The table draws no zone of its own unless `options` say so. */
function Layout({
  layout,
  label = "Table",
  width = 560,
  zone: zoneProps,
  ...options
}: Options & {
  layout: Layout
  label?: string
  width?: number
  zone?: { leaving?: boolean }
}) {
  const zone = (t: DataTableInstance<Row>) => (
    <div data-testid="placed">
      <DataTableDropToGroupZone table={t} {...zoneProps} />
    </div>
  )
  const table = useDataTable<Row>({
    columns,
    data,
    getRowId: (row) => row.id,
    enablePagination: false,
    enableGrouping: true,
    positionToolbarDropZone: "none",
    enableTopToolbar: layout === "in the table's top toolbar",
    enableToolbarInternalActions: false,
    ...(layout === "in renderTopToolbar" && {
      renderTopToolbar: ({ table }) => zone(table),
    }),
    ...((layout === "in the table's top toolbar" ||
      layout === "in a DataTableToolbar that the app places") && {
      renderTopToolbarCustomActions: ({ table }) => zone(table),
    }),
    ...options,
  })
  // Read by the tests only, never while rendering.
  React.useEffect(() => {
    instances.set(label, table)
  })
  const isBeside =
    layout === "next to the table" ||
    layout === "next to the table in a DataTableDndProvider"
  return (
    <section aria-label={label} style={{ width }}>
      <DataTableProvider table={table}>
        {isBeside && zone(table)}
        {layout === "in a DataTableToolbar that the app places" && (
          <DataTableToolbar table={table} />
        )}
        <DataTable table={table} />
        {layout === "under the table" && zone(table)}
      </DataTableProvider>
    </section>
  )
}

/** A table without a zone of the app. */
function Plain({ width, ...options }: Options & { width: number }) {
  const table = useDataTable<Row>({
    columns,
    data,
    getRowId: (row) => row.id,
    enablePagination: false,
    enableGrouping: true,
    ...options,
  })
  // Read by the tests only, never while rendering.
  React.useEffect(() => {
    instances.set("Table", table)
  })
  return (
    <section aria-label="Table" style={{ width }}>
      <DataTable table={table} />
    </section>
  )
}

const tableOf = (label = "Table") => instances.get(label)!
const section = (label = "Table") =>
  within(screen.getByRole("region", { name: label }))
const columnGrip = (name: string, label?: string) =>
  within(section(label).getByText(name).closest("th")!).getByRole("button", {
    name: /reorder column/i,
  })
const zones = (label = "Table") => [
  ...screen
    .getByRole("region", { name: label })
    .querySelectorAll<HTMLElement>('[data-slot="data-table-group-zone"]'),
]
/** The zone that the app draws. */
const placed = (label?: string) =>
  section(label)
    .getByTestId("placed")
    .querySelector<HTMLElement>('[data-slot="data-table-group-zone"]')!
const isHighlighted = (zone: HTMLElement) =>
  zone.classList.contains("border-primary")
const announced = () =>
  document.querySelector("[id^=DndLiveRegion]")!.textContent

const centerOf = (el: Element) => {
  const rect = el.getBoundingClientRect()
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
}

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
  const { x, y } = centerOf(handle)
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
  // Let the headers finish sliding aside.
  await new Promise((resolve) => setTimeout(resolve, 300))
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

const show = (layout: Layout, options: Options = {}) =>
  layout === "next to the table in a DataTableDndProvider" ? (
    <DataTableDndProvider>
      <Layout layout={layout} {...options} />
    </DataTableDndProvider>
  ) : (
    <Layout layout={layout} {...options} />
  )

describe("a group zone that the app draws", () => {
  describe.each(layouts)("%s", (layout) => {
    it("is highlighted under a dragged column, and groups by it", async () => {
      render(show(layout))
      await nextFrame()
      expect(zones()).toEqual([placed()])
      expect(placed().textContent).toBe("Drag a column here to group by it")

      const release = await holdAt(columnGrip("Bravo"), centerOf(placed()))
      expect(isHighlighted(placed())).toBe(true)
      expect(announced()).toBe("Bravo is over Group by Bravo.")
      await release()
      expect(tableOf().getState().grouping).toEqual(["b"])
      expect(isHighlighted(placed())).toBe(false)
      expect(placed().textContent).toBe("Bravo")
      expect(announced()).toBe("Bravo was dropped on Group by Bravo.")
    })

    it("does not react to a column that cannot be grouped", async () => {
      render(
        show(layout, {
          columns: [
            columns[0]!,
            { ...columns[1]!, enableGrouping: false },
            columns[2]!,
          ],
          enableColumnOrdering: true,
        })
      )
      await nextFrame()
      const release = await holdAt(columnGrip("Bravo"), centerOf(placed()))
      expect(isHighlighted(placed())).toBe(false)
      expect(announced()).not.toMatch(/group/i)
      await release()
      expect(tableOf().getState().grouping).toEqual([])
    })
  })

  it.each(["the app's", "the table's"])(
    "takes the drop next to the table's own zone, and only %s is highlighted",
    async (target) => {
      render(
        <Layout layout="next to the table" positionToolbarDropZone="top" />
      )
      await nextFrame()
      expect(zones()).toHaveLength(2)
      const own = zones().find((zone) => zone !== placed())!
      const under = target === "the app's" ? placed() : own
      const release = await holdAt(columnGrip("Bravo"), centerOf(under))
      expect(zones().filter(isHighlighted)).toEqual([under])
      await release()
      expect(tableOf().getState().grouping).toEqual(["b"])
      expect(zones().filter(isHighlighted)).toEqual([])
    }
  )

  it("never highlights two zones during one drag", async () => {
    render(<Layout layout="next to the table" positionToolbarDropZone="top" />)
    await nextFrame()
    const own = zones().find((zone) => zone !== placed())!
    const from = centerOf(placed())
    const to = centerOf(own)
    const release = await holdAt(columnGrip("Bravo"), from)
    const highlighted: number[] = []
    for (let i = 1; i <= 8; i++) {
      document.dispatchEvent(
        new PointerEvent("pointermove", {
          ...POINTER,
          buttons: 1,
          clientX: from.x + ((to.x - from.x) * i) / 8,
          clientY: from.y + ((to.y - from.y) * i) / 8,
        })
      )
      await nextFrame()
      highlighted.push(zones().filter(isHighlighted).length)
    }
    expect(Math.max(...highlighted)).toBe(1)
    expect(zones().filter(isHighlighted)).toEqual([own])
    await release()
    expect(zones().filter(isHighlighted)).toEqual([])
  })

  it("takes no drop while it is leaving", async () => {
    render(<Layout layout="next to the table" zone={{ leaving: true }} />)
    await nextFrame()
    // Far from the headers: with a zone to drop on, the nearest target
    // would be the zone.
    const release = await holdAt(columnGrip("Bravo"), centerOf(placed()))
    expect(isHighlighted(placed())).toBe(false)
    await release()
    expect(tableOf().getState().grouping).toEqual([])
  })

  it("takes no drop while the app hides it", async () => {
    render(
      // Away from the corner of the page, where a hidden element is measured:
      // the zone would be the only thing above the headers.
      <div className="pt-100 [&_[data-testid=placed]]:hidden">
        <Layout layout="next to the table" />
      </div>
    )
    await nextFrame()
    expect(placed().getBoundingClientRect().width).toBe(0)
    expect(columnGrip("Alpha").getBoundingClientRect().top).toBeGreaterThan(300)
    columnGrip("Alpha").focus()
    await userEvent.keyboard("[Space]")
    await nextFrame()
    await userEvent.keyboard("[ArrowUp]")
    await nextFrame()
    await nextFrame()
    expect(announced()).not.toMatch(/group/i)
    await userEvent.keyboard("[Space]")
    await nextFrame()
    expect(tableOf().getState().grouping).toEqual([])
  })

  describe("in full screen", () => {
    const fullscreen: Options = { initialState: { isFullscreen: true } }

    it("takes no drop behind the table, which covers it", async () => {
      render(
        <Layout
          layout="next to the table"
          width={1000}
          enableColumnOrdering
          {...fullscreen}
        />
      )
      await nextFrame()
      // The header row is now where the zone is on the page.
      const zone = placed().getBoundingClientRect()
      const grip = centerOf(columnGrip("Alpha"))
      const to = {
        x: centerOf(screen.getByText("Bravo").closest("th")!).x + 40,
        y: grip.y,
      }
      for (const point of [grip, to]) {
        expect(point.x).toBeGreaterThan(zone.left)
        expect(point.x).toBeLessThan(zone.right)
        expect(point.y).toBeGreaterThan(zone.top)
        expect(point.y).toBeLessThan(zone.bottom)
      }
      const release = await holdAt(columnGrip("Alpha"), to)
      expect(isHighlighted(placed())).toBe(false)
      expect(announced()).toBe("Alpha is over Bravo.")
      await release()
      expect(tableOf().getState().grouping).toEqual([])
      expect(tableOf().getState().columnOrder.slice(0, 2)).toEqual(["b", "a"])
    })

    it("takes a drop again when the table leaves full screen", async () => {
      render(<Layout layout="next to the table" {...fullscreen} />)
      await nextFrame()
      act(() => tableOf().setIsFullscreen(false))
      await nextFrame()
      const release = await holdAt(columnGrip("Bravo"), centerOf(placed()))
      expect(isHighlighted(placed())).toBe(true)
      await release()
      expect(tableOf().getState().grouping).toEqual(["b"])
    })

    it("takes a drop inside the table", async () => {
      render(<Layout layout="in renderTopToolbar" {...fullscreen} />)
      await nextFrame()
      const release = await holdAt(columnGrip("Bravo"), centerOf(placed()))
      expect(isHighlighted(placed())).toBe(true)
      await release()
      expect(tableOf().getState().grouping).toEqual(["b"])
    })
  })

  it("takes a column again after it is drawn anew", async () => {
    function Toggled() {
      const [shown, setShown] = React.useState(true)
      return (
        <>
          <button onClick={() => setShown((value) => !value)}>Toggle</button>
          {shown && <Layout layout="next to the table" />}
        </>
      )
    }
    render(<Toggled />)
    await nextFrame()
    await userEvent.click(screen.getByRole("button", { name: "Toggle" }))
    await userEvent.click(screen.getByRole("button", { name: "Toggle" }))
    await nextFrame()
    const release = await holdAt(columnGrip("Charlie"), centerOf(placed()))
    expect(isHighlighted(placed())).toBe(true)
    await release()
    expect(tableOf().getState().grouping).toEqual(["c"])
  })

  it("takes only the columns of its own table in a DataTableDndProvider", async () => {
    render(
      <DataTableDndProvider>
        <div style={{ display: "flex", gap: 40 }}>
          <Layout layout="under the table" label="Left" />
          <Layout layout="under the table" label="Right" />
        </div>
      </DataTableDndProvider>
    )
    await nextFrame()
    const release = await holdAt(
      columnGrip("Bravo", "Left"),
      centerOf(placed("Right"))
    )
    expect(isHighlighted(placed("Right"))).toBe(false)
    await release()
    expect(tableOf("Right").getState().grouping).toEqual([])

    const drop = await holdAt(
      columnGrip("Charlie", "Right"),
      centerOf(placed("Right"))
    )
    expect(zones("Left").filter(isHighlighted)).toEqual([])
    expect(isHighlighted(placed("Right"))).toBe(true)
    await drop()
    expect(tableOf("Right").getState().grouping).toEqual(["c"])
    expect(tableOf("Left").getState().grouping).toEqual([])
  })

  // The keyboard moves a column to the nearest target in the arrow's
  // direction, as it does to the zone that the table draws at its bottom.
  it.each([
    ["the zone that the app draws", "under the table", "none"],
    ["the zone that the table draws", "in renderTopToolbar", "bottom"],
  ] as const)(
    "groups by a column moved down with the keyboard onto %s",
    async (_, layout, positionToolbarDropZone) => {
      render(
        <Layout
          layout={layout}
          positionToolbarDropZone={positionToolbarDropZone}
        />
      )
      await nextFrame()
      const target = zones().at(-1)!
      columnGrip("Bravo").focus()
      await userEvent.keyboard("[Space]")
      await nextFrame()
      await userEvent.keyboard("[ArrowDown]")
      await nextFrame()
      await nextFrame()
      expect(zones().filter(isHighlighted)).toEqual([target])
      expect(announced()).toBe("Bravo is over Group by Bravo.")
      await userEvent.keyboard("[Space]")
      await nextFrame()
      expect(tableOf().getState().grouping).toEqual(["b"])
    }
  )

  it("groups by a column moved up with the keyboard onto a wide zone", async () => {
    render(<Layout layout="next to the table" width={1100} />)
    await nextFrame()
    columnGrip("Alpha").focus()
    await userEvent.keyboard("[Space]")
    await nextFrame()
    await userEvent.keyboard("[ArrowUp]")
    await nextFrame()
    await nextFrame()
    expect(isHighlighted(placed())).toBe(true)
    await userEvent.keyboard("[Space]")
    await nextFrame()
    expect(tableOf().getState().grouping).toEqual(["a"])
  })

  // The zones that the table draws are as wide as it is.
  it.each([
    ["top", "ArrowUp", 560],
    ["top", "ArrowUp", 1200],
    ["bottom", "ArrowDown", 560],
    ["bottom", "ArrowDown", 1200],
  ] as const)(
    "groups by a column moved with the keyboard onto the table's own zone (%s, %s, %i px wide)",
    async (positionToolbarDropZone, key, width) => {
      render(
        <Plain
          width={width}
          enableColumnOrdering
          positionToolbarDropZone={positionToolbarDropZone}
        />
      )
      columnGrip("Bravo").focus()
      await userEvent.keyboard("[Space]")
      await nextFrame()
      await userEvent.keyboard(`[${key}]`)
      await expect.poll(() => isHighlighted(zones()[0]!)).toBe(true)
      expect(announced()).toContain("over Group by Bravo")
      await userEvent.keyboard("[Space]")
      await expect.poll(() => tableOf().getState().grouping).toEqual(["b"])
      expect(tableOf().getState().columnOrder).toEqual([])
    }
  )

  it.each(["ArrowLeft", "ArrowRight"])(
    "leaves the table's own zone alone with the keyboard's %s",
    async (key) => {
      render(
        <Plain
          width={560}
          enableColumnOrdering
          positionToolbarDropZone="both"
        />
      )
      columnGrip("Bravo").focus()
      await userEvent.keyboard("[Space]")
      await nextFrame()
      await userEvent.keyboard(`[${key}]`)
      await expect.poll(announced).toMatch(/over (Alpha|Charlie)/)
      expect(zones().map(isHighlighted)).toEqual([false, false])
      await userEvent.keyboard("[Space]")
      await expect
        .poll(() => tableOf().getState().columnOrder)
        .toEqual(key === "ArrowLeft" ? ["b", "a", "c"] : ["a", "c", "b"])
      expect(tableOf().getState().grouping).toEqual([])
    }
  )

  // The keyboard moves the column over the rows on its way.
  it.each([560, 1100])(
    "groups by a column moved down with the keyboard past rows that can be dragged, %i px wide",
    async (width) => {
      render(
        <Layout layout="under the table" width={width} enableRowOrdering />
      )
      await nextFrame()
      columnGrip("Alpha").focus()
      await userEvent.keyboard("[Space]")
      await nextFrame()
      for (let i = 0; i < data.length + 1; i++) {
        await userEvent.keyboard("[ArrowDown]")
        await nextFrame()
        await nextFrame()
      }
      expect(isHighlighted(placed())).toBe(true)
      await userEvent.keyboard("[Space]")
      await nextFrame()
      expect(tableOf().getState().grouping).toEqual(["a"])
    }
  )
})

describe("the columns of a table with a group zone that the app draws", () => {
  const headerOrder = () =>
    ["Alpha", "Bravo", "Charlie"]
      .map((label) => ({
        label,
        left: screen.getByText(label).getBoundingClientRect().left,
      }))
      .sort((x, y) => x.left - y.left)
      .map((header) => header.label)

  it.each(layouts)("are reordered with a pointer drag, %s", async (layout) => {
    render(show(layout, { enableColumnOrdering: true }))
    await nextFrame()
    await dragPointer(columnGrip("Alpha"), { dx: 160 * 1.25 })
    await nextFrame()
    expect(headerOrder()).toEqual(["Bravo", "Alpha", "Charlie"])
    expect(tableOf().getState().grouping).toEqual([])
  })

  // The middle of a zone as wide as a table with four columns is right above
  // the edge between the second and the third: nearer than their middles.
  it("are reordered along the headers, past the middle of the zone", async () => {
    render(
      <Layout
        layout="next to the table"
        width={1100}
        columns={[
          ...columns,
          { id: "d", accessorKey: "a", header: "Delta", size: 160 },
        ]}
        enableColumnOrdering
      />
    )
    await nextFrame()
    const grip = centerOf(columnGrip("Bravo"))
    const release = await holdAt(columnGrip("Bravo"), {
      x: grip.x + 275 * 0.6,
      y: grip.y,
    })
    expect(isHighlighted(placed())).toBe(false)
    expect(announced()).toBe("Bravo is over Charlie.")
    await release()
    expect(tableOf().getState().grouping).toEqual([])
    expect(headerOrder()).toEqual(["Alpha", "Charlie", "Bravo"])
  })

  // A zone in a toolbar is right above the first header, nearer than the
  // second one.
  it.each(layouts)("are reordered with the keyboard, %s", async (layout) => {
    render(show(layout, { enableColumnOrdering: true }))
    await nextFrame()
    for (const [label, key, order] of [
      ["Alpha", "ArrowRight", ["Bravo", "Alpha", "Charlie"]],
      ["Alpha", "ArrowLeft", ["Alpha", "Bravo", "Charlie"]],
    ] as const) {
      columnGrip(label).focus()
      await userEvent.keyboard("[Space]")
      await nextFrame()
      await userEvent.keyboard(`[${key}]`)
      await nextFrame()
      await nextFrame()
      expect(announced()).toBe("Alpha is over Bravo.")
      await userEvent.keyboard("[Space]")
      await nextFrame()
      expect(headerOrder()).toEqual(order)
    }
    expect(tableOf().getState().grouping).toEqual([])
  })

  // The middle of the zone is nearer to the middle of a narrow column than
  // that of the wide column which it moves past.
  it("are reordered with the keyboard under a wide zone", async () => {
    render(
      <Layout
        layout="next to the table"
        width={1100}
        columns={[
          { ...columns[0]!, size: 120 },
          { ...columns[1]!, size: 320 },
          { ...columns[2]!, size: 160 },
          { id: "d", accessorKey: "a", header: "Delta", size: 240 },
          { id: "e", accessorKey: "a", header: "Echo", size: 120 },
        ]}
        enableColumnOrdering
      />
    )
    await nextFrame()
    columnGrip("Bravo").focus()
    await userEvent.keyboard("[Space]")
    await nextFrame()
    await userEvent.keyboard("[ArrowRight]")
    await nextFrame()
    await nextFrame()
    expect(isHighlighted(placed())).toBe(false)
    expect(announced()).toBe("Bravo is over Charlie.")
    await userEvent.keyboard("[Space]")
    await nextFrame()
    expect(tableOf().getState().grouping).toEqual([])
    expect(headerOrder()).toEqual(["Alpha", "Charlie", "Bravo"])
  })

  it("stay in place with the keyboard when only the zone is further right", async () => {
    render(
      <Layout
        layout="in renderTopToolbar"
        renderTopToolbar={({ table }) => (
          <div data-testid="placed" style={{ width: 100, marginLeft: "auto" }}>
            <DataTableDropToGroupZone table={table} />
          </div>
        )}
        enableColumnOrdering
      />
    )
    await nextFrame()
    columnGrip("Charlie").focus()
    await userEvent.keyboard("[Space]")
    await nextFrame()
    await userEvent.keyboard("[ArrowRight]")
    await nextFrame()
    await nextFrame()
    expect(isHighlighted(placed())).toBe(false)
    expect(announced()).toBe("Charlie is over Charlie.")
    await userEvent.keyboard("[Space]")
    await nextFrame()
    expect(tableOf().getState().grouping).toEqual([])
    expect(headerOrder()).toEqual(["Alpha", "Bravo", "Charlie"])
  })
})
