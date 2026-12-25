import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { ToolbarEditingTable } from "../../../../test/react-compiler/toolbar-editing-table"
import { DataTable } from "../core/data-table"
import type { DataTableColumnDef } from "../core/table-types"
import type { DataTableInstance, UseDataTableOptions } from "../core/types"
import { useDataTable } from "../core/use-data-table"

// Vitest globals are off, so Testing Library does not auto-unmount.
afterEach(cleanup)

type Row = { id: string; name: string }
type Options = Partial<UseDataTableOptions<Row>>
/** A function that an app draws inside a toolbar with. */
type Draw = NonNullable<Options["renderTopToolbarCustomActions"]>

const data: Row[] = [
  { id: "1", name: "Ann" },
  { id: "2", name: "Bob" },
]
const columns: DataTableColumnDef<Row>[] = [
  { accessorKey: "name", header: "Name" },
]

let table!: DataTableInstance<Row>
const keep = (instance: DataTableInstance<Row>) => {
  table = instance
}

function Table(options: Options) {
  const instance = useDataTable<Row>({
    columns,
    data,
    getRowId: (row) => row.id,
    enableAnimations: false,
    enableEditing: true,
    enableRowSelection: true,
    ...options,
  })
  keep(instance)
  return <DataTable table={instance} />
}

/** The whole table state, as a function in a toolbar reads it. */
const read = (instance: DataTableInstance<Row>) =>
  JSON.stringify(instance.getState())
const text = (id: string) => screen.getByTestId(id).textContent

// The inline edit state, which the toolbars are not drawn again for (see
// region.tsx), each with a change to it. Starting an edit of a row also
// fills the draft.
const editState: [
  slice: "editingRowId" | "editingCell" | "rowDraft",
  options: Options,
  change: () => void,
][] = [
  [
    "editingRowId",
    { editDisplayMode: "row" },
    () => table.beginRowEdit(table.getRow("1")),
  ],
  [
    "editingCell",
    { editDisplayMode: "cell" },
    () => table.setEditingCell({ rowId: "1", columnId: "name" }),
  ],
  [
    "rowDraft",
    {
      editDisplayMode: "row",
      initialState: { editingRowId: "1", rowDraft: { name: "Ann" } },
    },
    () => table.setRowDraftValue("name", "Anna"),
  ],
]

const otherState: [slice: string, change: () => void][] = [
  ["rowSelection", () => table.getRow("1").toggleSelected(true)],
  ["sorting", () => table.setSorting([{ id: "name", desc: true }])],
  ["isFullscreen", () => table.setIsFullscreen(true)],
  ["density", () => table.setDensity("compact")],
  ["isCreating", () => table.beginCreate()],
  // A column resize in progress. The state holds it as `columnResizing` too,
  // which the toolbars follow.
  [
    "columnSizingInfo",
    () =>
      table.setColumnResizing((old) => ({ ...old, isResizingColumn: "name" })),
  ],
]

describe.each([
  "renderTopToolbarCustomActions",
  "renderToolbarInternalActions",
  "renderBottomToolbarCustomActions",
] as const)("%s", (option) => {
  const draw = (fn: Draw): Options => ({ [option]: fn })

  const readState = draw(({ table }) => (
    <output data-testid="read">{read(table)}</output>
  ))

  it.each(editState)(
    "is not drawn again when %s changes",
    (_, options, change) => {
      render(<Table {...readState} {...options} />)
      const before = text("read")
      expect(before).toBe(read(table))
      act(change)
      expect(read(table)).not.toBe(before)
      expect(text("read")).toBe(before)
    }
  )

  it.each(otherState)("is drawn again when %s changes", (_, change) => {
    render(<Table {...readState} />)
    const before = text("read")
    act(change)
    expect(text("read")).not.toBe(before)
    expect(text("read")).toBe(read(table))
  })

  it.each(editState)(
    "shows %s inside table.Subscribe",
    (slice, options, change) => {
      render(
        <Table
          {...draw(({ table }) => (
            <table.Subscribe selector={(state) => state[slice]}>
              {(value) => (
                <output data-testid="subscribed">
                  {JSON.stringify(value)}
                </output>
              )}
            </table.Subscribe>
          ))}
          {...options}
        />
      )
      const before = text("subscribed")
      act(change)
      expect(text("subscribed")).not.toBe(before)
      expect(text("subscribed")).toBe(JSON.stringify(table.getState()[slice]))
    }
  )
})

// React Compiler keeps a function that uses no value of the component: the
// toolbar still shows the old value where it reads the table, and the new one
// inside table.Subscribe.
it("shows the row being edited inside table.Subscribe under React Compiler", () => {
  // The fixture must go through the compiler, which caches in `$[n]`.
  expect(ToolbarEditingTable.toString()).toMatch(/\$\[\d+\]/)
  render(<ToolbarEditingTable />)
  const shown = () =>
    ["read", "subscribed"].map(
      (part) => screen.getByText(new RegExp(`^${part} `)).textContent
    )
  expect(shown()).toEqual(["read none", "subscribed none"])
  fireEvent.click(screen.getByRole("button", { name: "Edit" }))
  expect(shown()).toEqual(["read none", "subscribed 1"])
})
