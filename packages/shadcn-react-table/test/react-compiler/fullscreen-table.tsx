// Compiled by React Compiler in the unit tests (see vitest.config.ts), as a
// consumer's component would be in an app that builds with it.
import * as React from "react"

import { DataTable } from "../../src/components/data-table/core/data-table"
import type { DataTableColumnDef } from "../../src/components/data-table/core/table-types"
import { useDataTable } from "../../src/components/data-table/core/use-data-table"
import type { User } from "./user-table"

const columns: DataTableColumnDef<User>[] = [
  { accessorKey: "name", header: "Name" },
]
const users: User[] = [{ id: "1", name: "Mason" }]

/** Rows that show whether the table is full screen, the way the slot props
 *  guide says. */
export function FullscreenTable() {
  const [isFullscreen, setIsFullscreen] = React.useState(false)
  const table = useDataTable<User>({
    data: users,
    columns,
    getRowId: (row) => row.id,
    state: { isFullscreen },
    onIsFullscreenChange: setIsFullscreen,
    slotProps: {
      bodyRow: () => ({ className: isFullscreen ? "text-base" : undefined }),
    },
    renderRowActions: () => <span>{isFullscreen ? "large" : "small"}</span>,
  })
  return <DataTable table={table} />
}
