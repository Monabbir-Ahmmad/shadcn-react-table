import { cleanup, render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { userEvent } from "vitest/browser"

import { dragMouse, nextFrame } from "../../../../test/browser/pointer"
import { DataTable } from "./data-table"
import type { DataTableColumnDef } from "./table-types"
import type { DataTableInstance, UseDataTableOptions } from "./types"
import { useDataTable } from "./use-data-table"

afterEach(cleanup)

type Node = { id: string; name: string; subRows?: Node[] }

const tree: Node[] = [
  {
    id: "parent",
    name: "Parent",
    subRows: [
      {
        id: "child",
        name: "Child",
        subRows: [{ id: "grandchild", name: "Grandchild with a long name" }],
      },
    ],
  },
  { id: "folder", name: "Folder", subRows: [{ id: "file", name: "File" }] },
]

const TREE_COLUMN_WIDTH = 120

// One array for every render: new columns would re-render the rows anyway.
const NAME_COLUMNS = [
  { accessorKey: "name", header: "Name", size: TREE_COLUMN_WIDTH },
]

function TreeTable({
  columns = NAME_COLUMNS,
  onTable,
  ...options
}: Partial<UseDataTableOptions<Node>> & {
  onTable?: (table: DataTableInstance<Node>) => void
}) {
  const table = useDataTable<Node>({
    columns: columns as DataTableColumnDef<Node>[],
    data: tree,
    getRowId: (node) => node.id,
    getSubRows: (node) => node.subRows,
    enablePagination: false,
    positionExpandColumn: "inline",
    ...options,
  })
  onTable?.(table)
  return <DataTable table={table} />
}

const cellOf = (text: string) => screen.getByText(text).closest("td")!

const guidesIn = (cell: HTMLElement) =>
  cell.querySelectorAll("span.border-s").length

/** Waits for a row to leave the page: a closed row animates out first. */
const rowGone = (text: string) =>
  expect
    .poll(async () => {
      await nextFrame()
      return screen.queryByText(text)
    })
    .toBeNull()

describe("tree with the chevron inside the first column", () => {
  it("draws the chevron in the cell, the expand-all button in the header and a guide per level", async () => {
    render(<TreeTable enableTreeGuides />)
    const header = screen.getByRole("columnheader", { name: /name/i })

    // There is no separate expand column.
    expect(screen.getAllByRole("columnheader")).toHaveLength(1)
    expect(
      within(cellOf("Parent")).getAllByRole("button", {
        name: /toggle row expanded/i,
      })
    ).toHaveLength(1)

    await userEvent.click(
      within(header).getByRole("button", { name: /expand all/i })
    )
    await nextFrame()

    expect(guidesIn(cellOf("Grandchild with a long name"))).toBe(2)
    expect(guidesIn(cellOf("Child"))).toBe(1)
    expect(guidesIn(cellOf("Parent"))).toBe(0)
  })

  it("opens and closes a row with the arrow keys on its cell", async () => {
    render(<TreeTable />)
    expect(screen.queryByText("Child")).toBeNull()

    cellOf("Parent").focus()
    await userEvent.keyboard("{ArrowRight}")
    await nextFrame()
    expect(screen.queryByText("Child")).not.toBeNull()

    await userEvent.keyboard("{ArrowLeft}")
    await rowGone("Child")
  })

  it("presses another control of the tree cell with Enter, and toggles the row only when the chevron is alone", async () => {
    const onOpen = vi.fn()
    render(
      <TreeTable
        columns={[
          {
            accessorKey: "name",
            header: "Name",
            size: TREE_COLUMN_WIDTH,
            cell: ({ row }) =>
              row.id === "parent" ? (
                <button type="button" onClick={onOpen}>
                  Open Parent
                </button>
              ) : (
                row.original.name
              ),
          },
        ]}
      />
    )

    cellOf("Open Parent").focus()
    await userEvent.keyboard("{Enter}")
    expect(onOpen).toHaveBeenCalledTimes(1)
    expect(screen.queryByText("Child")).toBeNull()

    cellOf("Folder").focus()
    await userEvent.keyboard("{Enter}")
    await nextFrame()
    expect(screen.queryByText("File")).not.toBeNull()
  })

  it("sizes the column to fit its deepest row", async () => {
    let table: DataTableInstance<Node> | undefined
    render(
      <TreeTable
        enableColumnResizing
        // No header controls, so only the rows decide the size.
        enableSorting={false}
        enableColumnActions={false}
        initialState={{ expanded: true }}
        onTable={(instance) => (table = instance)}
      />
    )
    await nextFrame()
    const deepCell = cellOf("Grandchild with a long name")
    const text = new Range()
    text.selectNodeContents(screen.getByText("Grandchild with a long name"))
    const roomNeeded =
      text.getBoundingClientRect().right -
      deepCell.getBoundingClientRect().left +
      parseFloat(getComputedStyle(deepCell).paddingRight)

    table!.autoSizeColumn("name")
    await nextFrame()

    expect(table!.getColumn("name")!.getSize()).toBeGreaterThanOrEqual(
      Math.floor(roomNeeded)
    )
  })

  it("keeps the room of the expand-all button in the narrowest width of a column moved to the front", () => {
    const columns = [
      { accessorKey: "name", header: "Name" },
      { id: "owner", accessorFn: () => "Ann", header: "Owner" },
    ]
    // The narrowest width the resize handle of the first column allows.
    const narrowestFirstColumn = (
      options: Partial<UseDataTableOptions<Node>>
    ) => {
      const { unmount } = render(
        <TreeTable
          columns={columns}
          enableColumnResizing
          initialState={{ columnOrder: ["owner", "name"] }}
          {...options}
        />
      )
      const header = screen.getByRole("columnheader", { name: /owner/i })
      const width = Number(
        within(header).getByRole("separator").getAttribute("aria-valuemin")
      )
      unmount()
      return width
    }

    // Owner comes first only after the column defs were sized.
    expect(
      narrowestFirstColumn({ positionExpandColumn: "inline" })
    ).toBeGreaterThan(narrowestFirstColumn({ positionExpandColumn: "first" }))
  })

  it.each<{
    name: string
    options: Partial<UseDataTableOptions<Node>>
    drag: boolean
    maxSize?: number
  }>([
    { name: "dragging its edge", options: {}, drag: true },
    {
      name: "a widest width below it",
      options: {},
      drag: false,
      maxSize: 100,
    },
    {
      name: "dragging its edge, resized at the end",
      options: { columnResizeMode: "onEnd" },
      drag: true,
    },
    {
      name: "a size stored before it moved to the front",
      options: { initialState: { columnSizing: { owner: 60 } } },
      drag: false,
    },
  ])(
    "never makes a column moved to the front narrower than its narrowest width: $name",
    async ({ options, drag, maxSize }) => {
      let table: DataTableInstance<Node> | undefined
      render(
        <TreeTable
          columns={[
            { accessorKey: "name", header: "Name" },
            { id: "owner", accessorFn: () => "Ann", header: "Owner", maxSize },
          ]}
          enableColumnResizing
          {...options}
          initialState={{
            columnOrder: ["owner", "name"],
            ...options.initialState,
          }}
          onTable={(instance) => {
            table = instance
          }}
        />
      )
      await nextFrame()
      const handle = within(
        screen.getByRole("columnheader", { name: /owner/i })
      ).getByRole("separator")
      const narrowest = Number(handle.getAttribute("aria-valuemin"))

      if (drag) await dragMouse(handle, { dx: -400 })
      await nextFrame()

      // The widest width wins when it is below the narrowest, and is not
      // stored as a size above it.
      expect(table!.getColumn("owner")!.getSize()).toBeGreaterThanOrEqual(
        Math.min(narrowest, maxSize ?? Infinity)
      )
      expect(table!.getState().columnSizing.owner ?? 0).toBeLessThanOrEqual(
        maxSize ?? Infinity
      )
    }
  )

  it("moves across the cells of a table with a tree in one of its cells, without opening the nested rows", async () => {
    function Outer() {
      const table = useDataTable<Node>({
        columns: [
          { id: "nested", header: "Nested", cell: () => <TreeTable /> },
          { accessorKey: "name", header: "Name" },
        ],
        data: [{ id: "only", name: "Only" }],
        getRowId: (node) => node.id,
        enablePagination: false,
      })
      return <DataTable table={table} />
    }
    render(<Outer />)
    await nextFrame()
    const outerCell = (column: number) =>
      document.querySelector<HTMLElement>(
        `[data-cell-row="0"][data-cell-col="${column}"]`
      )!

    outerCell(0).focus()
    await userEvent.keyboard("[ArrowRight]")

    expect(document.activeElement).toBe(outerCell(1))
    expect(
      screen
        .getAllByRole("button", { name: /toggle row expanded/i })
        .map((chevron) => chevron.getAttribute("aria-expanded"))
    ).toEqual(["false", "false"])
  })

  it("drops the chevrons when getRowCanExpand stops allowing rows to open", () => {
    const chevrons = () =>
      screen.queryAllByRole("button", { name: /toggle row expanded/i })
    const { rerender } = render(<TreeTable />)
    expect(chevrons()).toHaveLength(2)

    rerender(<TreeTable getRowCanExpand={() => false} />)
    expect(chevrons()).toHaveLength(0)

    rerender(<TreeTable />)
    expect(chevrons()).toHaveLength(2)
  })
})
