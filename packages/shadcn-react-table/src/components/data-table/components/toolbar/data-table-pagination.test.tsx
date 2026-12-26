import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { DataTable } from "../../core/data-table"
import type { DataTableInstance, UseDataTableOptions } from "../../core/types"
import { useDataTable } from "../../core/use-data-table"
import { pageRange } from "../../helpers/row-counts"

// Vitest globals are off, so Testing Library does not auto-unmount.
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

type Row = { id: string; n: number }
const data: Row[] = Array.from({ length: 30 }, (_, i) => ({
  id: String(i),
  n: i,
}))

/** A screen as narrow (or wide) as a phone, for `matchMedia`. */
function screenWidth(phone: boolean) {
  const listeners = new Set<() => void>()
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: phone && query.includes("max-width"),
      media: query,
      addEventListener: (_: string, fn: () => void) => listeners.add(fn),
      removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
    }))
  )
}

function Table({
  onTable,
  ...options
}: Partial<UseDataTableOptions<Row>> & {
  onTable: (t: DataTableInstance<Row>) => void
}) {
  const table = useDataTable<Row>({
    data,
    columns: [{ accessorKey: "n", header: "N" }],
    getRowId: (row) => row.id,
    ...options,
  })
  onTable(table)
  return <DataTable table={table} />
}

const sizePicker = () => screen.getByRole("combobox", { name: "Rows per page" })

describe("rows per page", () => {
  it("is the native picker on a phone", () => {
    screenWidth(true)
    let table!: DataTableInstance<Row>
    render(<Table onTable={(t) => (table = t)} />)
    const picker = sizePicker()
    expect(picker.tagName).toBe("SELECT")
    expect((picker as HTMLSelectElement).value).toBe("10")
    act(() => {
      fireEvent.change(picker, { target: { value: "25" } })
    })
    expect(table.getState().pagination.pageSize).toBe(25)
  })

  it("is the styled select on wider screens", () => {
    screenWidth(false)
    render(<Table onTable={() => {}} />)
    expect(sizePicker().tagName).toBe("BUTTON")
  })
})

describe("a page size that is not an option", () => {
  const initialState = { pagination: { pageIndex: 0, pageSize: 20 } }

  it("is offered, and picked, on a phone", () => {
    screenWidth(true)
    render(<Table onTable={() => {}} initialState={initialState} />)
    const picker = sizePicker() as HTMLSelectElement
    expect(picker.value).toBe("20")
    expect([...picker.options].map((option) => option.value)).toEqual([
      "5",
      "10",
      "20",
      "25",
      "50",
      "100",
    ])
  })

  it("keeps the options in the order given", () => {
    screenWidth(true)
    render(
      <Table
        onTable={() => {}}
        initialState={initialState}
        pageSizeOptions={[10, 15]}
      />
    )
    const picker = sizePicker() as HTMLSelectElement
    expect([...picker.options].map((option) => option.value)).toEqual([
      "10",
      "15",
      "20",
    ])
  })
})

describe("server pages of an unknown number", () => {
  const options = {
    data: data.slice(0, 10),
    manualPagination: true,
    pageCount: -1,
    initialState: { pagination: { pageIndex: 3, pageSize: 10 } },
  }

  it("has no last page to go to", () => {
    screenWidth(false)
    let table!: DataTableInstance<Row>
    render(<Table onTable={(t) => (table = t)} {...options} />)
    const last = screen.getByRole<HTMLButtonElement>("button", {
      name: "Go to last page",
    })
    expect(last.disabled).toBe(true)
    fireEvent.click(last)
    expect(table.getState().pagination.pageIndex).toBe(3)
    expect(screen.getByText("31–40 of 40")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Go to next page" }))
    expect(table.getState().pagination.pageIndex).toBe(4)
  })

  it("lists the pages reached so far", () => {
    screenWidth(false)
    render(
      <Table onTable={() => {}} {...options} paginationDisplayMode="pages" />
    )
    for (const page of [1, 2, 3, 4]) {
      expect(
        screen.getByRole("button", { name: `Go to page ${page}` })
      ).toBeTruthy()
    }
    expect(screen.queryByRole("button", { name: "Go to page 5" })).toBeNull()
  })

  it("still goes to a last page that is known", () => {
    screenWidth(false)
    let table!: DataTableInstance<Row>
    render(<Table onTable={(t) => (table = t)} {...options} pageCount={6} />)
    fireEvent.click(screen.getByRole("button", { name: "Go to last page" }))
    expect(table.getState().pagination.pageIndex).toBe(5)
  })
})

type GroupedRow = { id: string; g: string; n: number }
const grouped: GroupedRow[] = ["a", "b", "c"].flatMap((g) =>
  Array.from({ length: 10 }, (_, i) => ({ id: `${g}${i}`, g, n: i }))
)

function GroupedTable({
  grouping,
  onTable,
}: {
  grouping: string[]
  onTable: (t: DataTableInstance<GroupedRow>) => void
}) {
  const table = useDataTable<GroupedRow>({
    data: grouped,
    columns: [
      { accessorKey: "g", header: "G" },
      { accessorKey: "n", header: "N" },
    ],
    getRowId: (row) => row.id,
    enableGrouping: true,
    initialState: { grouping, expanded: true },
  })
  onTable(table)
  return <DataTable table={table} />
}

describe("page range", () => {
  it("counts every row when nothing is grouped", () => {
    screenWidth(false)
    let table!: DataTableInstance<GroupedRow>
    render(<GroupedTable grouping={[]} onTable={(t) => (table = t)} />)
    expect(pageRange(table)).toEqual({ start: 1, end: 10, totalRows: 30 })
  })

  it("counts records only when grouped: a group's heading row is none", () => {
    screenWidth(false)
    let table!: DataTableInstance<GroupedRow>
    render(<GroupedTable grouping={["g"]} onTable={(t) => (table = t)} />)
    // Page 1: heading a, then a0–a8.
    expect(pageRange(table)).toEqual({ start: 1, end: 9, totalRows: 30 })
    act(() => table.setPageIndex(1))
    // Page 2: a9, heading b, then b0–b7.
    expect(pageRange(table)).toEqual({ start: 10, end: 18, totalRows: 30 })
  })
})
