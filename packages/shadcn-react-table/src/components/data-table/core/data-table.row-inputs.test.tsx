import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import * as React from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { DataTable } from "./data-table"
import type { DataTableColumnDef } from "./table-types"
import type { UseDataTableOptions } from "./types"
import { useDataTable } from "./use-data-table"

afterEach(cleanup)

type Row = { id: string; name: string }

const data: Row[] = Array.from({ length: 5 }, (_, i) => ({
  id: String(i + 1),
  name: `name-${i + 1}`,
}))
const columns: DataTableColumnDef<Row>[] = [
  { accessorKey: "name", header: "Name" },
]

function Table(options: Partial<UseDataTableOptions<Row>>) {
  const table = useDataTable<Row>({
    columns,
    data,
    getRowId: (row) => row.id,
    ...options,
  })
  return <DataTable table={table} />
}

describe("rows follow the per-row functions", () => {
  it("disables a checkbox when enableRowSelection refuses the row", () => {
    const disabled = () =>
      screen
        .getAllByRole("checkbox", { name: /select row/i })
        .map((box) => box.hasAttribute("disabled"))
    const { rerender } = render(<Table enableRowSelection={() => true} />)
    expect(disabled()).toEqual([false, false, false, false, false])
    rerender(<Table enableRowSelection={(row) => row.id !== "2"} />)
    expect(disabled()).toEqual([false, true, false, false, false])
  })

  it("adds and removes the Edit buttons when enableEditing changes", () => {
    const buttons = () => screen.queryAllByRole("button", { name: /^edit$/i })
    const { rerender } = render(
      <Table enableEditing={() => false} editDisplayMode="row" />
    )
    expect(buttons()).toHaveLength(0)
    rerender(
      <Table enableEditing={(row) => row.id !== "2"} editDisplayMode="row" />
    )
    expect(buttons()).toHaveLength(4)
  })

  it("takes the editors away when enableEditing refuses the rows", () => {
    const editors = () => document.querySelectorAll("tbody input")
    const { rerender } = render(
      <Table enableEditing={() => true} editDisplayMode="table" />
    )
    expect(editors()).toHaveLength(5)
    rerender(<Table enableEditing={() => false} editDisplayMode="table" />)
    expect(editors()).toHaveLength(0)
  })
})

describe("cells that read table.options.meta", () => {
  const draws = vi.fn()
  const metaColumns: DataTableColumnDef<Row>[] = [
    {
      accessorKey: "name",
      header: "Name",
      cell: ({ table }) => {
        draws()
        return (table.options.meta as { currency?: string }).currency ?? "none"
      },
    },
  ]
  const meta = (values: object) =>
    values as NonNullable<UseDataTableOptions<Row>["meta"]>

  it("show a changed value, and draw nothing for an equal object", () => {
    const { rerender } = render(
      <Table columns={metaColumns} meta={meta({ currency: "USD" })} />
    )
    expect(screen.getAllByText("USD")).toHaveLength(5)

    draws.mockClear()
    rerender(<Table columns={metaColumns} meta={meta({ currency: "USD" })} />)
    expect(draws).not.toHaveBeenCalled()

    rerender(<Table columns={metaColumns} meta={meta({ currency: "EUR" })} />)
    expect(screen.getAllByText("EUR")).toHaveLength(5)

    rerender(<Table columns={metaColumns} meta={meta({})} />)
    expect(screen.getAllByText("none")).toHaveLength(5)
  })

  // Written inline, so new on every render.
  it.each<[string, () => object]>([
    ["a function", () => ({ updateData: () => {} })],
    ["an array", () => ({ roles: ["a", "b"] })],
    ["an object", () => ({ user: { name: "Mia", save: () => {} } })],
  ])("draw nothing for %s written inline", (_, values) => {
    const { rerender } = render(
      <Table columns={metaColumns} meta={meta(values())} />
    )
    draws.mockClear()
    rerender(<Table columns={metaColumns} meta={meta(values())} />)
    expect(draws).not.toHaveBeenCalled()
  })

  it.each<[string, object, object]>([
    ["an array", { roles: ["a", "b"] }, { roles: ["a", "c"] }],
    ["a longer array", { roles: ["a"] }, { roles: ["a", "b"] }],
    ["an object", { user: { name: "Mia" } }, { user: { name: "Lea" } }],
    ["another key", { user: { a: undefined } }, { user: { b: undefined } }],
    ["a date", { day: new Date(1) }, { day: new Date(2) }],
    ["a function that comes", {}, { updateData: () => {} }],
  ])("are drawn again for %s that changed", (_, before, after) => {
    const { rerender } = render(
      <Table columns={metaColumns} meta={meta(before)} />
    )
    draws.mockClear()
    rerender(<Table columns={metaColumns} meta={meta(after)} />)
    expect(draws).toHaveBeenCalled()
  })

  it("call the newest function from an event", () => {
    const calls: string[] = []
    const withButton: DataTableColumnDef<Row>[] = [
      {
        accessorKey: "name",
        header: "Name",
        cell: ({ row, table }) => (
          <button
            onClick={() =>
              (table.options.meta as { save: (id: string) => void }).save(
                row.id
              )
            }
          >
            save {row.id}
          </button>
        ),
      },
    ]
    const save = (name: string) =>
      meta({ save: (id: string) => calls.push(`${name} ${id}`) })
    const { rerender } = render(
      <Table columns={withButton} meta={save("first")} />
    )
    rerender(<Table columns={withButton} meta={save("second")} />)
    fireEvent.click(screen.getByText("save 2"))
    expect(calls).toEqual(["second 2"])
  })
})

describe("a click-to-copy cell", () => {
  it("is named by its value and by what it does", () => {
    render(<Table enableClickToCopy />)
    expect(screen.getByRole("button", { name: "name-1 Copy" })).toBeTruthy()
    // Nothing is added to the text of the cell, which Ctrl+C copies.
    expect(screen.getByText("name-1").closest("td")!.textContent).toBe("name-1")
  })

  it("is named by what the cell shows, not by the raw value", () => {
    const shown: DataTableColumnDef<Row>[] = [
      {
        accessorKey: "name",
        header: "Name",
        cell: ({ row }) => <b>Person {row.id}</b>,
      },
    ]
    render(<Table columns={shown} enableClickToCopy />)
    expect(screen.getByRole("button", { name: "Person 1 Copy" })).toBeTruthy()
  })
})
