import { act, cleanup, render, screen } from "@testing-library/react"
import * as React from "react"
import { afterEach, describe, expect, it } from "vitest"
import { userEvent } from "vitest/browser"

import { nextFrame } from "../../../../test/browser/pointer"
import { DataTable } from "../core/data-table"
import type { DataTableColumnDef } from "../core/table-types"
import type {
  DataTableRowVirtualizer,
  UseDataTableOptions,
} from "../core/types"
import { useDataTable } from "../core/use-data-table"

afterEach(cleanup)

type Row = { id: string; name: string; value: string }

const columns: DataTableColumnDef<Row>[] = [
  { accessorKey: "name", header: "Name", footer: "Total" },
  { accessorKey: "value", header: "Value" },
]

const rows: Row[] = Array.from({ length: 300 }, (_, i) => ({
  id: String(i + 1),
  name: `row-${i + 1}`,
  value: `value-${i + 1}`,
}))

const virtualizer: React.RefObject<DataTableRowVirtualizer | null> = {
  current: null,
}

function Table(options: Partial<UseDataTableOptions<Row>>) {
  const table = useDataTable<Row>({
    columns,
    data: rows,
    getRowId: (row) => row.id,
    enablePagination: false,
    enableRowVirtualization: true,
    enableTableFooter: false,
    rowVirtualizerInstanceRef: virtualizer,
    slotProps: { surface: { className: "max-h-[400px]" } },
    ...options,
  })
  return <DataTable table={table} />
}

const surface = () =>
  document.querySelector<HTMLElement>('[data-slot="data-table-surface"]')!

async function settle() {
  for (let i = 0; i < 8; i++) await nextFrame()
}

/** Where a row is, and the part of the surface nothing sticky covers. */
function placeOf(name: string) {
  const row = screen.getByText(name).closest("tr")!.getBoundingClientRect()
  const box = surface().getBoundingClientRect()
  let top = box.top + surface().clientTop
  let bottom = top + surface().clientHeight
  const cover = (selector: string) => {
    const el = document.querySelector(selector)
    return el && getComputedStyle(el).position === "sticky"
      ? el.getBoundingClientRect()
      : null
  }
  top =
    cover('tbody[data-pinned-rows="top"]')?.bottom ??
    cover("thead")?.bottom ??
    top
  bottom =
    cover('tbody[data-pinned-rows="bottom"]')?.top ??
    cover("tfoot")?.top ??
    bottom
  return { row, top, bottom }
}

function expectInFullView(name: string) {
  const { row, top, bottom } = placeOf(name)
  expect(row.top).toBeGreaterThanOrEqual(top - 1)
  expect(row.bottom).toBeLessThanOrEqual(bottom + 1)
}

const scrollTo = async (
  index: number,
  align?: "auto" | "start" | "center" | "end"
) => {
  act(() => virtualizer.current!.scrollToIndex(index, { align }))
  await settle()
}

const layouts: [string, Partial<UseDataTableOptions<Row>>][] = [
  ["a sticky header", {}],
  ["a filter row", { initialState: { showColumnFilters: true } }],
  ["no sticky header", { enableStickyHeader: false }],
  [
    "a sticky footer and pinned rows",
    {
      enableTableFooter: true,
      enableStickyFooter: true,
      enableRowPinning: true,
      initialState: {
        rowPinning: { top: ["1", "2"], bottom: ["3", "4", "5"] },
      },
    },
  ],
  [
    "pinned rows listed in the body",
    {
      enableRowPinning: true,
      rowPinningDisplayMode: "static",
      initialState: { rowPinning: { top: ["1", "2", "3"], bottom: [] } },
    },
  ],
]

describe.each(layouts)("scrollToIndex with %s", (_, options) => {
  // The pinned rows are not among the virtualized ones.
  const pinned = options.initialState?.rowPinning
  const center = rows.filter(
    ({ id }) => !pinned?.top?.includes(id) && !pinned?.bottom?.includes(id)
  )
  const nameAt = (index: number) => center[index]!.name

  it("shows the whole row, from above and from below", async () => {
    render(<Table {...options} />)
    await settle()
    for (const align of ["auto", "start", "center", "end"] as const) {
      await scrollTo(100, align)
      expectInFullView(nameAt(100))
      await scrollTo(200, align)
      expectInFullView(nameAt(200))
      await scrollTo(40, align)
      expectInFullView(nameAt(40))
    }
    await scrollTo(center.length - 1)
    expectInFullView(nameAt(center.length - 1))
    await scrollTo(0)
    expectInFullView(nameAt(0))
  })

  it("lines the row up with the edge or the middle it is given", async () => {
    render(<Table {...options} />)
    await settle()
    await scrollTo(100, "start")
    let place = placeOf(nameAt(100))
    expect(Math.abs(place.row.top - place.top)).toBeLessThanOrEqual(1)
    await scrollTo(100, "end")
    place = placeOf(nameAt(100))
    expect(Math.abs(place.row.bottom - place.bottom)).toBeLessThanOrEqual(1)
    await scrollTo(100, "center")
    place = placeOf(nameAt(100))
    expect(
      Math.abs(
        (place.row.top + place.row.bottom) / 2 - (place.top + place.bottom) / 2
      )
    ).toBeLessThanOrEqual(1)
  })

  it("keeps the rows where they were before the window was cut out", async () => {
    render(<Table {...options} />)
    await settle()
    // No blank spacer shows at either end, nor between the rows in between.
    const list = document.querySelector("tbody:not([data-pinned-rows])")!
    expect(list.querySelector("tr:first-child[aria-hidden]")).toBeNull()
    surface().scrollTop = 4000
    await settle()
    const box = surface().getBoundingClientRect()
    for (const spacer of list.querySelectorAll("tr[aria-hidden]")) {
      const { top, bottom } = spacer.getBoundingClientRect()
      expect(bottom <= box.top || top >= box.bottom).toBe(true)
    }
    surface().scrollTop = surface().scrollHeight
    await settle()
    expect(list.querySelector("tr:last-child[aria-hidden]")).toBeNull()
  })
})

