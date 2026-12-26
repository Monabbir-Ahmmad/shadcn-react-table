import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { OwnToolbarsTable } from "../../../../test/react-compiler/own-toolbars-table"
import { ToolbarEditingTable } from "../../../../test/react-compiler/toolbar-editing-table"
import { DataTable } from "../core/data-table"
import { DataTableProvider } from "../core/table-context"
import type { DataTableColumnDef } from "../core/table-types"
import type { DataTableInstance, UseDataTableOptions } from "../core/types"
import { useDataTable } from "../core/use-data-table"
import { DataTableBottomToolbar } from "./toolbar/data-table-bottom-toolbar"
import { DataTableToolbar } from "./toolbar/data-table-toolbar"

// Vitest globals are off, so Testing Library does not auto-unmount.
afterEach(cleanup)

type Row = { id: string; name: string }
type Options = Partial<UseDataTableOptions<Row>>
/** A function that an app draws inside a toolbar with. */
type Draw = NonNullable<Options["renderTopToolbarCustomActions"]>

const data: Row[] = [
  { id: "1", name: "Ann" },
  { id: "2", name: "Bob" },
]
const columns: DataTableColumnDef<Row>[] = [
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
    enableEditing: true,
    enableRowSelection: true,
    ...options,
  })
  keep(instance)
  return <DataTable table={instance} />
}

/** The whole table state, as a function in a toolbar reads it. */
const read = (instance: DataTableInstance<Row>) =>
  JSON.stringify(instance.getState())
const text = (id: string) => screen.getByTestId(id).textContent

// The inline edit state, which the toolbars are not drawn again for (see
// region.tsx), each with a change to it. Starting an edit of a row also
// fills the draft.
const editState: [
  slice: "editingRowId" | "editingCell" | "rowDraft",
  options: Options,
  change: () => void,
][] = [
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
      initialState: { editingRowId: "1", rowDraft: { name: "Ann" } },
    },
    () => table.setRowDraftValue("name", "Anna"),
  ],
]

const otherState: [slice: string, change: () => void][] = [
  ["rowSelection", () => table.getRow("1").toggleSelected(true)],
  ["sorting", () => table.setSorting([{ id: "name", desc: true }])],
  ["isFullscreen", () => table.setIsFullscreen(true)],
  ["density", () => table.setDensity("compact")],
  ["isCreating", () => table.beginCreate()],
  // A column resize in progress. The state holds it as `columnResizing` too,
  // which the toolbars follow.
  [
    "columnSizingInfo",
    () =>
      table.setColumnResizing((old) => ({ ...old, isResizingColumn: "name" })),
  ],
]

describe.each([
  "renderTopToolbar",
  "renderTopToolbarCustomActions",
  "renderToolbarInternalActions",
  "renderBottomToolbar",
  "renderBottomToolbarCustomActions",
  "renderCaption",
] as const)("%s", (option) => {
  const draw = (fn: Draw): Options => ({ [option]: fn })

  const readState = draw(({ table }) => (
    <output data-testid="read">{read(table)}</output>
  ))

  it.each(editState)(
    "is not drawn again when %s changes",
    (_, options, change) => {
      render(<Table {...readState} {...options} />)
      const before = text("read")
      expect(before).toBe(read(table))
      act(change)
      expect(read(table)).not.toBe(before)
      expect(text("read")).toBe(before)
    }
  )

  it.each(otherState)("is drawn again when %s changes", (_, change) => {
    render(<Table {...readState} />)
    const before = text("read")
    act(change)
    expect(text("read")).not.toBe(before)
    expect(text("read")).toBe(read(table))
  })

  it.each(editState)(
    "shows %s inside table.Subscribe",
    (slice, options, change) => {
      render(
        <Table
          {...draw(({ table }) => (
            <table.Subscribe selector={(state) => state[slice]}>
              {(value) => (
                <output data-testid="subscribed">
                  {JSON.stringify(value)}
                </output>
              )}
            </table.Subscribe>
          ))}
          {...options}
        />
      )
      const before = text("subscribed")
      act(change)
      expect(text("subscribed")).not.toBe(before)
      expect(text("subscribed")).toBe(JSON.stringify(table.getState()[slice]))
    }
  )
})

