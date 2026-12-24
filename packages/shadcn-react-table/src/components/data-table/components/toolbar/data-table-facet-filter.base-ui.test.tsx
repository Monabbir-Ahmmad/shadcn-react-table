import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import * as React from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { DataTable } from "../../core/data-table"
import { useDataTable } from "../../core/use-data-table"
import { DataTableFacetFilter } from "./data-table-facet-filter"

// shadcn's Base UI menu label is `Menu.GroupLabel`, which throws unless it is
// inside a `Menu.Group` or `Menu.RadioGroup`. The same rule over the in-repo
// Radix menu, which does not have it.
vi.mock("@workspace/ui/components/dropdown-menu", async (importOriginal) => {
  const menu =
    await importOriginal<
      typeof import("@workspace/ui/components/dropdown-menu")
    >()
  const InGroup = React.createContext(false)
  return {
    ...menu,
    DropdownMenuGroup: (
      props: React.ComponentProps<typeof menu.DropdownMenuGroup>
    ) => (
      <InGroup.Provider value>
        <menu.DropdownMenuGroup {...props} />
      </InGroup.Provider>
    ),
    DropdownMenuRadioGroup: (
      props: React.ComponentProps<typeof menu.DropdownMenuRadioGroup>
    ) => (
      <InGroup.Provider value>
        <menu.DropdownMenuRadioGroup {...props} />
      </InGroup.Provider>
    ),
    DropdownMenuLabel: (
      props: React.ComponentProps<typeof menu.DropdownMenuLabel>
    ) => {
      if (!React.useContext(InGroup)) {
        throw new Error("Base UI: MenuGroupContext is missing")
      }
      return <menu.DropdownMenuLabel {...props} />
    },
  }
})

afterEach(cleanup)

type Row = { id: string; status: string }

function Harness({ multiple }: { multiple: boolean }) {
  const table = useDataTable<Row>({
    columns: [{ accessorKey: "status", header: "Status" }],
    data: [{ id: "1", status: "open" }],
    getRowId: (row) => row.id,
    renderTopToolbarCustomActions: ({ table }) => (
      <DataTableFacetFilter
        table={table}
        columnId="status"
        multiple={multiple}
        menuLabel="Pick a status"
        options={[{ value: "open", label: "Open" }]}
      />
    ),
  })
  return <DataTable table={table} />
}

describe("facet filter on a Base UI shadcn setup", () => {
  it.each([false, true])("opens its menu (multiple: %s)", (multiple) => {
    render(<Harness multiple={multiple} />)
    fireEvent.keyDown(
      document.querySelector('[data-slot="data-table-facet-filter"]')!,
      { key: "Enter" }
    )
    expect(screen.queryByText("Pick a status")).not.toBeNull()
  })
})
