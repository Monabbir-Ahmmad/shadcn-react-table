import { functionalUpdate } from "@tanstack/react-table"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import * as React from "react"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { DataTable } from "../../core/data-table"
import type { DataTableColumnDef } from "../../core/table-types"
import type { DataTableInstance, UseDataTableOptions } from "../../core/types"
import { useDataTable } from "../../core/use-data-table"

// jsdom lacks these; Radix Select / Base UI call them when opening.
beforeAll(() => {
  Element.prototype.scrollIntoView = () => {}
  Element.prototype.hasPointerCapture = () => false
  Element.prototype.releasePointerCapture = () => {}
})

// Vitest globals are off in this package, so Testing Library does not
// auto-cleanup; without this the DOM leaks between tests.
afterEach(cleanup)

type Person = { id: string; name: string; status: string }

const people: Person[] = [
  { id: "1", name: "Mason", status: "a" },
  { id: "2", name: "Lily", status: "b" },
  { id: "3", name: "Jack", status: "a" },
]

const columns: DataTableColumnDef<Person>[] = [
  { accessorKey: "name", header: "Name" },
  {
    accessorKey: "status",
    header: "Status",
    meta: {
      editVariant: "select",
      filterSelectOptions: [
        { label: "a", value: "a" },
        { label: "b", value: "b" },
      ],
    },
  },
]

type Options = Partial<UseDataTableOptions<Person>>

/** Mounts a table and hands the instance back through `onTable`. */
function Harness({
  onTable,
  ...options
}: Options & { onTable?: (table: DataTableInstance<Person>) => void }) {
  const table = useDataTable<Person>({
    columns,
    data: people,
    getRowId: (row) => row.id,
    ...options,
  })
  onTable?.(table)
  return <DataTable table={table} />
}

function mount(options: Options = {}) {
  let instance!: DataTableInstance<Person>
  const view = render(<Harness {...options} onTable={(t) => (instance = t)} />)
  return { view, table: () => instance }
}

