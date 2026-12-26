import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { DataTable } from "./data-table"
import type { DataTableColumnDef } from "./table-types"
import { useDataTable } from "./use-data-table"

// Vitest globals are off, so Testing Library does not auto-unmount.
afterEach(cleanup)

type Person = { id: string; name: string }

const people: Person[] = [
  { id: "1", name: "Ann" },
  { id: "2", name: "Bob" },
]
const columns: DataTableColumnDef<Person>[] = [
  { accessorKey: "name", header: "Name" },
]

/** Passes its row action callbacks inline, so each render has new ones. */
function Harness({ kind, label }: { kind: "slot" | "menu"; label: string }) {
  const table = useDataTable<Person>({
    columns,
    data: people,
    getRowId: (row) => row.id,
    enableRowSelection: true,
    ...(kind === "slot"
      ? {
          renderRowActions: ({ row }) => (
            <label>
              {label} {row.id}
              <input />
            </label>
          ),
        }
      : { renderRowActionMenuItems: () => <div>{label}</div> }),
  })
  return <DataTable table={table} />
}

describe("inline row action callbacks", () => {
  it("keep what the row's controls hold when the parent renders again", () => {
    const { rerender } = render(<Harness kind="slot" label="Note" />)
    const input = screen.getByLabelText<HTMLInputElement>("Note 1")
    fireEvent.change(input, { target: { value: "typed" } })
    const checkbox = screen.getAllByRole("checkbox", { name: "Select row" })[0]!
    checkbox.focus()

    rerender(<Harness kind="slot" label="Comment" />)
    // The same elements, drawn by the new callback.
    expect(screen.getByLabelText("Comment 1")).toBe(input)
    expect(input.value).toBe("typed")
    expect(document.activeElement).toBe(checkbox)
  })

  it("keep an open actions menu open when the parent renders again", () => {
    const { rerender } = render(<Harness kind="menu" label="Archive" />)
    const trigger = screen.getAllByRole("button", { name: "Row actions" })[0]!
    act(() => trigger.focus())
    fireEvent.keyDown(trigger, { key: "Enter" })
    expect(screen.queryByText("Archive")).not.toBeNull()

    rerender(<Harness kind="menu" label="Restore" />)
    expect(screen.queryByText("Restore")).not.toBeNull()
  })

  it("leave the display columns' own functions up to date", () => {
    function Titled({ title }: { title: string }) {
      const table = useDataTable<Person>({
        columns,
        data: people,
        getRowId: (row) => row.id,
        renderRowActions: () => <i>action</i>,
        displayColumnDefOptions: {
          "cn-row-actions": {
            meta: { slotProps: { bodyCell: () => ({ title }) } },
          },
        },
      })
      return <DataTable table={table} />
    }
    const { rerender } = render(<Titled title="one" />)
    expect(screen.getAllByTitle("one")).toHaveLength(2)
    rerender(<Titled title="two" />)
    expect(screen.getAllByTitle("two")).toHaveLength(2)
  })
})
