import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import * as React from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { DataTable } from "../../../core/data-table"
import type {
  DataTableInstance,
  UseDataTableOptions,
} from "../../../core/types"
import { useDataTable } from "../../../core/use-data-table"

// Vitest globals are off, so Testing Library does not auto-unmount.
afterEach(cleanup)

type Row = { id: string; a: string; b: string; c: string }

const data: Row[] = [{ id: "1", a: "x", b: "a much longer value", c: "z" }]

let instance: DataTableInstance<Row>

function Table(options: Partial<UseDataTableOptions<Row>>) {
  const table = useDataTable<Row>({
    columns: [
      {
        id: "g",
        header: "Group",
        columns: [
          { accessorKey: "a", header: "A", size: 200, maxSize: 300 },
          { accessorKey: "b", header: "B", size: 400, maxSize: 500 },
        ],
      },
      { accessorKey: "c", header: "C", size: 150 },
    ],
    data,
    getRowId: (row) => row.id,
    enableColumnResizing: true,
    ...options,
  })
  // Read by the tests only, never while rendering.
  React.useEffect(() => {
    instance = table
  })
  return <DataTable table={table} />
}

const groupHandle = () =>
  screen
    .getByText("Group")
    .closest("th")!
    .querySelector<HTMLElement>('[role="separator"]')!
const press = (key: string, shiftKey = false) =>
  fireEvent.keyDown(groupHandle(), { key, shiftKey })
const sizing = () => instance.getState().columnSizing
const minOf = (id: string) => instance.getColumn(id)!.columnDef.minSize!

describe("the resize handle of a group header", () => {
  it("reports the width and the limits of the columns under it", () => {
    render(<Table />)
    const handle = groupHandle()
    expect(handle.getAttribute("aria-valuenow")).toBe("600")
    expect(handle.getAttribute("aria-valuemin")).toBe(
      String(minOf("a") + minOf("b"))
    )
    expect(handle.getAttribute("aria-valuemax")).toBe("800")
  })

  it("shares each step between its columns by width", () => {
    render(<Table />)
    press("ArrowRight", true)
    press("ArrowRight")
    expect(sizing()).toEqual({ a: 220, b: 440 })
    expect(groupHandle().getAttribute("aria-valuenow")).toBe("660")
    press("ArrowLeft", true)
    press("ArrowLeft")
    expect(sizing()).toEqual({ a: 200, b: 400 })
  })

  it("mirrors the arrows right to left", () => {
    render(
      <div dir="rtl">
        <Table />
      </div>
    )
    press("ArrowLeft", true)
    press("ArrowLeft")
    expect(sizing()).toEqual({ a: 220, b: 440 })
  })

  it("stops each column at its own limits", () => {
    render(<Table />)
    press("End")
    expect(sizing()).toEqual({ a: 300, b: 500 })
    press("ArrowRight")
    expect(sizing()).toEqual({ a: 300, b: 500 })
    press("Home")
    expect(sizing()).toEqual({ a: minOf("a"), b: minOf("b") })
    press("ArrowLeft")
    expect(sizing()).toEqual({ a: minOf("a"), b: minOf("b") })
  })

  it.each([
    ["Enter", () => press("Enter")],
    ["a double click", () => fireEvent.doubleClick(groupHandle())],
  ])("fits each of its columns with %s", (_name, act) => {
    const onColumnSizingChange = vi.fn()
    render(<Table onColumnSizingChange={onColumnSizingChange} />)
    act()
    // One step for all of them, so a handler that merges into its own copy
    // of the sizes loses none.
    expect(onColumnSizingChange).toHaveBeenCalledTimes(1)
    const sizes = onColumnSizingChange.mock.calls[0]![0]({ c: 170 })
    expect(Object.keys(sizes).sort()).toEqual(["a", "b", "c"])
    expect(sizes.c).toBe(170)
  })

  it.each([
    ["Enter", () => press("Enter")],
    ["a double click", () => fireEvent.doubleClick(groupHandle())],
  ])("resets its columns with %s when autosize is off", (_name, act) => {
    render(
      <Table
        enableColumnAutosize={false}
        initialState={{ columnSizing: { a: 250, b: 450, c: 170 } }}
      />
    )
    act()
    expect(sizing()).toEqual({ c: 170 })
  })
})