describe("rows listed in the body above the virtualized ones", () => {
  it.each<[string, Partial<UseDataTableOptions<Row>>]>([
    ["pinned", {}],
    // Its form is one row more.
    ["pinned and created", { state: { isCreating: true } }],
  ])("leave no blank space when they are many: %s", async (_, options) => {
    render(
      <Table
        enableRowPinning
        rowPinningDisplayMode="static"
        createDisplayMode="row"
        initialState={{
          rowPinning: {
            top: rows.slice(0, 20).map((row) => row.id),
            bottom: [],
          },
        }}
        {...options}
      />
    )
    await settle()
    const list = document.querySelector("tbody")!
    for (const scrollTop of [600, 1200, 3000, 8000]) {
      surface().scrollTop = scrollTop
      await settle()
      const box = surface().getBoundingClientRect()
      for (const spacer of list.querySelectorAll("tr[aria-hidden]")) {
        const { top, bottom } = spacer.getBoundingClientRect()
        expect(bottom <= box.top || top >= box.bottom).toBe(true)
      }
    }
  })
})

describe("scrollToIndex", () => {
  it("follows a filter row that opens and closes", async () => {
    const { rerender } = render(<Table state={{ showColumnFilters: false }} />)
    await settle()
    rerender(<Table state={{ showColumnFilters: true }} />)
    await settle()
    await scrollTo(100)
    expectInFullView("row-101")
    rerender(<Table state={{ showColumnFilters: false }} />)
    await settle()
    await scrollTo(200, "end")
    const { row, bottom } = placeOf("row-201")
    expect(Math.abs(row.bottom - bottom)).toBeLessThanOrEqual(1)
  })

  it.each([
    ["mounted", ["none", "block"]],
    ["shown before", ["block", "none", "block"]],
  ])("works in a hidden table, %s, once it is shown", async (_, displays) => {
    for (const strict of [false, true]) {
      const Mode = strict ? React.StrictMode : React.Fragment
      const holder = (display: string) => (
        <Mode>
          <div style={{ display }}>
            <Table />
          </div>
        </Mode>
      )
      const { rerender, unmount } = render(holder(displays[0]!))
      await settle()
      for (const display of displays.slice(1)) {
        rerender(holder(display))
        await settle()
      }
      await scrollTo(100)
      expectInFullView("row-101")
      await scrollTo(200, "start")
      const { row, top } = placeOf("row-201")
      expect(Math.abs(row.top - top)).toBeLessThanOrEqual(1)
      unmount()
    }
  })

  it("works from an effect on the first render", async () => {
    function Holder() {
      React.useEffect(() => {
        virtualizer.current?.scrollToIndex(100)
      }, [])
      return <Table />
    }
    render(<Holder />)
    await settle()
    expectInFullView("row-101")
  })

  it("leaves the paddings and the margin to the consumer's options", async () => {
    render(
      <Table
        rowVirtualizerOptions={{ scrollMargin: 60, scrollPaddingEnd: 120 }}
      />
    )
    await settle()
    expect(virtualizer.current!.options.scrollMargin).toBe(60)
    expect(virtualizer.current!.options.scrollPaddingEnd).toBe(120)
    // The rows still start right under the header.
    const head = document.querySelector("thead")!.getBoundingClientRect()
    const { row } = placeOf("row-1")
    expect(Math.abs(row.top - head.bottom)).toBeLessThanOrEqual(1)
  })
})

describe("keyboard navigation into rows that are not rendered", () => {
  it("shows the focused row between the header and the footer", async () => {
    render(
      <Table
        enableKeyboardNavigation
        enableTableFooter
        enableStickyFooter
        enableRowPinning
        initialState={{ rowPinning: { top: ["1", "2"], bottom: ["300"] } }}
      />
    )
    await settle()
    act(() => screen.getByText("row-3").closest("td")!.focus())
    for (let i = 0; i < 4; i++) {
      await userEvent.keyboard("{PageDown}{PageDown}{PageDown}")
      await settle()
      const cell = document.activeElement!
      expect(cell.matches("td[data-cell-row]")).toBe(true)
      expectInFullView(cell.textContent!)
    }
  })
})
