import type { ColumnFiltersState } from "@tanstack/react-table"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import * as React from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { DataTable } from "../../../core/data-table"
import type {
  DataTableInstance,
  FilterVariant,
  UseDataTableOptions,
} from "../../../core/types"
import { useDataTable } from "../../../core/use-data-table"

type Row = { id: string; name: string; age: number }
const rows: Row[] = [
  { id: "1", name: "abc", age: 10 },
  { id: "2", name: "abd", age: 20 },
]

type Options = Partial<UseDataTableOptions<Row>>
let table!: DataTableInstance<Row>

const columns = (
  variant: FilterVariant
): UseDataTableOptions<Row>["columns"] => [
  { accessorKey: "name", header: "Name", meta: { filterVariant: variant } },
  { accessorKey: "age", header: "Age", meta: { filterVariant: "range" } },
]

function Harness({
  onTable,
  ...options
}: Options & { onTable: (table: DataTableInstance<Row>) => void }) {
  const instance = useDataTable<Row>({
    columns: columns("text"),
    data: rows,
    getRowId: (row) => row.id,
    ...options,
    initialState: { showColumnFilters: true, ...options.initialState },
  })
  onTable(instance)
  return <DataTable table={instance} />
}

const mount = (options: Options = {}) =>
  render(<Harness {...options} onTable={(t) => (table = t)} />)

/** Keeps the filters in state that catches up `lag` ms later (a router). */
function Lagging({ lag, ...options }: Options & { lag: number }) {
  const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>(
    []
  )
  return (
    <Harness
      {...options}
      state={{ columnFilters }}
      onColumnFiltersChange={(updater) =>
        setTimeout(() => setColumnFilters(updater), lag)
      }
      onTable={(t) => (table = t)}
    />
  )
}

const input = (label: string) =>
  screen.getByLabelText(label) as HTMLInputElement
const type = (label: string, value: string) =>
  fireEvent.change(input(label), { target: { value } })
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))
const filters = () => table.getState().columnFilters

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe("typing in a column filter", () => {
  it("filters client-side rows at once", () => {
    mount()
    type("Filter by Name", "abc")
    expect(table.getRowModel().rows.map((row) => row.id)).toEqual(["1"])
  })

  it.each(["text", "autocomplete"] as const)(
    "keeps every keystroke of a %s filter while the state catches up",
    (variant) => {
      render(<Lagging lag={50} columns={columns(variant)} />)
      for (const value of ["a", "ab", "abc"]) {
        type("Filter by Name", value)
        wait(20)
        expect(input("Filter by Name").value).toBe(value)
      }
      wait(200)
      expect(input("Filter by Name").value).toBe("abc")
      expect(filters()).toEqual([{ id: "name", value: "abc" }])
    }
  )

  it("keeps both bounds of a number range while the state catches up", () => {
    render(<Lagging lag={50} />)
    type("Min", "1")
    wait(20)
    type("Min", "15")
    type("Max", "20")
    wait(200)
    expect([input("Min").value, input("Max").value]).toEqual(["15", "20"])
    expect(filters()).toEqual([{ id: "age", value: ["15", "20"] }])
  })

  it("clears for good before the state has caught up", () => {
    render(<Lagging lag={50} />)
    type("Filter by Name", "a")
    type("Filter by Name", "")
    wait(200)
    expect(input("Filter by Name").value).toBe("")
    expect(filters()).toEqual([])
  })
})

describe("typing in a column filter under manualFiltering", () => {
  it.each([
    ["text", "Filter by Name", "abc"],
    ["autocomplete", "Filter by Name", "abc"],
    ["number", "Min", ["15", ""]],
  ] as const)(
    "sends one change for a burst of keystrokes in a %s filter",
    (variant, label, value) => {
      const onColumnFiltersChange = vi.fn()
      mount({
        manualFiltering: true,
        onColumnFiltersChange,
        columns: columns(variant === "autocomplete" ? variant : "text"),
      })
      const text = typeof value === "string" ? value : value[0]
      for (let end = 1; end <= text.length; end++) {
        type(label, text.slice(0, end))
        wait(100)
      }
      expect(input(label).value).toBe(text)
      expect(onColumnFiltersChange).not.toHaveBeenCalled()
      wait(300)
      expect(onColumnFiltersChange).toHaveBeenCalledTimes(1)
      expect(onColumnFiltersChange.mock.calls[0]![0]([])).toMatchObject([
        { value },
      ])
    }
  )

  it("sends a cleared filter at once", () => {
    mount({
      manualFiltering: true,
      initialState: { columnFilters: [{ id: "name", value: "a" }] },
    })
    fireEvent.click(screen.getByRole("button", { name: "Clear filter" }))
    expect(filters()).toEqual([])
    expect(input("Filter by Name").value).toBe("")
  })

  it("sends nothing after a reset", () => {
    mount({ manualFiltering: true })
    type("Filter by Name", "abc")
    // A click on a reset button takes the focus from the field first.
    fireEvent.blur(input("Filter by Name"))
    act(() => table.setColumnFilters([]))
    wait(500)
    expect(filters()).toEqual([])
    expect(input("Filter by Name").value).toBe("")
  })

  it("drops the text typed for the previous mode", () => {
    mount({ manualFiltering: true })
    type("Filter by Name", "abc")
    act(() => table.setColumnFilterMode("name", "startsWith"))
    wait(500)
    expect(filters()).toEqual([])
    expect(input("Filter by Name").value).toBe("")
  })

  it("sends nothing after the field is gone", () => {
    const onColumnFiltersChange = vi.fn()
    mount({ manualFiltering: true, onColumnFiltersChange })
    type("Filter by Name", "abc")
    cleanup()
    wait(500)
    expect(onColumnFiltersChange).not.toHaveBeenCalled()
  })
})

describe("clearing an Empty filter", () => {
  it.each<[string, () => void]>([
    ["resetColumnFilters", () => table.resetColumnFilters(true)],
    ["setColumnFilters", () => table.setColumnFilters([])],
    [
      "the column's setFilterValue",
      () => table.getColumn("name")!.setFilterValue(undefined),
    ],
  ])("brings the text field back, through %s", (_, clear) => {
    mount()
    act(() => table.setColumnFilterMode("name", "empty"))
    expect(screen.queryByLabelText("Filter by Name")).toBeNull()
    expect(table.getRowModel().rows).toHaveLength(0)

    act(clear)
    expect(table.getRowModel().rows).toHaveLength(2)
    type("Filter by Name", "abc")
    expect(table.getRowModel().rows.map((row) => row.id)).toEqual(["1"])
    // A server that reads the modes sees the one that is on screen.
    expect(table.getState().columnFilterModes.name).toBe("contains")
  })

  it("goes back to the column's own mode", () => {
    mount({
      columns: [
        {
          accessorKey: "name",
          header: "Name",
          meta: { filterMode: "endsWith" },
        },
      ],
    })
    act(() => table.setColumnFilterMode("name", "notEmpty"))
    act(() => table.resetColumnFilters(true))
    type("Filter by Name", "d")
    expect(table.getRowModel().rows.map((row) => row.id)).toEqual(["2"])
  })
})
