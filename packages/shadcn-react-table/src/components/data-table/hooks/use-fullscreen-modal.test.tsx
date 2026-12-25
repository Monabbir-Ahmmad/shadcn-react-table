import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import * as React from "react"
import { afterEach, expect, it } from "vitest"

import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@workspace/ui/components/dialog"
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
} from "@workspace/ui/components/popover"

import { DataTable } from "../core/data-table"
import type { DataTableInstance, UseDataTableOptions } from "../core/types"
import { useDataTable } from "../core/use-data-table"

afterEach(cleanup)

type Row = { id: string; name: string }
let table!: DataTableInstance<Row>
const keep = (instance: DataTableInstance<Row>) => {
  table = instance
}

function Table(options: Partial<UseDataTableOptions<Row>>) {
  const instance = useDataTable<Row>({
    data: [{ id: "1", name: "name-1" }],
    columns: [{ accessorKey: "name", header: "Name" }],
    getRowId: (row) => row.id,
    initialState: { isFullscreen: true },
    ...options,
  })
  keep(instance)
  return <DataTable table={instance} />
}

/** A button with a popup that it does not say is open, and that leaves the
 *  focus where it is. */
function Hint() {
  const [open, setOpen] = React.useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <button type="button" onClick={() => setOpen(true)}>
          Hint
        </button>
      </PopoverAnchor>
      <PopoverContent onOpenAutoFocus={(event) => event.preventDefault()}>
        Hint body
      </PopoverContent>
    </Popover>
  )
}

// jsdom gives every element an empty box and has no elementFromPoint.
it("leaves on Escape where nothing can be measured, with a list beside the table", () => {
  render(
    <>
      <ul role="menu">
        <li role="menuitem">Home</li>
      </ul>
      <Table />
    </>
  )
  const errors: unknown[] = []
  const onError = (event: ErrorEvent) => {
    errors.push(event.error ?? event.message)
    event.preventDefault()
  }
  window.addEventListener("error", onError)
  fireEvent.keyDown(screen.getByText("name-1"), { key: "Escape" })
  window.removeEventListener("error", onError)
  expect(errors).toEqual([])
  expect(table.getState().isFullscreen).toBe(false)
})

// A popup over the table's dialog says that it is open: where it is drawn
// does not count.
it("closes a popup of a dialog first where nothing can be measured", async () => {
  const changes: boolean[] = []
  render(
    <Dialog open onOpenChange={(open) => changes.push(open)}>
      <DialogContent>
        <DialogTitle>People</DialogTitle>
        <Table renderTopToolbarCustomActions={() => <Hint />} />
      </DialogContent>
    </Dialog>
  )
  fireEvent.click(screen.getByRole("button", { name: "Hint" }))
  expect(screen.queryByText("Hint body")).not.toBeNull()
  expect(document.querySelector('[role="tooltip"]')).toBeNull()

  fireEvent.keyDown(screen.getByText("name-1"), { key: "Escape" })
  await expect.poll(() => screen.queryByText("Hint body")).toBeNull()
  expect(table.getState().isFullscreen).toBe(true)
  expect(changes).toEqual([])

  fireEvent.keyDown(screen.getByText("name-1"), { key: "Escape" })
  expect(table.getState().isFullscreen).toBe(false)
  expect(changes).toEqual([false])
})
