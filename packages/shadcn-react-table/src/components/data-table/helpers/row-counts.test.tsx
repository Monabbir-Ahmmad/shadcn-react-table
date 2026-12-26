import { act, cleanup, renderHook } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import type { DataTableInstance, UseDataTableOptions } from "../core/types"
import { useDataTable } from "../core/use-data-table"
import { pageRange, selectionCounts } from "./row-counts"

afterEach(cleanup)

type Row = { id: string; g: string; n: number; subRows?: Row[] }

/** Rows `r{from}`…, in groups "a" and "b" by turns. */
const makeRows = (count: number, from = 0): Row[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `r${from + i}`,
    g: i % 2 ? "a" : "b",
    n: from + i,
  }))
const ten = makeRows(10)
const tree: Row[] = [
  {
    id: "p",
    g: "x",
    n: 1,
    subRows: [
      { id: "c1", g: "x", n: 2 },
      { id: "c2", g: "x", n: 3 },
    ],
  },
  { id: "q", g: "x", n: 4 },
]

function setup(options: Partial<UseDataTableOptions<Row>> = {}) {
  return renderHook(
    (props: Partial<UseDataTableOptions<Row>>) =>
      useDataTable<Row>({
        data: ten,
        columns: [
          { accessorKey: "g", header: "G" },
          { accessorKey: "n", header: "N" },
        ],
        getRowId: (row) => row.id,
        getSubRows: (row) => row.subRows,
        enableRowSelection: true,
        ...options,
        ...props,
      }),
    { initialProps: {} }
  )
}

describe("selection counts", () => {
  it("counts nothing without a selection", () => {
    const { result } = setup()
    expect(selectionCounts(result.current)).toEqual({ selected: 0, total: 0 })
    // A key can stay behind with a false value in state the app controls.
    act(() => result.current.setRowSelection({ r1: false } as never))
    expect(selectionCounts(result.current)).toEqual({ selected: 0, total: 0 })
  })

  it("counts selected rows of server pages that are not loaded", () => {
    const { result, rerender } = setup({
      manualPagination: true,
      rowCount: 100,
    })
    act(() => result.current.getRow("r0").toggleSelected(true))
    expect(selectionCounts(result.current)).toEqual({ selected: 1, total: 100 })
    rerender({ data: makeRows(10, 10) })
    expect(selectionCounts(result.current)).toEqual({ selected: 1, total: 100 })
    act(() => result.current.getRow("r10").toggleSelected(true))
    expect(selectionCounts(result.current)).toEqual({ selected: 2, total: 100 })
  })

  it("counts a server page by its range when the total is unknown", () => {
    const { result } = setup({
      manualPagination: true,
      pageCount: -1,
      initialState: { pagination: { pageIndex: 2, pageSize: 10 } },
    })
    act(() => result.current.getRow("r0").toggleSelected(true))
    expect(selectionCounts(result.current)).toEqual({ selected: 1, total: 30 })
  })

  it("does not count rows that are gone from client data", () => {
    const { result, rerender } = setup()
    act(() => result.current.setRowSelection({ r0: true, r1: true }))
    rerender({ data: ten.slice(1) })
    expect(selectionCounts(result.current)).toEqual({ selected: 1, total: 9 })
  })

  it("counts the rows of a tree that are in the selection", () => {
    const { result } = setup({ data: tree })
    act(() => result.current.getRow("c1").toggleSelected(true))
    expect(selectionCounts(result.current)).toEqual({ selected: 1, total: 4 })
    // With both children the parent only shows as checked: it is not part of
    // what the app does with the selection.
    act(() => result.current.getRow("c2").toggleSelected(true))
    expect(result.current.getRow("p").getIsAllSubRowsSelected()).toBe(true)
    expect(result.current.getSelectedRowModel().flatRows).toHaveLength(2)
    expect(selectionCounts(result.current)).toEqual({ selected: 2, total: 4 })
    act(() => result.current.getRow("p").toggleSelected(true))
    expect(selectionCounts(result.current)).toEqual({ selected: 3, total: 4 })
    act(() => result.current.toggleAllRowsSelected(true))
    expect(selectionCounts(result.current)).toEqual({ selected: 4, total: 4 })
  })

  it("counts only the one row of a single selection", () => {
    const { result } = setup({
      data: [{ ...tree[0]!, subRows: tree[0]!.subRows!.slice(0, 1) }],
      enableMultiRowSelection: false,
    })
    act(() => result.current.getRow("c1").toggleSelected(true))
    expect(selectionCounts(result.current)).toEqual({ selected: 1, total: 2 })
  })

  it("never counts group headings", () => {
    const { result } = setup({
      enableGrouping: true,
      initialState: { grouping: ["g"] },
    })
    act(() => result.current.getRow("g:a").toggleSelected(true))
    expect(result.current.getState().rowSelection["g:a"]).toBe(true)
    expect(selectionCounts(result.current)).toEqual({ selected: 5, total: 10 })
    act(() => result.current.toggleAllRowsSelected(true))
    act(() => result.current.toggleAllRowsExpanded(true))
    expect(selectionCounts(result.current)).toEqual({ selected: 10, total: 10 })
  })

  it("never counts group headings of another server page", () => {
    const { result, rerender } = setup({
      enableGrouping: true,
      manualPagination: true,
      rowCount: 100,
      initialState: { grouping: ["g"] },
    })
    act(() => result.current.getRow("g:a").toggleSelected(true))
    rerender({ data: makeRows(10, 10).map((row) => ({ ...row, g: "z" })) })
    expect(selectionCounts(result.current)).toEqual({ selected: 5, total: 100 })
  })

  it("counts against the filtered rows while they hold the selection", () => {
    const { result } = setup()
    act(() => result.current.setColumnFilters([{ id: "g", value: "a" }]))
    act(() => result.current.toggleAllPageRowsSelected(true))
    expect(selectionCounts(result.current)).toEqual({ selected: 5, total: 5 })
  })

  it("counts against all rows when a filter hides selected ones", () => {
    const { result } = setup()
    act(() => result.current.setRowSelection({ r0: true, r1: true }))
    act(() => result.current.setColumnFilters([{ id: "g", value: "a" }]))
    expect(selectionCounts(result.current)).toEqual({ selected: 2, total: 10 })
  })

  it("never counts more selected rows than there are", () => {
    // The server's count follows its filters; the selection does not.
    const { result } = setup({ manualPagination: true, rowCount: 1 })
    act(() => result.current.toggleAllRowsSelected(true))
    expect(selectionCounts(result.current)).toEqual({ selected: 10, total: 10 })
  })
})

