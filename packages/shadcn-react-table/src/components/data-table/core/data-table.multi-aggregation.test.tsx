import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { dataTableLocalizationFr } from "../locales/fr"
import { DataTable } from "./data-table"
import { defaultLocalization } from "./localization"
import type { DataTableColumnDef } from "./table-types"
import type { UseDataTableOptions } from "./types"
import { useDataTable } from "./use-data-table"

// Vitest globals are off, so Testing Library does not auto-unmount.
afterEach(cleanup)

type Sale = { id: string; region: string; amount: number }

const sales: Sale[] = [
  { id: "1", region: "North", amount: 1000 },
  { id: "2", region: "North", amount: 3000 },
]

function Harness({
  amount,
  ...options
}: Partial<UseDataTableOptions<Sale>> & {
  amount: Partial<DataTableColumnDef<Sale>>
}) {
  const table = useDataTable<Sale>({
    columns: [
      { accessorKey: "region", header: "Region" },
      { accessorKey: "amount", header: "Amount", ...amount } as never,
    ],
    data: sales,
    getRowId: (row) => row.id,
    enableGrouping: true,
    initialState: { grouping: ["region"] },
    ...options,
  })
  return <DataTable table={table} />
}

const groupRow = () => document.querySelector("tbody tr")!

describe("several aggregations per column", () => {
  it("labels and formats each result", () => {
    render(<Harness amount={{ aggregationFn: ["sum", "mean"] }} />)
    expect(groupRow().textContent).toContain("Sum 4,000")
    expect(groupRow().textContent).toContain("Mean 2,000")
  })

  it("takes labels from localization", () => {
    render(
      <Harness
        amount={{ aggregationFn: ["sum", "max"] }}
        localization={{ aggregationFns: { sum: "Total", max: "Highest" } }}
      />
    )
    expect(groupRow().textContent).toContain("Total 4,000")
    expect(groupRow().textContent).toContain("Highest 3,000")
  })

  it("shows a bundled language's labels", () => {
    render(
      <Harness
        amount={{ aggregationFn: ["sum", "mean"] }}
        localization={dataTableLocalizationFr}
      />
    )
    expect(groupRow().textContent).toContain("Somme")
    expect(groupRow().textContent).toContain("Moyenne")
    expect(groupRow().textContent).not.toMatch(/Sum|Mean/)
  })

  it("keeps the English labels a localization leaves out", () => {
    // A complete localization written before the labels were part of it.
    const localization = { ...defaultLocalization }
    delete localization.aggregationFns
    render(
      <Harness
        amount={{ aggregationFn: ["sum", "uniqueCount"] }}
        localization={localization}
      />
    )
    expect(groupRow().textContent).toContain("Sum 4,000")
    expect(groupRow().textContent).toContain("Unique count 2")
  })

  it("shows a custom aggregation by its name, or by its own label", () => {
    const spread = {
      aggregate: ({ rows, getValue }: never) => {
        const values = (rows as unknown[]).map(getValue as never) as number[]
        return Math.max(...values) - Math.min(...values)
      },
    }
    const amount = { aggregationFn: ["sum", "spread"] } as never
    const aggregationFns = { spread } as never
    const { unmount } = render(
      <Harness
        amount={amount}
        aggregationFns={aggregationFns}
        localization={dataTableLocalizationFr}
      />
    )
    expect(groupRow().textContent).toContain("spread 2")
    unmount()
    render(
      <Harness
        amount={amount}
        aggregationFns={aggregationFns}
        localization={{ aggregationFns: { spread: "Spread" } }}
      />
    )
    expect(groupRow().textContent).toContain("Sum 4,000")
    expect(groupRow().textContent).toContain("Spread 2,000")
  })

  it("hands every result to a custom aggregated cell", () => {
    render(
      <Harness
        amount={{
          aggregationFn: ["min", "max"],
          aggregatedCell: ({ getValue }) => {
            const { min, max } = getValue() as { min: number; max: number }
            return `${min}–${max}`
          },
        }}
      />
    )
    expect(screen.getByText("1000–3000")).toBeTruthy()
  })
})