it("draws the top toolbar that the latest render of its holder passes", () => {
  const top = (label: string): Options => ({
    renderTopToolbar: () => <output data-testid="top">{label}</output>,
  })
  const { rerender } = render(<Table {...top("first")} />)
  expect(text("top")).toBe("first")
  rerender(<Table {...top("second")} />)
  expect(text("top")).toBe("second")
  // Still the first thing that the card shows.
  const card = document.querySelector('[data-slot="data-table"]')!
  expect(screen.getByTestId("top").parentElement).toBe(card)
  expect(
    screen
      .getByTestId("top")
      .compareDocumentPosition(
        card.querySelector('[data-slot="data-table-surface"]')!
      ) & Node.DOCUMENT_POSITION_FOLLOWING
  ).toBeTruthy()
})

describe("the caption", () => {
  const caption = () => document.querySelector("caption")

  it("stays the first child of the table element", () => {
    const { rerender } = render(<Table renderCaption={() => "People"} />)
    const element = screen.getByRole("grid")
    expect(caption()?.textContent).toBe("People")
    expect(element.firstElementChild).toBe(caption())
    act(() => table.getRow("1").toggleSelected(true))
    expect(element.firstElementChild).toBe(caption())
    // Its holder passes another one, then none.
    rerender(<Table renderCaption={() => "Staff"} />)
    expect(caption()?.textContent).toBe("Staff")
    expect(element.firstElementChild).toBe(caption())
    rerender(<Table />)
    expect(caption()).toBeNull()
  })

  it("counts the selected rows", () => {
    render(
      <Table
        renderCaption={({ table }) =>
          `${table.getSelectedRowModel().rows.length} selected`
        }
      />
    )
    expect(caption()?.textContent).toBe("0 selected")
    fireEvent.click(screen.getByRole("checkbox", { name: "Select all" }))
    expect(caption()?.textContent).toBe("2 selected")
    act(() => table.getRow("1").toggleSelected(false))
    expect(caption()?.textContent).toBe("1 selected")
  })

  it("is not drawn again when the table renders for a scroll", () => {
    let tables = 0
    let captions = 0
    render(
      <Table
        enableRowVirtualization
        // The table reads these itself, each time it renders.
        slotProps={{
          root: () => {
            tables++
            return {}
          },
        }}
        renderCaption={() => {
          captions++
          return "People"
        }}
      />
    )
    tables = 0
    captions = 0
    const surface = document.querySelector<HTMLElement>(
      '[data-slot="data-table-surface"]'
    )!
    surface.scrollTop = 40
    fireEvent.scroll(surface)
    expect(tables).toBeGreaterThan(0)
    expect(captions).toBe(0)
  })
})

// A toolbar in an app's own layout, inside DataTableProvider: next to the
// table, and without it. It follows the state by itself, as inside the table.
function OwnLayout({
  part,
  withTable,
  ...options
}: Options & {
  part: "DataTableToolbar" | "DataTableBottomToolbar"
  withTable: boolean
}) {
  const instance = useDataTable<Row>({
    columns,
    data,
    getRowId: (row) => row.id,
    enableAnimations: false,
    enableEditing: true,
    enableRowSelection: true,
    // The app draws the toolbars instead of the table.
    enableTopToolbar: false,
    enableBottomToolbar: false,
    ...options,
  })
  keep(instance)
  return (
    <DataTableProvider table={instance}>
      <div data-testid="own">
        {part === "DataTableToolbar" ? (
          <DataTableToolbar table={instance} />
        ) : (
          <DataTableBottomToolbar table={instance} />
        )}
      </div>
      {withTable && <DataTable table={instance} />}
    </DataTableProvider>
  )
}

const own = () => within(screen.getByTestId("own"))

