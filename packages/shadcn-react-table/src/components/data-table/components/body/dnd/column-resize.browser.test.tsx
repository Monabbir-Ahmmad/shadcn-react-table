import { cleanup, render, screen } from "@testing-library/react"
import * as React from "react"
import { afterEach, describe, expect, it } from "vitest"
import { userEvent } from "vitest/browser"

import { dragMouse, nextFrame } from "../../../../../../test/browser/pointer"
import { DataTable } from "../../../core/data-table"
import type { DataTableColumnDef } from "../../../core/table-types"
import type {
  DataTableInstance,
  UseDataTableOptions,
} from "../../../core/types"
import { useDataTable } from "../../../core/use-data-table"

afterEach(cleanup)

type Row = { id: string; a: string; b: string }

const columns: DataTableColumnDef<Row>[] = [
  { accessorKey: "a", header: "Alpha", size: 200 },
  { accessorKey: "b", header: "Bravo", size: 200 },
]

const data: Row[] = [
  { id: "1", a: "x", b: "y" },
  { id: "2", a: "xx", b: "yy" },
]

let instance: DataTableInstance<Row>

function Table({
  width,
  ...options
}: Partial<UseDataTableOptions<Row>> & { width?: number }) {
  const table = useDataTable<Row>({
    columns,
    data,
    getRowId: (row) => row.id,
    enablePagination: false,
    enableColumnResizing: true,
    ...options,
  })
  // Read by the tests only, never while rendering.
  React.useEffect(() => {
    instance = table
  })
  return (
    <div style={{ width }}>
      <DataTable table={table} />
    </div>
  )
}

// The table fills its container, so a column's rendered width also absorbs
// spare space. Its size (what a resize changes) is the CSS variable the
// header and cells read their width from.
const sizeOf = (columnId: string) =>
  Number(
    screen.getByRole("grid").style.getPropertyValue(`--col-${columnId}-size`)
  )

const resizeHandle = () =>
  screen.getAllByRole("separator", { name: /resize column/i })[0]!

