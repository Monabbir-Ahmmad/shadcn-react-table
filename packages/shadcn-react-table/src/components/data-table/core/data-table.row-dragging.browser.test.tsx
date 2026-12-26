import { cleanup, render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { userEvent } from "vitest/browser"

import { dragPointer, nextFrame } from "../../../../test/browser/pointer"
import { DataTable } from "./data-table"
import {
  DataTableDndProvider,
  useDataTableDropZone,
  type RowDropTarget,
} from "./dnd-scope"
import type { DataTableInstance, UseDataTableOptions } from "./types"
import { useDataTable } from "./use-data-table"

afterEach(cleanup)

type Row = { id: string; name: string }

const rows = (prefix: string): Row[] =>
  Array.from({ length: 4 }, (_, i) => ({
    id: String(i + 1),
    name: `${prefix}-${i + 1}`,
  }))

const manyRows: Row[] = Array.from({ length: 30 }, (_, i) => ({
  id: String(i + 1),
  name: `right-${i + 1}`,
}))

function Table({
  label,
  data,
  onTable,
  ...options
}: Partial<UseDataTableOptions<Row>> & {
  label: string
  data: Row[]
  onTable?: (table: DataTableInstance<Row>) => void
}) {
  const table = useDataTable<Row>({
    columns: [{ accessorKey: "name", header: label }],
    data,
    getRowId: (row) => row.id,
    enablePagination: false,
    enableTopToolbar: false,
    enableRowDragging: true,
    ...options,
  })
  onTable?.(table)
  return (
    <section aria-label={label}>
      <DataTable table={table} />
    </section>
  )
}

function Zone() {
  const { setNodeRef, isOver } = useDataTableDropZone("trash")
  return (
    <div ref={setNodeRef} data-over={isOver || undefined} className="h-24">
      Trash
    </div>
  )
}

const grips = (label: string) =>
  within(screen.getByRole("region", { name: label })).getAllByRole("button", {
    name: /reorder row/i,
  })

describe("dragging rows between tables", () => {
  it("drops a row from one table onto another", async () => {
    const onRowDragEnd = vi.fn()
    let right: DataTableInstance<Row> | undefined
    render(
      <DataTableDndProvider>
        <div style={{ display: "flex", gap: 40 }}>
          <Table label="Left" data={rows("left")} onRowDragEnd={onRowDragEnd} />
          <Table
            label="Right"
            data={rows("right")}
            onTable={(t) => (right = t)}
          />
        </div>
      </DataTableDndProvider>
    )
    await nextFrame()
    const grip = grips("Left")[0]!
    const target = screen
      .getByText("right-2")
      .closest("tr")!
      .getBoundingClientRect()
    const from = grip.getBoundingClientRect()
    await dragPointer(grip, {
      dx: target.left + target.width / 2 - (from.left + from.width / 2),
      dy: target.top + target.height / 2 - (from.top + from.height / 2),
    })
    await nextFrame()
    expect(onRowDragEnd).toHaveBeenCalledTimes(1)
    const { row, over } = onRowDragEnd.mock.calls[0]![0] as {
      row: { id: string }
      over: RowDropTarget
    }
    expect(row.id).toBe("1")
    expect(over.type).toBe("table")
    expect(over.type === "table" && over.table).toBe(right)
  })

  it("names the row it is dropped on in a table that drags none", async () => {
    const onRowDragEnd = vi.fn()
    render(
      <DataTableDndProvider>
        <div style={{ display: "flex", gap: 40 }}>
          <Table label="Left" data={rows("left")} onRowDragEnd={onRowDragEnd} />
          <Table label="Right" data={rows("right")} enableRowDragging={false} />
        </div>
      </DataTableDndProvider>
    )
    await nextFrame()
    const grip = grips("Left")[0]!
    const from = grip.getBoundingClientRect()
    const target = screen.getByText("right-3").getBoundingClientRect()
    await dragPointer(grip, {
      dx: target.left + 10 - from.left,
      dy: target.top + target.height / 2 - (from.top + from.height / 2),
    })
    await nextFrame()
    expect(onRowDragEnd.mock.calls[0]![0].over).toMatchObject({
      type: "table",
      rowId: "3",
    })
  })

  it("marks the table under the row without rendering the tables again", async () => {
    // A table reads the props of its root itself, each time it renders, so
    // this counts the tables' renders.
    const renders = vi.fn(() => ({}))
    const slotProps = { root: renders }
    render(
      <DataTableDndProvider>
        <div style={{ display: "flex", gap: 40 }}>
          <Table
            label="Left"
            data={rows("left")}
            slotProps={slotProps}
            onRowDragEnd={() => {}}
          />
          <Table label="Right" data={rows("right")} slotProps={slotProps} />
        </div>
      </DataTableDndProvider>
    )
    await nextFrame()
    const card = (label: string) =>
      screen
        .getByRole("region", { name: label })
        .querySelector('[data-slot="data-table"]')!
    const marked: string[] = []
    const observer = new MutationObserver((changes) => {
      for (const { target } of changes) {
        const label = target === card("Left") ? "Left" : "Right"
        const isMarked = (target as Element).hasAttribute("data-drop-target")
        marked.push(`${label} ${isMarked ? "on" : "off"}`)
      }
    })
    for (const label of ["Left", "Right"]) {
      observer.observe(card(label), { attributeFilter: ["data-drop-target"] })
    }
    renders.mockClear()
    const grip = grips("Left")[0]!
    const from = grip.getBoundingClientRect()
    const target = screen.getByText("right-2").getBoundingClientRect()
    await dragPointer(grip, {
      dx: target.left + 10 - from.left,
      dy: target.top + target.height / 2 - (from.top + from.height / 2),
    })
    await nextFrame()
    observer.disconnect()
    expect(marked).toEqual(["Right on", "Right off"])
    expect(renders).not.toHaveBeenCalled()
  })

  it("drops a row on a drop zone", async () => {
    const onRowDragEnd = vi.fn()
    render(
      <DataTableDndProvider>
        <Table label="Left" data={rows("left")} onRowDragEnd={onRowDragEnd} />
        <Zone />
      </DataTableDndProvider>
    )
    await nextFrame()
    const grip = grips("Left")[1]!
    const zone = screen.getByText("Trash").getBoundingClientRect()
    const from = grip.getBoundingClientRect()
    await dragPointer(grip, {
      dx: zone.left + 20 - (from.left + from.width / 2),
      dy: zone.top + zone.height / 2 - (from.top + from.height / 2),
    })
    await nextFrame()
    expect(onRowDragEnd.mock.calls[0]![0].over).toEqual({
      type: "zone",
      id: "trash",
    })
  })

  it("still reorders inside a table that shares the provider", async () => {
    const onRowOrderChange = vi.fn()
    render(
      <DataTableDndProvider>
        <Table
          label="Left"
          data={rows("left")}
          enableRowOrdering
          onRowOrderChange={onRowOrderChange}
        />
        <Table label="Right" data={rows("right")} />
      </DataTableDndProvider>
    )
    await nextFrame()
    const grip = grips("Left")[0]!
    const height = grip.closest("tr")!.getBoundingClientRect().height
    await dragPointer(grip, { dx: 0, dy: height * 2 })
    await nextFrame()
    expect(onRowOrderChange).toHaveBeenCalledWith("1", "3")
  })

  it("drags rows of virtualized tables to another table and a zone", async () => {
    const onRowDragEnd = vi.fn()
    let right: DataTableInstance<Row> | undefined
    render(
      <DataTableDndProvider>
        <div style={{ display: "flex", gap: 40 }}>
          <Table
            label="Left"
            data={rows("left")}
            enableRowVirtualization
            onRowDragEnd={onRowDragEnd}
          />
          <Table
            label="Right"
            data={rows("right")}
            enableRowVirtualization
            onTable={(t) => (right = t)}
          />
        </div>
        <Zone />
      </DataTableDndProvider>
    )
    await nextFrame()
    const drag = async (grip: Element, to: DOMRect) => {
      const from = grip.getBoundingClientRect()
      await dragPointer(grip, {
        dx: to.left + 20 - (from.left + from.width / 2),
        dy: to.top + to.height / 2 - (from.top + from.height / 2),
      })
      await nextFrame()
    }

    await drag(
      grips("Left")[0]!,
      screen.getByText("right-2").closest("tr")!.getBoundingClientRect()
    )
    const first = onRowDragEnd.mock.calls[0]![0] as {
      row: { id: string }
      over: RowDropTarget
    }
    expect(first.row.id).toBe("1")
    expect(first.over.type === "table" && first.over.table).toBe(right)

    await drag(
      grips("Left")[1]!,
      screen.getByText("Trash").getBoundingClientRect()
    )
    expect(onRowDragEnd.mock.calls[1]![0].over).toEqual({
      type: "zone",
      id: "trash",
    })
  })

  describe("released over empty page", () => {
    /** Drags the left table's first row 200px below everything. */
    async function dropBelowEverything() {
      const grip = grips("Left")[0]!
      const from = grip.getBoundingClientRect()
      const zone = screen.getByText("Trash").getBoundingClientRect()
      await dragPointer(grip, {
        dx: zone.left + 20 - from.left,
        dy: zone.bottom + 200 - from.top,
      })
      await nextFrame()
    }

    it("drops the row nowhere", async () => {
      const onRowDragEnd = vi.fn()
      const onRowDropRefused = vi.fn()
      render(
        <DataTableDndProvider>
          <Table
            label="Left"
            data={rows("left")}
            onRowDragEnd={onRowDragEnd}
            onRowDropRefused={onRowDropRefused}
          />
          <Table label="Right" data={rows("right")} />
          <Zone />
        </DataTableDndProvider>
      )
      await nextFrame()
      await dropBelowEverything()
      expect(onRowDragEnd).not.toHaveBeenCalled()
      expect(onRowDropRefused).not.toHaveBeenCalled()
    })

    // The rows below the fold keep their place on the page, under the zone.
    it("ignores the rows a scrolling table has out of view", async () => {
      const onRowDragEnd = vi.fn()
      render(
        <DataTableDndProvider>
          <div style={{ display: "flex", gap: 40, alignItems: "start" }}>
            <Table
              label="Left"
              data={rows("left")}
              onRowDragEnd={onRowDragEnd}
            />
            <div>
              <Table
                label="Right"
                data={manyRows}
                slotProps={{ surface: { style: { maxHeight: 200 } } }}
              />
              <Zone />
            </div>
          </div>
        </DataTableDndProvider>
      )
      await nextFrame()
      const drop = async (below: number) => {
        const grip = grips("Left")[0]!
        const from = grip.getBoundingClientRect()
        const zone = screen.getByText("Trash").getBoundingClientRect()
        await dragPointer(grip, {
          dx: zone.left + 20 - from.left,
          dy: zone.top + zone.height / 2 + below - from.top,
        })
        await nextFrame()
      }
      await drop(0)
      expect(onRowDragEnd.mock.calls.map(([args]) => args.over)).toEqual([
        { type: "zone", id: "trash" },
      ])
      await drop(200)
      expect(onRowDragEnd).toHaveBeenCalledTimes(1)
    })

    it("refuses nothing in a table without a provider", async () => {
      const onRowDropRefused = vi.fn()
      render(
        <>
          <Table
            label="Left"
            data={rows("left")}
            onRowDropRefused={onRowDropRefused}
          />
          <div className="h-24">Trash</div>
        </>
      )
      await nextFrame()
      await dropBelowEverything()
      expect(onRowDropRefused).not.toHaveBeenCalled()
    })

    it("still reorders to the nearest row of its own table", async () => {
      const onRowDragEnd = vi.fn()
      const onRowOrderChange = vi.fn()
      render(
        <DataTableDndProvider>
          <Table
            label="Left"
            data={rows("left")}
            enableRowOrdering
            onRowOrderChange={onRowOrderChange}
            onRowDragEnd={onRowDragEnd}
          />
          <Zone />
        </DataTableDndProvider>
      )
      await nextFrame()
      await dropBelowEverything()
      expect(onRowDragEnd).not.toHaveBeenCalled()
      expect(onRowOrderChange).toHaveBeenCalledWith("1", "4")
    })
  })

  it("moves a row to a zone with the keyboard", async () => {
    const onRowDragEnd = vi.fn()
    render(
      <DataTableDndProvider>
        <Table label="Left" data={rows("left")} onRowDragEnd={onRowDragEnd} />
        <Zone />
      </DataTableDndProvider>
    )
    await nextFrame()
    grips("Left")[3]!.focus()
    await userEvent.keyboard("[Space]")
    await nextFrame()
    for (let i = 0; i < 4 && !document.querySelector("[data-over]"); i++) {
      await userEvent.keyboard("[ArrowDown]")
      await nextFrame()
    }
    await userEvent.keyboard("[Space]")
    await nextFrame()
    expect(onRowDragEnd.mock.calls.map(([args]) => args.over)).toEqual([
      { type: "zone", id: "trash" },
    ])
  })
})
