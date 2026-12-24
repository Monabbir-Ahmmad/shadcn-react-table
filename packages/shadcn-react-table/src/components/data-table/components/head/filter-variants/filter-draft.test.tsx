import {
  functionalUpdate,
  type ColumnFiltersState,
} from "@tanstack/react-table"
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

/** Keeps the filters in a router: of the changes made within `lag` ms only the
 *  last one is ever stored. */
function Merging({ lag, ...options }: Options & { lag: number }) {
  const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>(
    []
  )
  const pending = React.useRef<ReturnType<typeof setTimeout>>(undefined)
  return (
    <>
      <button onClick={() => setColumnFilters([])}>Clear all</button>
      <button onClick={() => setColumnFilters([{ id: "name", value: "a" }])}>
        Saved view
      </button>
      <Harness
        {...options}
        state={{ columnFilters }}
        onColumnFiltersChange={(updater) => {
          const next = functionalUpdate(updater, columnFilters)
          clearTimeout(pending.current)
          pending.current = setTimeout(() => setColumnFilters(next), lag)
        }}
        onTable={(t) => (table = t)}
      />
    </>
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
    type("Filter by Age (Min)", "1")
    wait(20)
    type("Filter by Age (Min)", "15")
    type("Filter by Age (Max)", "20")
    wait(200)
    expect([
      input("Filter by Age (Min)").value,
      input("Filter by Age (Max)").value,
    ]).toEqual(["15", "20"])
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

describe("a column filter whose owner refuses or shortens the text", () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  /** Keeps at most two characters of the name filter, and digits out of it. */
  function Strict() {
    const [columnFilters, setColumnFilters] =
      React.useState<ColumnFiltersState>([])
    return (
      <Harness
        state={{ columnFilters }}
        onColumnFiltersChange={(updater) =>
          setColumnFilters((old) =>
            functionalUpdate(updater, old).flatMap(({ id, value }) => {
              const kept = String(value).replace(/\d/g, "").slice(0, 2)
              return kept ? [{ id, value: kept }] : []
            })
          )
        }
        onTable={(t) => (table = t)}
      />
    )
  }

  it.each([
    ["7", ""],
    ["abc", "ab"],
  ])("shows what is applied once the user left: %s", (typed, applied) => {
    render(<Strict />)
    const field = screen.getByLabelText<HTMLInputElement>("Filter by Name")
    fireEvent.change(field, { target: { value: typed } })
    fireEvent.blur(field)
    act(() => void vi.advanceTimersByTime(1000))
    expect(field.value).toBe(applied)
    expect(table.getColumn("name")!.getFilterValue() ?? "").toBe(applied)
  })

  it("leaves the text alone while the user is in the field", () => {
    render(<Strict />)
    const field = screen.getByLabelText<HTMLInputElement>("Filter by Name")
    fireEvent.change(field, { target: { value: "abc" } })
    fireEvent.blur(field)
    fireEvent.change(field, { target: { value: "abcd" } })
    act(() => void vi.advanceTimersByTime(5000))
    expect(field.value).toBe("abcd")
  })
})

describe("resetting a column filter whose text is still on its way", () => {
  const rowIds = () => table.getRowModel().rows.map((row) => row.id)

  it.each<[string, () => void]>([
    ["resetColumnFilters", () => table.resetColumnFilters()],
    ["setColumnFilters", () => table.setColumnFilters([])],
    [
      "the column's setFilterValue",
      () => table.getColumn("name")!.setFilterValue(undefined),
    ],
  ])("empties the field, through %s", (_, reset) => {
    for (const Holder of [Merging, Lagging]) {
      render(<Holder lag={100} />)
      type("Filter by Name", "abc")
      wait(50)
      act(reset)
      expect(input("Filter by Name").value).toBe("")
      wait(500)
      expect(input("Filter by Name").value).toBe("")
      expect(rowIds()).toEqual(["1", "2"])
      cleanup()
    }
  })

  it("empties both bounds of a number range", () => {
    render(<Merging lag={100} />)
    type("Filter by Age (Min)", "15")
    act(() => table.resetColumnFilters())
    wait(500)
    expect(input("Filter by Age (Min)").value).toBe("")
  })

  it("keeps the text when another column's filter changes", () => {
    render(<Lagging lag={100} />)
    type("Filter by Name", "abc")
    act(() => table.getColumn("age")!.setFilterValue([5, 15]))
    expect(input("Filter by Name").value).toBe("abc")
    wait(500)
    expect(input("Filter by Name").value).toBe("abc")
    expect(filters()).toHaveLength(2)
  })

  it("shows the filter that replaces the text", () => {
    render(<Merging lag={100} />)
    type("Filter by Name", "ab")
    act(() => table.setColumnFilters([{ id: "name", value: "abd" }]))
    wait(500)
    expect(input("Filter by Name").value).toBe("abd")
    expect(rowIds()).toEqual(["2"])
  })

  it.each<[string, () => void]>([
    ["the table", () => act(() => table.resetColumnFilters())],
    [
      "the owner of the state",
      () => fireEvent.click(screen.getByRole("button", { name: "Clear all" })),
    ],
  ])("empties the field after writes that were merged, by %s", (_, reset) => {
    render(<Merging lag={100} />)
    type("Filter by Name", "a")
    type("Filter by Name", "")
    wait(200)
    type("Filter by Name", "a")
    wait(200)
    expect(filters()).toEqual([{ id: "name", value: "a" }])
    reset()
    wait(200)
    expect(input("Filter by Name").value).toBe("")
    expect(rowIds()).toEqual(["1", "2"])
  })

  it("shows a filter set after text that was typed and deleted again", () => {
    render(<Merging lag={100} />)
    type("Filter by Name", "a")
    type("Filter by Name", "")
    wait(1500)
    fireEvent.click(screen.getByRole("button", { name: "Saved view" }))
    expect(input("Filter by Name").value).toBe("a")
  })
})

describe("typing in a column filter under manualFiltering", () => {
  it.each([
    ["text", "Filter by Name", "abc"],
    ["autocomplete", "Filter by Name", "abc"],
    ["number", "Filter by Age (Min)", ["15", ""]],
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

  it("drops the text on a reset that leaves the focus in the field", () => {
    const onColumnFiltersChange = vi.fn()
    mount({ manualFiltering: true, onColumnFiltersChange })
    type("Filter by Name", "abc")
    act(() => table.resetColumnFilters())
    expect(input("Filter by Name").value).toBe("")
    wait(500)
    // The reset itself, and no text after it.
    expect(onColumnFiltersChange).toHaveBeenCalledTimes(1)
  })
})

describe("a column filter field that goes before the pause is over", () => {
  const mountStrict = (options: Options = {}) => {
    const onChange = vi.fn()
    function Owner() {
      const [columnFilters, setColumnFilters] =
        React.useState<ColumnFiltersState>([])
      return (
        <Harness
          manualFiltering
          {...options}
          state={{ columnFilters }}
          onColumnFiltersChange={(updater) => {
            onChange()
            setColumnFilters(updater)
          }}
          onTable={(t) => (table = t)}
        />
      )
    }
    const view = render(
      <React.StrictMode>
        <Owner />
      </React.StrictMode>
    )
    return { ...view, onChange }
  }

  it("sends the text once", () => {
    const { onChange } = mountStrict()
    expect(onChange).not.toHaveBeenCalled()
    type("Filter by Name", "abc")
    act(() => table.setShowColumnFilters(false))
    expect(screen.queryByLabelText("Filter by Name")).toBeNull()
    expect(filters()).toEqual([{ id: "name", value: "abc" }])
    wait(500)
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it("sends the text once when it also loses the focus", () => {
    const { onChange } = mountStrict()
    type("Filter by Name", "abc")
    act(() => {
      fireEvent.blur(input("Filter by Name"))
      table.setShowColumnFilters(false)
    })
    expect(filters()).toEqual([{ id: "name", value: "abc" }])
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it("sends the text when the whole table goes", () => {
    const { unmount, onChange } = mountStrict()
    type("Filter by Name", "abc")
    unmount()
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it("sends nothing after a reset", () => {
    mountStrict()
    type("Filter by Name", "abc")
    act(() => {
      table.resetColumnFilters()
      table.setShowColumnFilters(false)
    })
    wait(500)
    expect(filters()).toEqual([])
  })

  it.each([
    ["name", "empty", "Filter by Name", [{ id: "name", value: "empty" }]],
    ["age", "lessThan", "Filter by Age (Min)", []],
  ])("sends nothing when %s changes to %s", (id, mode, label, expected) => {
    mountStrict()
    type(label, "15")
    act(() => table.setColumnFilterMode(id, mode))
    expect(screen.queryByLabelText(label)).toBeNull()
    wait(500)
    expect(filters()).toEqual(expected)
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

describe("Empty and Not empty", () => {
  const withBlank: Row[] = [...rows, { id: "3", name: "", age: 30 }]
  const rowIds = () => table.getRowModel().rows.map((row) => row.id)

  it.each<[string, () => void]>([
    [
      "setColumnFilters",
      () => table.setColumnFilters([{ id: "name", value: "abc" }]),
    ],
    [
      "the column's setFilterValue",
      () => table.getColumn("name")!.setFilterValue("abc"),
    ],
  ])("end with a value from %s", (_, set) => {
    mount({ data: withBlank })
    act(() => table.setColumnFilterMode("name", "empty"))
    expect(rowIds()).toEqual(["3"])
    // Over the Empty filter, and after it was cleared.
    act(set)
    expect(rowIds()).toEqual(["1"])
    act(() => table.setColumnFilterMode("name", "notEmpty"))
    act(() => table.resetColumnFilters(true))
    act(set)
    expect(rowIds()).toEqual(["1"])
    expect(input("Filter by Name").value).toBe("abc")

    type("Filter by Name", "abd")
    expect(rowIds()).toEqual(["2"])
    expect(table.getState().columnFilterModes.name).toBe("contains")
  })

  it("keep out of the text typed after them", () => {
    render(<Lagging lag={50} data={withBlank} />)
    act(() => table.setColumnFilterMode("name", "empty"))
    wait(50)
    act(() => table.setColumnFilters([{ id: "name", value: "ab" }]))
    wait(50)
    type("Filter by Name", "abd")
    for (let ms = 0; ms < 200; ms += 10) {
      wait(10)
      expect(input("Filter by Name").value).toBe("abd")
    }
    expect(rowIds()).toEqual(["2"])
  })

  it("end for a column that starts with them", () => {
    mount({
      data: withBlank,
      columns: [
        { accessorKey: "name", header: "Name", meta: { filterMode: "empty" } },
      ],
      initialState: { columnFilters: [{ id: "name", value: "empty" }] },
    })
    expect(rowIds()).toEqual(["3"])
    act(() => table.setColumnFilters([{ id: "name", value: "abc" }]))
    expect(rowIds()).toEqual(["1"])
  })

  it.each(["empty", true, " "])("hold for the stored value %j", (value) => {
    mount({
      data: withBlank,
      initialState: {
        columnFilterModes: { name: "empty" },
        columnFilters: [{ id: "name", value }],
      },
    })
    expect(rowIds()).toEqual(["3"])
    expect(screen.queryByLabelText("Filter by Name")).toBeNull()
  })

  it("leave the words themselves searchable", () => {
    mount({ data: [...withBlank, { id: "4", name: "empty box", age: 40 }] })
    type("Filter by Name", "empty")
    expect(rowIds()).toEqual(["4"])
    act(() => table.setColumnFilterMode("name", "empty"))
    act(() => table.resetColumnFilters(true))
    type("Filter by Name", "empty")
    expect(rowIds()).toEqual(["4"])
  })
})
