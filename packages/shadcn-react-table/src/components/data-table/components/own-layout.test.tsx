import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react"
import * as React from "react"
import { afterEach, describe, expect, it } from "vitest"

import { OwnLayoutTable } from "../../../../test/react-compiler/own-layout-table"
import {
  DataTable,
  DataTableAdvancedFilterToggle,
  DataTableAlertBanner,
  DataTableBottomToolbar,
  DataTableColumnActions,
  DataTableColumnFilter,
  DataTableDensityToggle,
  DataTableDropToGroupZone,
  DataTableEditModal,
  DataTableFacetFilter,
  DataTableFilterModeMenu,
  DataTableFilterPanel,
  DataTableFilterToggle,
  DataTableFullscreenToggle,
  DataTableGlobalFilter,
  DataTablePagination,
  DataTableProvider,
  DataTableResetFilters,
  DataTableToolbar,
  DataTableViewOptions,
  useDataTable,
  useDataTableInstance,
  type DataTableColumnDef,
  type DataTableInstance,
  type UseDataTableOptions,
} from "../index"

type Row = { id: string; name: string; role: string }
type Options = Partial<UseDataTableOptions<Row>>
/** Places parts of the table in the app's own layout. */
type Place = (table: DataTableInstance<Row>) => React.ReactNode

const data: Row[] = Array.from({ length: 30 }, (_, i) => ({
  id: `${i + 1}`,
  name: i % 3 === 0 ? `Ann ${i + 1}` : `Bob ${i + 1}`,
  role: i % 2 === 0 ? "admin" : "user",
}))
const columns: DataTableColumnDef<Row>[] = [
  { accessorKey: "name", header: "Name" },
  {
    accessorKey: "role",
    header: "Role",
    meta: {
      filterVariant: "select",
      filterSelectOptions: [
        { label: "Admin", value: "admin" },
        { label: "User", value: "user" },
      ],
    },
  },
]

let table!: DataTableInstance<Row>
const keep = (instance: DataTableInstance<Row>) => {
  table = instance
}

// How often a part was drawn: it draws this icon, or calls `drawn` from a
// function that the app passes, each time.
let draws = 0
const drawn = () => {
  draws++
  return {}
}
function Drawn() {
  drawn()
  return null
}

// Vitest globals are off, so Testing Library does not auto-unmount.
afterEach(() => {
  cleanup()
  draws = 0
})

// Parts in an app's own layout, inside DataTableProvider: next to the table
// with its toolbars off, and without the table. This component is not drawn
// again for the state: each part follows it by itself.
function OwnLayout({
  place,
  withTable,
  ...options
}: Options & { place: Place; withTable: boolean }) {
  const instance = useDataTable<Row>({
    columns,
    data,
    getRowId: (row) => row.id,
    enableAnimations: false,
    enableTopToolbar: false,
    enableBottomToolbar: false,
    ...options,
  })
  keep(instance)
  return (
    <DataTableProvider table={instance}>
      <div data-testid="own">{place(instance)}</div>
      {withTable && <DataTable table={instance} />}
    </DataTableProvider>
  )
}

const own = () => within(screen.getByTestId("own"))
const slot = (name: string) =>
  screen.getByTestId("own").querySelector<HTMLElement>(`[data-slot="${name}"]`)

function openMenu(trigger: HTMLElement) {
  fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false })
  fireEvent.click(trigger)
}
const closeMenu = () =>
  fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" })

const headerOf = (instance: DataTableInstance<Row>, columnId: string) =>
  instance
    .getHeaderGroups()[0]!
    .headers.find((header) => header.column.id === columnId)!

/** `first` with `second` over it, their `initialState` and `icons` joined. */
const merge = (first: Options, second: Options): Options => ({
  ...first,
  ...second,
  initialState: { ...first.initialState, ...second.initialState },
  icons: { ...first.icons, ...second.icons },
})

