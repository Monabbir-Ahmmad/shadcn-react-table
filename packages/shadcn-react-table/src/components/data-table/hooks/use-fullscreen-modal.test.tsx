import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it } from "vitest"

import { DataTable } from "../core/data-table"
import type { DataTableInstance } from "../core/types"
import { useDataTable } from "../core/use-data-table"

afterEach(cleanup)

type Row = { id: string; name: string }
let table!: DataTableInstance<Row>
const keep = (instance: DataTableInstance<Row>) => {
  table = instance
}

function Table() {
  const instance = useDataTable<Row>({
    data: [{ id: "1", name: "name-1" }],
    columns: [{ accessorKey: "name", header: "Name" }],
    getRowId: (row) => row.id,
    initialState: { isFullscreen: true },
  })
  keep(instance)
  return <DataTable table={instance} />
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
