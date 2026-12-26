import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { DataTable } from "../../../core/data-table"
import { DataTableDndProvider } from "../../../core/dnd-scope"
import type {
  DataTableInstance,
  UseDataTableOptions,
} from "../../../core/types"
import { useDataTable } from "../../../core/use-data-table"

// How often a row asked dnd-kit to make it sortable: each call registers the
// row, and renders it again at every step of a drag.
const sortable = vi.hoisted(() => ({ rows: 0 }))
vi.mock("@dnd-kit/sortable", async (original) => {
  const real = await original<typeof import("@dnd-kit/sortable")>()
  return {
    ...real,
    useSortable: (args: Parameters<typeof real.useSortable>[0]) => {
      if (args.data?.type === "row") sortable.rows++
      return real.useSortable(args)
    },
  }
})

// Vitest globals are off, so Testing Library does not auto-unmount.
afterEach(cleanup)
beforeEach(() => {
  sortable.rows = 0
})

type Row = { id: string; name: string }

const data: Row[] = ["Mason", "Lily", "Jack"].map((name, i) => ({
  id: String(i + 1),
  name,
}))

const columns = [{ accessorKey: "name" as const, header: "Name" }]

function Table({
  onTable,
  ...options
}: Partial<UseDataTableOptions<Row>> & {
  onTable?: (table: DataTableInstance<Row>) => void
}) {
  const table = useDataTable<Row>({
    columns,
    data,
    getRowId: (row) => row.id,
    ...options,
  })
  onTable?.(table)
  return <DataTable table={table} />
}

/** The drag handles that dnd-kit is wired to. */
const handles = () =>
  document.querySelectorAll('tbody button[aria-roledescription="sortable"]')

describe("rows and drag and drop", () => {
  it("leaves the rows out of dnd-kit while the table drags no rows", () => {
    render(<Table enableColumnOrdering enableGrouping />)
    expect(screen.getByText("Mason")).toBeTruthy()
    expect(sortable.rows).toBe(0)
  })

  it.each([{ enableRowOrdering: true }, { enableRowDragging: true }])(
    "makes the rows sortable with %o",
    (options) => {
      render(<Table {...options} />)
      expect(sortable.rows).toBeGreaterThan(0)
      expect(handles()).toHaveLength(3)
    }
  )

  it("keeps the rows of a table in a provider as drop targets", () => {
    render(
      <DataTableDndProvider>
        <Table />
      </DataTableDndProvider>
    )
    expect(sortable.rows).toBeGreaterThan(0)
  })

  it("makes the rows sortable when row ordering is turned on", () => {
    const { rerender } = render(<Table />)
    rerender(<Table enableRowOrdering />)
    expect(handles()).toHaveLength(3)
  })

  it("keeps the rows mounted when row ordering is turned off and on again", () => {
    const { rerender } = render(<Table enableRowOrdering />)
    const row = screen.getByText("Mason").closest("tr")
    rerender(<Table />)
    expect(screen.getByText("Mason").closest("tr")).toBe(row)
    rerender(<Table enableRowOrdering />)
    expect(screen.getByText("Mason").closest("tr")).toBe(row)
  })

  it.each([
    {
      name: "another page",
      show: (table: DataTableInstance<Row>) => act(() => table.setPageIndex(1)),
    },
    {
      name: "a filter",
      show: (table: DataTableInstance<Row>) =>
        act(() => table.setGlobalFilter("Jack")),
    },
  ])(
    "keeps rows mounted that $name showed while row ordering was off",
    ({ show }) => {
      let table!: DataTableInstance<Row>
      const options = {
        onTable: (t: DataTableInstance<Row>) => (table = t),
        initialState: { pagination: { pageIndex: 0, pageSize: 2 } },
      }
      const { rerender } = render(<Table {...options} enableRowOrdering />)
      expect(screen.queryByText("Jack")).toBeNull()
      rerender(<Table {...options} />)
      show(table)
      const row = screen.getByText("Jack").closest("tr")
      rerender(<Table {...options} enableRowOrdering />)
      expect(screen.getByText("Jack").closest("tr")).toBe(row)
      expect(handles()).toHaveLength(1)
    }
  )

  it("leaves new rows out of dnd-kit while the table has dragged no rows", () => {
    let table!: DataTableInstance<Row>
    const options = {
      onTable: (t: DataTableInstance<Row>) => (table = t),
      initialState: { pagination: { pageIndex: 0, pageSize: 2 } },
    }
    render(<Table {...options} />)
    act(() => table.setPageIndex(1))
    expect(screen.getByText("Jack")).toBeTruthy()
    expect(sortable.rows).toBe(0)
  })

  it("keeps what is typed in an open cell when row ordering is turned on", () => {
    let table!: DataTableInstance<Row>
    const options = {
      enableEditing: true,
      onTable: (t: DataTableInstance<Row>) => (table = t),
    }
    const { rerender } = render(<Table {...options} />)
    act(() => table.setEditingCell({ rowId: "1", columnId: "name" }))
    const input = screen.getByDisplayValue("Mason")
    fireEvent.change(input, { target: { value: "Maya" } })
    rerender(<Table {...options} enableRowOrdering />)
    expect(screen.getByDisplayValue("Maya")).toBe(input)
    // The other rows did not wait, and this one follows when the edit ends.
    expect(handles()).toHaveLength(2)
    act(() => table.setEditingCell(null))
    expect(handles()).toHaveLength(3)
  })

  it("keeps what is typed in a table of editors when row ordering is turned on", () => {
    const options = {
      enableEditing: true,
      editDisplayMode: "table" as const,
    }
    const { rerender } = render(<Table {...options} />)
    const input = screen.getByDisplayValue("Mason")
    fireEvent.change(input, { target: { value: "Maya" } })
    rerender(<Table {...options} enableRowOrdering />)
    expect(screen.getByDisplayValue("Maya")).toBe(input)
    expect(handles()).toHaveLength(3)
  })
})

describe("a table that becomes a table of editors", () => {
  it("keeps a refused text when row ordering is turned on later", () => {
    const options: Partial<UseDataTableOptions<Row>> = {
      editDisplayMode: "table",
      columns: [
        {
          accessorKey: "name",
          header: "Name",
          meta: { validate: () => "Too short" },
        },
      ],
    }
    const { rerender } = render(<Table {...options} />)
    rerender(<Table {...options} enableEditing />)
    const input = screen.getByDisplayValue("Mason")
    fireEvent.change(input, { target: { value: "Ma" } })
    fireEvent.blur(input)
    rerender(<Table {...options} enableEditing enableRowOrdering />)
    expect(screen.getByDisplayValue("Ma")).toBe(input)
    expect(screen.getAllByText("Too short")).not.toHaveLength(0)
    expect(handles()).toHaveLength(3)
  })
})

describe("DataTableDndProvider", () => {
  it("does not render its tables again when it renders", () => {
    let tables = 0
    const count = () => {
      tables++
      return {}
    }
    // The table reads the props of its root itself, each time it renders,
    // so this counts its renders.
    const children = (
      <>
        <Table slotProps={{ root: count }} />
        <Table slotProps={{ root: count }} enableRowDragging />
      </>
    )
    const ui = () => <DataTableDndProvider>{children}</DataTableDndProvider>
    const { rerender } = render(ui())
    tables = 0
    rerender(ui())
    expect(tables).toBe(0)
  })
})
