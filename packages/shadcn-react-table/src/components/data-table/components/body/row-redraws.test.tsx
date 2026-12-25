import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import * as React from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { DataTable } from "../../core/data-table"
import type { DataTableColumnDef, DataTableRow } from "../../core/table-types"
import { useDataTableInstance } from "../../core/table-context"
import type { DataTableInstance, UseDataTableOptions } from "../../core/types"
import { useDataTable } from "../../core/use-data-table"

// Vitest globals are off, so Testing Library does not auto-unmount.
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

type Row = { id: string; name: string; children?: Row[] }
type Options = Partial<UseDataTableOptions<Row>>

const ROWS = 6
const data: Row[] = Array.from({ length: ROWS }, (_, i) => ({
  id: String(i + 1),
  name: `name-${i + 1}`,
}))

/** The rows whose cell was drawn, by id. */
const drawn: string[] = []
/** The ids of the rows drawn since, each once (React may draw twice). */
const drawnRows = () => [...new Set(drawn)]

const columns: DataTableColumnDef<Row>[] = [
  {
    accessorKey: "name",
    header: "Name",
    cell: ({ row, renderedCellValue }) => {
      drawn.push(row.id)
      return renderedCellValue
    },
  },
]

// No cell of the consumer, so nothing here can read the state of other rows.
const plainColumns: DataTableColumnDef<Row>[] = [
  { accessorKey: "name", header: "Name" },
]

let table!: DataTableInstance<Row>
const keep = (instance: DataTableInstance<Row>) => {
  table = instance
}

function Table(options: Options) {
  const instance = useDataTable<Row>({
    columns,
    data,
    getRowId: (row) => row.id,
    enableAnimations: false,
    ...options,
  })
  keep(instance)
  return <DataTable table={instance} />
}

/** Records the rows that are drawn from here on, by the read of their cells. */
function watchRows() {
  const prototype = Object.getPrototypeOf(
    table.getRowModel().rows[0]
  ) as DataTableRow<Row>
  const getVisibleCells = prototype.getVisibleCells
  vi.spyOn(prototype, "getVisibleCells").mockImplementation(function (
    this: DataTableRow<Row>
  ) {
    drawn.push(this.id)
    return getVisibleCells.call(this)
  })
  drawn.length = 0
}

/** Renders the table, then renders it again with `after`. */
function change(before: Options, after: Options) {
  const { rerender } = render(<Table {...before} />)
  drawn.length = 0
  rerender(<Table {...before} {...after} />)
}

describe("rows are not drawn again for", () => {
  it.each<[string, () => void]>([
    ["full screen", () => table.setIsFullscreen(true)],
    ["the search box", () => table.setShowGlobalFilter(true)],
    [
      "the advanced filter dialog",
      () => table.setShowAdvancedFilterPanel(true),
    ],
  ])("%s", (_, act_) => {
    render(<Table enableAdvancedFilter />)
    drawn.length = 0
    act(act_)
    expect(drawn).toEqual([])
  })

  // New functions and objects, as consumers write them inline.
  it.each<[string, () => Options]>([
    [
      "the toolbars",
      () => ({
        title: <b>Title</b>,
        renderTopToolbarCustomActions: () => null,
        renderToolbarInternalActions: () => null,
        renderBottomToolbarCustomActions: () => null,
        positionToolbarAlertBanner: "bottom",
      }),
    ],
    [
      "the menus of the header and the search",
      () => ({
        renderColumnActionsMenuItems: () => null,
        renderColumnFilterModeMenuItems: () => null,
        renderGlobalFilterModeMenuItems: () => null,
        columnFilterModeOptions: ["contains"],
        globalFilterModeOptions: ["contains"],
      }),
    ],
    [
      "the pager",
      () => ({ pageSizeOptions: [10, 50], paginationDisplayMode: "pages" }),
    ],
    ["loading", () => ({ isLoading: true })],
    ["saving", () => ({ isSaving: true })],
    [
      "the virtualizers",
      () => ({
        rowVirtualizerOptions: {},
        columnVirtualizerOptions: {},
        virtualOverscan: 3,
        estimateRowHeight: 40,
      }),
    ],
    [
      "the forms and their callbacks",
      () => ({
        onEditingRowSave: () => {},
        onEditingRowCancel: () => {},
        onCreatingRowSave: () => {},
        onCreatingRowCancel: () => {},
        renderEditRowDialogContent: () => null,
        renderCreateRowDialogContent: () => null,
      }),
    ],
    [
      "the caption and the empty state",
      () => ({ renderCaption: () => null, renderEmpty: () => null }),
    ],
  ])("%s", (_, after) => {
    change({}, after())
    expect(drawn).toEqual([])
  })

  it("a page of an infinite scroll being fetched", () => {
    // Missing in jsdom.
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        observe() {}
        disconnect() {}
      }
    )
    change(
      { enableInfiniteScroll: true, hasNextPage: true },
      {
        isFetchingNextPage: true,
        onLoadMore: () => {},
        infiniteScrollThreshold: 10,
      }
    )
    vi.unstubAllGlobals()
    expect(drawn).toEqual([])
  })

  it("the filter row, which only moves the row numbers of the grid", () => {
    render(<Table />)
    const index = () =>
      screen.getByText("name-1").closest("tr")!.getAttribute("aria-rowindex")
    expect(index()).toBe("2")
    drawn.length = 0
    act(() => table.setShowColumnFilters(true))
    expect(index()).toBe("3")
    expect(drawn).toEqual([])
  })
})

