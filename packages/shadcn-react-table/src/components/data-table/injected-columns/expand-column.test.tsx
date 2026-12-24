import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { DataTable } from "../core/data-table"
import type { UseDataTableOptions } from "../core/types"
import { useDataTable } from "../core/use-data-table"

// Vitest globals are off, so Testing Library does not auto-unmount.
afterEach(cleanup)

type Node = { id: string; name: string; children?: Node[] }

const tree: Node[] = [
  {
    id: "a",
    name: "Ann",
    children: [
      { id: "a1", name: "Abe", children: [{ id: "a11", name: "Amy" }] },
    ],
  },
  { id: "b", name: "Bob", children: [{ id: "b1", name: "Ben" }] },
]

const columns = [{ accessorKey: "name", header: "Name" }] as never

function Harness(options: Partial<UseDataTableOptions<Node>>) {
  const table = useDataTable<Node>({
    columns,
    data: tree,
    getRowId: (row) => row.id,
    ...options,
  })
  return <DataTable table={table} />
}

const allButton = (name: "Expand all" | "Collapse all") =>
  screen.queryByRole("button", { name })
const isShown = (name: string) => screen.queryByText(name) !== null
const toggleRow = (name: string) =>
  fireEvent.click(
    screen
      .getByText(name)
      .closest("tr")!
      .querySelector('button[aria-label="Toggle row expanded"]')!
  )

describe("the expand-all button", () => {
  it.each(["first", "inline"] as const)(
    "is named by what it does in a tree (chevrons: %s)",
    (positionExpandColumn) => {
      render(
        <Harness
          getSubRows={(row) => row.children}
          positionExpandColumn={positionExpandColumn}
        />
      )
      expect(allButton("Collapse all")).toBeNull()
      fireEvent.click(allButton("Expand all")!)
      expect(isShown("Amy")).toBe(true)

      expect(allButton("Expand all")).toBeNull()
      fireEvent.click(allButton("Collapse all")!)
      expect(isShown("Abe")).toBe(false)
      expect(allButton("Expand all")).not.toBeNull()
    }
  )

  it("offers to expand while a nested row is still closed", () => {
    render(<Harness getSubRows={(row) => row.children} />)
    toggleRow("Ann")
    toggleRow("Bob")
    fireEvent.click(allButton("Expand all")!)
    expect(isShown("Amy")).toBe(true)
    expect(allButton("Collapse all")).not.toBeNull()
  })

  it("follows the rows of the page shown", () => {
    render(
      <Harness
        renderDetailPanel={({ row }) => `About ${row.original.name}`}
        initialState={{ pagination: { pageIndex: 0, pageSize: 1 } }}
      />
    )
    toggleRow("Ann")
    // The one row of this page is open, so a click closes it.
    expect(allButton("Collapse all")).not.toBeNull()

    fireEvent.click(screen.getByRole("button", { name: "Go to next page" }))
    fireEvent.click(allButton("Expand all")!)
    expect(isShown("About Bob")).toBe(true)
    fireEvent.click(allButton("Collapse all")!)
    expect(isShown("About Bob")).toBe(false)
  })
})
