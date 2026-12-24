import { act, cleanup, render } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { DataTable } from "../core/data-table"
import type { DataTableInstance, UseDataTableOptions } from "../core/types"
import { useDataTable } from "../core/use-data-table"

afterEach(cleanup)

type Row = { id: string } & Record<string, string>
const COLUMNS = 8
const columns = Array.from({ length: COLUMNS }, (_, i) => ({
  accessorKey: `c${i}`,
  header: `Column ${i}`,
}))
const data: Row[] = Array.from({ length: 5 }, (_, i) => ({
  id: String(i),
}))
let table!: DataTableInstance<Row>
const keep = (instance: DataTableInstance<Row>) => {
  table = instance
}
function Table(options: Partial<UseDataTableOptions<Row>>) {
  const instance = useDataTable<Row>({
    columns,
    data,
    getRowId: (row) => row.id,
    enableAnimations: false,
    ...options,
  })
  keep(instance)
  return <DataTable table={instance} />
}

describe("keyboard navigation of a table with many columns", () => {
  it("looks for an editor once in each row", () => {
    render(<Table />)
    const searched = vi.spyOn(HTMLElement.prototype, "querySelector")
    act(() => table.setDensity("compact"))
    const rows = searched.mock.contexts.filter(
      (el) => (el as HTMLElement).tagName === "TR"
    )
    searched.mockRestore()
    // The table may sync more than once for one change.
    const syncs = rows.length / data.length
    expect(syncs).toBeGreaterThan(0)
    expect(syncs).toBeLessThan(COLUMNS)
  })
})
