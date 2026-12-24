import { cleanup, render, screen, within } from "@testing-library/react"
import { createPortal } from "react-dom"
import { afterEach, describe, expect, it, vi } from "vitest"
import { userEvent } from "vitest/browser"

import {
  dragPointer,
  flickPointer,
  nextFrame,
} from "../../../../test/browser/pointer"
import { DataTable } from "./data-table"
import { DataTableDndProvider, type RowDropTarget } from "./dnd-scope"
import type { DataTableColumnDef } from "./table-types"
import type { UseDataTableOptions } from "./types"
import { defaultLocalization } from "./localization"
import { useDataTable } from "./use-data-table"

afterEach(cleanup)

type Row = { id: string; name: string; group?: string; children?: Row[] }

// More than the distance a pointer must move to start a drag.
const DRAG_START_PX = 10

// Longer than the press a touch needs before it starts a drag.
const TOUCH_HOLD_WAIT_MS = 400

// The height of the row preview. A row this high makes dnd-kit move the
// preview by its width difference only.
const PREVIEW_HEIGHT_PX = 38

// Short enough that the table scrolls.
const TABLE_HEIGHT_PX = 260

const manyRows: Row[] = Array.from({ length: 60 }, (_, index) => ({
  id: `row-${index + 1}`,
  name: `Name ${index + 1}`,
}))

const onOpen = vi.fn()

const columns: DataTableColumnDef<Row>[] = [
  { accessorKey: "name", header: "Name", size: 240 },
  {
    id: "open",
    header: "Open",
    size: 120,
    cell: ({ row }) => (
      <button type="button" onClick={() => onOpen(row.id)}>
        Open {row.original.name}
      </button>
    ),
  },
]

const rows: Row[] = [1, 2, 3, 4, 5].map((number) => ({
  id: `row-${number}`,
  name: `Name ${number}`,
}))

function RowTable(options: Partial<UseDataTableOptions<Row>>) {
  const table = useDataTable<Row>({
    columns,
    data: rows,
    getRowId: (row) => row.id,
    enablePagination: false,
    enableRowOrdering: true,
    rowDragMode: "row",
    ...options,
  })
  return <DataTable table={table} />
}

const cellOf = (text: string) => screen.getByText(text).closest("td")!

/** Drags the row of `from` down (or up) by `rowCount` rows, with the mouse. */
async function dragRow(from: string, rowCount: number) {
  const cell = cellOf(from)
  const rowHeight = cell.closest("tr")!.offsetHeight
  await dragPointer(cell, { dx: 0, dy: rowHeight * rowCount })
}

/** A touch press on `cell`, held for `holdMs`, then moved down by `distance`
 *  and lifted. `whileDragging` runs after the first move. */
async function touchDrag(
  cell: Element,
  {
    holdMs,
    distance,
    whileDragging,
  }: {
    holdMs: number
    distance: number
    whileDragging?: () => Promise<void>
  }
) {
  const { left, top, height } = cell.getBoundingClientRect()
  const x = left + 20
  const y = top + height / 2
  const touchEvent = (type: string, offsetY: number) => {
    const touch = new Touch({
      identifier: 1,
      target: cell,
      clientX: x,
      clientY: y + offsetY,
    })
    const touches = type === "touchend" ? [] : [touch]
    return new TouchEvent(type, {
      bubbles: true,
      cancelable: true,
      touches,
      targetTouches: touches,
      changedTouches: [touch],
    })
  }
  // A touch screen sends a pointer press before the touch events.
  cell.dispatchEvent(
    new PointerEvent("pointerdown", {
      bubbles: true,
      cancelable: true,
      pointerId: 2,
      isPrimary: true,
      pointerType: "touch",
      button: 0,
      buttons: 1,
      clientX: x,
      clientY: y,
    })
  )
  cell.dispatchEvent(touchEvent("touchstart", 0))
  await new Promise((resolve) => setTimeout(resolve, holdMs))
  const steps = 5
  for (let step = 1; step <= steps; step++) {
    cell.dispatchEvent(touchEvent("touchmove", distance * (step / steps)))
    await nextFrame()
    if (step === 1) await whileDragging?.()
  }
  cell.dispatchEvent(touchEvent("touchend", distance))
  await nextFrame()
}

