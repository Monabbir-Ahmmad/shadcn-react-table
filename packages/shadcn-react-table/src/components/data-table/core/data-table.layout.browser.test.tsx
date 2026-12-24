import { act, cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { nextFrame } from "../../../../test/browser/pointer"
import { DataTable } from "./data-table"
import type { DataTableColumnDef } from "./table-types"
import type { DataTableInstance, UseDataTableOptions } from "./types"
import { useDataTable } from "./use-data-table"

afterEach(cleanup)

type Row = { id: string } & Record<string, string>

const COLUMN_COUNT = 12
const ROW_COUNT = 200

const columns: DataTableColumnDef<Row>[] = [
  { accessorKey: "name", header: "Name", size: 120 },
  ...Array.from({ length: COLUMN_COUNT - 1 }, (_, i) => ({
    accessorKey: `c${i + 1}`,
    header: `Col ${i + 1}`,
    size: 120,
  })),
]

const data: Row[] = Array.from({ length: ROW_COUNT }, (_, r) => {
  const row: Row = { id: String(r), name: `name-${r}` }
  for (let c = 1; c < COLUMN_COUNT; c++) row[`c${c}`] = `r${r}c${c}`
  return row
})

function Table() {
  const table = useDataTable<Row>({
    slotProps: { surface: { className: "max-h-[300px]" } },
    columns,
    data,
    getRowId: (row) => row.id,
    enablePagination: false,
    enableColumnPinning: true,
    initialState: { columnPinning: { left: ["name"] } },
  })
  return (
    <div style={{ width: 600 }}>
      <DataTable table={table} />
    </div>
  )
}

const surfaceOf = (el: Element) =>
  el.closest<HTMLElement>('[data-slot="data-table-surface"]')!

describe("sticky header and pinned column", () => {
  it("stay in place while the surface scrolls both ways", async () => {
    render(<Table />)
    const header = screen.getByText("Name").closest("th")!
    const pinned = screen.getByText("name-0").closest("td")!
    const unpinned = screen.getByText("r0c5").closest("td")!
    const surface = surfaceOf(header)

    // The fixture must actually overflow, or the test proves nothing.
    expect(surface.scrollHeight).toBeGreaterThan(surface.clientHeight)
    expect(surface.scrollWidth).toBeGreaterThan(surface.clientWidth)

    const headerTop = header.getBoundingClientRect().top
    const pinnedLeft = pinned.getBoundingClientRect().left
    const unpinnedLeft = unpinned.getBoundingClientRect().left

    surface.scrollTop = 400
    surface.scrollLeft = 300
    await nextFrame()
    await nextFrame()

    expect(header.getBoundingClientRect().top).toBeCloseTo(headerTop, 0)
    expect(pinned.getBoundingClientRect().left).toBeCloseTo(pinnedLeft, 0)
    expect(unpinned.getBoundingClientRect().left).toBeLessThan(
      unpinnedLeft - 200
    )
  })
})

describe("density", () => {
  it("sets the cells' vertical padding from the table root", async () => {
    let table!: DataTableInstance<Row>
    function Dense({
      onTable,
    }: {
      onTable: (t: DataTableInstance<Row>) => void
    }) {
      const instance = useDataTable<Row>({
        columns: columns.slice(0, 2),
        data: data.slice(0, 3),
        getRowId: (row) => row.id,
        enablePagination: false,
      })
      onTable(instance)
      return <DataTable table={instance} />
    }
    render(<Dense onTable={(t) => (table = t)} />)
    const cell = screen.getByText("name-0").closest("td")!
    const paddingTop = () => getComputedStyle(cell).paddingTop
    // comfortable → compact → spacious: 2.5, 1 and 4 spacing units.
    expect(paddingTop()).toBe("10px")
    act(() => table.setDensity("compact"))
    await nextFrame()
    expect(paddingTop()).toBe("4px")
    act(() => table.setDensity("spacious"))
    await nextFrame()
    expect(paddingTop()).toBe("16px")
  })
})

describe("loading skeletons", () => {
  it("line up with the header cells", async () => {
    function Loading() {
      const table = useDataTable<Row>({
        columns: columns.slice(0, 4),
        data: [],
        getRowId: (row) => row.id,
        isLoading: true,
        enableColumnResizing: true,
      })
      return <DataTable table={table} />
    }
    render(<Loading />)
    await nextFrame()
    const heads = Array.from(
      document.querySelectorAll("thead tr:first-child th")
    )
    const cells = Array.from(
      document.querySelectorAll("tbody tr:first-child td")
    )
    expect(cells).toHaveLength(heads.length)
    cells.forEach((cell, i) => {
      const head = heads[i]!.getBoundingClientRect()
      const box = cell.getBoundingClientRect()
      expect(Math.abs(box.left - head.left)).toBeLessThan(1)
      expect(Math.abs(box.width - head.width)).toBeLessThan(1)
    })
  })
})

describe("pinned rows", () => {
  it("stay in view under the sticky header while the body scrolls", async () => {
    function Pinned() {
      const table = useDataTable<Row>({
        slotProps: { surface: { className: "max-h-[300px]" } },
        columns: columns.slice(0, 3),
        data,
        getRowId: (row) => row.id,
        enablePagination: false,
        enableRowPinning: true,
        initialState: { rowPinning: { top: ["150"], bottom: [] } },
      })
      return <DataTable table={table} />
    }
    render(<Pinned />)
    await nextFrame()
    const pinned = screen.getByText("name-150").closest("tr")!
    const surface = surfaceOf(pinned)
    surface.scrollTop = 2000
    await nextFrame()
    const head = surface.querySelector("thead")!.getBoundingClientRect()
    const row = pinned.getBoundingClientRect()
    // Right under the header, inside the visible surface.
    expect(Math.abs(row.top - head.bottom)).toBeLessThan(2)
    expect(row.bottom).toBeLessThanOrEqual(
      surface.getBoundingClientRect().bottom
    )
  })
})

/** The table's `border` colour, as the row borders draw it. */
const borderColor = () =>
  getComputedStyle(document.querySelector("tbody tr")!).borderBottomColor

/**
 * Checks the divider a pinned edge cell draws in its pseudo-element: a 1px
 * solid `border`-coloured line at the cell's edge that faces the scrolling
 * columns (a left group's right edge, a right group's left edge).
 */
function expectDivider(cell: Element, side: "left" | "right") {
  const s = getComputedStyle(cell, side === "left" ? "::after" : "::before")
  const Edge = side === "left" ? "Left" : "Right"
  expect(s.content).not.toBe("none")
  expect(s.position).toBe("absolute")
  expect(s[`border${Edge}Width`]).toBe("1px")
  expect(s[`border${Edge}Style`]).toBe("solid")
  expect(s[`border${Edge}Color`]).toBe(borderColor())
  // Where the 1px line starts, relative to the cell's left edge.
  const left = parseFloat(s.left)
  const lineLeft = side === "left" ? left : left + parseFloat(s.width) - 1
  const width = cell.getBoundingClientRect().width
  expect(lineLeft).toBeCloseTo(side === "left" ? width - 1 : 0, 0)
}

describe("pinned column dividers", () => {
  const withFooters: DataTableColumnDef<Row>[] = columns.map((c) => ({
    ...c,
    footer: `F ${String(c.header)}`,
  }))

  it("line the inner edge of each pinned group in every section", async () => {
    function Pinned() {
      const table = useDataTable<Row>({
        slotProps: { surface: { className: "max-h-[300px]" } },
        columns: withFooters,
        data,
        getRowId: (row) => row.id,
        enablePagination: false,
        enableColumnPinning: true,
        enableColumnResizing: true,
        initialState: {
          showColumnFilters: true,
          columnPinning: { left: ["name"], right: ["c11"] },
        },
      })
      return (
        <div style={{ width: 600 }}>
          <DataTable table={table} />
        </div>
      )
    }
    render(<Pinned />)
    await nextFrame()
    const surface = surfaceOf(screen.getByText("Name"))
    surface.scrollLeft = 300
    await nextFrame()
    await nextFrame()

    const last = COLUMN_COUNT - 1
    const sections = [
      surface.querySelector("thead tr:first-child")!,
      surface.querySelector("thead tr:nth-child(2)")!, // the filter row
      surface.querySelector("tbody tr:first-child")!,
      surface.querySelector("tfoot tr:first-child")!,
    ]
    const leftBefore = sections.map(
      (tr) => tr.children[0]!.getBoundingClientRect().left
    )
    for (const tr of sections) {
      expectDivider(tr.children[0]!, "left")
      expectDivider(tr.children[last]!, "right")
      // Only the edge cells draw one.
      expect(getComputedStyle(tr.children[1]!, "::after").content).toBe("none")
    }

    // Still at the pinned column's edge after scrolling further.
    surface.scrollLeft = 600
    await nextFrame()
    await nextFrame()
    sections.forEach((tr, i) => {
      const left = tr.children[0]!.getBoundingClientRect().left
      expect(left).toBeCloseTo(leftBefore[i]!, 0)
      expectDivider(tr.children[0]!, "left")
    })
  })

  it("lines the skeleton rows' pinned edge", async () => {
    function Loading() {
      const table = useDataTable<Row>({
        columns: columns.slice(0, 4),
        data: [],
        getRowId: (row) => row.id,
        isLoading: true,
        enableColumnPinning: true,
        initialState: { columnPinning: { left: ["name"] } },
      })
      return <DataTable table={table} />
    }
    render(<Loading />)
    await nextFrame()
    expectDivider(
      document.querySelector("tbody tr:first-child td:first-child")!,
      "left"
    )
  })

  it("lines a grouped header cell over the pinned edge column", async () => {
    function Grouped() {
      const table = useDataTable<Row>({
        columns: [
          { id: "who", header: "Who", columns: [columns[0]!] },
          ...columns.slice(1, 4),
        ],
        data: data.slice(0, 3),
        getRowId: (row) => row.id,
        enableColumnPinning: true,
        initialState: { columnPinning: { left: ["name"] } },
      })
      return <DataTable table={table} />
    }
    render(<Grouped />)
    await nextFrame()
    expectDivider(screen.getByText("Who").closest("th")!, "left")
    expectDivider(screen.getByText("Name").closest("th")!, "left")
  })
})

describe("pinned row dividers", () => {
  function PinnedRows({ mode }: { mode?: "static" }) {
    const table = useDataTable<Row>({
      slotProps: { surface: { className: "max-h-[300px]" } },
      columns: columns.slice(0, 3),
      data,
      getRowId: (row) => row.id,
      enablePagination: false,
      enableRowPinning: true,
      enableRowSelection: true,
      enableColumnPinning: true,
      rowPinningDisplayMode: mode,
      initialState: {
        rowPinning: { top: ["150"], bottom: ["160"] },
        rowSelection: { "150": true },
        columnPinning: { left: ["name"] },
      },
    })
    return <DataTable table={table} />
  }

  /** Checks a sticky pinned group's divider: a 1px solid `border`-coloured
   *  line along the group's edge that faces the scrolling body. */
  function expectRowDivider(group: Element, edge: "bottom" | "top") {
    const s = getComputedStyle(group, "::after")
    const Edge = edge === "bottom" ? "Top" : "Bottom"
    expect(s.content).not.toBe("none")
    expect(s.position).toBe("absolute")
    expect(s[`border${Edge}Width`]).toBe("1px")
    expect(s[`border${Edge}Style`]).toBe("solid")
    expect(s[`border${Edge}Color`]).toBe(borderColor())
    // Where the 1px line starts, relative to the group's top edge.
    const top = parseFloat(s.top)
    const lineTop = edge === "bottom" ? top : top + parseFloat(s.height) - 1
    const height = group.getBoundingClientRect().height
    expect(lineTop).toBeCloseTo(edge === "bottom" ? height - 1 : 0, 0)
    // It spans the full width.
    expect(parseFloat(s.width)).toBeCloseTo(
      group.getBoundingClientRect().width,
      0
    )
    // Above the rows gliding inside the group (their layers top out at 9).
    expect(Number(s.zIndex)).toBeGreaterThanOrEqual(10)
  }

  it("line the sticky groups' inner edges while the body scrolls", async () => {
    render(<PinnedRows />)
    await nextFrame()
    const top = document.querySelector('tbody[data-pinned-rows="top"]')!
    const bottom = document.querySelector('tbody[data-pinned-rows="bottom"]')!
    const surface = surfaceOf(top)
    expectRowDivider(top, "bottom")
    expectRowDivider(bottom, "top")
    const topEdge = top.getBoundingClientRect().bottom
    const bottomEdge = bottom.getBoundingClientRect().top

    surface.scrollTop = 2000
    await nextFrame()
    await nextFrame()
    expect(top.getBoundingClientRect().bottom).toBeCloseTo(topEdge, 0)
    expect(bottom.getBoundingClientRect().top).toBeCloseTo(bottomEdge, 0)
    expectRowDivider(top, "bottom")
    expectRowDivider(bottom, "top")

    // The selected pinned row keeps its accent bar, and its corner cell
    // (the pinned column's edge) keeps the column divider.
    const selected = screen.getByText("name-150").closest("tr")!
    expect(selected.dataset.state).toBe("selected")
    expect(getComputedStyle(selected.cells[0]!).boxShadow).toMatch(
      /2px 0px 0px 0px inset/
    )
    expectDivider(screen.getByText("name-150").closest("td")!, "left")
  })

  it("draw nothing in static mode", async () => {
    render(<PinnedRows mode="static" />)
    await nextFrame()
    expect(document.querySelector("tbody[data-pinned-rows]")).toBeNull()
    for (const tbody of document.querySelectorAll("tbody")) {
      expect(getComputedStyle(tbody, "::after").content).toBe("none")
    }
  })
})

describe("sticky pinned rows", () => {
  function Sections(options: Partial<UseDataTableOptions<Row>>) {
    const table = useDataTable<Row>({
      slotProps: { surface: { className: "max-h-[300px]" } },
      columns: columns
        .slice(0, 3)
        .map((column, i) => ({ ...column, footer: `foot-${i}` })),
      data,
      getRowId: (row) => row.id,
      enablePagination: false,
      enableRowPinning: true,
      enableAnimations: false,
      enableStickyFooter: true,
      initialState: { rowPinning: { top: ["150"], bottom: ["160"] } },
      ...options,
    })
    return <DataTable table={table} />
  }
  const box = (el: Element | null) => el!.getBoundingClientRect()

  it("make room for a header and a footer that come later", async () => {
    const { rerender } = render(
      <Sections enableTableHead={false} enableTableFooter={false} />
    )
    await nextFrame()
    rerender(<Sections />)
    await nextFrame()
    await nextFrame()
    const pinned = (side: string) =>
      document.querySelector(`tbody[data-pinned-rows="${side}"]`)
    expect(box(pinned("bottom")).bottom).toBeLessThanOrEqual(
      box(document.querySelector("tfoot")).top + 1
    )
    surfaceOf(pinned("top")!).scrollTop = 1000
    await nextFrame()
    expect(box(pinned("top")).top).toBeGreaterThanOrEqual(
      box(document.querySelector("thead")).bottom - 1
    )

    // And move back to the edges when both go.
    rerender(<Sections enableTableHead={false} enableTableFooter={false} />)
    await nextFrame()
    await nextFrame()
    const surface = box(surfaceOf(pinned("top")!))
    expect(Math.abs(box(pinned("top")).top - surface.top)).toBeLessThan(2)
    expect(
      Math.abs(box(pinned("bottom")).bottom - surface.bottom)
    ).toBeLessThan(2)
  })
})

type RangeRow = { id: string; amount: number; opens: string }

function RangeFilters() {
  const table = useDataTable<RangeRow>({
    columns: [
      {
        accessorKey: "amount",
        header: "Amount",
        size: 260,
        meta: { filterVariant: "range" },
      },
      {
        accessorKey: "opens",
        header: "Opens",
        size: 260,
        meta: { filterVariant: "time-range" },
      },
    ],
    data: [{ id: "0", amount: 5, opens: "09:00" }],
    getRowId: (row) => row.id,
    enablePagination: false,
    initialState: {
      showColumnFilters: true,
      columnFilters: [
        { id: "amount", value: [1000, 2000] },
        { id: "opens", value: ["09:00", "17:30"] },
      ],
    },
  })
  return <DataTable table={table} />
}

/** The width an input has for its text. */
const textWidth = (input: HTMLElement) => {
  const style = getComputedStyle(input)
  return (
    input.getBoundingClientRect().width -
    parseFloat(style.paddingLeft) -
    parseFloat(style.paddingRight)
  )
}

describe("range filters", () => {
  it("give both bounds the same room for their value", async () => {
    render(<RangeFilters />)
    await nextFrame()
    const pairs: [string, string][] = [
      ["Filter by Amount (Min)", "Filter by Amount (Max)"],
      ["Filter by Opens (Min)", "Filter by Opens (Max)"],
    ]
    for (const [min, max] of pairs) {
      const low = screen.getByLabelText(min)
      const high = screen.getByLabelText(max)
      // The mode menu sits inside the first bound's group only; it must not
      // come out of that bound's text room.
      expect(Math.abs(textWidth(low) - textWidth(high))).toBeLessThanOrEqual(2)
    }
  })
})

type PickRow = { id: string; name: string; role: string; team: string }

function PickFilters() {
  const table = useDataTable<PickRow>({
    columns: [
      { accessorKey: "name", header: "Name", size: 200 },
      {
        accessorKey: "role",
        header: "Role",
        size: 200,
        meta: { filterVariant: "select" },
      },
      {
        accessorKey: "team",
        header: "Team",
        size: 200,
        meta: { filterVariant: "multi-select" },
      },
    ],
    data: [
      { id: "0", name: "Ava", role: "Owner", team: "Ops" },
      { id: "1", name: "Liam", role: "Admin", team: "Sales" },
    ],
    getRowId: (row) => row.id,
    enablePagination: false,
    initialState: { showColumnFilters: true },
  })
  return <DataTable table={table} />
}

describe("filter row", () => {
  it("lines the select filters up with the text filters", async () => {
    render(<PickFilters />)
    await nextFrame()
    const row = document.querySelector("tr[data-filter-row]")!
    const text = row
      .querySelector('[data-slot="input-group"]')!
      .getBoundingClientRect()
    const select = row
      .querySelector('[data-slot="select-trigger"]')!
      .getBoundingClientRect()
    const multi = row
      .querySelector('[data-slot="popover-trigger"]')!
      .getBoundingClientRect()
    for (const box of [select, multi]) {
      expect(box.height).toBeCloseTo(text.height, 0)
      // Same bottom edge: the underlines line up.
      expect(box.bottom).toBeCloseTo(text.bottom, 0)
    }
  })
})

describe("card", () => {
  function CardTable({ fullscreen = false }: { fullscreen?: boolean }) {
    const table = useDataTable<Row>({
      columns,
      data,
      getRowId: (row) => row.id,
      initialState: { isFullscreen: fullscreen, pagination: { pageSize: 5 } },
    })
    return <DataTable table={table} />
  }
  const root = () =>
    document.querySelector<HTMLElement>('[data-slot="data-table"]')!

  it("fills the screen with no frame in full screen", async () => {
    render(<CardTable fullscreen />)
    await nextFrame()
    const style = getComputedStyle(root())
    expect(style.borderTopWidth).toBe("0px")
    // No ring or shadow drawn: every layer Tailwind composes is zero-sized.
    expect(style.boxShadow.replace(/\([^)]*\)/g, "")).not.toMatch(
      /(^|\s)-?[1-9][\d.]*px/
    )
    // The toolbars stay in view and the surface takes the rest of the room.
    const pagination = document.querySelector<HTMLElement>(
      '[data-slot="data-table-pagination"]'
    )!
    expect(
      Math.abs(pagination.getBoundingClientRect().bottom - window.innerHeight)
    ).toBeLessThan(2)
    const surface = document.querySelector<HTMLElement>(
      '[data-slot="data-table-surface"]'
    )!
    expect(getComputedStyle(surface).maxHeight).toBe("none")
  })
})