describe("rows are drawn again for what they show", () => {
  const all = data.map((row) => row.id)

  it("labels", () => {
    change(
      { enableRowSelection: true },
      { localization: { selectRow: "Pick" } }
    )
    expect(screen.getAllByRole("checkbox", { name: "Pick" })).toHaveLength(ROWS)
  })

  it("icons", () => {
    const Icon = () => <i data-testid="own-icon" />
    change(
      { enableEditing: true, editDisplayMode: "row" },
      { icons: { edit: Icon } }
    )
    expect(screen.getAllByTestId("own-icon")).toHaveLength(ROWS)
  })

  it("skeletons over the rows", () => {
    change({}, { isLoading: true, showSkeletons: true })
    expect(screen.queryByText("name-1")).toBeNull()
    cleanup()
    change({ isLoading: true, showSkeletons: true }, { showSkeletons: false })
    expect(screen.getByText("name-1")).toBeTruthy()
  })

  it("editing options", () => {
    change({}, { enableEditing: true, editDisplayMode: "table" })
    expect(document.querySelectorAll("tbody input")).toHaveLength(ROWS)
  })

  it("the actions and the menus of a row and a cell", () => {
    change({ renderRowActions: () => "one" }, { renderRowActions: () => "two" })
    expect(screen.getAllByText("two")).toHaveLength(ROWS)
    cleanup()
    change({}, { renderRowActionMenuItems: () => null })
    expect(screen.getAllByRole("button", { name: "Row actions" })).toHaveLength(
      ROWS
    )
    cleanup()
    change({}, { renderCellActionMenuItems: () => "item" })
    fireEvent.contextMenu(screen.getByText("name-1"))
    expect(screen.getByText("item")).toBeTruthy()
  })

  it("a click handler that comes and goes", () => {
    const onCellClick = vi.fn()
    change({}, { onCellClick, onRowClick: () => {} })
    fireEvent.click(screen.getByText("name-2"))
    expect(onCellClick).toHaveBeenCalledTimes(1)
    expect(screen.getByText("name-2").closest("tr")!.className).toContain(
      "cursor-pointer"
    )
  })

  it("slot props", () => {
    change({}, { slotProps: { bodyRow: { title: "slot" } } })
    expect(screen.getAllByTitle("slot")).toHaveLength(ROWS)
  })

  it("the filter modes and values that mark their matches", () => {
    render(<Table filterFns={{ own: () => true }} />)
    const marks = () => document.querySelectorAll("tbody mark").length
    act(() => table.setGlobalFilterMode("contains"))
    act(() => table.setGlobalFilter("name"))
    expect(marks()).toBe(ROWS)
    // Finds every row too, but not by a part of its text.
    act(() => table.setGlobalFilterMode("own"))
    expect(marks()).toBe(0)
  })

  it("pinning a row", () => {
    render(<Table enableRowPinning />)
    act(() => table.setRowPinning({ top: ["3"], bottom: [] }))
    expect(screen.getAllByRole("button", { name: "Unpin row" })).toHaveLength(1)
  })

  it.each<[string, () => void]>([
    ["sorting", () => table.setSorting([{ id: "name", desc: false }])],
    ["a column size", () => table.setColumnSizing({ name: 300 })],
    ["a page size", () => table.setPageSize(20)],
    [
      "an advanced filter",
      () => table.setAdvancedFilter({ logic: "or", rules: [] }),
    ],
  ])("%s, which a cell may read from the state", (_, update) => {
    render(<Table />)
    drawn.length = 0
    act(update)
    expect(drawnRows().sort()).toEqual(all)
  })

  it("an option the table does not know to be of no use to rows", () => {
    change({}, { enableStickyFooter: true })
    expect(drawnRows()).toEqual(all)
  })
})