/** Presses the mouse on a row and returns what moves and drops it. The
 *  caller can look at the table between the moves. `moveDown` takes the
 *  distance from where the row was picked up. */
async function pickUpRow(cell: HTMLElement) {
  const { left, top, height } = cell.getBoundingClientRect()
  const start = { x: left + 20, y: top + height / 2 }
  const pointer = {
    bubbles: true,
    pointerId: 1,
    isPrimary: true,
    pointerType: "mouse",
    button: 0,
  }
  const moveTo = async (offsetY: number) => {
    document.dispatchEvent(
      new PointerEvent("pointermove", {
        ...pointer,
        buttons: 1,
        clientX: start.x,
        clientY: start.y + offsetY,
      })
    )
    await nextFrame()
  }
  cell.dispatchEvent(
    new PointerEvent("pointerdown", {
      ...pointer,
      buttons: 1,
      clientX: start.x,
      clientY: start.y,
    })
  )
  // The first move starts the drag, the next ones move it.
  await moveTo(DRAG_START_PX)
  let offsetY = DRAG_START_PX
  return {
    moveDown: async (distance: number) => {
      offsetY = distance
      await moveTo(offsetY)
    },
    drop: async () => {
      document.dispatchEvent(
        new PointerEvent("pointerup", {
          ...pointer,
          buttons: 0,
          clientX: start.x,
          clientY: start.y + offsetY,
        })
      )
      await nextFrame()
    },
  }
}

/** A mouse press on `cell`, moved down two rows and released.
 *  `whileDragging` runs once the row has moved. */
async function mouseDrag(
  cell: HTMLElement,
  whileDragging?: () => Promise<void>
) {
  const drag = await pickUpRow(cell)
  await drag.moveDown(cell.closest("tr")!.offsetHeight * 2)
  await whileDragging?.()
  await drag.drop()
}

