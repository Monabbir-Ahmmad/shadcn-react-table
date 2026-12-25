import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { DataTable } from "../core/data-table"
import type { FilterVariant, UseDataTableOptions } from "../core/types"
import { useDataTable } from "../core/use-data-table"

type Row = { id: string; name: string; age: number }
type Options = Partial<UseDataTableOptions<Row>>

const rows: Row[] = [
  { id: "1", name: "abc", age: 10 },
  { id: "2", name: "abd", age: 20 },
]

const columns = (
  variant: FilterVariant
): UseDataTableOptions<Row>["columns"] => [
  { accessorKey: "name", header: "Name", meta: { filterVariant: variant } },
  { accessorKey: "age", header: "Age", meta: { filterVariant: "range" } },
]

function Table(options: Options) {
  const table = useDataTable<Row>({
    columns: columns("text"),
    data: rows,
    getRowId: (row) => row.id,
    initialState: { showColumnFilters: true },
    ...options,
  })
  return <DataTable table={table} />
}

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

// The changelog gives this figure, and there is no option to change it.
describe("how long a column filter waits under manualFiltering", () => {
  it.each([
    ["text", "Filter by Name", "a"],
    ["autocomplete", "Filter by Name", "a"],
    ["number", "Filter by Age (Min)", "15"],
  ] as const)(
    "is 300 ms after the last key in a %s filter",
    (variant, label, text) => {
      const onColumnFiltersChange = vi.fn()
      render(
        <Table
          manualFiltering
          onColumnFiltersChange={onColumnFiltersChange}
          columns={columns(variant === "autocomplete" ? variant : "text")}
        />
      )
      type(label, text)
      wait(299)
      expect(onColumnFiltersChange).not.toHaveBeenCalled()
      wait(1)
      expect(onColumnFiltersChange).toHaveBeenCalledTimes(1)
    }
  )

  it("is no time at all when the table filters the rows itself", () => {
    const onColumnFiltersChange = vi.fn()
    render(<Table onColumnFiltersChange={onColumnFiltersChange} />)
    type("Filter by Name", "a")
    expect(onColumnFiltersChange).toHaveBeenCalledTimes(1)
  })
})
