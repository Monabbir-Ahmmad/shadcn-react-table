import { cleanup, render, screen } from "@testing-library/react"
import * as React from "react"
import { userEvent } from "vitest/browser"
import { afterEach, describe, expect, it } from "vitest"

import { nextFrame } from "../../../../test/browser/pointer"
import { DataTable } from "../core/data-table"
import type { DataTableColumnDef } from "../core/table-types"
import { useDataTable } from "../core/use-data-table"

afterEach(cleanup)

type Row = { id: string } & Record<string, string>

const COLUMN_WIDTH = 120
const COLUMN_COUNT = 4

/** In row 1, the cell of the first column spans the first two columns. */
const columns: DataTableColumnDef<Row>[] = Array.from(
  { length: COLUMN_COUNT },
  (_, index) => ({
    accessorKey: `c${index}`,
    header: `H${index}`,
    size: COLUMN_WIDTH,
    spanColumns:
      index === 0 ? ({ row }) => (row.original.id === "1" ? 2 : 1) : undefined,
  })
)

/** Rows 1 to 3. Each cell reads `r{row}c{column}`. */
const data: Row[] = [1, 2, 3].map((rowNumber) => {
  const row: Row = { id: String(rowNumber) }
  for (let column = 0; column < COLUMN_COUNT; column++) {
    row[`c${column}`] = `r${rowNumber}c${column}`
  }
  return row
})

function Table() {
  const table = useDataTable<Row>({
    columns,
    data,
    getRowId: (row) => row.id,
    enablePagination: false,
  })
  return (
    <div style={{ width: 600 }}>
      <DataTable table={table} />
    </div>
  )
}

const cellOf = (text: string) => screen.getByText(text).closest("td")!

const focusedText = () => document.activeElement?.textContent ?? ""

async function renderTable() {
  render(<Table />)
  await nextFrame()
  await nextFrame()
}

describe("cells that span columns", () => {
  it("is as wide as the columns it spans, and the covered cell is not drawn", async () => {
    await renderTable()
    const firstHeader = screen.getByText("H0").closest("th")!
    const secondHeader = screen.getByText("H1").closest("th")!

    expect(cellOf("r1c0").getBoundingClientRect().width).toBeCloseTo(
      firstHeader.getBoundingClientRect().width +
        secondHeader.getBoundingClientRect().width,
      0
    )
    expect(screen.queryByText("r1c1")).toBeNull()
    expect(screen.queryByText("r2c1")).not.toBeNull()
  })

  it("is crossed by the arrow keys as one cell", async () => {
    await renderTable()

    // Right and left step over the covered column.
    cellOf("r1c0").focus()
    await userEvent.keyboard("{ArrowRight}")
    expect(focusedText()).toBe("r1c2")
    await userEvent.keyboard("{ArrowLeft}")
    expect(focusedText()).toBe("r1c0")

    // Up into the span from the second column, then down again: the column
    // that the move started from is kept.
    cellOf("r2c1").focus()
    await userEvent.keyboard("{ArrowUp}")
    expect(focusedText()).toBe("r1c0")
    await userEvent.keyboard("{ArrowDown}")
    expect(focusedText()).toBe("r2c1")
  })
})