// Every part with what counts its draws. Where the table next to it would
// draw the same icon or call the same function, that is turned off.
const toolbarParts: [name: string, place: Place, options: Options][] = [
  [
    "DataTableGlobalFilter",
    (t) => <DataTableGlobalFilter table={t} />,
    { icons: { search: Drawn } },
  ],
  [
    "DataTablePagination",
    (t) => <DataTablePagination table={t} />,
    { icons: { pageNext: Drawn } },
  ],
  [
    "DataTableAlertBanner",
    (t) => <DataTableAlertBanner table={t} />,
    {
      enableRowSelection: true,
      positionToolbarAlertBanner: "none",
      initialState: { rowSelection: { "2": true } },
      slotProps: { alertBanner: drawn },
    },
  ],
  [
    "DataTableDensityToggle",
    (t) => <DataTableDensityToggle table={t} />,
    { icons: { density: Drawn } },
  ],
  [
    "DataTableFullscreenToggle",
    (t) => <DataTableFullscreenToggle table={t} />,
    { icons: { fullscreenEnter: Drawn } },
  ],
  [
    "DataTableFilterToggle",
    (t) => <DataTableFilterToggle table={t} />,
    { icons: { filter: Drawn } },
  ],
  [
    "DataTableAdvancedFilterToggle",
    (t) => <DataTableAdvancedFilterToggle table={t} />,
    { enableAdvancedFilter: true, icons: { advancedFilter: Drawn } },
  ],
  [
    "DataTableViewOptions",
    (t) => <DataTableViewOptions table={t} />,
    { icons: { columnVisibility: Drawn } },
  ],
  [
    "DataTableDropToGroupZone",
    (t) => <DataTableDropToGroupZone table={t} />,
    {
      enableGrouping: true,
      positionToolbarDropZone: "none",
      icons: { group: Drawn },
    },
  ],
  [
    "DataTableFacetFilter",
    (t) => <DataTableFacetFilter table={t} columnId="role" />,
    { icons: { advancedFilter: Drawn } },
  ],
  [
    "DataTableResetFilters",
    (t) => <DataTableResetFilters table={t} />,
    {
      initialState: { columnFilters: [{ id: "role", value: "admin" }] },
      icons: { clear: Drawn },
    },
  ],
]
const headerParts: [name: string, place: Place, options: Options][] = [
  [
    "DataTableColumnFilter",
    (t) => <DataTableColumnFilter table={t} header={headerOf(t, "name")} />,
    { enableColumnFilterModes: true, icons: { filter: Drawn } },
  ],
  [
    "DataTableColumnActions",
    (t) => <DataTableColumnActions table={t} column={t.getColumn("name")!} />,
    { enableColumnActions: false, icons: { columnActions: Drawn } },
  ],
  [
    "DataTableFilterModeMenu",
    (t) => <DataTableFilterModeMenu table={t} column={t.getColumn("name")!} />,
    { enableColumnFilterModes: true, icons: { filter: Drawn } },
  ],
]

// The inline edit state, which the parts are not drawn again for (see
// region.tsx), each with a change to it. Starting an edit of a row also
// fills the draft.
const editState: [slice: string, options: Options, change: () => void][] = [
  [
    "editingRowId",
    { editDisplayMode: "row" },
    () => table.beginRowEdit(table.getRow("1")),
  ],
  [
    "editingCell",
    { editDisplayMode: "cell" },
    () => table.setEditingCell({ rowId: "1", columnId: "name" }),
  ],
  [
    "rowDraft",
    {
      editDisplayMode: "row",
      initialState: { editingRowId: "1", rowDraft: { name: "Ann 1" } },
    },
    () => table.setRowDraftValue("name", "Anna"),
  ],
]

