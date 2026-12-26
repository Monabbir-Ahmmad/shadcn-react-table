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

/** The row being edited, shown by the top toolbar twice: read from the table,
 *  which the toolbar is not drawn again for, and inside `table.Subscribe`,
 *  which draws its own part again. */
export function ToolbarEditingTable() {
  const table = useDataTable<User>({
    data: users,
    columns,
    getRowId: (row) => row.id,
    enableEditing: true,
    editDisplayMode: "row",
    renderTopToolbarCustomActions: ({ table }) => (
      <>
        <span>read {table.getState().editingRowId ?? "none"}</span>
        <table.Subscribe selector={(state) => state.editingRowId}>
          {(id) => <span>subscribed {id ?? "none"}</span>}
        </table.Subscribe>
      </>
    ),
  })
  return <DataTable table={table} />
}