it("an inline slotProps function follows what stateSelector picks", () => {
  function Selecting() {
    const instance = useDataTable<Row>({
      columns: plainColumns,
      data,
      getRowId: (row) => row.id,
      enableAnimations: false,
      stateSelector: (state) => state.isFullscreen,
      slotProps: {
        bodyRow: ({ table }) => ({
          title: table.getState().isFullscreen ? "full" : "normal",
        }),
      },
    })
    keep(instance)
    return <DataTable table={instance} />
  }
  render(<Selecting />)
  expect(screen.getAllByTitle("normal")).toHaveLength(ROWS)
  act(() => table.setIsFullscreen(true))
  expect(screen.getAllByTitle("full")).toHaveLength(ROWS)
})

// The guides tell how to show, inside a row, what rows are not drawn again
// for. Each way they name is held here, and so is each way that looks right
// and is not.
describe("showing in a row what rows are not drawn again for", () => {
  type Read = (
    instance: Pick<DataTableInstance<Row>, "getState" | "dataTable" | "options">
  ) => unknown
  type Part = { table: DataTableInstance<Row> }
  // `table.Subscribe` selects from the state as the table stores it.
  type Select = (state: DataTableInstance<Row>["store"]["state"]) => unknown

  const places = ["cell", "actions", "panel", "row"] as const
  /** In how many rows each place shows the value. */
  const showing = (value: unknown) =>
    places.map((place) => screen.queryAllByTitle(`${place} ${value}`).length)
  const everywhere = [ROWS, ROWS, ROWS, ROWS]
  const nowhere = [0, 0, 0, 0]
  // A function for `slotProps` returns props, so it has nothing to subscribe.
  const whereDrawn = [ROWS, ROWS, ROWS, 0]

  /** A value in each place of every row. The functions are made here: once
   *  when a test keeps the result, as a constant or `useMemo` does, and on
   *  every render when a component calls this, as functions written inline. */
  const shownBy = (read: Read) =>
    ({
      columns: [
        {
          accessorKey: "name",
          header: "Name",
          cell: ({ table }) => <i title={`cell ${read(table)}`} />,
        },
      ],
      renderRowActions: ({ table }) => <i title={`actions ${read(table)}`} />,
      renderDetailPanel: ({ table }) => <i title={`panel ${read(table)}`} />,
      slotProps: {
        bodyRow: ({ table }) => ({ title: `row ${read(table)}` }),
      },
    }) satisfies Options

  /** The same places, each drawing what `select` picks in `table.Subscribe`. */
  const subscribedTo = (select: Select) => {
    function Subscribed({ table, place }: Part & { place: string }) {
      return (
        <table.Subscribe selector={select}>
          {(value) => <i title={`${place} ${value}`} />}
        </table.Subscribe>
      )
    }
    // A cell is given a table that is typed without `Subscribe`, so its
    // component takes the instance from the table around it.
    function Cell() {
      return <Subscribed table={useDataTableInstance<Row>()} place="cell" />
    }
    return {
      columns: [
        {
          accessorKey: "name",
          header: "Name",
          cell: ({ table }) =>
            // @ts-expect-error Not on the type of the table that a cell gets.
            table.Subscribe ? <Cell /> : null,
        },
      ],
      renderRowActions: ({ table }) => (
        <Subscribed table={table} place="actions" />
      ),
      renderDetailPanel: ({ table }) => (
        <Subscribed table={table} place="panel" />
      ),
    } satisfies Options
  }

  const open: Options = { initialState: { expanded: true } }

  describe.each<
    [
      (
        | "isFullscreen"
        | "showColumnFilters"
        | "showGlobalFilter"
        | "showAdvancedFilterPanel"
      ),
      (on: boolean) => void,
    ]
  >([
    ["isFullscreen", (on) => table.setIsFullscreen(on)],
    ["showColumnFilters", (on) => table.setShowColumnFilters(on)],
    ["showGlobalFilter", (on) => table.setShowGlobalFilter(on)],
    ["showAdvancedFilterPanel", (on) => table.setShowAdvancedFilterPanel(on)],
  ])("the state %s", (key, set) => {
    const kept = shownBy((instance) => instance.getState()[key])
    const turnOn = () => set(true)
    const rendered = vi.fn()

    function Host({
      selects,
      inline,
      starts = false,
    }: {
      selects?: boolean
      inline?: boolean
      starts?: boolean
    }) {
      rendered()
      // Made once, as `initialState` is only read once.
      const [initialState] = React.useState(() => ({
        expanded: true as const,
        [key]: starts,
      }))
      const instance = useDataTable<Row>({
        initialState,
        data,
        getRowId: (row) => row.id,
        enableAnimations: false,
        enableAdvancedFilter: true,
        ...(inline ? shownBy((own) => own.getState()[key]) : kept),
        // Columns are kept either way.
        columns: kept.columns,
        stateSelector: selects ? (state) => state[key] : undefined,
      })
      keep(instance)
      return <DataTable table={instance} />
    }

    it.each([
      [false, true],
      [true, false],
    ])("is not followed by functions that are kept: %s to %s", (from, to) => {
      render(<Host starts={from} />)
      expect(showing(from)).toEqual(everywhere)
      act(() => set(to))
      expect(table.getState()[key]).toBe(to)
      expect(showing(from)).toEqual(everywhere)
    })

    it("is followed by what they draw in table.Subscribe", () => {
      const subscribed = subscribedTo((state) => state[key])
      render(<Table {...open} enableAdvancedFilter {...subscribed} />)
      expect(showing(false)).toEqual(whereDrawn)
      watchRows()
      act(turnOn)
      expect(showing(true)).toEqual(whereDrawn)
      // Only what subscribes is drawn again, not the rows around it.
      expect(drawn).toEqual([])
    })

    it("is not followed by them when stateSelector names it", () => {
      render(<Host selects />)
      rendered.mockClear()
      act(turnOn)
      // The component did render again, with the functions it had.
      expect(rendered).toHaveBeenCalled()
      expect(showing(false)).toEqual(everywhere)
    })

    it("is not followed by inline functions without stateSelector", () => {
      render(<Host inline />)
      act(turnOn)
      expect(showing(false)).toEqual(everywhere)
    })

    it("is followed by inline functions when stateSelector names it", () => {
      render(<Host selects inline />)
      expect(showing(false)).toEqual(everywhere)
      act(turnOn)
      // The new functions redraw the rows, and with them the cell that is kept.
      expect(showing(true)).toEqual(everywhere)
    })
  })

  describe.each<["isLoading" | "isSaving" | "isFetchingNextPage", Options]>([
    ["isLoading", {}],
    ["isSaving", {}],
    ["isFetchingNextPage", { enableInfiniteScroll: true, hasNextPage: true }],
  ])("the option %s", (key, feature) => {
    const kept = shownBy((instance) => instance.dataTable[key])
    const fromMeta = shownBy(
      (instance) => (instance.options.meta as { busy?: boolean }).busy
    )
    const meta = (busy: boolean) => ({ busy }) as NonNullable<Options["meta"]>
    const options = (busy: boolean): Options => ({
      ...open,
      ...feature,
      [key]: busy,
    })

    beforeEach(() => {
      // Missing in jsdom, and infinite scroll needs it.
      vi.stubGlobal(
        "IntersectionObserver",
        class {
          observe() {}
          disconnect() {}
        }
      )
    })
    afterEach(() => {
      vi.unstubAllGlobals()
    })

    it.each([
      [false, true],
      [true, false],
    ])("is not followed by functions that are kept: %s to %s", (from, to) => {
      const { rerender } = render(<Table {...options(from)} {...kept} />)
      expect(showing(from)).toEqual(everywhere)
      rerender(<Table {...options(to)} {...kept} />)
      expect(table.dataTable[key]).toBe(to)
      expect(showing(from)).toEqual(everywhere)
    })

    it("is not in the state that table.Subscribe and stateSelector read", () => {
      const selected: unknown[] = []
      const parts: Options = {
        ...subscribedTo(
          // @ts-expect-error An option is not on the type of the state.
          (state) => state[key]
        ),
        slotProps: kept.slotProps,
        stateSelector: (state) => {
          // @ts-expect-error Nor on the type of what `stateSelector` is given.
          const value: unknown = state[key]
          selected.push(value)
          return value
        },
      }
      const { rerender } = render(<Table {...options(false)} {...parts} />)
      rerender(<Table {...options(true)} {...parts} />)
      expect(key in table.getState()).toBe(false)
      expect(selected.length).toBeGreaterThan(0)
      expect(selected.every((value) => value === undefined)).toBe(true)
      expect(showing(undefined)).toEqual(whereDrawn)
      // The function that is kept gained nothing from the selector.
      expect(showing(false)).toEqual([0, 0, 0, ROWS])
    })

    it("is followed by functions that are kept, through meta", () => {
      const { rerender } = render(
        <Table {...options(false)} {...fromMeta} meta={meta(false)} />
      )
      expect(showing(false)).toEqual(everywhere)
      rerender(<Table {...options(true)} {...fromMeta} meta={meta(true)} />)
      expect(showing(true)).toEqual(everywhere)
    })

    it("is followed by functions written inline", () => {
      function Host({ busy }: { busy: boolean }) {
        const instance = useDataTable<Row>({
          ...options(busy),
          data,
          getRowId: (row) => row.id,
          enableAnimations: false,
          ...shownBy(() => busy),
          // Columns are kept: their cell reads the option from the table.
          columns: kept.columns,
        })
        keep(instance)
        return <DataTable table={instance} />
      }
      const { rerender } = render(<Host busy={false} />)
      expect(showing(false)).toEqual(everywhere)
      rerender(<Host busy />)
      // The new functions redraw the rows, and with them the cell that is kept.
      expect(showing(true)).toEqual(everywhere)
      expect(showing(false)).toEqual(nowhere)
    })
  })
})