describe("sticky header and footer dividers", () => {
  const withFooters: DataTableColumnDef<Row>[] = columns.map((c) => ({
    ...c,
    footer: `F ${String(c.header)}`,
  }))

  function Sticky({ sticky = true }: { sticky?: boolean }) {
    const table = useDataTable<Row>({
      slotProps: { surface: { className: "max-h-[300px]" } },
      columns: withFooters,
      data,
      getRowId: (row) => row.id,
      enablePagination: false,
      enableStickyHeader: sticky,
      enableStickyFooter: sticky,
    })
    return (
      <div style={{ width: 600 }}>
        <DataTable table={table} />
      </div>
    )
  }

  /** The 1px line a sticky section's edge row draws along the edge facing
   *  the body: an inset shadow on each of its cells, in the border color. */
  function expectLine(section: Element, edge: "bottom" | "top") {
    const rows = section.querySelectorAll(":scope > tr")
    const row = edge === "bottom" ? rows[rows.length - 1]! : rows[0]!
    for (const cell of row.children) {
      const shadow = getComputedStyle(cell).boxShadow
      expect(shadow).toContain("inset")
      expect(shadow).toContain(
        edge === "bottom" ? "0px -1px 0px 0px" : "0px 1px 0px 0px"
      )
      expect(shadow).toContain(borderColor())
    }
  }

  it("keep their line against the body while it scrolls under them", async () => {
    render(<Sticky />)
    const head = document.querySelector("thead")!
    const foot = document.querySelector("tfoot")!
    const surface = surfaceOf(head)
    act(() => {
      surface.scrollTop = 500
    })
    await nextFrame()
    // Collapsed table borders stay where the rows started; these lines are
    // the cells' own, so they move with them.
    expectLine(head, "bottom")
    expectLine(foot, "top")
  })

  it("draw no extra line when they don't stick", async () => {
    render(<Sticky sticky={false} />)
    await nextFrame()
    for (const cell of document.querySelectorAll("thead th, tfoot > tr > *"))
      expect(getComputedStyle(cell).boxShadow).toBe("none")
  })
})

