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

describe("the banner of a large selection", () => {
  const ROWS = 500
  const many: Row[] = Array.from({ length: ROWS }, (_, i) => ({
    id: String(i),
    name: `name-${i}`,
  }))

  it("does not go through the selection again when the table draws for something else", () => {
    // Tells of each read of the selection: of a key, of its keys, or of a
    // walk over it by any method.
    let reads = 0
    const tell =
      <A extends unknown[], R>(trap: (...args: A) => R) =>
      (...args: A) => {
        reads += 1
        return trap(...args)
      }
    const rowSelection = new Proxy<Record<string, true>>(
      Object.fromEntries(many.map((row) => [row.id, true as const])),
      {
        get: tell(Reflect.get),
        has: tell(Reflect.has),
        ownKeys: tell(Reflect.ownKeys),
        getOwnPropertyDescriptor: tell(Reflect.getOwnPropertyDescriptor),
      }
    )
    const state = { rowSelection }
    const slot = { draws: 0 }
    const slotProps: UseDataTableOptions<Row>["slotProps"] = {
      alertBanner: () => {
        slot.draws += 1
        return {}
      },
    }
    render(
      <Harness
        data={many}
        state={state}
        slotProps={slotProps}
        enableColumnResizing
      />
    )
    expect(table.getState().rowSelection).toBe(rowSelection)
    expect(count()).toBe(`${ROWS} of ${ROWS} rows selected`)

    slot.draws = 0
    const steps = 20
    const readsOfStep: number[] = []
    for (let step = 0; step < steps; step++) {
      reads = 0
      act(() => table.setColumnSizing({ name: 200 + step }))
      readsOfStep.push(reads)
    }
    // The banner did draw at each step, as when a column is dragged wider.
    expect(slot.draws).toBeGreaterThanOrEqual(steps)
    expect(count()).toBe(`${ROWS} of ${ROWS} rows selected`)
    // No step reads as much as one walk over the selection would. What is
    // left are the rows on the page, which read their own key.
    expect(Math.max(...readsOfStep)).toBeLessThan(ROWS)
  })
})
