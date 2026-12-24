import * as React from "react"
import { act, cleanup, render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { userEvent } from "vitest/browser"

import { nextFrame } from "../../../../test/browser/pointer"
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

// Levels of the deep tree: their indentation alone is wider than the widest
// an auto-sized column gets from its text.
const DEEP_LEVELS = 16

/** A chain of `levels` rows, each the only child of the one above. */
function deepChain(levels: number): Node[] {
  const leaf: Node = { id: "leaf", name: "Deep leaf" }
  return [
    Array.from({ length: levels - 1 }).reduce<Node>(
      (child, _, index) => ({
        id: `level-${index}`,
        name: `Level ${index}`,
        subRows: [child],
      }),
      leaf
    ),
  ]
}

// One array for every render: new columns would re-render the rows anyway.
const NAME_COLUMNS = [
  { accessorKey: "name", header: "Name", size: TREE_COLUMN_WIDTH },
]

/** Runs `run` once when it mounts, as a component of the table that restores
 *  a saved layout does. */
function RunOnMount({ run }: { run: () => void }) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  React.useEffect(run, [])
  return null
}

function TreeTable({
  columns = NAME_COLUMNS,
  onTable,
  onMount,
  ...options
}: Partial<UseDataTableOptions<Node>> & {
  onTable?: (table: DataTableInstance<Node>) => void
  // Runs in the mount effect of a component under this one, before the effects
  // of this component.
  onMount?: (table: DataTableInstance<Node>) => void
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
  return (
    <>
      <DataTable table={table} />
      {onMount && <RunOnMount run={() => onMount(table)} />}
    </>
  )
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

  it("swaps the arrow keys in a right-to-left table", async () => {
    render(
      <div dir="rtl">
        <TreeTable />
      </div>
    )
    cellOf("Parent").focus()
    await userEvent.keyboard("{ArrowRight}")
    await nextFrame()
    expect(screen.queryByText("Child")).toBeNull()

    cellOf("Parent").focus()
    await userEvent.keyboard("{ArrowLeft}")
    await nextFrame()
    expect(screen.queryByText("Child")).not.toBeNull()

    await userEvent.keyboard("{ArrowRight}")
    await rowGone("Child")
  })

  it("moves the focus when the arrow would not change the row, or a modifier is held", async () => {
    render(
      <TreeTable
        columns={[...NAME_COLUMNS, { accessorKey: "id", header: "Id" }]}
      />
    )

    // A modifier leaves the key to the browser: the row stays closed.
    cellOf("Parent").focus()
    await userEvent.keyboard("{Shift>}{ArrowRight}{/Shift}")
    await nextFrame()
    expect(screen.queryByText("Child")).toBeNull()

    // An open row: forward moves to the next cell.
    cellOf("Parent").focus()
    await userEvent.keyboard("{ArrowRight}")
    await nextFrame()
    expect(screen.queryByText("Child")).not.toBeNull()
    await userEvent.keyboard("{ArrowRight}")
    expect(document.activeElement).toBe(cellOf("parent"))
  })

  it("moves the focus from another control of the tree cell instead of toggling", async () => {
    render(
      <TreeTable
        columns={[
          {
            accessorKey: "name",
            header: "Name",
            size: TREE_COLUMN_WIDTH,
            cell: ({ row }) => (
              <button type="button">Open {row.original.name}</button>
            ),
          },
          { accessorKey: "id", header: "Id" },
        ]}
      />
    )

    screen.getByRole("button", { name: "Open Parent" }).focus()
    await userEvent.keyboard("{ArrowRight}")
    await nextFrame()
    expect(screen.queryByText("Open Child")).toBeNull()
    expect(document.activeElement).toBe(cellOf("parent"))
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

  it.each([
    { name: "three levels", data: tree, leaf: "Grandchild with a long name" },
    // Deeper than the widest an auto-sized column gets from its text.
    { name: "a deep chain", data: deepChain(DEEP_LEVELS), leaf: "Deep leaf" },
  ])(
    "sizes the column to fit its deepest row: $name",
    async ({ data, leaf }) => {
      let table: DataTableInstance<Node> | undefined
      render(
        <TreeTable
          data={data}
          enableColumnResizing
          // No header controls, so only the rows decide the size.
          enableSorting={false}
          enableColumnActions={false}
          initialState={{ expanded: true }}
          onTable={(instance) => (table = instance)}
        />
      )
      await nextFrame()
      const deepCell = cellOf(leaf)
      const text = new Range()
      text.selectNodeContents(screen.getByText(leaf))
      const roomNeeded =
        text.getBoundingClientRect().right -
        deepCell.getBoundingClientRect().left +
        parseFloat(getComputedStyle(deepCell).paddingRight)

      table!.autoSizeColumn("name")
      await nextFrame()

      expect(table!.getColumn("name")!.getSize()).toBeGreaterThanOrEqual(
        Math.floor(roomNeeded)
      )
    }
  )

  // Both columns are stored far below any floor, so the size each one is
  // drawn at is its narrowest width.
  const NARROW_SIZES = { name: 20, owner: 20, other: 20 }
  const THREE_COLUMNS = [
    { accessorKey: "name", header: "Name" },
    { id: "owner", accessorFn: () => "Ann", header: "Owner" },
    { id: "other", accessorFn: () => "Bob", header: "Other" },
  ]

  /** The width each column is drawn at, after `change` ran on the table. */
  const drawnSizes = async (
    options: Partial<UseDataTableOptions<Node>> & {
      onMount?: (table: DataTableInstance<Node>) => void
    },
    change?: (table: DataTableInstance<Node>) => void
  ) => {
    let table: DataTableInstance<Node> | undefined
    const { unmount } = render(
      <TreeTable
        columns={THREE_COLUMNS}
        {...options}
        initialState={{
          columnSizing: NARROW_SIZES,
          ...options.initialState,
        }}
        onTable={(instance) => {
          table = instance
        }}
      />
    )
    await nextFrame()
    if (change) act(() => change(table!))
    await nextFrame()
    const sizes = Object.fromEntries(
      Object.keys(NARROW_SIZES).map((id) => [
        id,
        table!.getColumn(id)!.getSize(),
      ])
    )
    unmount()
    return sizes
  }

  it.each<{
    name: string
    options: Parameters<typeof drawnSizes>[0]
    change?: (table: DataTableInstance<Node>) => void
    tree: "name" | "owner"
  }>([
    { name: "the first column", options: {}, tree: "name" },
    {
      name: "a column order given up front",
      options: { initialState: { columnOrder: ["owner", "name", "other"] } },
      tree: "owner",
    },
    {
      name: "a column order controlled by the caller",
      options: {
        state: { columnOrder: ["owner", "name", "other"] },
        onColumnOrderChange: () => {},
      },
      tree: "owner",
    },
    {
      name: "a column grouped up front",
      options: { enableGrouping: true, initialState: { grouping: ["owner"] } },
      tree: "owner",
    },
    {
      name: "a later column pinned to the left",
      options: { enableColumnPinning: true },
      change: (table) => table.setColumnPinning({ start: ["owner"], end: [] }),
      tree: "name",
    },
    {
      name: "a column order set later",
      options: {},
      change: (table) => table.setColumnOrder(["owner", "name", "other"]),
      tree: "owner",
    },
    {
      name: "a column order set by a component of the table while it mounts",
      options: {
        onMount: (table) => table.setColumnOrder(["owner", "name", "other"]),
      },
      tree: "owner",
    },
    {
      name: "the first column hidden later",
      options: {},
      change: (table) => table.setColumnVisibility({ name: false }),
      tree: "owner",
    },
    {
      name: "a column grouped later",
      options: { enableGrouping: true },
      change: (table) => table.setGrouping(["owner"]),
      tree: "owner",
    },
  ])(
    "keeps the room of the expand-all button in the narrowest width of the tree column only, with the column resizing off: $name",
    async ({ options, change, tree }) => {
      // The same table with the expand column apart: only the tree differs.
      const without = await drawnSizes({
        positionExpandColumn: "first",
        enableGrouping: options.enableGrouping,
      })
      const sizes = await drawnSizes(options, change)

      const others = Object.keys(sizes).filter((id) => id !== tree)
      expect(sizes[tree]).toBeGreaterThan(without[tree]!)
      for (const id of others) expect(sizes[id]).toBe(without[id]!)
    }
  )

  it("keeps the minimum width that defaultColumn gives the tree column", async () => {
    const MIN_WIDTH_PX = 300
    const sizes = await drawnSizes({
      defaultColumn: { minSize: MIN_WIDTH_PX },
    })

    expect(sizes.name).toBeGreaterThanOrEqual(MIN_WIDTH_PX)
  })

  it.each<{
    name: string
    columns: DataTableColumnDef<Node>[]
    tree: string
    /** A column that has no floor of its own, so it is drawn as stored. */
    unfloored?: string
  }>([
    {
      name: "a column inside a header group",
      columns: [
        {
          id: "group",
          header: "Group",
          columns: [
            { accessorKey: "name", header: "Name" },
            { id: "owner", accessorFn: () => "Ann", header: "Owner" },
          ],
        },
      ],
      tree: "name",
      unfloored: "owner",
    },
    {
      name: "a column with no accessor",
      columns: [
        { id: "name", header: "Name", cell: () => "Parent" },
        { id: "owner", accessorFn: () => "Ann", header: "Owner" },
      ],
      tree: "name",
    },
  ])(
    "keeps the room of the expand-all button in the narrowest width of the tree column: $name",
    async ({ columns, tree, unfloored }) => {
      const sizeOf = async (positionExpandColumn: "first" | "inline") => {
        let table: DataTableInstance<Node> | undefined
        const { unmount } = render(
          <TreeTable
            columns={columns}
            positionExpandColumn={positionExpandColumn}
            initialState={{ columnSizing: { name: 20, owner: 20 } }}
            onTable={(instance) => {
              table = instance
            }}
          />
        )
        await nextFrame()
        const size = table!.getColumn(tree)!.getSize()
        const other = unfloored && table!.getColumn(unfloored)!.getSize()
        unmount()
        return { size, other }
      }

      const inline = await sizeOf("inline")
      expect(inline.size).toBeGreaterThan((await sizeOf("first")).size)
      if (unfloored) expect(inline.other).toBe(20)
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