describe.each([
  ["next to the table", true],
  ["without the table", false],
] as const)("parts in an app's own layout, %s", (_, withTable) => {
  const layout = (place: Place, options: Options = {}) =>
    render(<OwnLayout place={place} withTable={withTable} {...options} />)

  describe.each([...toolbarParts, ...headerParts])(
    "%s",
    (_, place, options) => {
      it("is drawn again, once, when the state changes", () => {
        layout(place, options)
        const before = draws
        expect(before).toBeGreaterThan(0)
        act(() => table.setDensity("compact"))
        expect(draws).toBe(before + 1)
      })

      it.each(editState)(
        "is not drawn again when %s changes",
        (slice, editing, change) => {
          layout(place, merge(options, { enableEditing: true, ...editing }))
          const before = draws
          const state = JSON.stringify(table.getState())
          act(change)
          expect(JSON.stringify(table.getState())).not.toBe(state)
          expect(draws).toBe(before)
          // The next change to other state reaches it.
          act(() => table.setDensity("compact"))
          expect(draws).toBe(before + 1)
        }
      )
    }
  )

  describe("DataTablePagination", () => {
    const place: Place = (t) => <DataTablePagination table={t} />
    const range = () => own().getByText(/ of \d+$/).textContent

    it("shows the page that the table is on", () => {
      layout(place)
      expect(range()).toBe("1–10 of 30")
      act(() => table.nextPage())
      expect(range()).toBe("11–20 of 30")
      fireEvent.click(own().getByRole("button", { name: "Go to next page" }))
      expect(table.getState().pagination.pageIndex).toBe(2)
      expect(range()).toBe("21–30 of 30")
      expect(
        own().getByRole("button", { name: "Go to next page" })
      ).toHaveProperty("disabled", true)
    })

    it("follows the page size and a search", () => {
      layout(place)
      act(() => table.setPageSize(20))
      expect(range()).toBe("1–20 of 30")
      act(() => table.setGlobalFilter("Ann"))
      expect(range()).toBe("1–10 of 10")
    })

    it("calls a slotProps function again for the state", () => {
      layout(place, {
        slotProps: {
          pagination: ({ table }) => ({
            "data-page": table.getState().pagination.pageIndex,
          }),
        },
      })
      const page = () =>
        slot("data-table-pagination")!.getAttribute("data-page")
      expect(page()).toBe("0")
      act(() => table.nextPage())
      expect(page()).toBe("1")
    })
  })

  // The table's own bottom toolbar is off (see OwnLayout): the app draws it.
  describe("DataTableBottomToolbar", () => {
    const place: Place = (t) => <DataTableBottomToolbar table={t} />
    const range = () => own().getByText(/ of \d+$/).textContent
    const actions: Options = {
      renderBottomToolbarCustomActions: () => <span>Actions</span>,
    }

    it("shows the page that the table is on", () => {
      layout(place)
      expect(range()).toBe("1–10 of 30")
      fireEvent.click(own().getByRole("button", { name: "Go to next page" }))
      expect(table.getState().pagination.pageIndex).toBe(1)
      expect(range()).toBe("11–20 of 30")
      act(() => table.setPageSize(20))
      expect(range()).toBe("1–20 of 30")
    })

    it("is drawn again, once, when the state changes", () => {
      layout(place, { icons: { pageNext: Drawn } })
      const before = draws
      expect(before).toBeGreaterThan(0)
      act(() => table.setDensity("compact"))
      expect(draws).toBe(before + 1)
    })

    it.each<[name: string, options: Options, shown: string[]]>([
      ["the pagination", {}, ["pagination"]],
      [
        'the pagination with positionPagination "both"',
        { positionPagination: "both" },
        ["pagination"],
      ],
      [
        'nothing with positionPagination "top"',
        { positionPagination: "top" },
        [],
      ],
      [
        'nothing with positionPagination "none"',
        { positionPagination: "none" },
        [],
      ],
      ["nothing without pagination", { enablePagination: false }, []],
      [
        "the app's actions next to the pagination",
        actions,
        ["actions", "pagination"],
      ],
      [
        'only the app\'s actions with positionPagination "none"',
        { ...actions, positionPagination: "none" },
        ["actions"],
      ],
      [
        "only what renderBottomToolbar draws",
        { ...actions, renderBottomToolbar: () => <span>Replaced</span> },
        ["replaced"],
      ],
    ])("draws %s", (_, options, shown) => {
      layout(place, options)
      expect(
        [
          own().queryByText("Actions") && "actions",
          slot("data-table-pagination") && "pagination",
          own().queryByText("Replaced") && "replaced",
        ].filter(Boolean)
      ).toEqual(shown)
      // With nothing of its own to show, it draws no empty toolbar.
      expect(slot("data-table-bottom-toolbar") != null).toBe(
        shown.includes("actions") || shown.includes("pagination")
      )
    })
  })

  describe("DataTableAlertBanner", () => {
    const place: Place = (t) => <DataTableAlertBanner table={t} />
    // The app draws the banner instead of the table.
    const options: Options = {
      enableRowSelection: true,
      positionToolbarAlertBanner: "none",
    }
    const banner = () => own().queryByRole("status")

    it("appears with the count of the selected rows", () => {
      layout(place, options)
      expect(banner()).toBeNull()
      act(() => table.getRow("1").toggleSelected(true))
      expect(banner()?.textContent).toContain("1 of 30 rows selected")
      act(() => table.getRow("2").toggleSelected(true))
      expect(banner()?.textContent).toContain("2 of 30 rows selected")
    })

    it("goes after its Clear button", () => {
      layout(place, {
        ...options,
        initialState: { rowSelection: { "1": true } },
      })
      expect(banner()?.textContent).toContain("1 of 30 rows selected")
      fireEvent.click(own().getByRole("button", { name: "Clear selection" }))
      expect(table.getState().rowSelection).toEqual({})
      expect(banner()).toBeNull()
    })
  })

  describe("DataTableGlobalFilter", () => {
    const place: Place = (t) => <DataTableGlobalFilter table={t} />
    const box = () => own().queryByRole<HTMLInputElement>("textbox")

    it("opens from its button and closes with the state", () => {
      layout(place)
      expect(box()).toBeNull()
      fireEvent.click(own().getByRole("button", { name: "Search" }))
      expect(table.getState().showGlobalFilter).toBe(true)
      expect(box()).not.toBeNull()
      act(() => table.setShowGlobalFilter(false))
      expect(box()).toBeNull()
    })

    it("opens when the state says so, and shows a search set in code", () => {
      layout(place)
      act(() => table.setShowGlobalFilter(true))
      expect(box()?.value).toBe("")
      act(() => table.setGlobalFilter("Ann"))
      expect(box()?.value).toBe("Ann")
      act(() => table.resetGlobalFilter())
      expect(box()?.value).toBe("")
    })

    it("calls a slotProps function again for the state", () => {
      layout(place, {
        initialState: { showGlobalFilter: true },
        slotProps: {
          searchInput: ({ table }) => ({
            "data-density": table.getState().density,
          }),
        },
      })
      expect(box()?.getAttribute("data-density")).toBe("comfortable")
      act(() => table.setDensity("compact"))
      expect(box()?.getAttribute("data-density")).toBe("compact")
    })
  })

  it("names the density in the label of DataTableDensityToggle", () => {
    layout((t) => <DataTableDensityToggle table={t} />)
    const label = () => own().getByRole("button").getAttribute("aria-label")
    expect(label()).toBe("Toggle density (Comfortable)")
    fireEvent.click(own().getByRole("button"))
    expect(table.getState().density).toBe("compact")
    expect(label()).toBe("Toggle density (Compact)")
    act(() => table.setDensity("spacious"))
    expect(label()).toBe("Toggle density (Spacious)")
  })

  it("shows full screen in DataTableFullscreenToggle", () => {
    layout((t) => <DataTableFullscreenToggle table={t} />)
    const shown = () => {
      const button = own().getByRole("button")
      return [
        button.getAttribute("aria-label"),
        button.getAttribute("aria-pressed"),
      ]
    }
    expect(shown()).toEqual(["Enter full screen", "false"])
    act(() => table.setIsFullscreen(true))
    expect(shown()).toEqual(["Exit full screen", "true"])
    fireEvent.click(own().getByRole("button"))
    expect(table.getState().isFullscreen).toBe(false)
    expect(shown()).toEqual(["Enter full screen", "false"])
  })

  it("shows the filter row's state in DataTableFilterToggle", () => {
    layout((t) => <DataTableFilterToggle table={t} />)
    const shown = () => {
      const button = own().getByRole("button")
      return [
        button.getAttribute("aria-label"),
        button.getAttribute("aria-pressed"),
      ]
    }
    expect(shown()).toEqual(["Show filters", "false"])
    fireEvent.click(own().getByRole("button"))
    expect(table.getState().showColumnFilters).toBe(true)
    expect(shown()).toEqual(["Hide filters", "true"])
    act(() => table.setShowColumnFilters(false))
    expect(shown()).toEqual(["Show filters", "false"])
  })

  describe("the advanced filter", () => {
    const options: Options = { enableAdvancedFilter: true }
    const rule = {
      id: "rule",
      columnId: "name",
      operator: "contains",
      value: "Ann",
    } as const

    it("counts the rules and shows the open panel in DataTableAdvancedFilterToggle", () => {
      layout((t) => <DataTableAdvancedFilterToggle table={t} />, options)
      const button = () => own().getByRole("button")
      expect(button().textContent).toBe("")
      expect(button().getAttribute("aria-pressed")).toBe("false")
      act(() => table.setAdvancedFilter({ logic: "and", rules: [rule] }))
      expect(button().textContent).toBe("1")
      fireEvent.click(button())
      expect(table.getState().showAdvancedFilterPanel).toBe(true)
      expect(button().getAttribute("aria-pressed")).toBe("true")
    })

    it("opens and closes DataTableFilterPanel with the state", () => {
      layout((t) => <DataTableFilterPanel table={t} />, options)
      expect(screen.queryByRole("dialog")).toBeNull()
      act(() => table.setAdvancedFilter({ logic: "and", rules: [rule] }))
      act(() => table.setShowAdvancedFilterPanel(true))
      const dialog = within(screen.getByRole("dialog"))
      // The rule that the state holds.
      expect(dialog.getByDisplayValue("Ann")).toBeTruthy()
      // Its own Apply button closes it through the state.
      fireEvent.click(dialog.getByRole("button", { name: "Apply" }))
      expect(table.getState().showAdvancedFilterPanel).toBe(false)
      expect(screen.queryByRole("dialog")).toBeNull()
    })
  })

  it("ticks the visible columns in DataTableViewOptions", () => {
    layout((t) => <DataTableViewOptions table={t} />)
    const ticked = () =>
      screen
        .getAllByRole("menuitemcheckbox")
        .map((item) => [item.textContent, item.getAttribute("aria-checked")])
    act(() => table.getColumn("role")!.toggleVisibility(false))
    openMenu(own().getByRole("button", { name: "Column visibility" }))
    expect(ticked()).toEqual([
      ["Name", "true"],
      ["Role", "false"],
    ])
    // The menu stays open, and shows what it and the app's code change.
    fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "Name" }))
    expect(table.getColumn("name")!.getIsVisible()).toBe(false)
    act(() => table.getColumn("role")!.toggleVisibility(true))
    expect(ticked()).toEqual([
      ["Name", "false"],
      ["Role", "true"],
    ])
  })

  it("shows the grouped columns in DataTableDropToGroupZone", () => {
    layout((t) => <DataTableDropToGroupZone table={t} />, {
      enableGrouping: true,
      // The app draws the zone instead of the table.
      positionToolbarDropZone: "none",
    })
    const zone = () => slot("data-table-group-zone")!.textContent
    expect(zone()).toBe("Drag a column here to group by it")
    act(() => table.setGrouping(["role"]))
    expect(zone()).toBe("Role")
    fireEvent.click(own().getByRole("button", { name: "Ungroup by Role" }))
    expect(table.getState().grouping).toEqual([])
    expect(zone()).toBe("Drag a column here to group by it")
  })

  describe("the toolbar filters", () => {
    const place: Place = (t) => (
      <>
        <DataTableFacetFilter table={t} columnId="role" />
        <DataTableResetFilters table={t} />
      </>
    )
    const facet = () => slot("data-table-facet-filter")!
    const reset = () => slot("data-table-reset-filters")

    it("names the pick in DataTableFacetFilter", () => {
      layout(place)
      expect(facet().textContent).toBe("Role")
      act(() => table.setColumnFilters([{ id: "role", value: "admin" }]))
      expect(facet().textContent).toBe("RoleAdmin")
      openMenu(facet())
      fireEvent.click(screen.getByRole("menuitemradio", { name: "User" }))
      expect(table.getState().columnFilters).toEqual([
        { id: "role", value: "user" },
      ])
      expect(facet().textContent).toBe("RoleUser")
    })

    it("shows DataTableResetFilters while a filter is set", () => {
      layout(place)
      expect(reset()).toBeNull()
      act(() => table.setColumnFilters([{ id: "role", value: "admin" }]))
      fireEvent.click(reset()!)
      expect(table.getState().columnFilters).toEqual([])
      expect(reset()).toBeNull()
      expect(facet().textContent).toBe("Role")
    })
  })

  describe("DataTableColumnFilter", () => {
    const options: Options = { enableColumnFilters: true }

    it("shows a filter set in code", () => {
      layout(
        (t) => <DataTableColumnFilter table={t} header={headerOf(t, "name")} />,
        options
      )
      const field = () => own().getByRole<HTMLInputElement>("textbox")
      expect(field().value).toBe("")
      act(() => table.getColumn("name")!.setFilterValue("Ann"))
      expect(field().value).toBe("Ann")
      act(() => table.resetColumnFilters())
      expect(field().value).toBe("")
    })

    it("shows a pick set in code", () => {
      layout(
        (t) => <DataTableColumnFilter table={t} header={headerOf(t, "role")} />,
        options
      )
      expect(own().getByRole("combobox").textContent).not.toContain("Admin")
      act(() => table.getColumn("role")!.setFilterValue("admin"))
      expect(own().getByRole("combobox").textContent).toBe("Admin")
    })
  })

  it("shows the sorting in an open DataTableColumnActions", () => {
    layout((t) => (
      <DataTableColumnActions table={t} column={t.getColumn("name")!} />
    ))
    openMenu(own().getByRole("button", { name: "Column actions" }))
    const off = (name: string) =>
      screen.getByRole("menuitem", { name }).hasAttribute("data-disabled")
    expect([off("Sort ascending"), off("Clear sort")]).toEqual([false, true])
    act(() => table.setSorting([{ id: "name", desc: false }]))
    expect([off("Sort ascending"), off("Clear sort")]).toEqual([true, false])
  })

  it("ticks the column's mode in DataTableFilterModeMenu", () => {
    layout(
      (t) => (
        <DataTableFilterModeMenu table={t} column={t.getColumn("name")!} />
      ),
      { enableColumnFilters: true, enableColumnFilterModes: true }
    )
    const open = () =>
      openMenu(own().getByRole("button", { name: "Change filter mode" }))
    const ticked = () =>
      screen
        .getAllByRole("menuitemradio")
        .filter((item) => item.getAttribute("aria-checked") === "true")
        .map((item) => item.textContent)
    open()
    expect(ticked()).toEqual(["Contains"])
    closeMenu()
    act(() => table.setColumnFilterMode("name", "equals"))
    open()
    expect(ticked()).toEqual(["Equals"])
    // Picking a mode closes the menu.
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Starts with" }))
    expect(table.getState().columnFilterModes.name).toBe("startsWith")
    open()
    expect(ticked()).toEqual(["Starts with"])
  })
})

