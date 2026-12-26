import {
  functionalUpdate,
  type ColumnFiltersState,
} from "@tanstack/react-table"
import { cleanup, render, screen } from "@testing-library/react"
import * as React from "react"
import { afterEach, describe, expect, it } from "vitest"
import { userEvent } from "vitest/browser"

import { DataTable } from "../../../core/data-table"
import type {
  DataTableInstance,
  UseDataTableOptions,
} from "../../../core/types"
import { useDataTable } from "../../../core/use-data-table"

afterEach(cleanup)

type Row = { id: string; name: string }
const rows: Row[] = [
  { id: "1", name: "acd" },
  { id: "2", name: "abd" },
]

type Options = Partial<UseDataTableOptions<Row>>
let table!: DataTableInstance<Row>

/** Keeps the filters and the search in state that stores every change on its
 *  own, `lag` ms after it (state set once a request has answered), or, in a
 *  `queue`, `lag` ms after the one before it was stored (a chain of
 *  requests). */
function Lagging({
  lag,
  queue,
  onTable,
  ...options
}: Options & {
  lag: number
  queue?: boolean
  onTable: (table: DataTableInstance<Row>) => void
}) {
  const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>(
    []
  )
  const [globalFilter, setGlobalFilter] = React.useState("")
  const stored = React.useRef(Promise.resolve())
  const later = (store: () => void) => {
    if (!queue) return void setTimeout(store, lag)
    stored.current = stored.current
      .then(() => new Promise<void>((done) => setTimeout(done, lag)))
      .then(store)
  }
  const instance = useDataTable<Row>({
    columns: [{ accessorKey: "name", header: "Name" }],
    data: rows,
    getRowId: (row) => row.id,
    ...options,
    initialState: { showColumnFilters: true, showGlobalFilter: true },
    state: { columnFilters, globalFilter },
    onColumnFiltersChange: (updater) => later(() => setColumnFilters(updater)),
    onGlobalFilterChange: (updater) =>
      later(() =>
        setGlobalFilter((old) => functionalUpdate(updater, old) ?? "")
      ),
  })
  onTable(instance)
  return <DataTable table={instance} />
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Presses the keys in the field, `at` ms apart or each at its own time, and
 *  watches it until `rest` ms after the last one. Returns the texts it showed,
 *  in order. */
async function pressKeys(
  field: HTMLInputElement,
  keys: string[],
  at: number | number[],
  rest: number
) {
  await userEvent.click(field)
  const shown: string[] = []
  const look = () => {
    if (field.value !== (shown.at(-1) ?? "")) shown.push(field.value)
  }
  // A key shows as it lands; what the state makes of the field, in between.
  field.addEventListener("input", look)
  const watch = setInterval(look, 5)
  const start = performance.now()
  for (const [index, key] of keys.entries()) {
    const due = typeof at === "number" ? index * at : at[index]!
    await sleep(start + due - performance.now())
    await userEvent.keyboard(key)
  }
  await sleep(rest)
  clearInterval(watch)
  field.removeEventListener("input", look)
  return shown
}

describe("correcting a typo while every write is stored late", () => {
  const fields = [
    [
      "a text column filter",
      "Filter by Name",
      () => table.getColumn("name")!.getFilterValue(),
    ],
    ["the search box", "Search", () => table.getState().globalFilter],
  ] as const
  // The state holds the corrected text twice on its way: once for the first
  // "a", once for the "a" the Backspace left.
  const typo = ["a", "b", "{Backspace}", "c", "d"]
  const typed = ["a", "ab", "a", "ac", "acd"]

  const show = (
    label: string,
    lag: number,
    options: Options & { queue?: boolean } = {}
  ) => {
    render(
      <React.StrictMode>
        <Lagging lag={lag} {...options} onTable={(t) => (table = t)} />
      </React.StrictMode>
    )
    return screen.getByRole<HTMLInputElement>("textbox", { name: label })
  }

  describe.each(fields)("in %s", (_, label, applied) => {
    it("keeps what was typed", { timeout: 15_000 }, async () => {
      const field = show(label, 400)
      expect(await pressKeys(field, typo, 150, 800)).toEqual(typed)
      await expect.poll(applied).toBe("acd")
    })

    it(
      "keeps the last key under manualFiltering",
      { timeout: 15_000 },
      async () => {
        const field = show(label, 1000, { manualFiltering: true })
        expect(await pressKeys(field, typo, 400, 1700)).toEqual(typed)
        await expect.poll(applied).toBe("acd")
      }
    )

    it("keeps the deleted text out of it", { timeout: 15_000 }, async () => {
      const field = show(label, 400)
      expect(await pressKeys(field, typo.slice(0, 3), 150, 800)).toEqual(
        typed.slice(0, 3)
      )
      await expect.poll(applied).toBe("a")
    })

    it(
      "keeps what was typed when the focus leaves it at once",
      { timeout: 15_000 },
      async () => {
        const field = show(label, 400)
        expect(await pressKeys(field, [...typo, "{Tab}"], 150, 800)).toEqual(
          typed
        )
        expect(document.activeElement).not.toBe(field)
        await expect.poll(applied).toBe("acd")
      }
    )

    it(
      "keeps what was typed when each write waits for the one before it",
      { timeout: 15_000 },
      async () => {
        const field = show(label, 400, { queue: true })
        const times = [0, 150, 300, 900, 1050]
        expect(await pressKeys(field, typo, times, 2600)).toEqual(typed)
        await expect.poll(applied).toBe("acd")
      }
    )
  })
})