describe("selection counts that are asked for again", () => {
  /** An object that tells of each read of it: of a key, of its keys, or of a
   *  walk over it by any method. */
  function telling<T extends object>(target: T, read: () => void): T {
    return new Proxy(target, {
      get(...args) {
        read()
        return Reflect.get(...args)
      },
      has(...args) {
        read()
        return Reflect.has(...args)
      },
      ownKeys(...args) {
        read()
        return Reflect.ownKeys(...args)
      },
      getOwnPropertyDescriptor(...args) {
        read()
        return Reflect.getOwnPropertyDescriptor(...args)
      },
    })
  }

  /** The table, with its selection and its rows counting how often they are
   *  read. They stay the same objects, as they do between renders. */
  function watch(table: DataTableInstance<Row>) {
    let reads = 0
    const read = () => {
      reads += 1
    }
    const state = table.getState()
    const rowSelection = telling(state.rowSelection, read)
    const [all, filtered] = [
      table.getCoreRowModel(),
      table.getFilteredRowModel(),
    ].map((model) => ({
      ...model,
      rows: telling(model.rows, read),
      flatRows: telling(model.flatRows, read),
      rowsById: telling(model.rowsById, read),
    }))
    const watched: DataTableInstance<Row> = Object.assign(
      Object.create(table),
      {
        getState: () => ({ ...state, rowSelection }),
        getCoreRowModel: () => all,
        getFilteredRowModel: () => filtered,
      }
    )
    return { table: watched, reads: () => reads }
  }

  const ROWS = 400
  const many = makeRows(ROWS)

  it.each<[string, (table: DataTableInstance<Row>) => void, number]>([
    ["one row", (table) => table.getRow("r7").toggleSelected(true), 1],
    ["every row", (table) => table.toggleAllRowsSelected(true), ROWS],
  ])(
    "do not go through the rows or the selection again: %s selected",
    (_, select, selected) => {
      const { result } = setup({ data: many })
      act(() => select(result.current))
      const { table, reads } = watch(result.current)
      const counts = { selected, total: ROWS }
      expect(selectionCounts(table)).toEqual(counts)
      // It did read what is watched here.
      expect(reads()).toBeGreaterThan(0)

      const before = reads()
      for (let render = 0; render < 50; render++) {
        expect(selectionCounts(table)).toEqual(counts)
      }
      // Fifty renders read less than one walk over the rows would.
      expect(reads() - before).toBeLessThan(ROWS)
    }
  )

  it("reads as much as is selected, not as much as there is", () => {
    const { result } = setup({ data: many })
    act(() => result.current.setRowSelection({ r1: true, r2: true, r3: true }))
    const { table, reads } = watch(result.current)
    expect(selectionCounts(table)).toEqual({ selected: 3, total: ROWS })
    expect(reads()).toBeLessThan(ROWS / 4)
  })

  it("follow the rows, the filters and the options under a selection that stays", () => {
    const { result, rerender } = setup()
    const counts = () => selectionCounts(result.current)
    act(() => result.current.setRowSelection({ r0: true, r1: true, r9: true }))
    const selection = result.current.getState().rowSelection
    expect(counts()).toEqual({ selected: 3, total: 10 })

    act(() => result.current.setColumnFilters([{ id: "g", value: "a" }]))
    // r0 is hidden now, so the total is of all rows.
    expect(counts()).toEqual({ selected: 3, total: 10 })
    act(() => result.current.setRowSelection({ r1: true, r9: true }))
    expect(counts()).toEqual({ selected: 2, total: 5 })
    const kept = result.current.getState().rowSelection
    act(() => result.current.setColumnFilters([]))
    expect(counts()).toEqual({ selected: 2, total: 10 })

    // One array, so that the rows stay the same while the options change.
    const five = ten.slice(0, 5)
    rerender({ data: five })
    expect(counts()).toEqual({ selected: 1, total: 5 })
    rerender({ data: five, manualPagination: true, rowCount: 40 })
    // r9 is on a page that is not loaded.
    expect(counts()).toEqual({ selected: 2, total: 40 })
    rerender({ data: five, manualPagination: true, rowCount: 60 })
    expect(counts()).toEqual({ selected: 2, total: 60 })
    expect(result.current.getState().rowSelection).toBe(kept)
    expect(kept).not.toBe(selection)
  })

  it("follow the grouping option under a selection of another server page", () => {
    const options = { manualPagination: true, rowCount: 100 }
    const { result, rerender } = setup(options)
    // A row of another page whose id looks like a group heading's.
    act(() => result.current.setRowSelection({ "g:a": true, r0: true }))
    expect(selectionCounts(result.current)).toEqual({ selected: 2, total: 100 })
    rerender({ ...options, enableGrouping: true })
    expect(selectionCounts(result.current)).toEqual({ selected: 1, total: 100 })
    rerender({ ...options, enableGrouping: false })
    expect(selectionCounts(result.current)).toEqual({ selected: 2, total: 100 })
  })
})