// It subscribes to the edit state it shows (the table around it is not drawn
// again for that either), so it needs no part of its own for an app's layout.
it("opens DataTableEditModal for the row being edited, without the table", () => {
  render(
    <OwnLayout
      place={(t) => <DataTableEditModal table={t} />}
      withTable={false}
      enableEditing
      editDisplayMode="modal"
    />
  )
  expect(screen.queryByRole("dialog")).toBeNull()
  act(() => table.beginRowEdit(table.getRow("1")))
  const field = () =>
    within(screen.getByRole("dialog")).getByLabelText<HTMLInputElement>("Name")
  expect(field().value).toBe("Ann 1")
  fireEvent.change(field(), { target: { value: "Anna" } })
  expect(table.getState().rowDraft.name).toBe("Anna")
  expect(field().value).toBe("Anna")
  act(() => table.cancelEdit())
  expect(screen.queryByRole("dialog")).toBeNull()
})

// A part inside a toolbar follows the state with the toolbar around it, and
// by itself: both are drawn in the same pass, the part once.
describe.each(toolbarParts)("%s inside a toolbar", (_, place, options) => {
  // The toolbar's own controls draw the same icons.
  const inside = merge(options, { enableToolbarInternalActions: false })

  it("is drawn once per change in a DataTableToolbar that the app places", () => {
    render(
      <OwnLayout
        place={(t) => <DataTableToolbar table={t} />}
        withTable={false}
        {...inside}
        renderTopToolbarCustomActions={({ table }) => place(table)}
      />
    )
    const before = draws
    expect(before).toBeGreaterThan(0)
    act(() => table.setDensity("compact"))
    expect(draws).toBe(before + 1)
    act(() => table.setSorting([{ id: "name", desc: true }]))
    expect(draws).toBe(before + 2)
  })

  it("is drawn once per change in renderTopToolbar", () => {
    function Table() {
      const instance = useDataTable<Row>({
        columns,
        data,
        getRowId: (row) => row.id,
        enableAnimations: false,
        enableBottomToolbar: false,
        ...inside,
        renderTopToolbar: ({ table }) => place(table),
      })
      keep(instance)
      return <DataTable table={instance} />
    }
    render(<Table />)
    const before = draws
    expect(before).toBeGreaterThan(0)
    act(() => table.setDensity("compact"))
    expect(draws).toBe(before + 1)
    act(() => table.setSorting([{ id: "name", desc: true }]))
    expect(draws).toBe(before + 2)
  })
})