describe("progress bar", () => {
  function Loading() {
    const table = useDataTable<Row>({
      slotProps: { surface: { className: "max-h-[300px]" } },
      columns,
      data,
      getRowId: (row) => row.id,
      enablePagination: false,
      showProgressBars: true,
    })
    return (
      <div style={{ width: 600 }}>
        <DataTable table={table} />
      </div>
    )
  }

  it("stays at the top of the visible area while the rows scroll", async () => {
    render(<Loading />)
    const bar = document.querySelector<HTMLElement>(
      '[data-slot="data-table-progress"]'
    )!
    const surface = surfaceOf(bar)
    act(() => {
      surface.scrollTop = 800
      surface.scrollLeft = 200
    })
    await nextFrame()
    const at = bar.getBoundingClientRect()
    const box = surface.getBoundingClientRect()
    expect(at.top).toBeCloseTo(box.top + surface.clientTop, 0)
    expect(at.left).toBeCloseTo(box.left + surface.clientLeft, 0)
  })
})

type PanelRow = { id: string; name: string; city: string }

function DetailPanelTable({ panelClassName }: { panelClassName?: string }) {
  const table = useDataTable<PanelRow>({
    columns: [
      { accessorKey: "name", header: "Name" },
      { accessorKey: "city", header: "City" },
    ],
    data: [{ id: "0", name: "Ann", city: "Oslo" }],
    getRowId: (row) => row.id,
    enablePagination: false,
    renderDetailPanel: () => "Details of Ann",
    initialState: { expanded: { "0": true } },
    slotProps: panelClassName
      ? { detailPanel: { className: panelClassName } }
      : undefined,
  })
  return <DataTable table={table} />
}

describe("edge cell padding", () => {
  it("pads the edge cells of a row, but not the detail panel cell", async () => {
    render(<DetailPanelTable />)
    await nextFrame()
    const nameCell = screen.getByText("Ann").closest("td")!
    const cityCell = screen.getByText("Oslo").closest("td")!
    const panelCell = screen.getByText("Details of Ann").closest("td")!

    // The toolbars' padding at the default (comfortable) density.
    expect(
      getComputedStyle(nameCell.closest("tr")!.firstElementChild!)
        .paddingInlineStart
    ).toBe("16px")
    expect(getComputedStyle(cityCell).paddingInlineEnd).toBe("16px")
    expect(getComputedStyle(panelCell).paddingInlineStart).toBe("0px")
    expect(getComputedStyle(panelCell).paddingInlineEnd).toBe("0px")
  })

  it("lets slotProps.detailPanel set the panel cell's padding", async () => {
    render(<DetailPanelTable panelClassName="px-2" />)
    await nextFrame()
    const panelCell = screen.getByText("Details of Ann").closest("td")!
    expect(getComputedStyle(panelCell).paddingInlineStart).toBe("8px")
    expect(getComputedStyle(panelCell).paddingInlineEnd).toBe("8px")
  })
})