describe("global filter input", () => {
  it("expands and shows a value set from outside, then clears with it", () => {
    const { table } = mount()
    act(() => table().setGlobalFilter("abc"))
    const input = screen.getByRole("textbox") as HTMLInputElement
    expect(input.value).toBe("abc")

    act(() => table().resetGlobalFilter())
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("")
  })

  it("follows a controlled search reset from outside (#27)", () => {
    vi.useFakeTimers()
    try {
      // The issue's steps: a controlled search, typed into, then reset by
      // the app (a "Clear filters" button).
      function Controlled() {
        const [globalFilter, setGlobalFilter] = React.useState("")
        const table = useDataTable<Person>({
          columns,
          data: people,
          getRowId: (row) => row.id,
          state: { globalFilter },
          onGlobalFilterChange: (updater) =>
            setGlobalFilter((prev) =>
              typeof updater === "function" ? (updater(prev) ?? "") : updater
            ),
        })
        return (
          <>
            <button type="button" onClick={() => setGlobalFilter("")}>
              Clear filters
            </button>
            <DataTable table={table} />
          </>
        )
      }
      render(<Controlled />)
      fireEvent.click(screen.getByRole("button", { name: "Search" }))
      const input = () =>
        screen.getByRole("textbox", { name: "Search" }) as HTMLInputElement
      // Data rows only (not the "no results" row).
      const names = () =>
        document.querySelectorAll("tbody tr[data-row-id]").length

      fireEvent.change(input(), { target: { value: "abc" } })
      act(() => vi.advanceTimersByTime(10))
      expect(names()).toBe(0)

      fireEvent.click(screen.getByRole("button", { name: "Clear filters" }))
      // Every row is back, and the box no longer shows the old text.
      expect(names()).toBe(people.length)
      expect(input().value).toBe("")

      // The next keystroke searches for itself only, not "abc" + it.
      fireEvent.change(input(), { target: { value: "M" } })
      act(() => vi.advanceTimersByTime(10))
      expect(names()).toBe(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it("keeps typing when controlled state catches up late", () => {
    vi.useFakeTimers()
    try {
      // The consumer stores the search a moment later (router / async state).
      function Lagging() {
        const [globalFilter, setGlobalFilter] = React.useState("")
        const table = useDataTable<Person>({
          columns,
          data: people,
          getRowId: (row) => row.id,
          state: { globalFilter },
          onGlobalFilterChange: (updater) => {
            const next =
              typeof updater === "function" ? updater(globalFilter) : updater
            setTimeout(() => setGlobalFilter(next ?? ""), 50)
          },
        })
        return <DataTable table={table} />
      }
      render(<Lagging />)
      act(() => {
        fireEvent.click(screen.getByRole("button", { name: "Search" }))
      })
      const input = () => screen.getByRole("textbox") as HTMLInputElement

      fireEvent.change(input(), { target: { value: "M" } })
      act(() => vi.advanceTimersByTime(10)) // "M" is committed
      fireEvent.change(input(), { target: { value: "Ma" } })
      act(() => vi.advanceTimersByTime(45)) // "M" lands before "Ma" does
      expect(input().value).toBe("Ma")

      act(() => vi.advanceTimersByTime(200)) // "Ma" is committed and lands
      expect(input().value).toBe("Ma")
    } finally {
      vi.useRealTimers()
    }
  })

  // The state holds the corrected text twice on its way: once for the first
  // "a", once for the "a" the Backspace left.
  it.each([
    ["as it is typed", {}, 400, 150],
    [
      "after each pause, under manualFiltering",
      { manualFiltering: true },
      1000,
      400,
    ],
  ])(
    "keeps a corrected typo, with every write stored late: sent %s",
    (_, options, lag, every) => {
      vi.useFakeTimers()
      try {
        let instance!: DataTableInstance<Person>
        // The consumer stores every change on its own, `lag` ms after it.
        function Lagging() {
          const [globalFilter, setGlobalFilter] = React.useState("")
          return (
            <Harness
              {...options}
              state={{ globalFilter }}
              onGlobalFilterChange={(updater) =>
                setTimeout(
                  () =>
                    setGlobalFilter(
                      (old) => functionalUpdate(updater, old) ?? ""
                    ),
                  lag
                )
              }
              onTable={(table) => (instance = table)}
            />
          )
        }
        render(<Lagging />)
        act(() => {
          fireEvent.click(screen.getByRole("button", { name: "Search" }))
        })
        const input = () => screen.getByRole("textbox") as HTMLInputElement

        // Each key lands on the text the box shows by then.
        const shown: string[] = []
        for (const key of ["a", "b", "Backspace", "c", "d"]) {
          const { value } = input()
          fireEvent.change(input(), {
            target: {
              value: key === "Backspace" ? value.slice(0, -1) : value + key,
            },
          })
          for (let ms = 0; ms < (key === "d" ? lag + 1500 : every); ms += 10) {
            if (shown.at(-1) !== input().value) shown.push(input().value)
            act(() => vi.advanceTimersByTime(10))
          }
        }
        expect(shown).toEqual(["a", "ab", "a", "ac", "acd"])
        expect(instance.getState().globalFilter).toBe("acd")
      } finally {
        vi.useRealTimers()
      }
    }
  )

  // In order, but not after a delay that is always the same.
  it.each<[string, Options, (n: number) => number, boolean, number[]]>([
    [
      "after 1000 or 1150 ms in turn",
      {},
      (n) => (n % 2 ? 1150 : 1000),
      false,
      [0, 400, 800, 1200, 1600],
    ],
    [
      "after 1000 or 1150 ms in turn, under manualFiltering",
      { manualFiltering: true },
      (n) => (n % 2 ? 1150 : 1000),
      false,
      [0, 400, 800, 1200, 1600],
    ],
    [
      "through a queue that takes 400 ms a write",
      {},
      () => 400,
      true,
      [0, 150, 300, 900, 1050],
    ],
  ])(
    "keeps a corrected typo, with every write stored late: %s",
    (_, options, delayOf, queue, times) => {
      vi.useFakeTimers()
      try {
        let instance!: DataTableInstance<Person>
        // The consumer stores every change on its own: `delayOf(n)` ms after
        // the nth one was made, or, in a queue, that long after the one before
        // it was stored.
        function Owner() {
          const [globalFilter, setGlobalFilter] = React.useState("")
          const made = React.useRef({ count: 0, doneAt: 0 })
          return (
            <Harness
              {...options}
              state={{ globalFilter }}
              onGlobalFilterChange={(updater) => {
                const now = Date.now()
                const start = queue ? Math.max(now, made.current.doneAt) : now
                const doneAt = Math.max(
                  start + delayOf(made.current.count++),
                  made.current.doneAt
                )
                made.current.doneAt = doneAt
                setTimeout(
                  () =>
                    setGlobalFilter(
                      (old) => functionalUpdate(updater, old) ?? ""
                    ),
                  doneAt - now
                )
              }}
              onTable={(table) => (instance = table)}
            />
          )
        }
        render(<Owner />)
        act(() => {
          fireEvent.click(screen.getByRole("button", { name: "Search" }))
        })
        const input = () => screen.getByRole("textbox") as HTMLInputElement

        // Each key lands at its time, on the text the box shows by then.
        const keys = ["a", "b", "Backspace", "c", "d"]
        const shown: string[] = []
        for (let now = 0; now <= 6000; now += 10) {
          const key = keys[times.indexOf(now)]
          if (key) {
            const { value } = input()
            fireEvent.change(input(), {
              target: {
                value: key === "Backspace" ? value.slice(0, -1) : value + key,
              },
            })
          }
          if (shown.at(-1) !== input().value) shown.push(input().value)
          act(() => vi.advanceTimersByTime(10))
        }
        expect(shown).toEqual(["a", "ab", "a", "ac", "acd"])
        expect(instance.getState().globalFilter).toBe("acd")
      } finally {
        vi.useRealTimers()
      }
    }
  )

  it("clears with a reset made before the state has caught up", () => {
    vi.useFakeTimers()
    try {
      let instance!: DataTableInstance<Person>
      // A router: of changes that follow each other closely only the last one
      // is stored.
      function Merging() {
        const [globalFilter, setGlobalFilter] = React.useState("")
        const pending = React.useRef<ReturnType<typeof setTimeout>>(undefined)
        return (
          <Harness
            state={{ globalFilter }}
            onGlobalFilterChange={(updater) => {
              const next = functionalUpdate(updater, globalFilter)
              clearTimeout(pending.current)
              pending.current = setTimeout(
                () => setGlobalFilter(next ?? ""),
                50
              )
            }}
            onTable={(table) => (instance = table)}
          />
        )
      }
      render(<Merging />)
      act(() => {
        fireEvent.click(screen.getByRole("button", { name: "Search" }))
      })
      const input = () => screen.getByRole("textbox") as HTMLInputElement
      fireEvent.change(input(), { target: { value: "Ma" } })
      act(() => vi.advanceTimersByTime(10))
      act(() => instance.resetGlobalFilter())
      act(() => vi.advanceTimersByTime(200))
      expect(input().value).toBe("")
      expect(instance.getRowModel().rows).toHaveLength(people.length)
    } finally {
      vi.useRealTimers()
    }
  })

  it("empties after the owner reset a search that was typed twice", () => {
    vi.useFakeTimers()
    try {
      let instance!: DataTableInstance<Person>
      // Of changes that follow each other closely only the last one is stored.
      function Merging() {
        const [globalFilter, setGlobalFilter] = React.useState("")
        const pending = React.useRef<ReturnType<typeof setTimeout>>(undefined)
        return (
          <>
            <button type="button" onClick={() => setGlobalFilter("")}>
              Clear filters
            </button>
            <Harness
              state={{ globalFilter }}
              onGlobalFilterChange={(updater) => {
                const next = functionalUpdate(updater, globalFilter)
                clearTimeout(pending.current)
                pending.current = setTimeout(
                  () => setGlobalFilter(next ?? ""),
                  100
                )
              }}
              onTable={(table) => (instance = table)}
            />
          </>
        )
      }
      render(<Merging />)
      act(() => {
        fireEvent.click(screen.getByRole("button", { name: "Search" }))
      })
      const input = () => screen.getByRole("textbox") as HTMLInputElement
      const type = (value: string, ms: number) => {
        fireEvent.change(input(), { target: { value } })
        act(() => vi.advanceTimersByTime(ms))
      }
      type("M", 30)
      type("", 200)
      type("M", 100)
      expect(instance.getState().globalFilter).toBe("M")

      // The reset has the text of a write that state which stores every write
      // on its own would bring back about now.
      fireEvent.click(screen.getByRole("button", { name: "Clear filters" }))
      act(() => vi.advanceTimersByTime(1300))
      expect(input().value).toBe("")
      // And the box does not send its old text after it.
      act(() => vi.advanceTimersByTime(1000))
      expect(instance.getState().globalFilter).toBe("")
    } finally {
      vi.useRealTimers()
    }
  })

  it("waits for a pause in typing under manualFiltering", () => {
    vi.useFakeTimers()
    try {
      const onGlobalFilterChange = vi.fn()
      mount({ manualFiltering: true, onGlobalFilterChange })
      fireEvent.click(screen.getByRole("button", { name: "Search" }))
      for (const value of ["M", "Ma", "Mas"]) {
        fireEvent.change(screen.getByRole("textbox"), { target: { value } })
        act(() => vi.advanceTimersByTime(299))
      }
      expect(onGlobalFilterChange).not.toHaveBeenCalled()
      act(() => vi.advanceTimersByTime(1))
      expect(onGlobalFilterChange).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe("fuzzy global search", () => {
  it.each(["null", "undefined", "fine", "ll"])(
    "does not find blank cells for %j",
    (search) => {
      const { table } = mount({
        data: [
          { id: "1", name: "Mason", status: "a" },
          { id: "2", name: "Jack", status: null as never },
          { id: "3", name: "Mia", status: undefined as never },
        ],
        initialState: { globalFilter: search },
      })
      expect(table().getRowModel().rows).toHaveLength(0)
    }
  )
})

describe("global filter input group", () => {
  it("puts the search mode menu and clear button inside the input", () => {
    const { table } = mount()
    act(() => table().setGlobalFilter("abc"))
    const field = screen
      .getByRole("textbox")
      .closest('[data-slot="input-group"]')
    expect(field).not.toBeNull()
    expect(
      field!.contains(screen.getByRole("button", { name: "Search mode" }))
    ).toBe(true)
    expect(
      field!.contains(screen.getByRole("button", { name: "Clear search" }))
    ).toBe(true)
  })
})