// The "Your own layout" sample of the composition guide, as written there.
function People() {
  const table = useDataTable({
    data,
    columns,
    enableTopToolbar: false,
    enableBottomToolbar: false,
  })
  return (
    <DataTableProvider table={table}>
      <header className="flex items-center gap-2">
        <h2 className="mr-auto">People</h2>
        <DataTableGlobalFilter table={table} />
        <DataTableViewOptions table={table} />
        <DataTableDensityToggle table={table} />
      </header>
      <DataTable table={table} />
      <footer>
        <DataTablePagination table={table} />
      </footer>
    </DataTableProvider>
  )
}

/** The guide's layout works: the search opens from its button, the density
 *  toggle names the density, and the range follows the page. */
function expectOwnLayoutToFollow() {
  const header = within(screen.getByRole("banner"))
  const footer = within(screen.getByRole("contentinfo"))

  expect(header.queryByRole("textbox")).toBeNull()
  fireEvent.click(header.getByRole("button", { name: "Search" }))
  expect(header.getByRole("textbox")).toBeTruthy()

  fireEvent.click(
    header.getByRole("button", { name: "Toggle density (Comfortable)" })
  )
  expect(
    header.getByRole("button", { name: "Toggle density (Compact)" })
  ).toBeTruthy()

  expect(footer.getByText("1–10 of 30")).toBeTruthy()
  fireEvent.click(footer.getByRole("button", { name: "Go to next page" }))
  expect(footer.getByText("11–20 of 30")).toBeTruthy()
}

