import { act, cleanup, render } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { DataTable } from "./data-table"
import type { DataTableColumnDef } from "./table-types"
import type { DataTableInstance, UseDataTableOptions } from "./types"
import { useDataTable } from "./use-data-table"

// Vitest globals are off, so Testing Library does not auto-unmount.
afterEach(cleanup)

type Row = {
  id: string
  title: string
  note: string
  city: string
  code: string
  children?: Row[]
}

const LONG = "a value long enough to set the width"

const row = (id: string, values: Partial<Row> = {}): Row => ({
  id,
  title: `title ${id}`,
  note: `a note that is longer ${id}`,
  city: `a city with a long name ${id}`,
  code: id,
  ...values,
})

// In rows 2 and 4 the title spans the note, so neither of their texts counts.
const data: Row[] = [
  row("1"),
  row("2", { title: `${LONG} of two`, note: LONG }),
  row("3", { children: [row("3.1", { title: "a title inside the tree" })] }),
  row("4", { title: LONG, note: `${LONG} of four` }),
]

// jsdom has no canvas, so a character counts for 8px.
const WIDTHS = { title: 252, note: 252, city: 180 }
// Row 4 draws no span while its covered note is edited: its title and note
// count, and the note reaches the 400px limit.
const EDITED_WIDTHS = { title: 340, note: 400, city: 180 }

const columns: DataTableColumnDef<Row>[] = [
  {
    accessorKey: "title",
    header: "Title",
    spanColumns: ({ row }) => (["2", "4"].includes(row.id) ? 2 : 1),
  },
  { accessorKey: "note", header: "Note" },
  { accessorKey: "city", header: "City", maxSize: 180 },
  { accessorKey: "code", header: "Code", enableResizing: false },
]

function mount(options: Partial<UseDataTableOptions<Row>> = {}) {
  let instance!: DataTableInstance<Row>
  function Table() {
    const table = useDataTable<Row>({
      columns,
      data,
      getRowId: (r) => r.id,
      getSubRows: (r) => r.children,
      enableColumnResizing: true,
      initialState: { expanded: true },
      ...options,
    })
    instance = table
    return <DataTable table={table} />
  }
  render(<Table />)
  return instance
}

describe("fitting the columns", () => {
  it("gives every column the width it gets on its own", () => {
    const table = mount()
    act(() => table.autoSizeAllColumns())
    const together = table.getState().columnSizing
    act(() => table.resetColumnSizing(true))
    for (const id of ["title", "note", "city", "code"]) {
      act(() => table.autoSizeColumn(id))
    }
    expect(together).toEqual(table.getState().columnSizing)
    expect(together).toMatchObject(WIDTHS)
    expect(together).not.toHaveProperty("code")
  })

  it("reports all the widths in one change", () => {
    const onColumnSizingChange = vi.fn()
    const table = mount({ onColumnSizingChange })
    act(() => table.autoSizeAllColumns())
    expect(onColumnSizingChange).toHaveBeenCalledTimes(1)
    expect(onColumnSizingChange.mock.calls[0]![0]({ kept: 10 })).toMatchObject({
      kept: 10,
      ...WIDTHS,
    })
  })

  it("reports nothing when no column can be resized", () => {
    const onColumnSizingChange = vi.fn()
    const table = mount({ onColumnSizingChange, enableColumnResizing: false })
    act(() => table.autoSizeAllColumns())
    expect(onColumnSizingChange).not.toHaveBeenCalled()
  })

  it("does not look up the spans of a row again for every column", () => {
    // The owner stores nothing, so the widths cause no render: only the
    // measuring is counted.
    const onColumnSizingChange = vi.fn()
    const table = mount({ onColumnSizingChange })
    const cells = table.getRowModel().rows.flatMap((r) => r.getVisibleCells())
    const getColSpan = vi.spyOn(
      Object.getPrototypeOf(cells[0]) as { getColSpan: () => number },
      "getColSpan"
    )
    act(() => table.autoSizeAllColumns())
    expect(onColumnSizingChange).toHaveBeenCalled()
    expect(getColSpan.mock.calls.length).toBeLessThanOrEqual(cells.length)
    getColSpan.mockRestore()
  })

  it("counts a covered cell while it is edited", () => {
    const table = mount({ enableEditing: true })
    act(() => table.setEditingCell({ rowId: "4", columnId: "note" }))
    act(() => table.autoSizeAllColumns())
    expect(table.getState().columnSizing).toMatchObject(EDITED_WIDTHS)
  })
})
