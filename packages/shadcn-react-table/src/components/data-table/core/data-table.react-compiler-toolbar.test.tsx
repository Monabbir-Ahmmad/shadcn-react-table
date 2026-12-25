import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import type { ComponentType } from "react"
import { afterEach, describe, expect, it } from "vitest"

import {
  GivenToolbar,
  ReadingToolbar,
  SubscribingToolbar,
  ToolbarReadersTable,
} from "../../../../test/react-compiler/toolbar-readers-table"
import type { User } from "../../../../test/react-compiler/user-table"
import { DataTable } from "./data-table"
import type { DataTableColumnDef } from "./table-types"
import type { DataTableInstance } from "./types"
import { useDataTable } from "./use-data-table"

// Vitest globals are off, so Testing Library does not auto-unmount.
afterEach(cleanup)

// The toolbars of test/react-compiler/toolbar-readers-table once more. This
// file is not compiled, so they run as in an app without the compiler.
const columns: DataTableColumnDef<User>[] = [
  { accessorKey: "name", header: "Name" },
]
const users: User[] = Array.from({ length: 30 }, (_, i) => ({
  id: `${i + 1}`,
  name: `User ${i + 1}`,
}))

type ToolbarProps = { table: DataTableInstance<User> }

function PlainReadingToolbar({ table }: ToolbarProps) {
  const { density, pagination } = table.getState()
  const selected = table.getSelectedRowModel().rows.length
  return (
    <p>
      read: {density}, page {pagination.pageIndex + 1}, {selected} selected
    </p>
  )
}

function PlainSubscribingToolbar({ table }: ToolbarProps) {
  return (
    <table.Subscribe
      selector={({ density, pagination, rowSelection }) => ({
        density,
        pagination,
        rowSelection,
      })}
    >
      {({ density, pagination }) => (
        <p>
          subscribed: {density}, page {pagination.pageIndex + 1},{" "}
          {table.getSelectedRowModel().rows.length} selected
        </p>
      )}
    </table.Subscribe>
  )
}

function PlainToolbarReadersTable() {
  const table = useDataTable<User>({
    data: users,
    columns,
    getRowId: (row) => row.id,
    enableRowSelection: true,
    renderTopToolbar: ({ table }) => (
      <>
        <PlainReadingToolbar table={table} />
        <PlainSubscribingToolbar table={table} />
        <p>
          given: {table.getState().density}, page{" "}
          {table.getState().pagination.pageIndex + 1},{" "}
          {table.getSelectedRowModel().rows.length} selected
        </p>
      </>
    ),
  })
  return (
    <>
      <button
        onClick={() => {
          table.setDensity("compact")
          table.nextPage()
          table.getRow("1").toggleSelected(true)
        }}
      >
        change
      </button>
      <DataTable table={table} />
    </>
  )
}

/** Whether a component went through the compiler, which caches in `$[n]`. */
const isCompiled = (component: ComponentType<never>) =>
  /\$\[\d+\]/.test(component.toString())

const shown = () =>
  ["read", "subscribed", "given"].map(
    (part) => screen.getByText(new RegExp(`^${part}: `)).textContent
  )

const first = "comfortable, page 1, 0 selected"
const changed = "compact, page 2, 1 selected"

// A replaced toolbar is drawn again when the state changes, with the same
// `table`. The compiler takes what a component reads from it for unchanged.
describe("a component in renderTopToolbar that is given the table", () => {
  it("keeps the first state it read in its own render under React Compiler", () => {
    for (const component of [
      ToolbarReadersTable,
      ReadingToolbar,
      SubscribingToolbar,
      GivenToolbar,
    ]) {
      expect(isCompiled(component)).toBe(true)
    }
    render(<ToolbarReadersTable />)
    expect(shown()).toEqual([
      `read: ${first}`,
      `subscribed: ${first}`,
      `given: ${first}`,
    ])
    fireEvent.click(screen.getByRole("button", { name: "change" }))
    // Reading inside `table.Subscribe`, or in the option itself, follows.
    expect(shown()).toEqual([
      `read: ${first}`,
      `subscribed: ${changed}`,
      `given: ${changed}`,
    ])
  })

  it("follows the state in every way without the compiler", () => {
    expect(isCompiled(PlainToolbarReadersTable)).toBe(false)
    render(<PlainToolbarReadersTable />)
    fireEvent.click(screen.getByRole("button", { name: "change" }))
    expect(shown()).toEqual([
      `read: ${changed}`,
      `subscribed: ${changed}`,
      `given: ${changed}`,
    ])
  })
})
