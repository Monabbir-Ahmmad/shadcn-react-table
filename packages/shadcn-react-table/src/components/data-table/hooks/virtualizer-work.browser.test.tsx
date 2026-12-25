import { act, cleanup, render, screen } from "@testing-library/react"
import * as React from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { nextFrame } from "../../../../test/browser/pointer"
import { DataTable } from "../core/data-table"
import type { DataTableColumnDef } from "../core/table-types"
import type { DataTableInstance, UseDataTableOptions } from "../core/types"
import { useDataTable } from "../core/use-data-table"

afterEach(cleanup)

type Row = { id: string } & Record<string, string>

const COLUMNS = 30

const columns: DataTableColumnDef<Row>[] = Array.from(
  { length: COLUMNS },
  (_, i) => ({ accessorKey: `c${i}`, header: `Column ${i}`, size: 150 })
)

const data: Row[] = Array.from({ length: 300 }, (_, row) => ({
  id: String(row),
  ...Object.fromEntries(columns.map((_, i) => [`c${i}`, `r${row}c${i}`])),
}))

const slotProps = { surface: { className: "h-[400px] max-h-none w-[700px]" } }

let table!: DataTableInstance<Row>
const keep = (instance: DataTableInstance<Row>) => {
  table = instance
}

/** The number of rows each commit of the table put on the page. */
const drawnRows: number[] = []

function Table(options: Partial<UseDataTableOptions<Row>>) {
  const instance = useDataTable<Row>({
    columns,
    data,
    getRowId: (row) => row.id,
    enablePagination: false,
    enableColumnResizing: true,
    enableAnimations: false,
    slotProps,
    ...options,
  })
  keep(instance)
  React.useLayoutEffect(() => {
    drawnRows.push(document.querySelectorAll("tbody tr[data-row-id]").length)
  })
  return <DataTable table={instance} />
}

const surface = () =>
  document.querySelector<HTMLElement>('[data-slot="data-table-surface"]')!

/** Waits until the browser has reported the end of a scroll and the
 *  virtualizers answered it (they wait 150 ms after the last event). */
const settle = async () => {
  await nextFrame()
  await new Promise((resolve) => setTimeout(resolve, 250))
  await nextFrame()
}

/** The id of a row in the middle of the visible part of the surface. */
const shownRow = () => {
  const box = surface().getBoundingClientRect()
  return document
    .elementFromPoint(box.left + 40, box.top + 200)
    ?.closest("tr")
    ?.getAttribute("data-row-id")
}

describe("a table without virtualization", () => {
  it("renders nothing while it scrolls", async () => {
    const commits = vi.fn()
    render(
      <React.Profiler id="table" onRender={commits}>
        <Table />
      </React.Profiler>
    )
    await settle()
    commits.mockClear()
    for (const offset of [100, 200, 300]) {
      surface().scrollTop = offset
      surface().scrollLeft = offset
      await nextFrame()
    }
    await settle()
    expect(surface().scrollTop).toBe(300)
    expect(commits).not.toHaveBeenCalled()
  })

  it("starts and stops virtualizing where it is scrolled to", async () => {
    const { rerender } = render(<Table rowHeight={40} />)
    await settle()
    surface().scrollTop = 4000
    surface().scrollLeft = 1500
    await settle()
    const shown = shownRow()
    expect(shown).toBeTruthy()
    const drawn = () => document.querySelectorAll("tbody td[data-column-id]")
    const all = data.length * COLUMNS
    expect(drawn()).toHaveLength(all)

    drawnRows.length = 0
    rerender(
      <Table
        rowHeight={40}
        enableRowVirtualization
        enableColumnVirtualization
      />
    )
    await settle()
    // Never an empty table in between.
    expect(Math.min(...drawnRows)).toBeGreaterThan(5)
    expect(drawn().length).toBeGreaterThan(0)
    expect(drawn().length).toBeLessThan(all / 10)
    expect(surface().scrollTop).toBe(4000)
    expect(surface().scrollLeft).toBe(1500)
    expect(shownRow()).toBe(shown)
    // It follows the scroll from here.
    surface().scrollTop = 8000
    surface().scrollLeft = 0
    await settle()
    expect(shownRow()).toBe(String(Number(shown) + 100))
    expect(screen.queryByText(`r${Number(shown) + 100}c0`)).not.toBeNull()

    rerender(<Table rowHeight={40} />)
    await settle()
    expect(drawn()).toHaveLength(all)
    expect(surface().scrollTop).toBe(8000)
  })
})

describe("a replaced top toolbar of a table with row virtualization", () => {
  it("is not drawn again while the rows scroll", async () => {
    const toolbar = vi.fn(() => null)
    render(<Table enableRowVirtualization renderTopToolbar={toolbar} />)
    await settle()
    const first = shownRow()
    toolbar.mockClear()
    for (const offset of [1000, 2000, 3000, 4000]) {
      surface().scrollTop = offset
      await nextFrame()
    }
    await settle()
    // The table drew other rows meanwhile.
    expect(shownRow()).not.toBe(first)
    expect(document.querySelector(`tr[data-row-id="${first}"]`)).toBeNull()
    expect(toolbar).not.toHaveBeenCalled()
  })
})

describe("the detail panels of a table with row virtualization", () => {
  const panel = vi.fn()
  const DetailPanel = ({ text }: { text: string }) => (
    <div style={{ height: 100 }}>{text}</div>
  )
  const renderDetailPanel: UseDataTableOptions<Row>["renderDetailPanel"] = ({
    row,
    table,
  }) => {
    panel(row.id)
    return (
      <DetailPanel
        text={`panel ${row.id} ${String(row.getIsSelected())} ${table.getState().sorting.length}`}
      />
    )
  }
  const options: Partial<UseDataTableOptions<Row>> = {
    columns: columns.slice(0, 2),
    enableRowVirtualization: true,
    enableRowSelection: true,
    renderDetailPanel,
    initialState: { expanded: { "0": true, "1": true, "2": true } },
  }

  it("draws an open panel once while the rows scroll", async () => {
    render(<Table {...options} />)
    await settle()
    expect(screen.getByText("panel 1 false 0")).toBeTruthy()
    panel.mockClear()
    for (const offset of [20, 40, 60, 80, 100, 120]) {
      surface().scrollTop = offset
      await nextFrame()
    }
    await settle()
    expect(screen.getByText("panel 1 false 0")).toBeTruthy()
    expect(panel).not.toHaveBeenCalled()
  })

  it("draws the panel again for what it reads, and measures it", async () => {
    const { rerender } = render(<Table {...options} />)
    await settle()
    act(() => table.getRow("0").toggleSelected())
    expect(screen.getByText("panel 0 true 0")).toBeTruthy()
    expect(screen.getByText("panel 1 false 0")).toBeTruthy()
    act(() => table.setSorting([{ id: "c0", desc: false }]))
    expect(screen.getByText("panel 0 true 1")).toBeTruthy()

    // A panel that grew: the virtualizer knows its real height, so the total
    // it lays out grows by as much.
    const scrollHeight = surface().scrollHeight
    rerender(
      <Table
        {...options}
        renderDetailPanel={({ row }) => (
          <div style={{ height: 340 }}>new {row.id}</div>
        )}
      />
    )
    await settle()
    expect(screen.getByText("new 0")).toBeTruthy()
    expect(surface().scrollHeight).toBeGreaterThan(scrollHeight + 200)
  })
})