describe("a save that is running", () => {
  const saves = () =>
    screen
      .getAllByRole("button", { name: "Save" })
      .map((button) => button.hasAttribute("aria-disabled"))
  const options: Options = { enableEditing: true, editDisplayMode: "row" }

  it("turns off Save in the row being edited, and draws only that row", () => {
    const { rerender } = render(<Table {...options} />)
    act(() => table.beginRowEdit(table.getRow("2")))
    expect(saves()).toEqual([false])
    drawn.length = 0
    rerender(<Table {...options} isSaving />)
    expect(saves()).toEqual([true])
    // The row being edited shows an editor, the others were left alone.
    expect(drawn).toEqual([])
    rerender(<Table {...options} />)
    expect(saves()).toEqual([false])
  })

  it("turns off Save in a row whose editing starts meanwhile", () => {
    render(<Table {...options} isSaving />)
    act(() => table.beginRowEdit(table.getRow("2")))
    expect(saves()).toEqual([true])
  })

  it("turns Save on again there once the save is over", () => {
    const { rerender } = render(<Table {...options} />)
    act(() => table.beginRowEdit(table.getRow("1")))
    rerender(<Table {...options} isSaving />)
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    act(() => table.beginRowEdit(table.getRow("2")))
    expect(saves()).toEqual([true])
    rerender(<Table {...options} />)
    expect(saves()).toEqual([false])
  })

  it("calls the newest callbacks of the row form", () => {
    const [firstSave, save] = [vi.fn(), vi.fn()]
    const [firstCancel, cancel] = [vi.fn(), vi.fn()]
    const { rerender } = render(
      <Table
        {...options}
        onEditingRowSave={firstSave}
        onEditingRowCancel={firstCancel}
      />
    )
    act(() => table.beginRowEdit(table.getRow("2")))
    rerender(
      <Table {...options} onEditingRowSave={save} onEditingRowCancel={cancel} />
    )
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    expect(save).toHaveBeenCalledTimes(1)
    expect(cancel).toHaveBeenCalledTimes(1)
    expect(firstSave).not.toHaveBeenCalled()
    expect(firstCancel).not.toHaveBeenCalled()
  })
})

