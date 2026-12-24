import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import * as React from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { DataTable } from "../core/data-table"
import type { DataTableInstance, UseDataTableOptions } from "../core/types"
import { useDataTable } from "../core/use-data-table"

// Which library the checkbox is shaped like in the test.
const shape = vi.hoisted(() => ({ library: "base" }))

// Both libraries keep a hidden input next to the checkbox, which takes part in
// forms: Base UI always, next to a focusable <span>; Radix inside a <form>,
// next to a <button>.
vi.mock("@workspace/ui/components/checkbox", () => ({
  Checkbox: ({
    checked,
    indeterminate,
    ...props
  }: Record<string, unknown> & {
    checked?: unknown
    indeterminate?: unknown
  }) => {
    const state = {
      role: "checkbox",
      "aria-checked":
        indeterminate || checked === "indeterminate"
          ? ("mixed" as const)
          : checked === true,
    }
    return (
      <>
        {shape.library === "base" ? (
          <span tabIndex={0} {...state} {...props} />
        ) : (
          <button type="button" {...state} {...props} />
        )}
        <input type="checkbox" aria-hidden tabIndex={-1} readOnly />
      </>
    )
  },
}))

afterEach(cleanup)

type Row = { id: string; name: string }
const data: Row[] = ["A", "B", "C"].map((name, i) => ({ id: String(i), name }))
let table!: DataTableInstance<Row>
const keep = (instance: DataTableInstance<Row>) => {
  table = instance
}

function Harness(options: Partial<UseDataTableOptions<Row>>) {
  const instance = useDataTable<Row>({
    columns: [{ accessorKey: "name", header: "Name" }],
    data,
    getRowId: (row) => row.id,
    enableRowSelection: true,
    ...options,
  })
  keep(instance)
  return <DataTable table={instance} />
}

const boxes = () => screen.getAllByRole("checkbox", { name: "Select row" })

describe.each([
  ["Base UI", "base"],
  ["Radix in a form", "radix"],
])("a checkbox with a hidden input: %s", (_, library) => {
  it("leaves the grid one Tab stop", () => {
    shape.library = library
    render(<Harness />)
    expect(boxes().map((box) => box.tabIndex)).toEqual([-1, -1, -1])
    expect(document.querySelectorAll('tbody [tabindex="0"]')).toHaveLength(1)
  })

  it("is toggled with Enter on its cell", () => {
    shape.library = library
    render(<Harness />)
    const cell = boxes()[1]!.closest("td")!
    act(() => cell.focus())
    fireEvent.keyDown(cell, { key: "Enter" })
    expect(table.getState().rowSelection).toEqual({ "1": true })
    expect(document.activeElement).toBe(cell)
    fireEvent.keyDown(cell, { key: "Enter" })
    expect(table.getState().rowSelection).toEqual({})
  })

  it("keeps the fields of an edited row in the Tab order", async () => {
    shape.library = library
    render(<Harness enableEditing editDisplayMode="row" />)
    const edit = screen.getAllByRole("button", { name: "Edit" })[0]!
    // The grid follows a row that rendered on its own in a microtask.
    await act(async () => {
      fireEvent.click(edit)
    })
    expect(screen.getByDisplayValue("A").tabIndex).toBe(0)
    expect(screen.getByRole("button", { name: "Save" }).tabIndex).toBe(0)
    expect(boxes()[0]!.tabIndex).toBe(0)
    // The other rows are not edited.
    expect(boxes()[1]!.tabIndex).toBe(-1)
  })
})