describe("column resizing", () => {
  it("grows a column's size by the dragged distance", async () => {
    render(<Table />)
    expect(sizeOf("a")).toBe(200)

    await dragMouse(resizeHandle(), { dx: 80 })
    await nextFrame()

    expect(sizeOf("a")).toBeGreaterThan(276)
    expect(sizeOf("a")).toBeLessThan(284)
  })

  it("autosizes a column on double-click", async () => {
    render(<Table />)
    await dragMouse(resizeHandle(), { dx: 120 })
    await nextFrame()
    const dragged = sizeOf("a")

    // A dispatched event: the handle is only visible on hover, and React
    // listens for the bubbling dblclick either way.
    resizeHandle().dispatchEvent(
      new MouseEvent("dblclick", { bubbles: true, cancelable: true })
    )
    await nextFrame()

    expect(sizeOf("a")).toBeLessThan(dragged - 20)
    const cell = screen.getByText("xx").closest("td")!
    expect(cell.scrollWidth).toBeLessThanOrEqual(cell.clientWidth + 1)
  })

  /** The handle, with an id that the real mouse finds it by. */
  const foundHandle = () => {
    const handle = resizeHandle()
    handle.dataset.testid = "resize-handle"
    return handle
  }

  /** Fires a mouse event at the handle, moved sideways by `dx`. */
  const mouse = async (
    target: EventTarget,
    type: string,
    { dx = 0, ...init }: MouseEventInit & { dx?: number } = {}
  ) => {
    const rect = resizeHandle().getBoundingClientRect()
    target.dispatchEvent(
      new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: rect.left + 1 + dx,
        clientY: rect.top + 5,
        ...init,
      })
    )
    await nextFrame()
  }

  /** Fires a touch event on the handle, moved sideways by `dx`. */
  const touch = async (type: string, x: number) => {
    const target = resizeHandle()
    const touches =
      type === "touchend"
        ? []
        : [new Touch({ identifier: 1, target, clientX: x, clientY: 5 })]
    target.dispatchEvent(
      new TouchEvent(type, { bubbles: true, cancelable: true, touches })
    )
    await nextFrame()
  }

  it("does not resize with the right button", async () => {
    render(<Table />)
    await mouse(resizeHandle(), "mousedown", { button: 2, buttons: 2 })
    // The menu took the release.
    await mouse(document, "mousemove", { dx: 60, buttons: 0 })
    await mouse(document, "mousemove", { dx: 80, buttons: 2 })
    expect(instance.getState().columnSizing).toEqual({})
    expect(instance.getState().columnSizingInfo.isResizingColumn).toBe(false)
  })

  it("does not resize after a press whose release the page did not see", async () => {
    render(<Table />)
    await mouse(resizeHandle(), "mousedown", { ctrlKey: true, buttons: 1 })
    await mouse(document, "mousemove", { dx: 60, buttons: 0 })
    await mouse(document, "mousemove", { dx: 80, buttons: 0 })
    expect(instance.getState().columnSizing).toEqual({})
    expect(instance.getState().columnSizingInfo.isResizingColumn).toBe(false)
  })

  it("resizes with a finger, also with a single move", async () => {
    render(<Table />)
    await touch("touchstart", 200)
    await touch("touchmove", 260)
    expect(instance.getState().columnSizingInfo.isResizingColumn).toBe("a")
    await touch("touchend", 260)
    expect(instance.getState().columnSizing).toEqual({ a: 260 })
    expect(instance.getState().columnSizingInfo.isResizingColumn).toBe(false)
  })

  it.each([
    ["click", () => userEvent.click(foundHandle(), { force: true })],
    [
      "tap",
      async () => {
        await touch("touchstart", 200)
        await touch("touchend", 200)
      },
    ],
  ])("keeps a column growing after a %s on its handle", async (_name, act) => {
    const changes: unknown[] = []
    const props: React.ComponentProps<typeof Table> = {
      layoutMode: "grid",
      onColumnSizingChange: (updater) => changes.push(updater),
    }
    const { rerender } = render(<Table {...props} width={600} />)
    await nextFrame()
    const widthOf = (label: string) =>
      screen.getByText(label).closest("th")!.offsetWidth
    await act()
    await nextFrame()
    expect(changes).toEqual([])
    rerender(<Table {...props} width={1000} />)
    await expect.poll(() => widthOf("Alpha")).toBeGreaterThan(450)
    expect(Math.abs(widthOf("Alpha") - widthOf("Bravo"))).toBeLessThan(2)
  })

  // The group has a header cell, and a handle, on each side of the pinned edge.
  it.each([
    ["the pinned columns", 0, ["a"]],
    ["the other columns", 1, ["b", "c"]],
  ] as const)(
    "fits only %s from their part of a group's header",
    async (_, index, fitted) => {
      // Sets its sizes from the ones it last rendered.
      function Owner() {
        const [columnSizing, setColumnSizing] = React.useState<
          Record<string, number>
        >({ a: 300, b: 300, c: 300 })
        return (
          <Table
            columns={[
              {
                id: "group",
                header: "Group",
                columns: [
                  ...columns,
                  { id: "c", accessorFn: (row) => row.b, header: "Charlie" },
                ],
              },
            ]}
            enableColumnPinning
            initialState={{ columnPinning: { left: ["a"] } }}
            state={{ columnSizing }}
            onColumnSizingChange={(updater) =>
              setColumnSizing(
                typeof updater === "function" ? updater(columnSizing) : updater
              )
            }
          />
        )
      }
      render(<Owner />)
      await nextFrame()
      const handles = document.querySelectorAll<HTMLElement>(
        'th[data-column-id="group"] [role="separator"]'
      )
      expect(handles).toHaveLength(2)
      handles[index]!.focus()
      await userEvent.keyboard("{Enter}")
      await nextFrame()
      const changed = ["a", "b", "c"].filter((id) => sizeOf(id) !== 300)
      expect(changed).toEqual(fitted)
    }
  )

  /** The handle of the group's header cell over the columns that are not
   *  pinned, with an id that the real mouse finds it by. */
  const partHandle = () => {
    const handle = [
      ...document.querySelectorAll<HTMLElement>(
        'th[data-column-id="group"] [role="separator"]'
      ),
    ].at(-1)!
    handle.dataset.testid = "part-handle"
    return handle
  }

  it("fits every column of a part for an owner that stores the sizes later", async () => {
    const ids = ["a", "b", "c", "d"]
    const saved: Record<string, number>[] = []
    function Owner() {
      const [columnSizing, setColumnSizing] = React.useState(
        Object.fromEntries(ids.map((id) => [id, 300]))
      )
      return (
        <Table
          columns={[
            {
              id: "group",
              header: "Group",
              columns: ids.map((id) => ({
                id,
                accessorFn: (row) => row.b,
                header: id.toUpperCase(),
              })),
            },
          ]}
          enableColumnPinning
          initialState={{ columnPinning: { left: ["a"] } }}
          state={{ columnSizing }}
          onColumnSizingChange={(updater) => {
            // From the sizes it last rendered, as a store that tells its
            // readers on a later tick does.
            const next =
              typeof updater === "function" ? updater(columnSizing) : updater
            saved.push(next)
            setTimeout(() => setColumnSizing(next))
          }}
        />
      )
    }
    render(<Owner />)
    await nextFrame()
    partHandle().focus()
    await userEvent.keyboard("{Enter}")
    await expect
      .poll(() => ids.filter((id) => sizeOf(id) !== 300))
      .toEqual(["b", "c", "d"])
    expect(saved).toHaveLength(1)
  })

  it("keeps room for the footers of a part's last columns, with column virtualization", async () => {
    const LONG = "a value that is several times wider than its column was"
    const TOTAL = "A total that is wider than the values 1,234,567.00"
    const ids = ["p", ...Array.from({ length: 16 }, (_, index) => `c${index}`)]
    const hasTotal = (id: string) => id === "c14" || id === "c15"
    render(
      <Table
        width={1200}
        columns={[
          {
            id: "group",
            header: "Group",
            columns: ids.map((id, index) => ({
              id,
              // Fitted, the first columns are wide enough to push the last
              // ones out of the columns that are drawn.
              accessorFn: () => (index > 0 && index < 7 ? LONG : "7"),
              header: id.toUpperCase(),
              footer: hasTotal(id) ? TOTAL : "7",
              size: 110,
            })),
          },
        ]}
        enableColumnPinning
        enableColumnVirtualization
        initialState={{ columnPinning: { left: ["p"] } }}
      />
    )
    await nextFrame()
    const surface = document.querySelector<HTMLElement>(
      '[data-slot="data-table-surface"]'
    )!
    surface.scrollLeft = surface.scrollWidth
    await nextFrame()
    await nextFrame()
    // What each total needs, read while its cell is drawn.
    const needed = ids.filter(hasTotal).map((id) => {
      const footer = document.querySelector<HTMLElement>(
        `tfoot td[data-column-id="${id}"]`
      )!
      const text = new Range()
      text.selectNodeContents(footer)
      const style = getComputedStyle(footer)
      const padding =
        parseFloat(style.paddingLeft) + parseFloat(style.paddingRight)
      return [id, text.getBoundingClientRect().width + padding] as const
    })

    await userEvent.dblClick(partHandle(), { force: true })
    await nextFrame()

    const { columnSizing } = instance.getState()
    expect(columnSizing.c0).toBeGreaterThan(300)
    for (const [id, width] of needed) {
      expect(width).toBeGreaterThan(200)
      expect(columnSizing[id]).toBeGreaterThanOrEqual(Math.floor(width))
    }
  })

  it("autosizes a growing column with a real double click", async () => {
    render(<Table layoutMode="grid" width={1000} />)
    await nextFrame()
    await userEvent.dblClick(foundHandle(), { force: true })
    await nextFrame()
    const { columnSizing } = instance.getState()
    expect(Object.keys(columnSizing)).toEqual(["a"])
    expect(columnSizing.a).toBeLessThan(200)
  })

  /** A group of three columns, of which `b` keeps its size. */
  const groupWithKept = (
    alpha: Partial<DataTableColumnDef<Row>> = {}
  ): DataTableColumnDef<Row>[] => [
    {
      id: "group",
      header: "Group",
      columns: [
        { accessorKey: "a", header: "Alpha", size: 200, ...alpha },
        { accessorKey: "b", header: "Bravo", size: 200, enableResizing: false },
        { id: "c", accessorFn: (row) => row.b, header: "Charlie", size: 400 },
      ],
    },
  ]

  const groupHandle = () =>
    document.querySelector<HTMLElement>(
      'th[data-column-id="group"] [role="separator"]'
    )!

  it.each([
    ["onChange", "ltr"],
    ["onChange", "rtl"],
    ["onEnd", "ltr"],
    ["onEnd", "rtl"],
  ] as const)(
    "drags a group's edge with the columns that can be resized only (%s, %s)",
    async (columnResizeMode, dir) => {
      render(
        <div dir={dir}>
          <Table
            columns={groupWithKept()}
            columnResizeMode={columnResizeMode}
          />
        </div>
      )
      await nextFrame()
      // Outwards, which is to the left in a right-to-left table.
      const out = dir === "rtl" ? -90 : 90
      await dragMouse(groupHandle(), { dx: out })
      await nextFrame()
      // They share the whole distance by width, and the group has no size.
      expect(instance.getState().columnSizing).toEqual({ a: 230, c: 460 })
      expect(sizeOf("b")).toBe(200)
      expect(sizeOf("group")).toBe(890)

      await dragMouse(groupHandle(), { dx: -out })
      await nextFrame()
      expect(instance.getState().columnSizing).toEqual({ a: 200, c: 400 })
      expect(sizeOf("b")).toBe(200)
    }
  )

  it("stops a dragged group's column at its limit, next to one that keeps its size", async () => {
    render(<Table columns={groupWithKept({ maxSize: 240 })} />)
    await nextFrame()
    await dragMouse(groupHandle(), { dx: 300 })
    await nextFrame()
    expect(["a", "b", "c"].map(sizeOf)).toEqual([240, 200, 600])
  })

  describe("in a grid whose columns grow", () => {
    const widthOf = (columnId: string) =>
      document
        .querySelector(`th[data-column-id="${columnId}"]`)!
        .getBoundingClientRect().width
    const widths = () => ["group", "b"].map(widthOf)

    // All of the table, and next to a column that takes up spare width.
    const layouts = [
      ["the whole table", []],
      [
        "a part of the table",
        [{ id: "d", accessorFn: (row: Row) => row.b, header: "D", size: 200 }],
      ],
    ] as [string, DataTableColumnDef<Row>[]][]

    describe.each(layouts)("over %s", (_, others) => {
      it.each([
        ["onChange", 60],
        ["onChange", -60],
        ["onEnd", 60],
        ["onEnd", -60],
      ] as const)(
        "moves a group's edge with the pointer, past a column that keeps its size (%s, %i)",
        async (columnResizeMode, dx) => {
          render(
            <Table
              width={1200}
              layoutMode="grid"
              columnResizeMode={columnResizeMode}
              columns={[...groupWithKept(), ...others]}
            />
          )
          await nextFrame()
          const [group, kept] = widths()
          // It shows wider than its size.
          expect(kept).toBeGreaterThan(210)
          await dragMouse(groupHandle(), { dx })
          await nextFrame()
          expect(Math.abs(widthOf("group") - group! - dx)).toBeLessThan(2)
          expect(Math.abs(widthOf("b") - kept!)).toBeLessThan(1)
        }
      )

      it("moves a group's edge with the arrow keys", async () => {
        render(
          <Table
            width={1200}
            layoutMode="grid"
            columns={[...groupWithKept(), ...others]}
          />
        )
        await nextFrame()
        const [group, kept] = widths()
        groupHandle().focus()
        for (let i = 0; i < 5; i++) await userEvent.keyboard("{ArrowLeft}")
        await nextFrame()
        expect(Math.abs(widthOf("group") - group! + 50)).toBeLessThan(2)
        expect(Math.abs(widthOf("b") - kept!)).toBeLessThan(1)
      })
    })
  })

  it.each(["onChange", "onEnd"] as const)(
    "gives a dragged group no size of its own (%s)",
    async (columnResizeMode) => {
      render(
        <Table
          columns={[{ id: "group", header: "Group", columns }]}
          columnResizeMode={columnResizeMode}
        />
      )
      await nextFrame()
      await dragMouse(groupHandle(), { dx: 80 })
      await nextFrame()
      expect(instance.getState().columnSizing).toEqual({ a: 240, b: 240 })
    }
  )
})