it("runs the composition guide's own layout as written", () => {
  render(<People />)
  expect(screen.getByRole("cell", { name: "Ann 1" })).toBeTruthy()
  expectOwnLayoutToFollow()
  // The table is on the page that the range names.
  expect(screen.queryByRole("cell", { name: "Ann 1" })).toBeNull()
  expect(screen.getByRole("cell", { name: "Bob 11" })).toBeTruthy()

  // The column menu ticks what the table shows.
  openMenu(screen.getByRole("button", { name: "Column visibility" }))
  fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "Role" }))
  expect(
    screen
      .getByRole("menuitemcheckbox", { name: "Role" })
      .getAttribute("aria-checked")
  ).toBe("false")
  expect(screen.queryByRole("columnheader", { name: /Role/ })).toBeNull()
})

// The guide also names the parts that the table still draws next to the ones
// an app places, and how to leave the app's as the only one.
describe("a part that the table draws as well", () => {
  const nextToTable = (place: Place, options: Options) =>
    render(<OwnLayout place={place} withTable {...options} />)
  const all = (selector: string) => [...document.querySelectorAll(selector)]

  it.each<[name: string, options: Options, shown: number]>([
    ["twice with the table's toolbars off", {}, 2],
    [
      'once with positionToolbarAlertBanner "none"',
      { positionToolbarAlertBanner: "none" },
      1,
    ],
  ])("shows the selection banner %s", (_, options, shown) => {
    nextToTable((t) => <DataTableAlertBanner table={t} />, {
      enableRowSelection: true,
      ...options,
    })
    act(() => table.getRow("1").toggleSelected(true))
    expect(all('[data-slot="data-table-alert-banner"]')).toHaveLength(shown)
    expect(slot("data-table-alert-banner")).not.toBeNull()
  })

  it.each<[name: string, options: Options, shown: number]>([
    ["twice with the table's toolbars off", {}, 2],
    [
      'once with positionToolbarDropZone "none"',
      { positionToolbarDropZone: "none" },
      1,
    ],
  ])("shows the group zone %s", (_, options, shown) => {
    nextToTable((t) => <DataTableDropToGroupZone table={t} />, {
      enableGrouping: true,
      ...options,
    })
    act(() => table.setGrouping(["role"]))
    expect(
      all('[data-slot="data-table-group-zone"]').map((zone) => zone.textContent)
    ).toEqual(Array(shown).fill("Role"))
    expect(slot("data-table-group-zone")).not.toBeNull()
  })

  it.each<[name: string, options: Options, shown: number]>([
    [
      "twice with the table's bottom toolbar on",
      { enableBottomToolbar: true },
      2,
    ],
    ["once with enableBottomToolbar false", { enableBottomToolbar: false }, 1],
  ])("shows the bottom toolbar %s", (_, options, shown) => {
    nextToTable((t) => <DataTableBottomToolbar table={t} />, options)
    expect(all('[data-slot="data-table-bottom-toolbar"]')).toHaveLength(shown)
    expect(slot("data-table-bottom-toolbar")).not.toBeNull()
  })

  // The table draws a replaced bottom toolbar whatever enableBottomToolbar
  // says, as it does a replaced top one.
  it("shows what renderBottomToolbar draws twice", () => {
    nextToTable((t) => <DataTableBottomToolbar table={t} />, {
      enableBottomToolbar: false,
      renderBottomToolbar: () => <span>Replaced</span>,
    })
    expect(screen.getAllByText("Replaced")).toHaveLength(2)
    expect(own().getByText("Replaced")).toBeTruthy()
  })

  // The table's top pagination is not part of a toolbar.
  it.each<[name: string, options: Options, shown: number]>([
    ["once with the table's toolbars off", {}, 1],
    ['twice with positionPagination "top"', { positionPagination: "top" }, 2],
    ['twice with positionPagination "both"', { positionPagination: "both" }, 2],
    ['once with positionPagination "none"', { positionPagination: "none" }, 1],
  ])("shows the pagination %s", (_, options, shown) => {
    nextToTable((t) => <DataTablePagination table={t} />, options)
    expect(all('[data-slot="data-table-pagination"]')).toHaveLength(shown)
    expect(slot("data-table-pagination")).not.toBeNull()
  })

  it.each<[name: string, place: Place, options: Options, shown: number]>([
    [
      "twice under the table's top toolbar",
      (t) => <DataTableFilterPanel table={t} />,
      { enableTopToolbar: true },
      2,
    ],
    [
      "twice next to a DataTableToolbar",
      (t) => (
        <>
          <DataTableToolbar table={t} />
          <DataTableFilterPanel table={t} />
        </>
      ),
      {},
      2,
    ],
    [
      "once where there is no top toolbar",
      (t) => <DataTableFilterPanel table={t} />,
      {},
      1,
    ],
  ])("opens the advanced filter dialog %s", (_, place, options, shown) => {
    nextToTable(place, { enableAdvancedFilter: true, ...options })
    expect(all('[role="dialog"]')).toHaveLength(0)
    act(() => table.setShowAdvancedFilterPanel(true))
    expect(all('[role="dialog"]')).toHaveLength(shown)
  })
})

