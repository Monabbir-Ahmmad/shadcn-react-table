import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import * as React from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { DataTable } from "./data-table"
import type { DataTableColumnDef } from "./table-types"
import type { DataTableInstance, UseDataTableOptions } from "./types"
import { useDataTable } from "./use-data-table"

// Vitest globals are off, so Testing Library does not auto-unmount.
afterEach(cleanup)

type Row = { id: string; name: string; city: string }

const ROWS = 20

const data: Row[] = Array.from({ length: ROWS }, (_, i) => ({
  id: String(i + 1),
  name: `name-${i + 1}`,
  city: `city-${i + 1}`,
}))

/** Columns whose cell renderer counts how often body cells render. */
function makeColumns(renders: { count: number }) {
  const cell = ({ getValue }: { getValue: () => unknown }) => {
    renders.count++
    return String(getValue())
  }
  return [
    { accessorKey: "name", header: "Name", cell },
    { accessorKey: "city", header: "City", cell },
  ] as DataTableColumnDef<Row>[]
}

function Table({
  renders,
  onTable,
  ...options
}: Partial<UseDataTableOptions<Row>> & {
  renders: { count: number }
  onTable?: (table: DataTableInstance<Row>) => void
}) {
  const columns = React.useMemo(() => makeColumns(renders), [renders])
  const table = useDataTable<Row>({
    columns,
    data,
    getRowId: (row) => row.id,
    enablePagination: false,
    // Inline handlers, as consumers usually write them.
    onRowClick: () => {},
    ...options,
  })
  onTable?.(table)
  return <DataTable table={table} />
}

