import { act, cleanup, render } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { nextFrame } from "../../../../test/browser/pointer"
import { DataTable } from "../core/data-table"
import type { DataTableInstance, UseDataTableOptions } from "../core/types"
import { useDataTable } from "../core/use-data-table"

afterEach(cleanup)

type Row = { id: string; name: string }
const data: Row[] = [
  { id: "1", name: "Ada" },
  { id: "2", name: "Alan" },
]

function Table({
  onTable,
  ...options
}: Partial<UseDataTableOptions<Row>> & {
  onTable?: (table: DataTableInstance<Row>) => void
}) {
  const table = useDataTable<Row>({
    data,
    columns: [{ accessorKey: "name", header: "Name" }],
    getRowId: (row) => row.id,
    ...options,
  })
  onTable?.(table)
  // Room above the table: a glide measured from the wrong place shows.
  return (
    <div style={{ paddingTop: 300 }}>
      <DataTable table={table} />
    </div>
  )
}

const slot = (name: string) =>
  document.querySelector<HTMLElement>(`[data-slot="${name}"]`)!

/** How far away an element starts its glide, in px. */
const glideOf = (el: HTMLElement) => {
  const offsets = el
    .getAnimations()
    .filter((a) => !(a instanceof CSSTransition))
    .map((a) => {
      const [first] = (a.effect as KeyframeEffect).getKeyframes()
      return new DOMMatrix(String(first!.transform)).m42
    })
  expect(offsets).toHaveLength(1)
  return offsets[0]!
}

describe("strips that push the table down", () => {
  it("glides the table by the banner's height when rows are dragged by themselves", async () => {
    let table!: DataTableInstance<Row>
    render(
      <Table
        enableRowSelection
        enableRowOrdering
        rowDragMode="row"
        onTable={(t) => (table = t)}
      />
    )
    await nextFrame()
    act(() => table.toggleAllRowsSelected(true))
    const { height } = slot("data-table-alert-banner").getBoundingClientRect()
    expect(glideOf(slot("data-table-surface"))).toBeCloseTo(-height, 0)
    act(() => table.toggleAllRowsSelected(false))
    expect(glideOf(slot("data-table-surface"))).toBeCloseTo(height, 0)
  })

  it("glides the bottom toolbar by the height of the group zone above it", async () => {
    const { rerender } = render(<Table positionToolbarDropZone="bottom" />)
    await nextFrame()
    const before = slot("data-table-bottom-toolbar").getBoundingClientRect().top
    rerender(<Table positionToolbarDropZone="bottom" enableGrouping />)
    const toolbar = slot("data-table-bottom-toolbar")
    const start = glideOf(toolbar)
    for (const a of toolbar.getAnimations()) a.finish()
    // It starts where it was before the zone came.
    const after = toolbar.getBoundingClientRect().top
    expect(after).toBeGreaterThan(before)
    expect(after + start).toBeCloseTo(before, 0)
  })
})