describe("page range of server pages", () => {
  const at = (pageIndex: number) => ({
    manualPagination: true,
    initialState: { pagination: { pageIndex, pageSize: 10 } },
  })
  const range = (options: Partial<UseDataTableOptions<Row>>) =>
    pageRange(setup(options).result.current)

  it("follows rowCount", () => {
    expect(range({ ...at(1), rowCount: 48 })).toEqual({
      start: 11,
      end: 20,
      totalRows: 48,
    })
  })

  it("is empty on a page past the end", () => {
    expect(range({ ...at(3), rowCount: 10 })).toEqual({
      start: 0,
      end: 0,
      totalRows: 10,
    })
  })

  it("takes the total from pageCount without rowCount", () => {
    expect(range({ ...at(1), pageCount: 5 })).toEqual({
      start: 11,
      end: 20,
      totalRows: 50,
    })
    // Exact on the last page.
    expect(range({ ...at(4), pageCount: 5, data: makeRows(3, 40) })).toEqual({
      start: 41,
      end: 43,
      totalRows: 43,
    })
  })

  it("counts the rows so far when the number of pages is unknown", () => {
    expect(range({ ...at(3), pageCount: -1 })).toEqual({
      start: 31,
      end: 40,
      totalRows: 40,
    })
    expect(range({ ...at(3), pageCount: -1, data: [] })).toEqual({
      start: 0,
      end: 0,
      totalRows: 30,
    })
  })

  it("counts records only, not group headings or open tree rows", () => {
    expect(
      range({
        ...at(1),
        pageCount: -1,
        enableGrouping: true,
        initialState: {
          pagination: { pageIndex: 1, pageSize: 10 },
          grouping: ["g"],
          expanded: true,
        },
      })
    ).toEqual({ start: 11, end: 20, totalRows: 20 })
    expect(
      range({
        manualPagination: true,
        pageCount: -1,
        data: tree,
        initialState: { expanded: true },
      })
    ).toEqual({ start: 1, end: 2, totalRows: 2 })
  })
})