describe("expanding a row", () => {
  const isOpen = () =>
    screen
      .getAllByRole("button", { name: "Toggle row expanded" })
      .map((button) => button.getAttribute("aria-expanded") === "true")

  const tree: Row[] = [
    { id: "a", name: "a", children: [{ id: "a1", name: "a1" }] },
    { id: "b", name: "b", children: [{ id: "b1", name: "b1" }] },
    { id: "c", name: "c" },
  ]
  const treeOptions: Options = {
    columns: plainColumns,
    data: tree,
    getSubRows: (row) => row.children,
  }

  it("draws only that row when it opens a detail panel", () => {
    const renderDetailPanel: Options["renderDetailPanel"] = ({ row }) =>
      `detail ${row.id}`
    render(
      <Table columns={plainColumns} renderDetailPanel={renderDetailPanel} />
    )
    watchRows()
    act(() => table.getRow("2").toggleExpanded())
    expect(drawnRows()).toEqual(["2"])
    expect(screen.getByText("detail 2")).toBeTruthy()
    expect(isOpen()).toEqual([false, true, false, false, false, false])
    act(() => table.setExpanded(true))
    expect(isOpen()).not.toContain(false)
    // The header's button follows too.
    drawn.length = 0
    fireEvent.click(screen.getByRole("button", { name: "Collapse all" }))
    expect(isOpen()).not.toContain(true)
    expect(screen.queryByText("detail 2")).toBeNull()
  })

  it.each([["first"], ["inline"]] as const)(
    "draws a tree row and the rows it moves (chevron: %s)",
    (positionExpandColumn) => {
      render(
        <Table
          {...treeOptions}
          enableTreeGuides
          positionExpandColumn={positionExpandColumn}
        />
      )
      watchRows()
      act(() => table.getRow("b").toggleExpanded())
      expect(drawnRows()).toEqual(["b", "b1", "c"])
      expect(isOpen()).toEqual([false, true])
      const rowIndexes = [...document.querySelectorAll("tbody tr")].map((tr) =>
        tr.getAttribute("aria-rowindex")
      )
      expect(rowIndexes).toEqual(["2", "3", "4", "5"])
      act(() => table.getRow("b").toggleExpanded())
      expect(isOpen()).toEqual([false, false])
      expect(screen.queryByText("b1")).toBeNull()
    }
  )

  describe("draws the other rows too when they can show it", () => {
    const countOpen = (instance: Pick<DataTableInstance<Row>, "getState">) =>
      `${Object.values(instance.getState().expanded).filter(Boolean).length} open`
    const detail = { columns: plainColumns, renderDetailPanel: () => "detail" }

    it.each<[string, Options]>([
      [
        "a bodyRow function",
        {
          slotProps: {
            bodyRow: ({ table }) => ({ title: countOpen(table) }),
          },
        },
      ],
      [
        "a bodyCell function",
        {
          slotProps: {
            bodyCell: ({ table, column }) => ({
              title: column.id === "name" ? countOpen(table) : undefined,
            }),
          },
        },
      ],
      [
        "a column's bodyCell function",
        {
          columns: [
            {
              accessorKey: "name",
              header: "Name",
              meta: {
                slotProps: {
                  bodyCell: ({ table }) => ({ title: countOpen(table) }),
                },
              },
            },
          ],
        },
      ],
      [
        "a custom cell",
        {
          columns: [
            {
              accessorKey: "name",
              header: "Name",
              cell: ({ table }) => (
                <i title={countOpen(table as DataTableInstance<Row>)} />
              ),
            },
          ],
        },
      ],
      [
        "a cell of a column the table adds",
        {
          displayColumnDefOptions: {
            "cn-expand": {
              cell: ({ table }) => (
                <i title={countOpen(table as DataTableInstance<Row>)} />
              ),
            },
          },
        },
      ],
      [
        "row actions",
        {
          renderRowActions: ({ table }) => <i title={countOpen(table)} />,
        },
      ],
    ])("%s", (_, options) => {
      render(<Table {...detail} {...options} />)
      expect(screen.getAllByTitle("0 open")).toHaveLength(ROWS)
      act(() => table.getRow("2").toggleExpanded())
      expect(screen.getAllByTitle("1 open")).toHaveLength(ROWS)
    })

    it("a tree row's cell that counts its open children", () => {
      const nested: Row[] = [
        {
          id: "a",
          name: "a",
          children: [
            { id: "a1", name: "a1", children: [{ id: "a11", name: "a11" }] },
          ],
        },
      ]
      render(
        <Table
          {...treeOptions}
          data={nested}
          initialState={{ expanded: { a: true } }}
          columns={[
            {
              accessorKey: "name",
              header: "Name",
              cell: ({ row }) =>
                `${row.id}: ${row.subRows.filter((r) => r.getIsExpanded()).length}`,
            },
          ]}
        />
      )
      act(() => table.getRow("a1").toggleExpanded())
      expect(screen.getByText("a: 1")).toBeTruthy()
    })

    it("only the open rows for what a detail panel reads", () => {
      render(
        <Table
          columns={plainColumns}
          renderDetailPanel={({ table }) => countOpen(table)}
          slotProps={{
            detailPanel: ({ table }) => ({ title: countOpen(table) }),
          }}
          initialState={{ expanded: { "5": true } }}
        />
      )
      watchRows()
      act(() => table.getRow("2").toggleExpanded())
      expect(screen.getAllByText("2 open")).toHaveLength(2)
      expect(screen.getAllByTitle("2 open")).toHaveLength(2)
      expect(drawnRows().sort()).toEqual(["2", "5"])
    })
  })

  it("turns the chevron of a group", () => {
    render(
      <Table enableGrouping initialState={{ grouping: ["name"] }} data={data} />
    )
    const groups = () => isOpen().slice(0, ROWS + 1)
    act(() => table.getRowModel().rows[1]!.toggleExpanded())
    expect(groups().filter(Boolean)).toHaveLength(1)
    act(() => table.getRowModel().rows[1]!.toggleExpanded())
    expect(groups()).not.toContain(true)
  })

  it("follows a changed answer of getIsRowExpanded", () => {
    const renderDetailPanel: Options["renderDetailPanel"] = ({ row }) =>
      `detail ${row.id}`
    change(
      { renderDetailPanel, getIsRowExpanded: () => false },
      { getIsRowExpanded: (row) => row.id === "3" }
    )
    expect(screen.getByText("detail 3")).toBeTruthy()
    expect(drawnRows()).toEqual(["3"])
  })

  it("keeps the numbers of pinned rows, and of rows after them", () => {
    render(
      <Table
        {...treeOptions}
        enableRowNumbers
        enableRowPinning
        initialState={{ rowPinning: { top: ["c"], bottom: ["a1"] } }}
      />
    )
    const number = (text: string) =>
      screen.getByText(text).closest("tr")!.textContent!.match(/\d+/)?.[0]
    expect(number("c")).toBe("3")
    expect(number("b")).toBe("2")
    // Its only sub-row is pinned: the rows after it keep their place in the
    // body, and move in the view.
    act(() => table.getRow("a").toggleExpanded())
    expect(number("b")).toBe("3")
    expect(number("c")).toBe("4")
  })
})