// A column with `enableResizing: false` keeps its size under its group's
// handle: the other columns of the group take the whole change.
describe("the resize handle of a group with a column that keeps its size", () => {
  const columns: UseDataTableOptions<Row>["columns"] = [
    {
      id: "g",
      header: "Group",
      columns: [
        { accessorKey: "a", header: "A", size: 200, maxSize: 300 },
        {
          accessorKey: "b",
          header: "B",
          size: 400,
          maxSize: 500,
          enableResizing: false,
        },
      ],
    },
    { accessorKey: "c", header: "C", size: 150 },
  ]
  const valueOf = (name: "now" | "min" | "max") =>
    Number(groupHandle().getAttribute(`aria-value${name}`))

  it("reports the widths that its other columns can give the group", () => {
    render(<Table columns={columns} />)
    expect(valueOf("now")).toBe(600)
    expect(valueOf("min")).toBe(minOf("a") + 400)
    expect(valueOf("max")).toBe(700)
  })

  it("gives each step to its other columns", () => {
    render(<Table columns={columns} />)
    press("ArrowRight", true)
    press("ArrowRight")
    expect(sizing()).toEqual({ a: 260 })
    expect(valueOf("now")).toBe(660)
    press("ArrowLeft", true)
    press("ArrowLeft")
    expect(sizing()).toEqual({ a: 200 })
  })

  it("gives each step to its other columns right to left", () => {
    render(
      <div dir="rtl">
        <Table columns={columns} />
      </div>
    )
    press("ArrowLeft", true)
    press("ArrowLeft")
    expect(sizing()).toEqual({ a: 260 })
    press("ArrowRight")
    expect(sizing()).toEqual({ a: 250 })
  })

  it("jumps to the limits of its other columns", () => {
    render(<Table columns={columns} />)
    press("End")
    expect(sizing()).toEqual({ a: 300 })
    expect(valueOf("now")).toBe(valueOf("max"))
    press("Home")
    expect(sizing()).toEqual({ a: minOf("a") })
    expect(valueOf("now")).toBe(valueOf("min"))
  })

  it.each([
    ["Enter", () => press("Enter")],
    ["a double click", () => fireEvent.doubleClick(groupHandle())],
  ])("resets its other columns with %s when autosize is off", (_name, act) => {
    render(
      <Table
        columns={columns}
        enableColumnAutosize={false}
        initialState={{ columnSizing: { a: 250, b: 450, c: 170 } }}
      />
    )
    act()
    expect(sizing()).toEqual({ b: 450, c: 170 })
  })
})

type LeafDef = { enableResizing?: boolean; size?: number }

/** One group over the columns `a` to `d`, which all show the same value. */
const wideGroup = (
  defs: Record<string, LeafDef> = {}
): UseDataTableOptions<Row>["columns"] => [
  {
    id: "wide",
    header: "Wide",
    columns: ["a", "b", "c", "d"].map((id) => ({
      id,
      accessorFn: (row: Row) => row.b,
      header: id.toUpperCase(),
      ...defs[id],
    })),
  },
]

/** The handles of the group, one for each of its header cells. */
const wideHandles = () =>
  document.querySelectorAll<HTMLElement>(
    'th[data-column-id="wide"] [role="separator"]'
  )

describe("the columns that a group's handle resizes", () => {
  const kept = { enableResizing: false }
  const key = (handle: HTMLElement, name: string, shiftKey = false) =>
    fireEvent.keyDown(handle, { key: name, shiftKey })

  it("shares each step between the columns that can be resized, by width", () => {
    render(
      <Table
        columns={wideGroup({
          a: { size: 200 },
          b: { size: 300, ...kept },
          c: { size: 300 },
          d: { size: 500 },
        })}
      />
    )
    key(wideHandles()[0]!, "ArrowRight", true)
    expect(sizing()).toEqual({ a: 210, c: 315, d: 525 })
    key(wideHandles()[0]!, "ArrowLeft", true)
    expect(sizing()).toEqual({ a: 200, c: 300, d: 500 })
  })

  it("has no handle over columns that all keep their size", () => {
    render(
      <Table columns={wideGroup({ a: kept, b: kept, c: kept, d: kept })} />
    )
    // As none of those columns has one.
    expect(screen.queryAllByRole("separator")).toHaveLength(0)
  })

  it("has no handle over the part of a group that keeps its size", () => {
    render(
      <Table
        columns={wideGroup({ a: kept })}
        enableColumnPinning
        initialState={{ columnPinning: { left: ["a"] } }}
      />
    )
    expect(wideHandles()).toHaveLength(1)
    key(wideHandles()[0]!, "ArrowRight")
    expect(Object.keys(sizing())).toEqual(["b", "c", "d"])
  })

  it("leaves a hidden column and one that keeps its size alone", () => {
    render(
      <Table
        columns={wideGroup({ b: kept })}
        initialState={{ columnVisibility: { d: false } }}
      />
    )
    key(wideHandles()[0]!, "ArrowRight")
    expect(Object.keys(sizing())).toEqual(["a", "c"])
    key(wideHandles()[0]!, "Home")
    expect(Object.keys(sizing())).toEqual(["a", "c"])
  })
})

