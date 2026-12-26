// Compiled by React Compiler in the unit tests (see vitest.config.ts), as a
// consumer's component would be in an app that builds with it.
import { DataTable } from "../../src/components/data-table/core/data-table"
import type { DataTableColumnDef } from "../../src/components/data-table/core/table-types"
import type { DataTableInstance } from "../../src/components/data-table/core/types"
import { useDataTable } from "../../src/components/data-table/core/use-data-table"
import type { User } from "./user-table"

const columns: DataTableColumnDef<User>[] = [
  { accessorKey: "name", header: "Name" },
]
const users: User[] = [{ id: "1", name: "Mason" }]

type Saving = { isSaving: boolean }

/** Row actions that use the component's own value, the way the slot props
 *  guide says: a new value makes a new function, which redraws the rows. */
export function SavingFromComponent({ isSaving }: Saving) {
  const table = useDataTable<User>({
    data: users,
    columns,
    getRowId: (row) => row.id,
    isSaving,
    renderRowActions: () => <button disabled={isSaving}>Archive</button>,
  })
  return <DataTable table={table} />
}

/** Row actions that take the value from the table. The function uses nothing
 *  of the component, so the compiler keeps the first one, and rows are not
 *  drawn again for `isSaving` itself. */
export function SavingFromTable({ isSaving }: Saving) {
  const table = useDataTable<User>({
    data: users,
    columns,
    getRowId: (row) => row.id,
    isSaving,
    renderRowActions: ({ table }) => (
      <button disabled={table.dataTable.isSaving}>Archive</button>
    ),
  })
  return <DataTable table={table} />
}

function ArchiveButton({ table }: { table: DataTableInstance<User> }) {
  return <button disabled={table.dataTable.isSaving}>Archive</button>
}

/** The same with the table handed to a component that reads it. */
export function SavingFromTableInComponent({ isSaving }: Saving) {
  const table = useDataTable<User>({
    data: users,
    columns,
    getRowId: (row) => row.id,
    isSaving,
    renderRowActions: ({ table }) => <ArchiveButton table={table} />,
  })
  return <DataTable table={table} />
}

/** The value passed through `meta`, whose values rows do follow, so the
 *  function may be kept. */
export function SavingFromMeta({ isSaving }: Saving) {
  const table = useDataTable<User>({
    data: users,
    columns,
    getRowId: (row) => row.id,
    isSaving,
    meta: { isSaving },
    renderRowActions: ({ table }) => (
      <button disabled={(table.options.meta as Saving).isSaving}>
        Archive
      </button>
    ),
  })
  return <DataTable table={table} />
}
