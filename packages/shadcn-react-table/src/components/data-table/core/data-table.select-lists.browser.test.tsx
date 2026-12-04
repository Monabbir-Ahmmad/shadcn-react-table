import { cleanup, render, screen } from "@testing-library/react"
import { userEvent } from "vitest/browser"
import { afterEach, describe, expect, it, vi } from "vitest"

import { DataTable } from "./data-table"
import type { DataTableColumnDef } from "./table-types"
import type { UseDataTableOptions } from "./types"
import { useDataTable } from "./use-data-table"

afterEach(cleanup)

type Person = { id: string; name: string; role: string }

const ROLES = ["Admin", "Editor", "Viewer", "Guest"]

const people: Person[] = Array.from({ length: 6 }, (_, i) => ({
  id: String(i + 1),
  name: `Person ${i + 1}`,
  role: ROLES[i % ROLES.length]!,
}))

const columns: DataTableColumnDef<Person>[] = [
  { accessorKey: "name", header: "Name" },
  {
    accessorKey: "role",
    header: "Role",
    meta: {
      filterVariant: "select",
      editVariant: "select",
      filterSelectOptions: ROLES.map((role) => ({ label: role, value: role })),
    },
  },
]

/** A table against the bottom edge of the viewport. */
function Table(options: Partial<UseDataTableOptions<Person>>) {
  const table = useDataTable<Person>({
    columns,
    data: people,
    getRowId: (row) => row.id,
    enablePagination: false,
    ...options,
  })
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        display: "flex",
        flexDirection: "column",
        justifyContent: "flex-end",
      }}
    >
      <DataTable table={table} />
    </div>
  )
}

/**
 * Opens the select and checks that its list is placed beside the trigger
 * (above or below it, never over it) with every option fully visible.
 */
async function expectListBesideTrigger(trigger: HTMLElement) {
  await userEvent.click(trigger)
  const list = await screen.findByRole("listbox")
  // The list is placed a moment after it opens.
  await vi.waitFor(() => {
    const at = trigger.getBoundingClientRect()
    const shown = list.getBoundingClientRect()
    expect(shown.bottom <= at.top || shown.top >= at.bottom).toBe(true)
    for (const option of screen.getAllByRole("option")) {
      const rect = option.getBoundingClientRect()
      expect(rect.top).toBeGreaterThanOrEqual(Math.max(0, shown.top) - 1)
      expect(rect.bottom).toBeLessThanOrEqual(
        Math.min(window.innerHeight, shown.bottom) + 1
      )
    }
  })
}

describe("select lists open beside their trigger", () => {
  it("in a column's select filter", async () => {
    render(<Table initialState={{ showColumnFilters: true }} />)
    await expectListBesideTrigger(
      screen.getByRole("combobox", { name: /filter by role/i })
    )
  })

  it("in a cell's select editor, on the last row", async () => {
    render(<Table enableEditing editDisplayMode="table" />)
    const editors = screen.getAllByRole("combobox")
    await expectListBesideTrigger(editors.at(-1)!)
  })

  it("in the advanced filter panel", async () => {
    render(<Table enableAdvancedFilter />)
    await userEvent.click(
      screen.getByRole("button", { name: /advanced filters/i })
    )
    const match = (await screen.findAllByRole("combobox")).find((select) =>
      select.textContent?.includes("All")
    )
    await expectListBesideTrigger(match!)
  })
})