const fits = [
  [
    "Enter",
    (handle: HTMLElement) => fireEvent.keyDown(handle, { key: "Enter" }),
  ],
  ["a double click", (handle: HTMLElement) => fireEvent.doubleClick(handle)],
] as const

// With some of its columns pinned, a group has a header cell on each side of
// the pinned edge, each with a handle for the columns under it.
describe.each(fits)(
  "fitting the columns under a header cell with %s",
  (_, fit) => {
    const pinned = (columnPinning: { left?: string[]; right?: string[] }) => ({
      enableColumnPinning: true,
      initialState: { columnPinning },
    })

    it("reports the columns of a part of a group in one change", () => {
      const onColumnSizingChange = vi.fn()
      render(
        <Table
          columns={wideGroup()}
          {...pinned({ left: ["a"] })}
          onColumnSizingChange={onColumnSizingChange}
        />
      )
      expect(wideHandles()).toHaveLength(2)
      fit(wideHandles()[1]!)
      expect(onColumnSizingChange).toHaveBeenCalledTimes(1)
      const sizes = onColumnSizingChange.mock.calls[0]![0]({ a: 170 })
      expect(Object.keys(sizes).sort()).toEqual(["a", "b", "c", "d"])
      expect(sizes.a).toBe(170)
    })

    it("asks an owner of the sizes once for a part of a group", () => {
      let calls = 0
      function Owner() {
        const [columnSizing, setColumnSizing] = React.useState({})
        return (
          <Table
            columns={wideGroup()}
            {...pinned({ left: ["a"] })}
            state={{ columnSizing }}
            onColumnSizingChange={(updater) => {
              calls++
              setColumnSizing(updater)
            }}
          />
        )
      }
      render(<Owner />)
      fit(wideHandles()[1]!)
      expect(calls).toBe(1)
      expect(Object.keys(sizing()).sort()).toEqual(["b", "c", "d"])
    })

    it("draws a part of a group at its new sizes only", () => {
      // The columns that have a size at each render of the table.
      const drawn: string[] = []
      render(
        <React.Profiler
          id="table"
          onRender={(_id, phase) => {
            if (phase !== "mount") drawn.push(Object.keys(sizing()).join())
          }}
        >
          <Table columns={wideGroup()} {...pinned({ left: ["a"] })} />
        </React.Profiler>
      )
      drawn.length = 0
      fit(wideHandles()[1]!)
      expect([...new Set(drawn)]).toEqual(["b,c,d"])
    })

    it("fits the columns of its own part, with columns pinned to both sides", () => {
      const parts = [0, 1, 2].map((index) => {
        const { unmount } = render(
          <Table
            columns={wideGroup()}
            {...pinned({ left: ["a"], right: ["d"] })}
          />
        )
        expect(wideHandles()).toHaveLength(3)
        fit(wideHandles()[index]!)
        const fitted = Object.keys(sizing()).join()
        unmount()
        return fitted
      })
      expect(parts.sort()).toEqual(["a", "b,c", "d"])
    })

    it("skips a column of the part that cannot be resized", () => {
      render(
        <Table
          columns={wideGroup({ c: { enableResizing: false } })}
          {...pinned({ left: ["a"] })}
        />
      )
      fit(wideHandles()[1]!)
      expect(Object.keys(sizing())).toEqual(["b", "d"])
    })

    it("gives a hidden column of the group no size", () => {
      render(
        <Table
          columns={wideGroup()}
          initialState={{ columnVisibility: { d: false } }}
        />
      )
      expect(wideHandles()).toHaveLength(1)
      fit(wideHandles()[0]!)
      expect(Object.keys(sizing())).toEqual(["a", "b", "c"])
    })
  }
)
