import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { DataTable } from "../../core/data-table"
import type { DataTableInstance, UseDataTableOptions } from "../../core/types"
import { useDataTable } from "../../core/use-data-table"

afterEach(cleanup)

type Row = { id: string; name: string }
const page = (from: number): Row[] =>
  Array.from({ length: 10 }, (_, i) => ({
    id: String(from + i),
    name: `name-${from + i}`,
  }))
const first = page(0)
const second = page(10)

let table!: DataTableInstance<Row>
const keep = (instance: DataTableInstance<Row>) => {
  table = instance
}

function Harness(options: Partial<UseDataTableOptions<Row>>) {
  const instance = useDataTable<Row>({
    data: first,
    columns: [{ accessorKey: "name", header: "Name" }],
    getRowId: (row) => row.id,
    enableRowSelection: true,
    enableAnimations: false,
    ...options,
  })
  keep(instance)
  return <DataTable table={instance} />
}

const count = () =>
  document.querySelector('[data-slot="data-table-selected-count"]')
    ?.textContent ?? null
const clear = () => screen.getByRole("button", { name: "Clear selection" })

describe.each(["top", "head-overlay"] as const)(
  "selection banner (%s)",
  (positionToolbarAlertBanner) => {
    it("stays, with its Clear button, on other server pages", () => {
      const options = {
        positionToolbarAlertBanner,
        manualPagination: true,
        rowCount: 100,
      }
      const { rerender } = render(<Harness {...options} />)
      act(() => table.getRow("0").toggleSelected(true))
      expect(count()).toBe("1 of 100 rows selected")
      rerender(<Harness {...options} data={second} />)
      expect(count()).toBe("1 of 100 rows selected")
      fireEvent.click(clear())
      expect(table.getState().rowSelection).toEqual({})
      expect(count()).toBeNull()
    })

    it("clears a selection the table started with", () => {
      render(
        <Harness
          positionToolbarAlertBanner={positionToolbarAlertBanner}
          initialState={{ rowSelection: { "1": true } }}
        />
      )
      expect(count()).toBe("1 of 10 rows selected")
      fireEvent.click(clear())
      expect(table.getState().rowSelection).toEqual({})
      expect(count()).toBeNull()
    })
  }
)
