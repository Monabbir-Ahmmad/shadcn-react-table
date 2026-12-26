// Compiled by React Compiler in the unit tests (see vitest.config.ts), as a
// consumer's component would be in an app that builds with it.
import {
  DataTable,
  useDataTable,
  type DataTableColumnDef,
  type DataTableInstance,
} from "../../src/components/data-table/index"
import type { User } from "./user-table"

const columns: DataTableColumnDef<User>[] = [
  { accessorKey: "name", header: "Name" },
]
const users: User[] = Array.from({ length: 30 }, (_, i) => ({
  id: `${i + 1}`,
  name: `User ${i + 1}`,
}))

interface ToolbarProps {
  table: DataTableInstance<User>
}

/** Reads the state from the table in its own render. */
export function ReadingToolbar({ table }: ToolbarProps) {
  const { density, pagination } = table.getState()
  const selected = table.getSelectedRowModel().rows.length
  return (
    <p>
      read: {density}, page {pagination.pageIndex + 1}, {selected} selected
    </p>
  )
}

/** Reads the same state inside `table.Subscribe`. */
export function SubscribingToolbar({ table }: ToolbarProps) {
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

interface GivenToolbarProps {
  density: string
  page: number
  selected: number
}

/** Is given the same state by the option that renders it. */
export function GivenToolbar({ density, page, selected }: GivenToolbarProps) {
  return (
    <p>
      given: {density}, page {page}, {selected} selected
    </p>
  )
}

/** A replaced top toolbar whose components show the density, the page and how
 *  many rows are selected. */
export function ToolbarReadersTable() {
  const table = useDataTable<User>({
    data: users,
    columns,
    getRowId: (row) => row.id,
    enableRowSelection: true,
    renderTopToolbar: ({ table }) => (
      <>
        <ReadingToolbar table={table} />
        <SubscribingToolbar table={table} />
        <GivenToolbar
          density={table.getState().density}
          page={table.getState().pagination.pageIndex + 1}
          selected={table.getSelectedRowModel().rows.length}
        />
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
