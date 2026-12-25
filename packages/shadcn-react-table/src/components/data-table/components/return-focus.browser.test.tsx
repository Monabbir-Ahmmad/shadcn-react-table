import { cleanup, render, screen } from "@testing-library/react"
import * as React from "react"
import { afterEach, describe, expect, it } from "vitest"
import { userEvent } from "vitest/browser"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu"

import { DataTable } from "../core/data-table"
import type { DataTableColumnDef } from "../core/table-types"
import type { DataTableInstance } from "../core/types"
import { useDataTable } from "../core/use-data-table"

afterEach(cleanup)

type Row = { id: string; name: string }

const columns: DataTableColumnDef<Row>[] = [
  { accessorKey: "name", header: "Name" },
]
const data: Row[] = [
  { id: "1", name: "Ann" },
  { id: "2", name: "Bob" },
]

/** A button and a menu of the app that open the table's dialogs. */
function Actions({ table }: { table: DataTableInstance<Row> }) {
  return (
    <>
      <button type="button" onClick={() => table.beginCreate()}>
        New
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger>More</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onSelect={() => table.beginCreate()}>
            New row
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  )
}

function Table() {
  const table = useDataTable<Row>({
    columns,
    data,
    getRowId: (row) => row.id,
    enableEditing: true,
    enableAdvancedFilter: true,
    editDisplayMode: "modal",
    createDisplayMode: "modal",
    renderTopToolbarCustomActions: ({ table }) => <Actions table={table} />,
  })
  return <DataTable table={table} />
}

const button = (name: RegExp) => screen.getAllByRole("button", { name })[0]!

// These dialogs open with the table state, without a trigger that the focus
// could go back to by itself.
describe.each([
  ["the advanced filter", /advanced filter/i],
  ["the edit dialog", /edit/i],
  ["the create dialog", /^New$/],
])("the focus after %s", (_, name) => {
  it.each([
    ["StrictMode", React.StrictMode],
    ["no StrictMode", React.Fragment],
  ])("goes back to the button that opened it (%s)", async (_, Mode) => {
    render(
      <Mode>
        <Table />
      </Mode>
    )
    const opener = button(name)
    for (const close of [
      () => userEvent.keyboard("{Escape}"),
      () => userEvent.click(button(/^cancel$/i)),
    ]) {
      opener.focus()
      await userEvent.keyboard("{Enter}")
      const dialog = await screen.findByRole("dialog")
      await expect
        .poll(() => dialog.contains(document.activeElement))
        .toBe(true)
      await close()
      await expect.poll(() => screen.queryByRole("dialog")).toBeNull()
      await expect.poll(() => document.activeElement).toBe(opener)
    }
  })
})

it("gives the focus back to the button of the menu that opened a dialog", async () => {
  render(<Table />)
  button(/^More$/).focus()
  await userEvent.keyboard("{Enter}")
  await screen.findByRole("menuitem", { name: "New row" })
  await userEvent.keyboard("{Enter}")
  await expect
    .poll(() => screen.queryByRole("dialog")?.contains(document.activeElement))
    .toBe(true)
  await userEvent.keyboard("{Escape}")
  await expect.poll(() => screen.queryByRole("dialog")).toBeNull()
  await expect.poll(() => document.activeElement).toBe(button(/^More$/))
})

it("leaves a focus that the app moved elsewhere alone", async () => {
  function App() {
    const [closed, setClosed] = React.useState(false)
    const ref = React.useRef<HTMLButtonElement>(null)
    const table = useDataTable<Row>({
      columns,
      data,
      enableAdvancedFilter: true,
      onShowAdvancedFilterPanelChange: (open) => {
        if (!open) setClosed(true)
      },
    })
    React.useEffect(() => {
      if (closed) ref.current?.focus()
    }, [closed])
    return (
      <>
        <button ref={ref}>Next step</button>
        <DataTable table={table} />
      </>
    )
  }
  render(<App />)
  button(/advanced filter/i).focus()
  await userEvent.keyboard("{Enter}")
  await screen.findByRole("dialog")
  await userEvent.keyboard("{Escape}")
  await expect.poll(() => screen.queryByRole("dialog")).toBeNull()
  await new Promise((resolve) => setTimeout(resolve, 100))
  expect(document.activeElement).toBe(button(/^Next step$/))
})
