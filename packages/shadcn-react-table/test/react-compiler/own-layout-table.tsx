// Compiled by React Compiler in the unit tests (see vitest.config.ts), as a
// consumer's component would be in an app that builds with it.
import {
  DataTable,
  DataTableDensityToggle,
  DataTableGlobalFilter,
  DataTablePagination,
  DataTableProvider,
  DataTableViewOptions,
  useDataTable,
  type DataTableColumnDef,
} from "../../src/components/data-table/index"
import type { User } from "./user-table"

const columns: DataTableColumnDef<User>[] = [
  { accessorKey: "name", header: "Name" },
]
const users: User[] = Array.from({ length: 30 }, (_, i) => ({
  id: `${i + 1}`,
  name: `User ${i + 1}`,
}))

/** The table's parts in the app's own layout, as in the composition guide:
 *  the search, the column menu and the density toggle in a header, the
 *  pagination in a footer, around the table or without it. This component is
 *  not drawn again for the state: the parts follow it. */
export function OwnLayoutTable({ withTable }: { withTable: boolean }) {
  const table = useDataTable<User>({
    data: users,
    columns,
    getRowId: (row) => row.id,
    enableTopToolbar: false,
    enableBottomToolbar: false,
  })
  return (
    <DataTableProvider table={table}>
      <header>
        <DataTableGlobalFilter table={table} />
        <DataTableViewOptions table={table} />
        <DataTableDensityToggle table={table} />
      </header>
      {withTable && <DataTable table={table} />}
      <footer>
        <DataTablePagination table={table} />
      </footer>
    </DataTableProvider>
  )
}
