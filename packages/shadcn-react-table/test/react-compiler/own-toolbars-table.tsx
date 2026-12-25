// Compiled by React Compiler in the unit tests (see vitest.config.ts), as a
// consumer's component would be in an app that builds with it.
import { DataTableBottomToolbar } from "../../src/components/data-table/components/toolbar/data-table-bottom-toolbar"
import { DataTableToolbar } from "../../src/components/data-table/components/toolbar/data-table-toolbar"
import { DataTable } from "../../src/components/data-table/core/data-table"
import { DataTableProvider } from "../../src/components/data-table/core/table-context"
import type { DataTableColumnDef } from "../../src/components/data-table/core/table-types"
import { useDataTable } from "../../src/components/data-table/core/use-data-table"
import type { User } from "./user-table"

const columns: DataTableColumnDef<User>[] = [
  { accessorKey: "name", header: "Name" },
]
const users: User[] = [{ id: "1", name: "Mason" }]

/** Both toolbars in the app's own layout, around the table or without it,
 *  each showing the density that its function reads from the table. This
 *  component is not drawn again for the state: the toolbars follow it. */
export function OwnToolbarsTable({ withTable }: { withTable: boolean }) {
  const table = useDataTable<User>({
    data: users,
    columns,
    getRowId: (row) => row.id,
    enableTopToolbar: false,
    renderTopToolbarCustomActions: ({ table }) => (
      <span>top {table.getState().density}</span>
    ),
    renderBottomToolbarCustomActions: ({ table }) => (
      <span>bottom {table.getState().density}</span>
    ),
  })
  return (
    <DataTableProvider table={table}>
      <header>
        <DataTableToolbar table={table} />
      </header>
      {withTable && <DataTable table={table} />}
      <footer>
        <DataTableBottomToolbar table={table} />
      </footer>
    </DataTableProvider>
  )
}