describe("rows dragged by themselves", () => {
  it("reports the row it is dropped on, only where the pointer is, and draws no handle column", async () => {
    const onRowOrderChange = vi.fn()
    render(<RowTable onRowOrderChange={onRowOrderChange} />)
    await nextFrame()
    expect(screen.queryAllByRole("button", { name: /reorder row/i })).toEqual(
      []
    )

    // Dropped below the last row, it is not dropped on the closest one.
    await dragRow("Name 1", rows.length + 3)
    expect(onRowOrderChange).not.toHaveBeenCalled()

    await dragRow("Name 1", 2)

    expect(onRowOrderChange).toHaveBeenCalledTimes(1)
    expect(onRowOrderChange).toHaveBeenCalledWith("row-1", "row-3")
  })

  it("describes its keys on the cells of a draggable row only", async () => {
    render(<RowTable enableRowOrdering={(row) => row.id !== "row-2"} />)
    await nextFrame()
    const id = cellOf("Name 1").getAttribute("aria-describedby")
    expect(document.getElementById(id!)?.textContent).toBe(
      defaultLocalization.dragInstructionsRow
    )
    expect(
      cellOf("Name 1").closest("tr")!.hasAttribute("aria-describedby")
    ).toBe(false)
    expect(cellOf("Name 2").hasAttribute("aria-describedby")).toBe(false)
  })

  it("picks a row up with a plain Space only", async () => {
    render(<RowTable />)
    await nextFrame()
    const row = cellOf("Name 1").closest("tr")!

    cellOf("Name 1").focus()
    await userEvent.keyboard("{Shift>}{ }{/Shift}")
    await nextFrame()
    expect(row.hasAttribute("data-dragging")).toBe(false)

    cellOf("Name 1").focus()
    await userEvent.keyboard("{ }")
    await nextFrame()
    expect(row.hasAttribute("data-dragging")).toBe(true)
    await userEvent.keyboard("{Escape}")
  })

  it("leaves a press on a control of the row to the control", async () => {
    const onRowOrderChange = vi.fn()
    render(<RowTable onRowOrderChange={onRowOrderChange} />)
    await nextFrame()
    const button = screen.getByRole("button", { name: "Open Name 1" })
    const rowHeight = button.closest("tr")!.offsetHeight

    await dragPointer(button, { dx: 0, dy: rowHeight * 2 })

    expect(onRowOrderChange).not.toHaveBeenCalled()
  })

  it("does not drag a row the function refuses, but lets other rows drop on it", async () => {
    const onRowOrderChange = vi.fn()
    render(
      <RowTable
        enableRowOrdering={(row) => row.id !== "row-4"}
        onRowOrderChange={onRowOrderChange}
      />
    )
    await nextFrame()

    await dragRow("Name 4", -1)
    expect(onRowOrderChange).not.toHaveBeenCalled()

    await dragRow("Name 1", 3)
    expect(onRowOrderChange).toHaveBeenCalledWith("row-1", "row-4")
  })

  it.each<{
    name: string
    wrap: (table: React.ReactNode) => React.ReactNode
    rowHeight?: number
  }>([
    { name: "a table", wrap: (table) => table },
    {
      name: "a table in a DataTableDndProvider",
      wrap: (table) => <DataTableDndProvider>{table}</DataTableDndProvider>,
    },
    {
      name: "a table of rows as high as the preview",
      wrap: (table) => table,
      rowHeight: PREVIEW_HEIGHT_PX,
    },
  ])(
    "starts a drag with Space on a cell and moves it with the arrow keys, not the focus, in $name",
    async ({ wrap, rowHeight }) => {
      const onRowOrderChange = vi.fn()
      render(
        wrap(
          <RowTable onRowOrderChange={onRowOrderChange} rowHeight={rowHeight} />
        )
      )
      await nextFrame()
      const startCell = cellOf("Name 1")

      // Enter runs the cell's own command: it starts no drag, so the arrow
      // moves the focus.
      startCell.focus()
      await userEvent.keyboard("[Enter]")
      await userEvent.keyboard("[ArrowDown]")
      expect(document.activeElement).toBe(cellOf("Name 2"))

      startCell.focus()
      await userEvent.keyboard("[Space]")
      await userEvent.keyboard("[ArrowDown]")
      expect(document.activeElement).toBe(startCell)
      // The preview moves down onto the next row, not sideways.
      const preview = () =>
        document
          .querySelector('[data-slot="data-table-drag-preview"]')!
          .getBoundingClientRect()
      if (rowHeight != null) {
        await expect.poll(() => preview().height).toBe(rowHeight)
      }
      await expect
        .poll(() => preview().left)
        .toBeCloseTo(
          cellOf("Name 2").closest("tr")!.getBoundingClientRect().left,
          0
        )
      await userEvent.keyboard("[Space]")
      await nextFrame()

      expect(onRowOrderChange).toHaveBeenCalledTimes(1)
      expect(onRowOrderChange).toHaveBeenCalledWith("row-1", "row-2")

      // The keys go from one row to the next, up as well as down, and never
      // to the column headers above the rows or to a row far away.
      onRowOrderChange.mockClear()
      cellOf("Name 4").focus()
      await userEvent.keyboard("[Space]")
      await userEvent.keyboard("[ArrowUp]")
      await userEvent.keyboard("[ArrowUp]")
      await userEvent.keyboard("[ArrowDown]")
      await userEvent.keyboard("[Space]")
      await nextFrame()
      expect(onRowOrderChange.mock.calls).toEqual([["row-4", "row-3"]])

      // Left and right have no row to go to: the drop is on the row itself.
      onRowOrderChange.mockClear()
      cellOf("Name 4").focus()
      await userEvent.keyboard("[Space]")
      await userEvent.keyboard("[ArrowRight]")
      await userEvent.keyboard("[Space]")
      await nextFrame()
      expect(onRowOrderChange).not.toHaveBeenCalled()
    }
  )

  it("keeps the preview of a keyboard drag in the table, below the group drop zone", async () => {
    render(<RowTable enableGrouping positionToolbarDropZone="top" />)
    await nextFrame()
    const first = cellOf("Name 1")
    first.focus()

    await userEvent.keyboard("[Space]")
    // There is no row above the first one: the preview stays on it.
    await userEvent.keyboard("[ArrowUp]")
    await nextFrame()

    const preview = document.querySelector(
      '[data-slot="data-table-drag-preview"]'
    )!
    expect(preview.getBoundingClientRect().top).toBeCloseTo(
      first.getBoundingClientRect().top,
      0
    )
    await userEvent.keyboard("[Escape]")
  })

  it("shows a preview at the pointer while the rows stay in place", async () => {
    render(<RowTable />)
    await nextFrame()
    const cell = cellOf("Name 1")
    const rowHeight = cell.closest("tr")!.offsetHeight
    const { top } = cell.getBoundingClientRect()

    const drag = await pickUpRow(cell)
    await drag.moveDown(rowHeight * 2)

    const preview = document.querySelector(
      '[data-slot="data-table-drag-preview"]'
    )!
    expect(preview.textContent).toBe("Name 1")
    // The preview moved down with the pointer.
    expect(preview.getBoundingClientRect().top).toBeCloseTo(
      top + rowHeight * 2,
      0
    )
    expect(cellOf("Name 2").closest("tr")!.style.transform).toBe("")

    await drag.drop()
  })

  it("marks the row under the pointer as a drop target the function allows or refuses, and reports a refused drop apart", async () => {
    const onRowOrderChange = vi.fn()
    const onRowDropRefused = vi.fn()
    render(
      <RowTable
        canDropRow={(_row, target) => target.id !== "row-3"}
        onRowOrderChange={onRowOrderChange}
        onRowDropRefused={onRowDropRefused}
      />
    )
    await nextFrame()
    const cell = cellOf("Name 1")
    const rowHeight = cell.closest("tr")!.offsetHeight
    const dropTargetOf = (text: string) =>
      cellOf(text).closest("tr")!.getAttribute("data-drop-target")
    const tintOf = (text: string) =>
      getComputedStyle(cellOf(text).closest("tr")!).getPropertyValue(
        "--row-tint"
      )

    const drag = await pickUpRow(cell)
    // The row that is dragged is not a target.
    expect(cell.closest("tr")!.getAttribute("data-drop-target")).toBeNull()
    await drag.moveDown(rowHeight)
    await expect.poll(() => dropTargetOf("Name 2")).toBe("allowed")
    // The allowed row is tinted, the refused one is not.
    expect(tintOf("Name 2")).not.toBe(tintOf("Name 4"))
    await drag.moveDown(rowHeight * 2)
    await expect.poll(() => dropTargetOf("Name 3")).toBe("refused")
    expect(tintOf("Name 3")).toBe(tintOf("Name 4"))
    expect(dropTargetOf("Name 2")).toBeNull()
    await drag.drop()

    expect(dropTargetOf("Name 3")).toBeNull()
    expect(onRowOrderChange).not.toHaveBeenCalled()
    expect(onRowDropRefused).toHaveBeenCalledExactlyOnceWith("row-1", "row-3")

    // A drop on a row the function allows is reported.
    const second = await pickUpRow(cell)
    await second.moveDown(rowHeight)
    await expect.poll(() => dropTargetOf("Name 2")).toBe("allowed")
    await second.drop()
    expect(onRowOrderChange).toHaveBeenCalledWith("row-1", "row-2")
    expect(onRowDropRefused).toHaveBeenCalledTimes(1)
  })

  it("asks canDropRow for the same rows when the row is hovered and when it is dropped", async () => {
    const asked: { id: string; target: unknown; isDataRow: boolean }[] = []
    const tree: Row[] = [
      {
        id: "p",
        name: "Name P",
        children: [
          { id: "p1", name: "Name P1" },
          { id: "p2", name: "Name P2" },
        ],
      },
      { id: "q", name: "Name Q" },
    ]
    render(
      <RowTable
        data={tree}
        getSubRows={(row) => row.children}
        enableSorting
        enableFilterMatchHighlighting={false}
        // A filter makes the displayed rows other objects than the rows of
        // the data.
        initialState={{
          sorting: [{ id: "name", desc: true }],
          columnFilters: [{ id: "name", value: "Name" }],
          expanded: true,
        }}
        canDropRow={(_row, target) => {
          asked.push({
            id: target.id,
            target,
            isDataRow:
              target.table.getCoreRowModel().rowsById[target.id] === target,
          })
          return true
        }}
      />
    )
    await nextFrame()
    const from = cellOf("Name Q").getBoundingClientRect()
    const to = cellOf("Name P").getBoundingClientRect()

    await dragPointer(cellOf("Name Q"), {
      dx: to.left - from.left,
      dy: to.top + to.height / 2 - (from.top + from.height / 2),
    })

    const onP = asked.filter(({ id }) => id === "p")
    // The function was asked at least twice (the hover and the drop), always
    // with one and the same row: the one of the data, not the displayed copy
    // of it.
    expect(onP.length).toBeGreaterThan(1)
    expect(new Set(onP.map(({ target }) => target)).size).toBe(1)
    expect(onP.every(({ isDataRow }) => isDataRow)).toBe(true)
  })

  it("marks every row as refused when dropping a row reorders nothing", async () => {
    const onRowDropRefused = vi.fn()
    render(
      <RowTable
        enableRowOrdering={false}
        enableRowDragging
        onRowDropRefused={onRowDropRefused}
      />
    )
    await nextFrame()
    const cell = cellOf("Name 1")
    const rowHeight = cell.closest("tr")!.offsetHeight

    const drag = await pickUpRow(cell)
    await drag.moveDown(rowHeight)

    await expect
      .poll(() =>
        cellOf("Name 2").closest("tr")!.getAttribute("data-drop-target")
      )
      .toBe("refused")

    await drag.drop()
    expect(onRowDropRefused).toHaveBeenCalledExactlyOnceWith("row-1", "row-2")
  })

  it("starts a drag with a press and hold on a touch screen, and not with a quick swipe", async () => {
    const onRowOrderChange = vi.fn()
    render(<RowTable onRowOrderChange={onRowOrderChange} />)
    await nextFrame()
    const cell = cellOf("Name 1")
    const distance = cell.closest("tr")!.offsetHeight * 2

    await touchDrag(cell, { holdMs: 0, distance })
    expect(onRowOrderChange).not.toHaveBeenCalled()

    await touchDrag(cell, { holdMs: TOUCH_HOLD_WAIT_MS, distance })
    expect(onRowOrderChange).toHaveBeenCalledWith("row-1", "row-3")
  })

  it.each<{ name: string; drag: typeof mouseDrag }>([
    { name: "mouse", drag: mouseDrag },
    {
      name: "touch",
      drag: (cell, whileDragging) =>
        touchDrag(cell, {
          holdMs: TOUCH_HOLD_WAIT_MS,
          distance: cell.closest("tr")!.offsetHeight * 2,
          whileDragging,
        }),
    },
  ])(
    "keeps the keys off the grid while a row is dragged with the $name",
    async ({ drag }) => {
      render(<RowTable />)
      await nextFrame()
      const focused = cellOf("Name 4")
      focused.focus()

      await drag(cellOf("Name 1"), async () => {
        // The focus is not in the dragged row: the arrow would move it.
        await userEvent.keyboard("[ArrowDown]")
        expect(document.activeElement).toBe(focused)
      })

      // Once the row is dropped, the arrows move the focus again.
      await userEvent.keyboard("[ArrowDown]")
      expect(document.activeElement).toBe(cellOf("Name 5"))
    }
  )

  it("gives the keys back to the grid when the row mode is turned off during a drag, and again after it is turned on", async () => {
    const { rerender } = render(<RowTable />)
    await nextFrame()
    const focused = cellOf("Name 4")
    focused.focus()

    await mouseDrag(cellOf("Name 1"), async () => {
      rerender(<RowTable rowDragMode="handle" />)
      await nextFrame()
    })

    await userEvent.keyboard("[ArrowDown]")
    expect(document.activeElement).toBe(cellOf("Name 5"))

    // Turning the row mode on again does not bring the old drag back.
    rerender(<RowTable />)
    await nextFrame()
    cellOf("Name 4").focus()
    await userEvent.keyboard("[ArrowDown]")
    expect(document.activeElement).toBe(cellOf("Name 5"))
  })

  it("keeps the arrow keys for the grid after a drag that ends before the table draws it", async () => {
    render(<RowTable />)
    await nextFrame()

    await flickPointer(cellOf("Name 1"), { dy: DRAG_START_PX })

    cellOf("Name 4").focus()
    await userEvent.keyboard("[ArrowDown]")
    expect(document.activeElement).toBe(cellOf("Name 5"))
  })

  it("does not drop a row on a row that is hidden under the sticky header", async () => {
    const onRowOrderChange = vi.fn()
    // dnd-kit scrolls the surface while the pointer is near its top, further
    // the longer the drag takes. The list is long and starts far down, so a row
    // is under the header all the same.
    render(
      <RowTable
        data={manyRows}
        enableStickyHeader
        slotProps={{ surface: { style: { maxHeight: TABLE_HEIGHT_PX } } }}
        onRowOrderChange={onRowOrderChange}
      />
    )
    await nextFrame()
    const surface = document.querySelector<HTMLElement>(
      '[data-slot="data-table-surface"]'
    )!
    const rowHeight = cellOf("Name 1").closest("tr")!.offsetHeight
    // Row 42 is half under the header, the rows before it are gone under it.
    surface.scrollTop = rowHeight * 41.5
    await nextFrame()
    const header = surface.querySelector("thead")!.getBoundingClientRect()
    const cell = cellOf("Name 44")
    const cellMiddle = cell.getBoundingClientRect()

    await dragPointer(cell, {
      dx: 0,
      dy:
        header.top +
        header.height / 2 -
        (cellMiddle.top + cellMiddle.height / 2),
    })

    // The drop point, in the middle of the header, must still be over a row
    // hidden under the header, or the test would prove nothing.
    expect(surface.scrollTop).toBeGreaterThan(header.height / 2)
    expect(onRowOrderChange).not.toHaveBeenCalled()
  })

  it("does not start a drag from a press in a portal of the row", async () => {
    const onRowOrderChange = vi.fn()
    // A menu of the row renders in the page's body, but React sends its
    // events up to the row.
    const portalColumns: DataTableColumnDef<Row>[] = [
      columns[0]!,
      {
        id: "menu",
        header: "Menu",
        size: 60,
        cell: ({ row }) =>
          row.id === "row-1" &&
          createPortal(
            <span
              style={{ position: "fixed", top: 0, left: 0, width: 40 }}
              data-testid="portal"
            >
              Menu
            </span>,
            document.body
          ),
      },
    ]
    render(
      <RowTable columns={portalColumns} onRowOrderChange={onRowOrderChange} />
    )
    await nextFrame()
    const portal = screen.getByTestId("portal").getBoundingClientRect()
    const target = cellOf("Name 3").getBoundingClientRect()

    await dragPointer(screen.getByTestId("portal"), {
      dx: target.left + target.width / 2 - (portal.left + portal.width / 2),
      dy: target.top + target.height / 2 - (portal.top + portal.height / 2),
    })

    expect(onRowOrderChange).not.toHaveBeenCalled()
  })

  it.each<{
    kind: string
    options: Partial<UseDataTableOptions<Row>>
    target: string | RegExp
  }>([
    {
      kind: "group row",
      options: {
        enableGrouping: true,
        initialState: { grouping: ["group"], expanded: true },
      },
      target: /^Veg/,
    },
    {
      kind: "pinned row",
      options: {
        enableRowPinning: true,
        initialState: { rowPinning: { top: ["row-5"], bottom: [] } },
      },
      target: "Name 5",
    },
  ])("does not drop a row on a $kind", async ({ options, target }) => {
    const onRowOrderChange = vi.fn()
    const data = [1, 2, 3, 4, 5].map((number) => ({
      id: `row-${number}`,
      name: `Name ${number}`,
      group: number < 3 ? "Fruit" : "Veg",
    }))
    render(
      <RowTable
        data={data}
        columns={[
          { accessorKey: "group", header: "Group", size: 120 },
          ...columns,
        ]}
        onRowOrderChange={onRowOrderChange}
        {...options}
      />
    )
    await nextFrame()
    const from = cellOf("Name 1").getBoundingClientRect()
    const to = screen.getAllByText(target)[0]!.closest("tr")!
    const drop = to.getBoundingClientRect()

    await dragPointer(cellOf("Name 1"), {
      dx: drop.left + drop.width / 2 - (from.left + from.width / 2),
      dy: drop.top + drop.height / 2 - (from.top + from.height / 2),
    })

    expect(onRowOrderChange).not.toHaveBeenCalled()
  })
})