describe("body re-renders", () => {
  it("re-renders no row when the density changes", () => {
    const renders = { count: 0 }
    let table!: DataTableInstance<Row>
    render(<Table renders={renders} onTable={(t) => (table = t)} />)
    renders.count = 0
    act(() => table.setDensity("compact"))
    expect(renders.count).toBe(0)
    // The new padding comes from the root's CSS variable.
    expect(
      document
        .querySelector('[data-slot="data-table"]')!
        .getAttribute("data-density")
    ).toBe("compact")
  })

  it("re-renders only the toggled row when selecting one row", () => {
    const renders = { count: 0 }
    render(<Table renders={renders} enableRowSelection />)
    renders.count = 0
    fireEvent.click(
      screen.getAllByRole("checkbox", { name: /select row/i })[3]!
    )
    // One row of two cells (a render may run twice in development).
    expect(renders.count).toBeGreaterThan(0)
    expect(renders.count).toBeLessThanOrEqual(4)
  })

  it("re-renders only the edited row when cell editing starts", () => {
    const renders = { count: 0 }
    let table!: DataTableInstance<Row>
    render(
      <Table
        renders={renders}
        enableEditing
        editDisplayMode="cell"
        onTable={(t) => (table = t)}
      />
    )
    renders.count = 0
    act(() => table.setEditingCell({ rowId: "5", columnId: "city" }))
    expect(renders.count).toBeLessThanOrEqual(4)
    expect(screen.getByRole("textbox")).toBeTruthy()
  })

  it("re-renders every row when something table-wide changes", () => {
    const renders = { count: 0 }
    const { rerender } = render(<Table renders={renders} />)
    renders.count = 0
    rerender(<Table renders={renders} enableClickToCopy />)
    expect(renders.count).toBeGreaterThanOrEqual(ROWS * 2)
  })

  it("re-renders no row when a table with a detail panel renders again", () => {
    const renders = { count: 0 }
    const renderDetailPanel = () => "detail"
    const { rerender } = render(
      <Table renders={renders} renderDetailPanel={renderDetailPanel} />
    )
    renders.count = 0
    rerender(<Table renders={renders} renderDetailPanel={renderDetailPanel} />)
    expect(renders.count).toBe(0)
  })

  it("re-renders no row for a new getRowCanExpand with the same answers", () => {
    const renders = { count: 0 }
    const { rerender } = render(
      <Table renders={renders} getRowCanExpand={() => false} />
    )
    renders.count = 0
    rerender(<Table renders={renders} getRowCanExpand={() => false} />)
    expect(renders.count).toBe(0)
  })

  it("re-renders only the row whose getRowCanExpand answer changes", () => {
    const renders = { count: 0 }
    const { rerender } = render(
      <Table renders={renders} getRowCanExpand={() => false} />
    )
    renders.count = 0
    rerender(
      <Table renders={renders} getRowCanExpand={(row) => row.id === "4"} />
    )
    // One row of two cells (a render may run twice in development).
    expect(renders.count).toBeGreaterThan(0)
    expect(renders.count).toBeLessThanOrEqual(4)
  })

  it("re-renders no row for new inline row drag callbacks", () => {
    const renders = { count: 0 }
    const callbacks = () => ({
      onRowOrderChange: () => {},
      onRowDragEnd: () => {},
      onRowDropRefused: () => {},
    })
    const { rerender } = render(
      <Table renders={renders} enableRowOrdering {...callbacks()} />
    )
    renders.count = 0
    rerender(<Table renders={renders} enableRowOrdering {...callbacks()} />)
    expect(renders.count).toBe(0)
  })

  it("calls the latest row click handler from a skipped row", () => {
    const renders = { count: 0 }
    const first = vi.fn()
    const second = vi.fn()
    const { rerender } = render(<Table renders={renders} onRowClick={first} />)
    rerender(<Table renders={renders} onRowClick={second} />)
    fireEvent.click(screen.getByText("name-2"))
    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledTimes(1)
  })

  it("does not re-render the component holding the table on state changes", () => {
    const renders = { count: 0 }
    const onRender = vi.fn()
    function Caller({ onRender }: { onRender: () => void }) {
      onRender()
      return <Table renders={renders} enableRowSelection />
    }
    render(<Caller onRender={onRender} />)
    const before = onRender.mock.calls.length
    fireEvent.click(screen.getByRole("button", { name: "Name" }))
    fireEvent.click(
      screen.getAllByRole("checkbox", { name: /select row/i })[0]!
    )
    expect(onRender).toHaveBeenCalledTimes(before)
    // The table itself still shows the new state.
    expect(
      screen.getByText("Name").closest("th")!.getAttribute("aria-sort")
    ).not.toBe("none")
    expect(
      screen
        .getAllByRole("checkbox", { name: /select row/i })[0]!
        .getAttribute("aria-checked")
    ).toBe("true")
  })

  // The first column matters to a tree that draws its chevron in it only.
  it.each<{ name: string; options: Partial<UseDataTableOptions<Row>> }>([
    { name: "a table without a tree", options: {} },
    {
      name: "a tree with a column of its own for the chevron",
      options: { getSubRows: () => undefined, positionExpandColumn: "first" },
    },
  ])("re-renders the holder for the state it selects: $name", ({ options }) => {
    const renders = { count: 0 }
    const onRender = vi.fn()
    let table!: DataTableInstance<Row>
    const onTable = (instance: DataTableInstance<Row>) => (table = instance)
    function Caller({ onRender }: { onRender: (selected: string) => void }) {
      const instance = useDataTable<Row>({
        columns: makeColumns(renders),
        data,
        getRowId: (row) => row.id,
        enableRowSelection: true,
        stateSelector: (state) => state.rowSelection,
        ...options,
      })
      onRender(Object.keys(instance.getState().rowSelection).join())
      onTable(instance)
      return <DataTable table={instance} />
    }
    render(<Caller onRender={onRender} />)
    const before = onRender.mock.calls.length
    fireEvent.click(screen.getByRole("button", { name: "Name" }))
    expect(onRender).toHaveBeenCalledTimes(before)
    act(() => table.getColumn("name")!.toggleVisibility(false))
    expect(screen.queryByText("name-1")).toBeNull()
    expect(onRender).toHaveBeenCalledTimes(before)
    fireEvent.click(
      screen.getAllByRole("checkbox", { name: /select row/i })[1]!
    )
    expect(onRender.mock.calls.length).toBeGreaterThan(before)
    expect(onRender).toHaveBeenLastCalledWith("2")
  })

  it("leaves the toolbar and header alone while a cell is edited", () => {
    const toolbar = vi.fn(() => null)
    const header = vi.fn(() => "Name")
    let table!: DataTableInstance<Row>
    function Holder({
      onTable,
    }: {
      onTable: (table: DataTableInstance<Row>) => void
    }) {
      const columns = React.useMemo(
        () =>
          [
            { accessorKey: "name", header },
            { accessorKey: "city", header: "City" },
          ] as DataTableColumnDef<Row>[],
        []
      )
      const instance = useDataTable<Row>({
        columns,
        data,
        getRowId: (row) => row.id,
        enablePagination: false,
        enableEditing: true,
        editDisplayMode: "row",
        renderTopToolbarCustomActions: toolbar,
      })
      onTable(instance)
      return <DataTable table={instance} />
    }
    render(<Holder onTable={(t) => (table = t)} />)
    act(() => table.beginRowEdit(table.getRow("3")))
    const toolbarBefore = toolbar.mock.calls.length
    const headerBefore = header.mock.calls.length
    act(() => table.setRowDraftValue("name", "typed"))
    act(() => table.setRowDraftValue("name", "typed more"))
    expect(toolbar).toHaveBeenCalledTimes(toolbarBefore)
    expect(header).toHaveBeenCalledTimes(headerBefore)

    // A real change still reaches them.
    act(() => table.setSorting([{ id: "name", desc: true }]))
    expect(toolbar.mock.calls.length).toBeGreaterThan(toolbarBefore)
    expect(header.mock.calls.length).toBeGreaterThan(headerBefore)
  })

  it("updates a table.Subscribe part without re-rendering its holder", () => {
    const onRender = vi.fn()
    function Holder({ onRender }: { onRender: () => void }) {
      onRender()
      const table = useDataTable<Row>({
        columns: makeColumns({ count: 0 }),
        data,
        getRowId: (row) => row.id,
        enableRowSelection: true,
      })
      return (
        <>
          <table.Subscribe selector={(state) => state.rowSelection}>
            {(rowSelection) => (
              <output>{Object.keys(rowSelection).length} selected</output>
            )}
          </table.Subscribe>
          <DataTable table={table} />
        </>
      )
    }
    render(<Holder onRender={onRender} />)
    const before = onRender.mock.calls.length
    fireEvent.click(
      screen.getAllByRole("checkbox", { name: /select row/i })[2]!
    )
    expect(screen.getByText("1 selected")).toBeTruthy()
    expect(onRender).toHaveBeenCalledTimes(before)
  })
})
