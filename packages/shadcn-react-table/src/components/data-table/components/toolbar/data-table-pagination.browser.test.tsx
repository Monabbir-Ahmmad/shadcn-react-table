import { cleanup, render, screen } from "@testing-library/react"
import { userEvent } from "vitest/browser"
import { afterEach, describe, expect, it, vi } from "vitest"

import { DataTable } from "../../core/data-table"
import { useDataTable } from "../../core/use-data-table"

afterEach(cleanup)

type Row = { id: string; name: string }

const rows: Row[] = Array.from({ length: 200 }, (_, i) => ({
  id: String(i + 1),
  name: `Row ${i + 1}`,
}))

const PAGE_SIZES = [20, 25, 50, 100]

/** A table against the top or the bottom edge of the viewport. */
function Harness({
  edge,
  pageSize,
}: {
  edge: "top" | "bottom"
  pageSize: number
}) {
  const table = useDataTable<Row>({
    columns: [{ accessorKey: "name", header: "Name" }],
    data: rows,
    getRowId: (row) => row.id,
    pageSizeOptions: PAGE_SIZES,
    positionPagination: edge,
    initialState: { pagination: { pageIndex: 0, pageSize } },
  })
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        padding: 16,
        display: "flex",
        flexDirection: "column",
        justifyContent: edge === "bottom" ? "flex-end" : "flex-start",
      }}
    >
      <DataTable table={table} />
    </div>
  )
}

/** Opens the page size list. */
async function openPageSizes() {
  await userEvent.click(screen.getByRole("combobox", { name: "Rows per page" }))
  return screen.findByRole("listbox")
}

/** Every page size is shown whole: inside the list and inside the viewport. */
function expectEveryPageSizeShown(list: HTMLElement) {
  const options = screen.getAllByRole("option")
  expect(options).toHaveLength(PAGE_SIZES.length)
  const shown = list.getBoundingClientRect()
  for (const option of options) {
    const rect = option.getBoundingClientRect()
    expect(rect.top).toBeGreaterThanOrEqual(Math.max(0, shown.top) - 1)
    expect(rect.bottom).toBeLessThanOrEqual(
      Math.min(window.innerHeight, shown.bottom) + 1
    )
  }
}

describe("rows per page list", () => {
  it("opens above the trigger when the pagination sits at the bottom of the viewport", async () => {
    render(<Harness edge="bottom" pageSize={PAGE_SIZES[0]!} />)
    const trigger = screen.getByRole("combobox", { name: "Rows per page" })
    const list = await openPageSizes()

    // The list is placed a moment after it opens.
    await vi.waitFor(() => {
      expectEveryPageSizeShown(list)
      expect(list.getBoundingClientRect().bottom).toBeLessThanOrEqual(
        trigger.getBoundingClientRect().top
      )
    })
  })

  it("opens below the trigger when there is room", async () => {
    render(<Harness edge="top" pageSize={PAGE_SIZES.at(-1)!} />)
    const trigger = screen.getByRole("combobox", { name: "Rows per page" })
    const list = await openPageSizes()

    await vi.waitFor(() => {
      expectEveryPageSizeShown(list)
      expect(list.getBoundingClientRect().top).toBeGreaterThanOrEqual(
        trigger.getBoundingClientRect().bottom
      )
    })
  })
})

describe("page size", () => {
  it("shows a size that is not one of the options, and offers it", async () => {
    render(<Harness edge="top" pageSize={30} />)
    const trigger = screen.getByRole("combobox", { name: "Rows per page" })
    expect(trigger.textContent).toBe("30")
    await openPageSizes()
    expect(
      screen.getAllByRole("option").map((option) => option.textContent)
    ).toEqual(["20", "25", "30", "50", "100"])
  })
})
