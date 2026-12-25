import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import * as React from "react"
import { renderToString } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  DataTable,
  DataTableGlobalFilter,
  DataTableProvider,
  useDataTable,
  type DataTableColumnDef,
  type DataTableInstance,
  type UseDataTableOptions,
} from "../../index"
import { DataTableGlobalFilterContent } from "./data-table-global-filter"

type Person = { id: string; name: string }
type Options = Partial<UseDataTableOptions<Person>>

const people: Person[] = [
  { id: "1", name: "Ann" },
  { id: "2", name: "Bob" },
  { id: "3", name: "Anna" },
]
const columns: DataTableColumnDef<Person>[] = [
  { accessorKey: "name", header: "Name" },
]

let table!: DataTableInstance<Person>
/** How often the search was drawn, by its icon. */
let draws = 0
function SearchIcon() {
  draws++
  return null
}

function useTable(options: Options) {
  const instance = useDataTable<Person>({
    columns,
    data: people,
    getRowId: (row) => row.id,
    icons: { search: SearchIcon },
    ...options,
  })
  React.useLayoutEffect(() => {
    table = instance
  })
  return instance
}

/** The search in the table's own toolbar. */
function InToolbar(options: Options) {
  return <DataTable table={useTable(options)} />
}

/** The search in the app's layout, next to the table. */
function NextToTable(options: Options) {
  const instance = useTable({ enableTopToolbar: false, ...options })
  return (
    <DataTableProvider table={instance}>
      <DataTableGlobalFilter table={instance} />
      <DataTable table={instance} />
    </DataTableProvider>
  )
}

/** The search in the app's layout, around rows the app draws itself. */
function WithoutTable(options: Options) {
  const instance = useTable(options)
  return (
    <DataTableProvider table={instance}>
      <DataTableGlobalFilter table={instance} />
      <instance.Subscribe selector={(state) => state.globalFilter}>
        {() => (
          <ul>
            {instance.getRowModel().rows.map((row) => (
              <li key={row.id} data-row-id={row.id}>
                {row.original.name}
              </li>
            ))}
          </ul>
        )}
      </instance.Subscribe>
    </DataTableProvider>
  )
}

const layouts: [string, React.ComponentType<Options>][] = [
  ["in the table's toolbar", InToolbar],
  ["next to the table", NextToTable],
  ["in a layout without the table", WithoutTable],
]

const searchBox = () =>
  document.querySelector<HTMLElement>('[data-slot="data-table-search"]')
const searchText = () =>
  screen.getByRole<HTMLInputElement>("textbox", { name: "Search" }).value
const rowCount = () => document.querySelectorAll("[data-row-id]").length

/** What each commit showed: how many rows, and whether the box was open. */
let commits: { rows: number; isOpen: boolean }[] = []
const mount = (children: React.ReactNode) =>
  render(
    <React.Profiler
      id="table"
      onRender={() =>
        commits.push({ rows: rowCount(), isOpen: searchBox() !== null })
      }
    >
      {children}
    </React.Profiler>
  )

const logged = vi.spyOn(console, "error")
let run = 0

beforeEach(() => {
  logged.mockReset()
  draws = 0
  commits = []
  // React logs an update made while a component renders once per name.
  Object.assign(DataTableGlobalFilterContent, {
    displayName: `Search${++run}`,
  })
})

afterEach(() => {
  cleanup()
  Object.assign(DataTableGlobalFilterContent, { displayName: undefined })
})

/** Puts the search in the app's own state, set by a button. */
function Controlled({
  Layout,
  ...options
}: Options & { Layout: React.ComponentType<Options> }) {
  const [globalFilter, setGlobalFilter] = React.useState("")
  return (
    <>
      <button onClick={() => setGlobalFilter("Ann")}>Find Ann</button>
      <Layout
        {...options}
        state={{ globalFilter }}
        onGlobalFilterChange={setGlobalFilter}
      />
    </>
  )
}

