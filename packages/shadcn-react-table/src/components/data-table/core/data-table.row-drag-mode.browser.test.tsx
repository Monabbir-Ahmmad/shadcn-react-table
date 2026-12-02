import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { userEvent } from "vitest/browser"

import { dragPointer, nextFrame } from "../../../../test/browser/pointer"
import { DataTable } from "./data-table"
import type { DataTableColumnDef } from "./table-types"
import type { UseDataTableOptions } from "./types"
import { useDataTable } from "./use-data-table"

afterEach(cleanup)

type Row = { id: string; name: string }

// More than the distance a pointer must move to start a drag.
const DRAG_START_PX = 10

// Longer than the press a touch needs before it starts a drag.
const TOUCH_HOLD_WAIT_MS = 400

// Short enough that a table of ten rows scrolls.
const TABLE_HEIGHT_PX = 260

const manyRows: Row[] = Array.from({ length: 10 }, (_, index) => ({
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

  it("starts a drag with Space on a cell and moves it with the arrow keys, not the focus", async () => {
    const onRowOrderChange = vi.fn()
    render(<RowTable onRowOrderChange={onRowOrderChange} />)
    await nextFrame()
    const startCell = cellOf("Name 1")

    startCell.focus()
    await userEvent.keyboard("[Space]")
    await userEvent.keyboard("[ArrowDown]")
    expect(document.activeElement).toBe(startCell)
    await userEvent.keyboard("[Space]")
    await nextFrame()

    expect(onRowOrderChange).toHaveBeenCalledTimes(1)
    expect(onRowOrderChange).toHaveBeenCalledWith("row-1", "row-2")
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

  it("marks the row under the pointer as a drop target the function allows or refuses, and still reports a refused drop", async () => {
    const onRowOrderChange = vi.fn()
    render(
      <RowTable
        canDropRow={(_row, target) => target.id !== "row-3"}
        onRowOrderChange={onRowOrderChange}
      />
    )
    await nextFrame()
    const cell = cellOf("Name 1")
    const rowHeight = cell.closest("tr")!.offsetHeight
    const dropTargetOf = (text: string) =>
      cellOf(text).closest("tr")!.getAttribute("data-drop-target")

    const drag = await pickUpRow(cell)
    await drag.moveDown(rowHeight)
    expect(dropTargetOf("Name 2")).toBe("allowed")
    await drag.moveDown(rowHeight * 2)
    expect(dropTargetOf("Name 3")).toBe("refused")
    expect(dropTargetOf("Name 2")).toBeNull()
    await drag.drop()

    expect(dropTargetOf("Name 3")).toBeNull()
    expect(onRowOrderChange).toHaveBeenCalledWith("row-1", "row-3")
  })

  it("marks every row as refused when dropping a row reorders nothing", async () => {
    render(<RowTable enableRowOrdering={false} enableRowDragging />)
    await nextFrame()
    const cell = cellOf("Name 1")
    const rowHeight = cell.closest("tr")!.offsetHeight

    const drag = await pickUpRow(cell)
    await drag.moveDown(rowHeight)

    expect(
      cellOf("Name 2").closest("tr")!.getAttribute("data-drop-target")
    ).toBe("refused")

    await drag.drop()
  })

  it("starts a drag with a press and hold on a touch screen, and not with a quick swipe", async () => {
    const onRowOrderChange = vi.fn()
    render(<RowTable onRowOrderChange={onRowOrderChange} />)
    await nextFrame()
    const cell = cellOf("Name 1")
    const rowHeight = cell.closest("tr")!.offsetHeight
    const { left, top } = cell.getBoundingClientRect()
    const x = left + 20
    const y = top + rowHeight / 2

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
    const swipe = async (holdMs: number) => {
      cell.dispatchEvent(touchEvent("touchstart", 0))
      await new Promise((resolve) => setTimeout(resolve, holdMs))
      for (let step = 1; step <= 5; step++) {
        cell.dispatchEvent(touchEvent("touchmove", rowHeight * 2 * (step / 5)))
        await nextFrame()
      }
      cell.dispatchEvent(touchEvent("touchend", rowHeight * 2))
      await nextFrame()
    }

    await swipe(0)
    expect(onRowOrderChange).not.toHaveBeenCalled()

    await swipe(TOUCH_HOLD_WAIT_MS)
    expect(onRowOrderChange).toHaveBeenCalledWith("row-1", "row-3")
  })

  it("does not drop a row on a row that is hidden under the sticky header", async () => {
    const onRowOrderChange = vi.fn()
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
    // Row 2 is half under the header, row 1 is gone under it.
    surface.scrollTop = rowHeight * 1.5
    await nextFrame()
    const header = surface.querySelector("thead")!.getBoundingClientRect()
    const cell = cellOf("Name 4")
    const cellMiddle = cell.getBoundingClientRect()

    await dragPointer(cell, {
      dx: 0,
      dy:
        header.top +
        header.height / 2 -
        (cellMiddle.top + cellMiddle.height / 2),
    })

    expect(onRowOrderChange).not.toHaveBeenCalled()
  })
})