describe("rows dragged by themselves in a DataTableDndProvider", () => {
  it("drops a row on a row of another table, and not below its rows", async () => {
    const onRowDragEnd = vi.fn()
    const labelled = (label: string, extra?: object) => (
      <section aria-label={label}>
        <RowTable enableRowOrdering={false} enableRowDragging {...extra} />
      </section>
    )
    render(
      <DataTableDndProvider>
        {labelled("Left", { onRowDragEnd })}
        {labelled("Right")}
      </DataTableDndProvider>
    )
    await nextFrame()
    const left = within(screen.getByRole("region", { name: "Left" }))
    const right = within(screen.getByRole("region", { name: "Right" }))
    const from = left.getByText("Name 1").getBoundingClientRect()
    const over = right.getByText("Name 2").getBoundingClientRect()

    // Dropped below the last row of the other table, it reports nothing.
    const last = right.getByText("Name 5").getBoundingClientRect()
    await dragPointer(left.getByText("Name 1"), {
      dx: over.left + over.width / 2 - (from.left + from.width / 2),
      dy: last.bottom + last.height * 3 - (from.top + from.height / 2),
    })
    expect(onRowDragEnd).not.toHaveBeenCalled()

    await dragPointer(left.getByText("Name 1"), {
      dx: over.left + over.width / 2 - (from.left + from.width / 2),
      dy: over.top + over.height / 2 - (from.top + from.height / 2),
    })
    expect(onRowDragEnd).toHaveBeenCalledTimes(1)
    const [{ row, over: target }] = onRowDragEnd.mock.calls[0]! as [
      { row: { id: string }; over: RowDropTarget },
    ]
    expect(row.id).toBe("row-1")
    expect(target.type).toBe("table")
    expect(target.type === "table" && target.rowId).toBe("row-2")
  })

  it("asks canDropRow only within a table, and reports a refused drop there", async () => {
    const canDropRow = vi.fn<
      (row: { id: string }, target: { id: string }) => boolean
    >(() => false)
    const otherRows = rows.map((row) => ({
      id: `other-${row.id}`,
      name: `Other ${row.name}`,
    }))
    const onRowDropRefused = vi.fn()
    const onRowOrderChange = vi.fn()
    render(
      <DataTableDndProvider>
        <section aria-label="Left">
          <RowTable
            canDropRow={canDropRow}
            onRowDropRefused={onRowDropRefused}
            onRowOrderChange={onRowOrderChange}
            onRowDragEnd={() => {}}
          />
        </section>
        <section aria-label="Right">
          <RowTable data={otherRows} />
        </section>
      </DataTableDndProvider>
    )
    await nextFrame()
    const left = within(screen.getByRole("region", { name: "Left" }))
    const right = within(screen.getByRole("region", { name: "Right" }))
    const middle = (element: HTMLElement) => {
      const { left, top, width, height } = element.getBoundingClientRect()
      return { x: left + width / 2, y: top + height / 2 }
    }
    const dragTo = async (target: HTMLElement) => {
      const from = middle(left.getByText("Name 1"))
      const to = middle(target)
      await dragPointer(left.getByText("Name 1"), {
        dx: to.x - from.x,
        dy: to.y - from.y,
      })
    }

    // Over a row of the other table: canDropRow is never asked about it (the
    // pointer passes over rows of its own table on the way), and nothing is
    // refused.
    await dragTo(right.getByText("Other Name 2"))
    expect(
      canDropRow.mock.calls.some(([, target]) => target.id.startsWith("other"))
    ).toBe(false)
    expect(onRowDropRefused).not.toHaveBeenCalled()
    expect(document.querySelector("[data-drop-target]")).toBeNull()

    // Over a row of its own table: refused, and reported apart.
    await dragTo(left.getByText("Name 3"))
    expect(canDropRow).toHaveBeenCalled()
    expect(onRowDropRefused).toHaveBeenCalledWith("row-1", "row-3")
    expect(onRowOrderChange).not.toHaveBeenCalled()
  })

  it("describes each table's own keys when a table with handles is next to one in row mode", async () => {
    render(
      <DataTableDndProvider>
        <section aria-label="Handles">
          <RowTable rowDragMode="handle" />
        </section>
        <section aria-label="Rows">
          <RowTable />
        </section>
      </DataTableDndProvider>
    )
    await nextFrame()
    const rowCell = within(screen.getByRole("region", { name: "Rows" }))
      .getByText("Name 1")
      .closest("td")!
    const description = document.getElementById(
      rowCell.getAttribute("aria-describedby")!
    )
    expect(description?.textContent).toBe(
      defaultLocalization.dragInstructionsRow
    )
    // The handles keep the shared instructions of the drag context.
    const handle = within(screen.getByRole("region", { name: "Handles" }))
      .getAllByRole("button")
      .find((button) => button.getAttribute("aria-roledescription"))!
    expect(
      document.getElementById(handle.getAttribute("aria-describedby")!)
        ?.textContent
    ).toBe(defaultLocalization.dragInstructions)
  })
})
