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
