// Compiled by React Compiler in the unit tests (see vitest.config.ts), as a
// consumer's component would be in an app that builds with it.
import { DataTable } from "../../src/components/data-table/core/data-table"
import type { DataTableColumnDef } from "../../src/components/data-table/core/table-types"
import { useDataTable } from "../../src/components/data-table/core/use-data-table"
import type { User } from "./user-table"

const columns: DataTableColumnDef<User>[] = [
  { accessorKey: "name", header: "Name" },
]
const users: User[] = [{ id: "1", name: "Mason" }]

/** Whether the table is full screen, read from the table by the toolbars and
 *  by a row. The toolbars are drawn again for it, the rows are not. */
export function StateReadersTable() {
  const table = useDataTable<User>({
    data: users,
    columns,
    getRowId: (row) => row.id,
    renderTopToolbarCustomActions: ({ table }) => (
      <span>top {table.getState().isFullscreen ? "large" : "small"}</span>
    ),
    renderBottomToolbarCustomActions: ({ table }) => (
      <span>bottom {table.getState().isFullscreen ? "large" : "small"}</span>
    ),
    renderRowActions: ({ table }) => (
      <span>row {table.getState().isFullscreen ? "large" : "small"}</span>
    ),
  })
  return <DataTable table={table} />
}