describe("a search set from outside while the box is closed", () => {
  it.each(layouts)("opens the box in the same change: %s", (_, Layout) => {
    const onShow = vi.fn()
    mount(<Layout onShowGlobalFilterChange={onShow} />)
    expect(searchBox()).toBeNull()
    draws = 0
    commits = []

    act(() => table.setGlobalFilter("Ann"))
    expect(searchText()).toBe("Ann")
    expect(rowCount()).toBe(2)
    expect(onShow.mock.calls).toEqual([[true]])
    // Never filtered rows beside a closed box.
    expect(commits.filter(({ isOpen }) => !isOpen)).toEqual([])
    expect(logged).not.toHaveBeenCalled()
    // Once in the button and once in the box.
    expect(draws).toBe(2)
  })

  it.each(layouts)("opens the box for controlled state: %s", (_, Layout) => {
    const onShow = vi.fn()
    mount(<Controlled Layout={Layout} onShowGlobalFilterChange={onShow} />)
    commits = []

    fireEvent.click(screen.getByRole("button", { name: "Find Ann" }))
    expect(searchText()).toBe("Ann")
    expect(rowCount()).toBe(2)
    expect(onShow.mock.calls).toEqual([[true]])
    expect(commits.filter(({ rows, isOpen }) => rows === 2 && !isOpen)).toEqual(
      []
    )
    expect(logged).not.toHaveBeenCalled()
  })

  it("opens the box of a toolbar that is shown later", () => {
    const options: Options = { initialState: { globalFilter: "Ann" } }
    const { rerender } = mount(
      <InToolbar {...options} enableTopToolbar={false} />
    )
    expect(searchBox()).toBeNull()
    rerender(<InToolbar {...options} />)
    expect(searchText()).toBe("Ann")
    expect(table.getState().showGlobalFilter).toBe(true)
    expect(logged).not.toHaveBeenCalled()
  })

  describe("while typed text still waits", () => {
    const onShow = vi.fn()
    beforeEach(() => {
      mount(
        <Controlled
          Layout={InToolbar}
          manualFiltering
          onShowGlobalFilterChange={onShow}
        />
      )
      fireEvent.click(screen.getByRole("button", { name: "Search" }))
      fireEvent.change(screen.getByRole("textbox", { name: "Search" }), {
        target: { value: "x" },
      })
      onShow.mockClear()
    })

    it("opens the box that the same event closed", () => {
      act(() => {
        table.setShowGlobalFilter(false)
        table.setGlobalFilter("Bob")
      })
      expect(searchText()).toBe("Bob")
      expect(onShow.mock.calls).toEqual([[false], [true]])
    })

    it("opens a closed box in the event, not after the next render", () => {
      act(() => table.setShowGlobalFilter(false))
      onShow.mockClear()
      act(() => {
        table.setGlobalFilter("Bob")
        expect(onShow.mock.calls).toEqual([[true]])
      })
      expect(searchText()).toBe("Bob")
      expect(onShow).toHaveBeenCalledTimes(1)
    })
  })

  it("stays closed when the search is taken back in the same event", () => {
    mount(<InToolbar />)
    act(() => {
      table.setGlobalFilter("Ann")
      table.setGlobalFilter("")
    })
    expect(searchBox()).toBeNull()
    expect(table.getState().showGlobalFilter).toBe(false)
  })

  it("asks the app once per search when it controls the box", async () => {
    const onShow = vi.fn()
    const state = { showGlobalFilter: false }
    mount(<InToolbar state={state} onShowGlobalFilterChange={onShow} />)
    await act(async () => table.setGlobalFilter("Ann"))
    expect(onShow.mock.calls).toEqual([[true]])
    // The app kept it closed.
    expect(searchBox()).toBeNull()
    await act(async () => table.setGlobalFilter("Bob"))
    expect(onShow.mock.calls).toEqual([[true], [true]])
    act(() => table.setDensity("compact"))
    expect(onShow).toHaveBeenCalledTimes(2)
    expect(searchBox()).toBeNull()
    expect(logged).not.toHaveBeenCalled()
  })
})

describe("the search box at the start and after it was closed", () => {
  const start: Options = { initialState: { globalFilter: "Ann" } }

  it("is open in the first commit, and in server-rendered HTML", () => {
    const onShow = vi.fn()
    mount(<InToolbar {...start} onShowGlobalFilterChange={onShow} />)
    expect(commits[0]).toEqual({ rows: 2, isOpen: true })
    expect(onShow.mock.calls).toEqual([[true]])
    expect(renderToString(<InToolbar {...start} />)).toContain(
      'data-slot="data-table-search"'
    )
    expect(logged).not.toHaveBeenCalled()
  })

  it("stays closed when the table is hidden and shown again", async () => {
    const view = (mode: "visible" | "hidden") => (
      <React.Activity mode={mode}>
        <InToolbar {...start} />
      </React.Activity>
    )
    const { rerender } = render(view("visible"))
    act(() => table.setShowGlobalFilter(false))
    await act(async () => rerender(view("hidden")))
    await act(async () => rerender(view("visible")))
    act(() => table.setDensity("compact"))
    expect(table.getState()).toMatchObject({
      globalFilter: "Ann",
      showGlobalFilter: false,
    })
  })

  it("stays closed over text that was typed in it", async () => {
    mount(<InToolbar />)
    fireEvent.click(screen.getByRole("button", { name: "Search" }))
    act(() => {
      fireEvent.change(screen.getByRole("textbox", { name: "Search" }), {
        target: { value: "Bob" },
      })
      table.setShowGlobalFilter(false)
    })
    await waitFor(() => expect(rowCount()).toBe(1))
    act(() => table.setDensity("compact"))
    expect(table.getState().showGlobalFilter).toBe(false)
  })
})