// An app component that places the parts is compiled as well, and is not
// drawn again for the state: the parts show a change because they follow the
// state themselves.
it.each([
  ["next to the table", true],
  ["without the table", false],
])(
  "follows the state in parts that a compiled component places, %s",
  (_, withTable) => {
    // The fixture must go through the compiler, which caches in `$[n]`.
    expect(OwnLayoutTable.toString()).toMatch(/\$\[\d+\]/)
    render(<OwnLayoutTable withTable={withTable} />)
    expectOwnLayoutToFollow()
  }
)

// The table from the context is always the same object, and these components
// are not drawn again with the one that calls useDataTable: they get no new
// props. The table and its parts still show new data and options.
describe("parts whose table comes from useDataTableInstance", () => {
  const Footer = React.memo(function Footer() {
    return <DataTablePagination table={useDataTableInstance<Row>()} />
  })
  const Body = React.memo(function Body() {
    return <DataTable table={useDataTableInstance<Row>()} />
  })
  function Holder({
    children,
    ...options
  }: Options & { children: React.ReactNode }) {
    const instance = useDataTable<Row>({
      columns,
      data,
      enableTopToolbar: false,
      enableBottomToolbar: false,
      ...options,
    })
    return <DataTableProvider table={instance}>{children}</DataTableProvider>
  }
  const parts = (
    <>
      <Body />
      <footer>
        <Footer />
      </footer>
    </>
  )
  const range = () =>
    within(screen.getByRole("contentinfo")).getByText(/ of \d+$/).textContent

  it("follow data that arrives later", () => {
    const { rerender } = render(<Holder data={[]}>{parts}</Holder>)
    expect(range()).toBe("0–0 of 0")
    rerender(<Holder>{parts}</Holder>)
    expect(range()).toBe("1–10 of 30")
    expect(screen.getByRole("cell", { name: "Ann 1" })).toBeTruthy()
  })

  it("follow an option", () => {
    const server = { manualPagination: true, rowCount: 30 }
    const { rerender } = render(<Holder {...server}>{parts}</Holder>)
    expect(range()).toBe("1–10 of 30")
    rerender(
      <Holder {...server} rowCount={99}>
        {parts}
      </Holder>
    )
    expect(range()).toBe("1–10 of 99")
  })
})