describe.each([
  ["next to the table", true],
  ["without the table", false],
] as const)("a toolbar in an app's own layout, %s", (_, withTable) => {
  describe.each([
    ["DataTableToolbar", "renderTopToolbarCustomActions"],
    ["DataTableToolbar", "renderToolbarInternalActions"],
    ["DataTableBottomToolbar", "renderBottomToolbar"],
    ["DataTableBottomToolbar", "renderBottomToolbarCustomActions"],
  ] as const)("%s: %s", (part, option) => {
    const layout = (options: Options = {}) =>
      render(
        <OwnLayout
          part={part}
          withTable={withTable}
          {...{
            [option]: (({ table }) => (
              <output data-testid="read">{read(table)}</output>
            )) satisfies Draw,
          }}
          {...options}
        />
      )
    const shown = () => own().getByTestId("read").textContent

    it.each(otherState)("is drawn again when %s changes", (_, change) => {
      layout()
      const before = shown()
      act(change)
      expect(shown()).not.toBe(before)
      expect(shown()).toBe(read(table))
    })

    it.each(editState)(
      "is not drawn again when %s changes",
      (_, options, change) => {
        layout(options)
        const before = shown()
        expect(before).toBe(read(table))
        act(change)
        expect(read(table)).not.toBe(before)
        expect(shown()).toBe(before)
        // The next change to other state reaches it.
        act(() => table.setDensity("compact"))
        expect(shown()).toBe(read(table))
      }
    )
  })

  // The toolbars' own controls read the state too.
  it("opens the search box of DataTableToolbar from its button", () => {
    render(<OwnLayout part="DataTableToolbar" withTable={withTable} />)
    expect(own().queryByRole("textbox")).toBeNull()
    fireEvent.click(own().getByRole("button", { name: "Search" }))
    expect(own().getByRole("textbox")).toBeTruthy()
  })

  it("shows the page of DataTableBottomToolbar after its next button", () => {
    render(
      <OwnLayout
        part="DataTableBottomToolbar"
        withTable={withTable}
        initialState={{ pagination: { pageIndex: 0, pageSize: 1 } }}
      />
    )
    expect(own().getByText("1–1 of 2")).toBeTruthy()
    fireEvent.click(own().getByRole("button", { name: "Go to next page" }))
    expect(own().getByText("2–2 of 2")).toBeTruthy()
  })
})

// An app component that places the toolbars is compiled as well. The compiler
// keeps its functions, and the component is not drawn again for the state:
// the toolbars show a change because they follow the state themselves.
it.each([
  ["next to the table", true],
  ["without the table", false],
])(
  "follows the state in toolbars that a compiled component places, %s",
  (_, withTable) => {
    expect(OwnToolbarsTable.toString()).toMatch(/\$\[\d+\]/)
    expect(OwnToolbarsTable.toString()).not.toContain("=>")
    render(<OwnToolbarsTable withTable={withTable} />)
    const shown = () => [
      within(screen.getByRole("banner")).getByText(/^top /).textContent,
      within(screen.getByRole("contentinfo")).getByText(/^bottom /).textContent,
    ]
    expect(shown()).toEqual(["top comfortable", "bottom comfortable"])
    fireEvent.click(screen.getByRole("button", { name: /density/i }))
    expect(shown()).toEqual(["top compact", "bottom compact"])
  }
)

// React Compiler keeps a function that uses no value of the component: the
// toolbar still shows the old value where it reads the table, and the new one
// inside table.Subscribe.
it("shows the row being edited inside table.Subscribe under React Compiler", () => {
  // The fixture must go through the compiler, which caches in `$[n]`.
  expect(ToolbarEditingTable.toString()).toMatch(/\$\[\d+\]/)
  render(<ToolbarEditingTable />)
  const shown = () =>
    ["read", "subscribed"].map(
      (part) => screen.getByText(new RegExp(`^${part} `)).textContent
    )
  expect(shown()).toEqual(["read none", "subscribed none"])
  fireEvent.click(screen.getByRole("button", { name: "Edit" }))
  expect(shown()).toEqual(["read none", "subscribed 1"])
})
