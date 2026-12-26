import { act, cleanup, render, screen } from "@testing-library/react"
import * as React from "react"
import { afterEach, describe, expect, it } from "vitest"

import { DataTable } from "../../core/data-table"
import type { DataTableColumnDef } from "../../core/table-types"
import type { DataTableInstance, UseDataTableOptions } from "../../core/types"
import { useDataTable } from "../../core/use-data-table"

// Vitest globals are off, so Testing Library does not auto-unmount.
afterEach(cleanup)

type Row = { id: string; name: string }

const data: Row[] = ["1", "2", "3"].map((id) => ({ id, name: `name-${id}` }))
const columns: DataTableColumnDef<Row>[] = [
  { accessorKey: "name", header: "Name" },
]

/** A cell that selects its row when it mounts. */
function Selects({ select, layout }: { select: () => void; layout: boolean }) {
  const useMountEffect = layout ? React.useLayoutEffect : React.useEffect
  useMountEffect(select, [select])
  return null
}
const selectsOnMount = (layout: boolean): DataTableColumnDef<Row>[] => [
  {
    accessorKey: "name",
    header: "Name",
    cell: ({ row, renderedCellValue }) => (
      <>
        {renderedCellValue}
        {row.id === "2" && (
          <Selects select={() => row.toggleSelected(true)} layout={layout} />
        )}
      </>
    ),
  },
]

let table!: DataTableInstance<Row>
const keep = (instance: DataTableInstance<Row>) => {
  table = instance
}

function Table({
  onMount,
  ...options
}: Partial<UseDataTableOptions<Row>> & { onMount?: () => void }) {
  const instance = useDataTable<Row>({
    columns,
    data,
    getRowId: (row) => row.id,
    enableRowSelection: true,
    enableAnimations: false,
    ...options,
  })
  keep(instance)
  React.useLayoutEffect(() => onMount?.(), [onMount])
  return <DataTable table={instance} />
}

/** Checks that only row 2 is selected, in the state and on the page. */
function expectSecondSelected() {
  expect(table.getState().rowSelection).toEqual({ "2": true })
  const checked = screen
    .getAllByRole("checkbox", { name: "Select row", hidden: true })
    .map((box) => box.getAttribute("aria-checked"))
  expect(checked).toEqual(["false", "true", "false"])
  expect(screen.getByText("name-2").closest("tr")!.dataset.state).toBe(
    "selected"
  )
}

describe.each([
  ["plain", React.Fragment],
  ["strict mode", React.StrictMode],
])(
  "rows show a selection made before they follow the state (%s)",
  (_, Mode) => {
    it("in a layout effect of the parent", () => {
      const onMount = () => table.setRowSelection({ "2": true })
      render(
        <Mode>
          <Table onMount={onMount} />
        </Mode>
      )
      expectSecondSelected()
    })

    it.each([
      ["an effect", selectsOnMount(false)],
      ["a layout effect", selectsOnMount(true)],
    ])("in %s of a cell", (_name, own) => {
      render(
        <Mode>
          <Table columns={own} />
        </Mode>
      )
      expectSecondSelected()
    })

    it("while the table is hidden", () => {
      const tab = (mode: "visible" | "hidden") => (
        <Mode>
          <React.Activity mode={mode}>
            <Table />
          </React.Activity>
        </Mode>
      )
      const { rerender } = render(tab("visible"))
      rerender(tab("hidden"))
      act(() => table.setRowSelection({ "2": true }))
      rerender(tab("visible"))
      expectSecondSelected()
    })
  }
)
